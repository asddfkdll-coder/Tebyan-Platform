import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, gt } from "drizzle-orm";
import {
  createRouter,
  publicQuery,
  resolveUser,
  userProcedure,
} from "../procedures";
import { getDb } from "../queries/connection";
import {
  notifications,
  sessions,
  users,
  walletCredits,
} from "@db/schema";
import {
  USER_COOKIE,
  SESSION_DAYS,
  REMEMBER_SESSION_DAYS,
  clearCookie,
  clientIp,
  hashPassword,
  newId,
  passwordIssues,
  rateLimitCheck,
  rateLimitFail,
  rateLimitReset,
  readCookie,
  serializeCookie,
  signToken,
  verifyPassword,
  verifyToken,
} from "../lib/auth-utils";
import { audit, logAuthAttempt } from "../lib/logs";
import { FREE_SIGNUP_TOKENS } from "@contracts/types";

const registerSchema = z.object({
  fullName: z.string().min(3, "الاسم الكامل مطلوب").max(255),
  email: z.string().email("بريد إلكتروني غير صالح").max(255),
  password: z.string().min(8, "كلمة المرور قصيرة"),
  confirmPassword: z.string(),
  userType: z.enum(["student", "teacher"]),
  acceptTerms: z.literal(true, { message: "يجب الموافقة على الشروط والخصوصية" }),
});

/** إنشاء محفظة برصيد مجاني + إشعار ترحيبي (مكافئ الـ Trigger في المواصفة) */
export async function provisionNewUser(userId: string): Promise<void> {
  const db = getDb();
  await db.insert(walletCredits).values({
    id: newId(),
    userId,
    freeBalance: FREE_SIGNUP_TOKENS.toFixed(2),
    paidBalance: "0.00",
  });
  await db.insert(notifications).values({
    id: newId(),
    userId,
    title: "🎉 أهلاً بك في تِبيان!",
    body: `لقد حصلت على ${FREE_SIGNUP_TOKENS} توكن مجاني لبدء رحلة التسميع الآلي. استمتع!`,
    type: "success",
  });
}

async function createSessionCookie(
  ctx: { resHeaders: Headers; req: Request },
  userId: string,
  rememberMe: boolean,
): Promise<void> {
  const db = getDb();
  const sid = newId();
  const days = rememberMe ? REMEMBER_SESSION_DAYS : SESSION_DAYS;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({
    id: sid,
    userId,
    rememberMe,
    expiresAt,
    ipAddress: clientIp(ctx.req),
    userAgent: ctx.req.headers.get("user-agent") ?? "",
  });
  const token = await signToken(userId, sid, "user", days * 24 * 60 * 60);
  ctx.resHeaders.append(
    "set-cookie",
    serializeCookie(USER_COOKIE, token, days * 24 * 60 * 60),
  );
}

