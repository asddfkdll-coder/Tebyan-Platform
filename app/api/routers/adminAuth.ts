import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { eq, ne, and } from "drizzle-orm";
import { createRouter, publicQuery, resolveAdmin } from "../procedures";
import { getDb } from "../queries/connection";
import { adminSessions, adminUsers } from "@db/schema";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_HOURS,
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

const PASSWORD_CHANGE_REQUIRED = "PASSWORD_CHANGE_REQUIRED";

export const adminAuthRouter = createRouter({
  login: publicQuery
    .input(z.object({ username: z.string().min(1), password: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const ip = clientIp(ctx.req);
      const ua = ctx.req.headers.get("user-agent") ?? "";
      const rlKey = `admin-login:${ip}:${input.username}`;

      const rl = rateLimitCheck(rlKey);
      if (!rl.allowed) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: `محاولات كثيرة. حاول بعد ${Math.ceil((rl.retryAfterSeconds ?? 0) / 60)} دقيقة`,
        });
      }

      const [admin] = await db
        .select()
        .from(adminUsers)
        .where(eq(adminUsers.username, input.username.trim()))
        .limit(1);

      const fail = async () => {
        rateLimitFail(rlKey);
        await logAuthAttempt({
          email: `admin:${input.username}`,
          ip,
          userAgent: ua,
          success: false,
          provider: "admin",
        });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "بيانات الدخول غير صحيحة" });
      };

      if (!admin || !admin.isActive) await fail();
      const ok = await verifyPassword(input.password, admin!.passwordHash);
      if (!ok) await fail();

      rateLimitReset(rlKey);
      await logAuthAttempt({
        email: `admin:${input.username}`,
        ip,
        userAgent: ua,
        success: true,
        provider: "admin",
      });

      const sid = newId();
      const expiresAt = new Date(Date.now() + ADMIN_SESSION_HOURS * 3600 * 1000);
      await db.insert(adminSessions).values({
        id: sid,
        adminId: admin!.id,
        expiresAt,
        ipAddress: ip,
      });
      const token = await signToken(admin!.id, sid, "admin", ADMIN_SESSION_HOURS * 3600);
      ctx.resHeaders.append(
        "set-cookie",
        serializeCookie(ADMIN_COOKIE, token, ADMIN_SESSION_HOURS * 3600),
      );

      return {
        ok: true,
        mustChangePassword: admin!.mustChangePassword,
        role: admin!.role,
      };
    }),

  me: publicQuery.query(async ({ ctx }) => {
    const admin = await resolveAdmin(ctx);
    if (!admin) return { admin: null };
    const { passwordHash: _ph, ...safe } = admin;
    return { admin: safe };
  }),

  logout: publicQuery.mutation(async ({ ctx }) => {
    const token = readCookie(ctx.req, ADMIN_COOKIE);
    const payload = token ? await verifyToken(token, "admin") : null;
    if (payload) {
      await getDb()
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(eq(adminSessions.id, payload.sid));
    }
    ctx.resHeaders.append("set-cookie", clearCookie(ADMIN_COOKIE));
    return { ok: true };
  }),

  changePassword: publicQuery
    .input(
      z.object({
        currentPassword: z.string().min(1),
        newPassword: z.string().min(8),
        confirmPassword: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const admin = await resolveAdmin(ctx);
      if (!admin) throw new TRPCError({ code: "UNAUTHORIZED", message: "غير مصرح" });
      const ip = clientIp(ctx.req);

      if (input.newPassword !== input.confirmPassword) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "كلمتا المرور غير متطابقتين" });
      }
      if (input.newPassword === "admin") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يمكن استخدام كلمة المرور الافتراضية",
        });
      }
      const issues = passwordIssues(input.newPassword);
      if (issues.length) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "كلمة المرور ضعيفة: " + issues.join("، "),
        });
      }
      const okCurrent = await verifyPassword(input.currentPassword, admin.passwordHash);
      if (!okCurrent) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "كلمة المرور الحالية غير صحيحة" });
      }
      const sameAsOld = await verifyPassword(input.newPassword, admin.passwordHash);
      if (sameAsOld) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "كلمة المرور الجديدة يجب أن تختلف عن الحالية",
        });
      }

      const db = getDb();
      const passwordHash = await hashPassword(input.newPassword);
      await db
        .update(adminUsers)
        .set({
          passwordHash,
          mustChangePassword: false,
          lastPasswordChange: new Date(),
        })
        .where(eq(adminUsers.id, admin.id));

      // إبطال الجلسات الأخرى وإبقاء الحالية
      const token = readCookie(ctx.req, ADMIN_COOKIE);
      const payload = token ? await verifyToken(token, "admin") : null;
      await db
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(adminSessions.adminId, admin.id),
            ne(adminSessions.id, payload?.sid ?? ""),
          ),
        );

      await audit({
        actorId: admin.id,
        actorType: "admin",
        action: "admin_password_changed",
        targetTable: "admin_users",
        targetId: admin.id,
        ip,
      });

      return { ok: true };
    }),
});

export { PASSWORD_CHANGE_REQUIRED };
