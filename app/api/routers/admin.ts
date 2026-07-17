import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gte, like, or, sql } from "drizzle-orm";
import { createRouter, adminProcedure } from "../procedures";
import { getDb } from "../queries/connection";
import {
  adminUsers,
  aiSessions,
  auditLogs,
  bookings,
  notifications,
  paymentMethods,
  surahs,
  teacherApplications,
  teacherProfiles,
  transactions,
  users,
  walletCredits,
} from "@db/schema";
import { clientIp, hashPassword, newId } from "../lib/auth-utils";
import { audit, notify } from "../lib/logs";

/** يمنع أي عملية إدارية قبل تغيير كلمة المرور الافتراضية */
const readyAdmin = adminProcedure.use(({ ctx, next }) => {
  if (ctx.admin.mustChangePassword) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "PASSWORD_CHANGE_REQUIRED",
    });
  }
  return next({ ctx });
});

export const adminRouter = createRouter({
  // ─── الإحصائيات العامة ────────────────────────────────────────────────────
  stats: readyAdmin.query(async () => {
    const db = getDb();
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [{ c: totalUsers }] = await db
      .select({ c: sql<number>`count(*)` })
      .from(users);
    const [{ c: totalStudents }] = await db
      .select({ c: sql<number>`count(*)` })
      .from(users)
      .where(eq(users.userType, "student"));
    const [{ c: totalTeachers }] = await db
      .select({ c: sql<number>`count(*)` })
      .from(users)
      .where(eq(users.userType, "teacher"));
    const [{ c: dau }] = await db
      .select({ c: sql<number>`count(distinct user_id)` })
      .from(aiSessions)
      .where(gte(aiSessions.createdAt, todayStart));
    const [{ c: totalSessions }] = await db
      .select({ c: sql<number>`count(*)` })
      .from(aiSessions);
    const [avgScoreRow] = await db
      .select({ avg: sql<number>`coalesce(avg(score),0)` })
      .from(aiSessions);
    const [{ c: totalBookings }] = await db
      .select({ c: sql<number>`count(*)` })
      .from(bookings);
    const [{ c: pendingApps }] = await db
      .select({ c: sql<number>`count(*)` })
      .from(teacherApplications)
      .where(eq(teacherApplications.status, "pending"));
    const [{ c: pendingReceipts }] = await db
      .select({ c: sql<number>`count(*)` })
      .from(transactions)
      .where(eq(transactions.status, "pending_verification"));
    const [revenueRow] = await db
      .select({ s: sql<string>`coalesce(sum(amount),0)` })
      .from(transactions)
      .where(and(eq(transactions.type, "deposit"), eq(transactions.status, "completed")));
    const [googleRow] = await db
      .select({ c: sql<number>`count(*)` })
      .from(users)
      .where(eq(users.authProvider, "google"));
    const [emailRow] = await db
      .select({ c: sql<number>`count(*)` })
      .from(users)
      .where(eq(users.authProvider, "email"));
    const [freeRow] = await db
      .select({
        totalFree: sql<string>`coalesce(sum(cast(free_balance as decimal(10,2))),0)`,
        wallets: sql<number>`count(*)`,
      })
      .from(walletCredits);
    const [paidRow] = await db
      .select({ totalPaid: sql<string>`coalesce(sum(cast(paid_balance as decimal(10,2))),0)` })
      .from(walletCredits);
    const [spentRow] = await db
      .select({ totalSpent: sql<string>`coalesce(sum(cast(total_spent as decimal(10,2))),0)` })
      .from(walletCredits);

    const FREE_SIGNUP = 1000;
    const walletsCount = Number(freeRow.wallets ?? 0);
    const freeRemaining = Number(freeRow.totalFree ?? 0);

    return {
      totalUsers: Number(totalUsers),
      totalStudents: Number(totalStudents),
      totalTeachers: Number(totalTeachers),
      dau: Number(dau),
      totalSessions: Number(totalSessions),
      avgScore: Math.round(Number(avgScoreRow?.avg ?? 0) * 10) / 10,
      totalBookings: Number(totalBookings),
      pendingApps: Number(pendingApps),
      pendingReceipts: Number(pendingReceipts),
      revenue: Number(revenueRow?.s ?? 0),
      googleUsers: Number(googleRow?.c ?? 0),
      emailUsers: Number(emailRow?.c ?? 0),
      freeCredit: {
        distributed: walletsCount * FREE_SIGNUP,
        remaining: freeRemaining,
        consumed: walletsCount * FREE_SIGNUP - freeRemaining,
        paidBalanceTotal: Number(paidRow?.totalPaid ?? 0),
        totalSpent: Number(spentRow?.totalSpent ?? 0),
      },
    };
  }),

  // ─── إدارة المستخدمين ─────────────────────────────────────────────────────
  listUsers: readyAdmin
    .input(
      z.object({
        search: z.string().optional(),
        userType: z.enum(["student", "teacher", "all"]).default("all"),
        limit: z.number().min(1).max(200).default(100),
      }),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const conds = [];
      if (input.userType !== "all") conds.push(eq(users.userType, input.userType));
      if (input.search) {
        const q = `%${input.search}%`;
        conds.push(or(like(users.email, q), like(users.fullName, q))!);
      }
      const rows = await db
        .select({
          id: users.id,
          fullName: users.fullName,
          email: users.email,
          userType: users.userType,
          authProvider: users.authProvider,
          isActive: users.isActive,
          level: users.level,
          createdAt: users.createdAt,
          freeBalance: walletCredits.freeBalance,
          paidBalance: walletCredits.paidBalance,
        })
        .from(users)
        .leftJoin(walletCredits, eq(walletCredits.userId, users.id))
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(users.createdAt))
        .limit(input.limit);
      return rows;
    }),

  toggleUser: readyAdmin
    .input(z.object({ userId: z.string(), isActive: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [before] = await db.select().from(users).where(eq(users.id, input.userId)).limit(1);
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "المستخدم غير موجود" });
      await db.update(users).set({ isActive: input.isActive }).where(eq(users.id, input.userId));
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: input.isActive ? "user_activated" : "user_deactivated",
        targetTable: "profiles",
        targetId: input.userId,
        oldData: { isActive: before.isActive },
        newData: { isActive: input.isActive },
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  // ─── طلبات المعلمين ───────────────────────────────────────────────────────
  listTeacherApplications: readyAdmin
    .input(z.object({ status: z.enum(["pending", "approved", "rejected", "all"]).default("all") }))
    .query(async ({ input }) => {
      const db = getDb();
      const rows = await db
        .select({
          app: teacherApplications,
          fullName: users.fullName,
          email: users.email,
        })
        .from(teacherApplications)
        .innerJoin(users, eq(users.id, teacherApplications.userId))
        .where(input.status === "all" ? undefined : eq(teacherApplications.status, input.status))
        .orderBy(desc(teacherApplications.createdAt));
      return rows;
    }),

  reviewTeacherApplication: readyAdmin
    .input(
      z.object({
        applicationId: z.string(),
        decision: z.enum(["approved", "rejected"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [app] = await db
        .select()
        .from(teacherApplications)
        .where(eq(teacherApplications.id, input.applicationId))
        .limit(1);
      if (!app) throw new TRPCError({ code: "NOT_FOUND", message: "الطلب غير موجود" });
      if (app.status !== "pending")
        throw new TRPCError({ code: "BAD_REQUEST", message: "تمت مراجعة هذا الطلب مسبقاً" });

      await db
        .update(teacherApplications)
        .set({
          status: input.decision,
          reviewedBy: ctx.admin.id,
          reviewedAt: new Date(),
        })
        .where(eq(teacherApplications.id, app.id));

      if (input.decision === "approved") {
        const [existing] = await db
          .select()
          .from(teacherProfiles)
          .where(eq(teacherProfiles.userId, app.userId))
          .limit(1);
        if (existing) {
          await db
            .update(teacherProfiles)
            .set({
              isApproved: true,
              hourlyRate: app.hourlyRate ?? "10.00",
              bio: app.bio,
              country: app.country ?? "اليمن",
            })
            .where(eq(teacherProfiles.id, existing.id));
        } else {
          await db.insert(teacherProfiles).values({
            id: newId(),
            userId: app.userId,
            country: app.country ?? "اليمن",
            bio: app.bio,
            hourlyRate: app.hourlyRate ?? "10.00",
            isApproved: true,
          });
        }
        await notify(
          app.userId,
          "🎉 تم قبول طلب انضمامك",
          "مبارك! تمت الموافقة على طلبك كمعلم. أصبح بإمكانك استقبال الحجوزات الآن.",
          "success",
        );
      } else {
        await notify(
          app.userId,
          "تحديث حول طلب الانضمام",
          "نشكر اهتمامك. لم يتم قبول الطلب حالياً، يمكنك تحسين ملفك والتقديم مجدداً.",
          "warning",
        );
      }

      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: `teacher_application_${input.decision}`,
        targetTable: "teacher_applications",
        targetId: app.id,
        oldData: { status: app.status },
        newData: { status: input.decision },
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  listTeachers: readyAdmin.query(async () => {
    const db = getDb();
    return db
      .select({
        profile: teacherProfiles,
        fullName: users.fullName,
        email: users.email,
        isActive: users.isActive,
      })
      .from(teacherProfiles)
      .innerJoin(users, eq(users.id, teacherProfiles.userId))
      .orderBy(desc(teacherProfiles.createdAt));
  }),

  toggleTeacherApproval: readyAdmin
    .input(z.object({ profileId: z.string(), isApproved: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      await db
        .update(teacherProfiles)
        .set({ isApproved: input.isApproved })
        .where(eq(teacherProfiles.id, input.profileId));
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: input.isApproved ? "teacher_enabled" : "teacher_disabled",
        targetTable: "teacher_profiles",
        targetId: input.profileId,
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  // ─── إدارة طرق الدفع (CRUD كامل) ──────────────────────────────────────────
  listPaymentMethods: readyAdmin.query(async () => {
    const db = getDb();
    const methods = await db
      .select()
      .from(paymentMethods)
      .orderBy(paymentMethods.sortOrder);
    const counts = await db
      .select({
        id: transactions.paymentMethodId,
        c: sql<number>`count(*)`,
        total: sql<string>`coalesce(sum(cast(amount as decimal(12,2))),0)`,
      })
      .from(transactions)
      .groupBy(transactions.paymentMethodId);
    const map = new Map(counts.map((r) => [r.id, r]));
    return methods.map((m) => ({
      ...m,
      txCount: Number(map.get(m.id)?.c ?? 0),
      txTotal: Number(map.get(m.id)?.total ?? 0),
    }));
  }),

  createPaymentMethod: readyAdmin
    .input(
      z.object({
        name: z.string().min(2).max(255),
        type: z.enum(["stripe", "krem", "jawali", "bank_transfer", "mobile_wallet", "cash", "custom"]),
        instructions: z.string().max(2000).optional(),
        config: z.record(z.string(), z.string()).optional(),
        platformFeePercent: z.number().min(0).max(100).default(0),
        minAmount: z.number().min(0).default(0),
        maxAmount: z.number().min(0).nullable().optional(),
        sortOrder: z.number().int().default(0),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const id = newId();
      await db.insert(paymentMethods).values({
        id,
        name: input.name,
        type: input.type,
        instructions: input.instructions ?? null,
        config: input.config ?? null,
        platformFeePercent: input.platformFeePercent.toFixed(2),
        minAmount: input.minAmount.toFixed(2),
        maxAmount: input.maxAmount != null ? input.maxAmount.toFixed(2) : null,
        sortOrder: input.sortOrder,
        isActive: true,
      });
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: "payment_method_created",
        targetTable: "payment_methods",
        targetId: id,
        newData: { name: input.name, type: input.type },
        ip: clientIp(ctx.req),
      });
      return { ok: true, id };
    }),

  updatePaymentMethod: readyAdmin
    .input(
      z.object({
        id: z.string(),
        name: z.string().min(2).max(255).optional(),
        instructions: z.string().max(2000).nullable().optional(),
        config: z.record(z.string(), z.string()).nullable().optional(),
        platformFeePercent: z.number().min(0).max(100).optional(),
        minAmount: z.number().min(0).optional(),
        maxAmount: z.number().min(0).nullable().optional(),
        sortOrder: z.number().int().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [before] = await db
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.id, input.id))
        .limit(1);
      if (!before) throw new TRPCError({ code: "NOT_FOUND", message: "طريقة الدفع غير موجودة" });
      const patch: Record<string, unknown> = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.instructions !== undefined) patch.instructions = input.instructions;
      if (input.config !== undefined) patch.config = input.config;
      if (input.platformFeePercent !== undefined)
        patch.platformFeePercent = input.platformFeePercent.toFixed(2);
      if (input.minAmount !== undefined) patch.minAmount = input.minAmount.toFixed(2);
      if (input.maxAmount !== undefined)
        patch.maxAmount = input.maxAmount != null ? input.maxAmount.toFixed(2) : null;
      if (input.sortOrder !== undefined) patch.sortOrder = input.sortOrder;
      await db.update(paymentMethods).set(patch).where(eq(paymentMethods.id, input.id));
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: "payment_method_updated",
        targetTable: "payment_methods",
        targetId: input.id,
        oldData: { name: before.name },
        newData: patch as Record<string, unknown>,
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  togglePaymentMethod: readyAdmin
    .input(z.object({ id: z.string(), isActive: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      await db
        .update(paymentMethods)
        .set({ isActive: input.isActive })
        .where(eq(paymentMethods.id, input.id));
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: input.isActive ? "payment_method_enabled" : "payment_method_disabled",
        targetTable: "payment_methods",
        targetId: input.id,
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  deletePaymentMethod: readyAdmin
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [method] = await db
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.id, input.id))
        .limit(1);
      if (!method) throw new TRPCError({ code: "NOT_FOUND", message: "طريقة الدفع غير موجودة" });
      const [{ c }] = await db
        .select({ c: sql<number>`count(*)` })
        .from(transactions)
        .where(eq(transactions.paymentMethodId, input.id));
      if (Number(c) > 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "لا يمكن حذف طريقة دفع لها معاملات مسجلة — عطّلها بدلاً من ذلك",
        });
      }
      await db.delete(paymentMethods).where(eq(paymentMethods.id, input.id));
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: "payment_method_deleted",
        targetTable: "payment_methods",
        targetId: input.id,
        oldData: { name: method.name },
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  // ─── المعاملات المالية ────────────────────────────────────────────────────
  listTransactions: readyAdmin
    .input(
      z.object({
        status: z
          .enum(["all", "pending", "completed", "failed", "cancelled", "pending_verification"])
          .default("all"),
        type: z
          .enum(["all", "deposit", "withdrawal", "booking_payment", "refund", "free_bonus", "session_charge"])
          .default("all"),
        limit: z.number().min(1).max(300).default(150),
      }),
    )
    .query(async ({ input }) => {
      const db = getDb();
      const conds = [];
      if (input.status !== "all") conds.push(eq(transactions.status, input.status));
      if (input.type !== "all") conds.push(eq(transactions.type, input.type));
      return db
        .select({
          tx: transactions,
          fullName: users.fullName,
          email: users.email,
          methodName: paymentMethods.name,
        })
        .from(transactions)
        .innerJoin(users, eq(users.id, transactions.userId))
        .leftJoin(paymentMethods, eq(paymentMethods.id, transactions.paymentMethodId))
        .where(conds.length ? and(...conds) : undefined)
        .orderBy(desc(transactions.createdAt))
        .limit(input.limit);
    }),

  verifyReceipt: readyAdmin
    .input(
      z.object({
        transactionId: z.string(),
        decision: z.enum(["completed", "failed"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [tx] = await db
        .select()
        .from(transactions)
        .where(eq(transactions.id, input.transactionId))
        .limit(1);
      if (!tx) throw new TRPCError({ code: "NOT_FOUND", message: "المعاملة غير موجودة" });
      if (tx.status !== "pending_verification")
        throw new TRPCError({ code: "BAD_REQUEST", message: "هذه المعاملة ليست بانتظار التحقق" });

      await db
        .update(transactions)
        .set({ status: input.decision })
        .where(eq(transactions.id, tx.id));

      if (input.decision === "completed" && tx.type === "deposit") {
        const [wallet] = await db
          .select()
          .from(walletCredits)
          .where(eq(walletCredits.userId, tx.userId))
          .limit(1);
        if (wallet) {
          await db
            .update(walletCredits)
            .set({
              paidBalance: (Number(wallet.paidBalance) + Number(tx.amount)).toFixed(2),
            })
            .where(eq(walletCredits.id, wallet.id));
        }
        await notify(
          tx.userId,
          "✅ تم قبول إيصالك",
          `تم إيداع ${tx.amount} توكن في رصيدك المدفوع بعد التحقق من الإيصال.`,
          "success",
        );
      } else if (input.decision === "failed") {
        await notify(
          tx.userId,
          "تعذّر قبول الإيصال",
          "لم نتمكن من التحقق من إيصال الدفع. تواصل مع الدعم أو أعد المحاولة.",
          "error",
        );
      }

      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: `receipt_${input.decision}`,
        targetTable: "transactions",
        targetId: tx.id,
        oldData: { status: tx.status },
        newData: { status: input.decision },
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  processWithdrawal: readyAdmin
    .input(
      z.object({
        transactionId: z.string(),
        decision: z.enum(["completed", "failed"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [tx] = await db
        .select()
        .from(transactions)
        .where(eq(transactions.id, input.transactionId))
        .limit(1);
      if (!tx) throw new TRPCError({ code: "NOT_FOUND", message: "المعاملة غير موجودة" });
      if (tx.type !== "withdrawal" || tx.status !== "pending")
        throw new TRPCError({ code: "BAD_REQUEST", message: "ليست عملية سحب قيد الانتظار" });

      await db
        .update(transactions)
        .set({ status: input.decision })
        .where(eq(transactions.id, tx.id));

      if (input.decision === "failed") {
        // إعادة المبلغ للمحفظة عند رفض السحب
        const [wallet] = await db
          .select()
          .from(walletCredits)
          .where(eq(walletCredits.userId, tx.userId))
          .limit(1);
        if (wallet) {
          await db
            .update(walletCredits)
            .set({ paidBalance: (Number(wallet.paidBalance) + Number(tx.amount)).toFixed(2) })
            .where(eq(walletCredits.id, wallet.id));
        }
      }
      await notify(
        tx.userId,
        input.decision === "completed" ? "✅ تم تنفيذ السحب" : "تم رفض طلب السحب",
        input.decision === "completed"
          ? `تم تحويل مبلغ ${tx.amount}$ حسب الطريقة المختارة.`
          : "تم رفض طلب السحب وإعادة المبلغ إلى محفظتك.",
        input.decision === "completed" ? "success" : "warning",
      );
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: `withdrawal_${input.decision}`,
        targetTable: "transactions",
        targetId: tx.id,
        oldData: { status: "pending" },
        newData: { status: input.decision },
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  // ─── إدارة المحتوى (السور) ────────────────────────────────────────────────
  listSurahs: readyAdmin.query(async () => {
    return getDb().select().from(surahs).orderBy(surahs.number);
  }),

  toggleSurah: readyAdmin
    .input(z.object({ number: z.number().int(), isActive: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      await db
        .update(surahs)
        .set({ isActive: input.isActive })
        .where(eq(surahs.number, input.number));
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: input.isActive ? "surah_enabled" : "surah_disabled",
        targetTable: "surahs",
        targetId: String(input.number),
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  // ─── سجل التدقيق ──────────────────────────────────────────────────────────
  listAuditLogs: readyAdmin
    .input(z.object({ limit: z.number().min(1).max(300).default(150) }))
    .query(async ({ input }) => {
      return getDb()
        .select()
        .from(auditLogs)
        .orderBy(desc(auditLogs.createdAt))
        .limit(input.limit);
    }),

  // ─── إشعار جماعي ──────────────────────────────────────────────────────────
  broadcastNotification: readyAdmin
    .input(
      z.object({
        title: z.string().min(2).max(255),
        body: z.string().min(2).max(2000),
        type: z.enum(["info", "success", "warning", "error"]).default("info"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const allUsers = await db.select({ id: users.id }).from(users).where(eq(users.isActive, true));
      if (allUsers.length) {
        await db.insert(notifications).values(
          allUsers.map((u) => ({
            id: newId(),
            userId: u.id,
            title: input.title,
            body: input.body,
            type: input.type,
          })),
        );
      }
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: "broadcast_notification",
        newData: { title: input.title, count: allUsers.length },
        ip: clientIp(ctx.req),
      });
      return { ok: true, count: allUsers.length };
    }),

  // ─── إدارة المشرفين (للمشرف الأعلى) ───────────────────────────────────────
  listAdmins: readyAdmin.query(async ({ ctx }) => {
    if (ctx.admin.role !== "super_admin")
      throw new TRPCError({ code: "FORBIDDEN", message: "للمشرف الأعلى فقط" });
    const rows = await getDb()
      .select({
        id: adminUsers.id,
        username: adminUsers.username,
        role: adminUsers.role,
        isActive: adminUsers.isActive,
        mustChangePassword: adminUsers.mustChangePassword,
        createdAt: adminUsers.createdAt,
      })
      .from(adminUsers);
    return rows;
  }),

  createAdmin: readyAdmin
    .input(
      z.object({
        username: z.string().min(3).max(100),
        password: z.string().min(8),
        role: z.enum(["super_admin", "moderator", "support"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (ctx.admin.role !== "super_admin")
        throw new TRPCError({ code: "FORBIDDEN", message: "للمشرف الأعلى فقط" });
      const db = getDb();
      const [exists] = await db
        .select({ id: adminUsers.id })
        .from(adminUsers)
        .where(eq(adminUsers.username, input.username))
        .limit(1);
      if (exists) throw new TRPCError({ code: "CONFLICT", message: "اسم المستخدم موجود" });
      const id = newId();
      await db.insert(adminUsers).values({
        id,
        username: input.username,
        passwordHash: await hashPassword(input.password),
        role: input.role,
        mustChangePassword: true,
      });
      await audit({
        actorId: ctx.admin.id,
        actorType: "admin",
        action: "admin_created",
        targetTable: "admin_users",
        targetId: id,
        newData: { username: input.username, role: input.role },
        ip: clientIp(ctx.req),
      });
      return { ok: true, id };
    }),
});