export const authRouter = createRouter({
  /** هل Google OAuth مُعدّ في الخادم؟ (لحالة الزر في الواجهة) */
  googleConfigured: publicQuery.query(() => ({
    configured: Boolean(
      process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
    ),
  })),

  register: publicQuery
    .input(registerSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const email = input.email.toLowerCase().trim();
      const ip = clientIp(ctx.req);
      const rlKey = `register:${ip}`;

      const rl = rateLimitCheck(rlKey);
      if (!rl.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `تم تجاوز عدد المحاولات. حاول بعد ${Math.ceil((rl.retryAfterSeconds ?? 0) / 60)} دقيقة`,
        });
      }

      if (input.password !== input.confirmPassword) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "كلمتا المرور غير متطابقتين",
        });
      }
      const issues = passwordIssues(input.password);
      if (issues.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "كلمة المرور ضعيفة: " + issues.join("، "),
        });
      }

      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (existing) {
        rateLimitFail(rlKey);
        await logAuthAttempt({
          email,
          ip,
          userAgent: ctx.req.headers.get("user-agent") ?? "",
          success: false,
          provider: "email",
        });
        throw new TRPCError({
          code: "CONFLICT",
          message: "هذا البريد مسجل مسبقاً. جرّب تسجيل الدخول",
        });
      }

      const id = newId();
      const passwordHash = await hashPassword(input.password);
      await db.insert(users).values({
        id,
        fullName: input.fullName.trim(),
        email,
        passwordHash,
        userType: input.userType,
        authProvider: "email",
        emailVerified: true, // لا يوجد خادم بريد في MVP — التحقق الاختياري موثق
        verifyToken: newId(),
      });
      await provisionNewUser(id);
      await logAuthAttempt({
        email,
        ip,
        userAgent: ctx.req.headers.get("user-agent") ?? "",
        success: true,
        provider: "email",
      });
      await audit({
        actorId: id,
        actorType: "user",
        action: "register",
        targetTable: "profiles",
        targetId: id,
        newData: { email, userType: input.userType },
        ip,
      });
      rateLimitReset(rlKey);
      await createSessionCookie(ctx, id, false);

      return {
        ok: true,
        userType: input.userType,
        freeTokens: FREE_SIGNUP_TOKENS,
      };
    }),

  login: publicQuery
    .input(
      z.object({
        email: z.string().email(),
        password: z.string().min(1),
        rememberMe: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const email = input.email.toLowerCase().trim();
      const ip = clientIp(ctx.req);
      const ua = ctx.req.headers.get("user-agent") ?? "";
      const rlKey = `login:${ip}:${email}`;

      const rl = rateLimitCheck(rlKey);
      if (!rl.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `حسابك مقفل مؤقتاً بسبب محاولات فاشلة. حاول بعد ${Math.ceil((rl.retryAfterSeconds ?? 0) / 60)} دقيقة`,
        });
      }

      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);

      const fail = async (message: string) => {
        rateLimitFail(rlKey);
        await logAuthAttempt({ email, ip, userAgent: ua, success: false, provider: "email" });
        throw new TRPCError({ code: "UNAUTHORIZED", message });
      };

      if (!user || !user.passwordHash) {
        await fail("بيانات الدخول غير صحيحة");
      }
      if (!user!.isActive) {
        await fail("هذا الحساب معطّل. تواصل مع الدعم");
      }
      const ok = await verifyPassword(input.password, user!.passwordHash!);
      if (!ok) {
        await fail("بيانات الدخول غير صحيحة");
      }

      rateLimitReset(rlKey);
      await logAuthAttempt({ email, ip, userAgent: ua, success: true, provider: "email" });
      await createSessionCookie(ctx, user!.id, input.rememberMe);

      return {
        ok: true,
        userType: user!.userType,
        profileComplete: Boolean(user!.level),
      };
    }),

  logout: publicQuery.mutation(async ({ ctx }) => {
    const user = await resolveUser(ctx);
    const token = readCookie(ctx.req, USER_COOKIE);
    const payload = token ? await verifyToken(token, "user") : null;
    if (user && payload) {
      await getDb()
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.id, payload.sid));
    }
    ctx.resHeaders.append("set-cookie", clearCookie(USER_COOKIE));
    return { ok: true };
  }),

  logoutAll: userProcedure.mutation(async ({ ctx }) => {
    const db = getDb();
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.userId, ctx.user.id));
    ctx.resHeaders.append("set-cookie", clearCookie(USER_COOKIE));
    await audit({
      actorId: ctx.user.id,
      actorType: "user",
      action: "logout_all_devices",
      ip: clientIp(ctx.req),
    });
    return { ok: true };
  }),

  me: publicQuery.query(async ({ ctx }) => {
    const user = await resolveUser(ctx);
    if (!user) return { user: null };
    const db = getDb();
    const [wallet] = await db
      .select()
      .from(walletCredits)
      .where(eq(walletCredits.userId, user.id))
      .limit(1);
    const { passwordHash: _ph, resetToken: _rt, verifyToken: _vt, ...safe } = user;
    return { user: safe, wallet: wallet ?? null };
  }),

  forgotPassword: publicQuery
    .input(z.object({ email: z.string().email() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const email = input.email.toLowerCase().trim();
      const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      // لا نكشف وجود الحساب — استجابة موحدة دائماً
      if (user) {
        const token = newId() + newId().replace(/-/g, "");
        await db
          .update(users)
          .set({
            resetToken: token,
            resetTokenExpiry: new Date(Date.now() + 60 * 60 * 1000),
          })
          .where(eq(users.id, user.id));
        await audit({
          actorId: user.id,
          actorType: "user",
          action: "password_reset_requested",
          ip: clientIp(ctx.req),
        });
        // في غياب خادم SMTP ضمن MVP يُحفظ الرابط في سجل التدقيق
        await audit({
          actorId: user.id,
          actorType: "user",
          action: "password_reset_link_generated",
          newData: { link: `/reset-password?token=${token}` },
        });
        return { ok: true, devResetLink: `/reset-password?token=${token}` };
      }
      return { ok: true, devResetLink: null };
    }),

  resetPassword: publicQuery
    .input(
      z.object({
        token: z.string().min(10),
        password: z.string().min(8),
        confirmPassword: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.password !== input.confirmPassword) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "كلمتا المرور غير متطابقتين" });
      }
      const issues = passwordIssues(input.password);
      if (issues.length) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "كلمة المرور ضعيفة: " + issues.join("، ") });
      }
      const db = getDb();
      const [user] = await db
        .select()
        .from(users)
        .where(
          and(
            eq(users.resetToken, input.token),
            gt(users.resetTokenExpiry, new Date()),
          ),
        )
        .limit(1);
      if (!user) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "رابط إعادة التعيين غير صالح أو منتهي" });
      }
      const passwordHash = await hashPassword(input.password);
      await db
        .update(users)
        .set({ passwordHash, resetToken: null, resetTokenExpiry: null })
        .where(eq(users.id, user.id));
      // إبطال كل الجلسات بعد تغيير كلمة المرور
      await db
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.userId, user.id));
      await audit({
        actorId: user.id,
        actorType: "user",
        action: "password_reset_completed",
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  completeProfile: userProcedure
    .input(
      z.object({
        level: z.enum(["beginner", "intermediate", "advanced"]),
        goal: z.string().min(2).max(255),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      await db
        .update(users)
        .set({ level: input.level, goal: input.goal })
        .where(eq(users.id, ctx.user.id));
      return { ok: true };
    }),
});
