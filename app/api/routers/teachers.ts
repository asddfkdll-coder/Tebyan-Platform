import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, or } from "drizzle-orm";
import { createRouter, userProcedure } from "../procedures";
import { getDb } from "../queries/connection";
import {
  bookings,
  teacherApplications,
  teacherProfiles,
  transactions,
  users,
  walletCredits,
} from "@db/schema";
import { clientIp, newId } from "../lib/auth-utils";
import { audit, notify } from "../lib/logs";

export const teachersRouter = createRouter({
  /** دليل المعلمين المعتمدين */
  directory: userProcedure.query(async () => {
    const db = getDb();
    return db
      .select({
        profile: teacherProfiles,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
      })
      .from(teacherProfiles)
      .innerJoin(users, eq(users.id, teacherProfiles.userId))
      .where(and(eq(teacherProfiles.isApproved, true), eq(users.isActive, true)))
      .orderBy(desc(teacherProfiles.rating));
  }),

  /** تقديم طلب انضمام كمعلم */
  submitApplication: userProcedure
    .input(
      z.object({
        bio: z.string().min(20, "نبذة لا تقل عن 20 حرفاً").max(2000),
        country: z.enum(["اليمن", "سوريا", "فلسطين"]),
        hourlyRate: z.number().min(1).max(200),
        specialties: z.array(z.string()).min(1, "اختر تخصصاً واحداً على الأقل"),
        certificates: z
          .array(z.object({ name: z.string().min(2), url: z.string().min(4) }))
          .min(1, "أرفق شهادة واحدة على الأقل"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [existing] = await db
        .select()
        .from(teacherApplications)
        .where(
          and(
            eq(teacherApplications.userId, ctx.user.id),
            eq(teacherApplications.status, "pending"),
          ),
        )
        .limit(1);
      if (existing)
        throw new TRPCError({ code: "CONFLICT", message: "لديك طلب قيد المراجعة بالفعل" });

      const id = newId();
      await db.insert(teacherApplications).values({
        id,
        userId: ctx.user.id,
        bio: input.bio,
        country: input.country,
        hourlyRate: input.hourlyRate.toFixed(2),
        certificates: input.certificates,
        status: "pending",
      });
      if (ctx.user.userType !== "teacher") {
        await db.update(users).set({ userType: "teacher" }).where(eq(users.id, ctx.user.id));
      }
      await audit({
        actorId: ctx.user.id,
        actorType: "user",
        action: "teacher_application_submitted",
        targetTable: "teacher_applications",
        targetId: id,
        ip: clientIp(ctx.req),
      });
      return { ok: true, id };
    }),

  myApplication: userProcedure.query(async ({ ctx }) => {
    const db = getDb();
    const [row] = await db
      .select()
      .from(teacherApplications)
      .where(eq(teacherApplications.userId, ctx.user.id))
      .orderBy(desc(teacherApplications.createdAt))
      .limit(1);
    return row ?? null;
  }),

  /** حجز حصة مع معلم — يُخصم من الرصيد المدفوع فقط */
  createBooking: userProcedure
    .input(
      z.object({
        teacherProfileId: z.string(),
        scheduledAt: z.string().datetime(),
        durationMinutes: z.number().int().min(30).max(120).default(60),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [teacher] = await db
        .select({ profile: teacherProfiles, fullName: users.fullName })
        .from(teacherProfiles)
        .innerJoin(users, eq(users.id, teacherProfiles.userId))
        .where(
          and(
            eq(teacherProfiles.id, input.teacherProfileId),
            eq(teacherProfiles.isApproved, true),
          ),
        )
        .limit(1);
      if (!teacher) throw new TRPCError({ code: "NOT_FOUND", message: "المعلم غير متاح" });
      if (teacher.profile.userId === ctx.user.id)
        throw new TRPCError({ code: "BAD_REQUEST", message: "لا يمكنك حجز حصة مع نفسك" });

      const when = new Date(input.scheduledAt);
      if (when.getTime() < Date.now() + 30 * 60 * 1000)
        throw new TRPCError({ code: "BAD_REQUEST", message: "اختر موعداً بعد 30 دقيقة على الأقل" });

      const amount =
        (Number(teacher.profile.hourlyRate) * input.durationMinutes) / 60;

      const [wallet] = await db
        .select()
        .from(walletCredits)
        .where(eq(walletCredits.userId, ctx.user.id))
        .limit(1);
      const paid = Number(wallet?.paidBalance ?? 0);
      if (paid < amount) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `الرصيد المدفوع غير كافٍ (تحتاج ${amount.toFixed(2)}$). الحصص مع المعلمين تُدفع من الرصيد المدفوع فقط — اشحن محفظتك أولاً`,
        });
      }

      const bookingId = newId();
      await db
        .update(walletCredits)
        .set({ paidBalance: (paid - amount).toFixed(2) })
        .where(eq(walletCredits.id, wallet!.id));
      await db.insert(bookings).values({
        id: bookingId,
        studentId: ctx.user.id,
        teacherId: teacher.profile.userId,
        scheduledAt: when,
        durationMinutes: input.durationMinutes,
        status: "pending",
        amount: amount.toFixed(2),
        meetingLink: `https://meet.jit.si/tibyan-${bookingId}`,
      });
      await db.insert(transactions).values({
        id: newId(),
        userId: ctx.user.id,
        type: "booking_payment",
        amount: amount.toFixed(2),
        status: "completed",
        metadata: { bookingId, teacherName: teacher.fullName },
      });
      await notify(
        teacher.profile.userId,
        "📅 حجز جديد",
        `لديك طلب حجز حصة جديد بقيمة ${amount.toFixed(2)}$ — راجع لوحة التحكم.`,
        "info",
      );
      await audit({
        actorId: ctx.user.id,
        actorType: "user",
        action: "booking_created",
        targetTable: "bookings",
        targetId: bookingId,
        newData: { amount, teacherId: teacher.profile.userId },
        ip: clientIp(ctx.req),
      });
      return { ok: true, bookingId, amount };
    }),

  myBookings: userProcedure.query(async ({ ctx }) => {
    const db = getDb();
    const rows = await db
      .select({
        booking: bookings,
        studentName: users.fullName,
      })
      .from(bookings)
      .innerJoin(users, eq(users.id, bookings.studentId))
      .where(or(eq(bookings.studentId, ctx.user.id), eq(bookings.teacherId, ctx.user.id)))
      .orderBy(desc(bookings.scheduledAt));
    // أسماء المعلمين
    const teacherIds = [...new Set(rows.map((r) => r.booking.teacherId))];
    const teacherNames = new Map<string, string | null>();
    for (const tid of teacherIds) {
      const [t] = await db
        .select({ fullName: users.fullName })
        .from(users)
        .where(eq(users.id, tid))
        .limit(1);
      teacherNames.set(tid, t?.fullName ?? null);
    }
    return rows.map((r) => ({
      ...r,
      teacherName: teacherNames.get(r.booking.teacherId) ?? null,
      role: r.booking.studentId === ctx.user.id ? ("student" as const) : ("teacher" as const),
    }));
  }),

  /** قبول/رفض الحجز (للمعلم) — الرفض يعيد المبلغ للطالب */
  respondBooking: userProcedure
    .input(
      z.object({
        bookingId: z.string(),
        decision: z.enum(["confirmed", "cancelled"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [booking] = await db
        .select()
        .from(bookings)
        .where(eq(bookings.id, input.bookingId))
        .limit(1);
      if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "الحجز غير موجود" });
      if (booking.teacherId !== ctx.user.id)
        throw new TRPCError({ code: "FORBIDDEN", message: "هذا الحجز ليس لك" });
      if (booking.status !== "pending")
        throw new TRPCError({ code: "BAD_REQUEST", message: "تم التعامل مع هذا الحجز مسبقاً" });

      await db
        .update(bookings)
        .set({ status: input.decision })
        .where(eq(bookings.id, booking.id));

      if (input.decision === "cancelled") {
        const [w] = await db
          .select()
          .from(walletCredits)
          .where(eq(walletCredits.userId, booking.studentId))
          .limit(1);
        if (w) {
          await db
            .update(walletCredits)
            .set({ paidBalance: (Number(w.paidBalance) + Number(booking.amount)).toFixed(2) })
            .where(eq(walletCredits.id, w.id));
        }
        await db.insert(transactions).values({
          id: newId(),
          userId: booking.studentId,
          type: "refund",
          amount: booking.amount,
          status: "completed",
          metadata: { bookingId: booking.id, reason: "teacher_cancelled" },
        });
      }
      await notify(
        booking.studentId,
        input.decision === "confirmed" ? "✅ تم تأكيد حجزك" : "تم إلغاء الحجز",
        input.decision === "confirmed"
          ? "وافق المعلم على موعد الحصة. ستجد رابط الاجتماع في لوحة التحكم."
          : "اعتذر المعلم عن هذا الموعد وأُعيد المبلغ إلى محفظتك.",
        input.decision === "confirmed" ? "success" : "warning",
      );
      await audit({
        actorId: ctx.user.id,
        actorType: "user",
        action: `booking_${input.decision}`,
        targetTable: "bookings",
        targetId: booking.id,
        ip: clientIp(ctx.req),
      });
      return { ok: true };
    }),

  /** إنهاء الحصة — يحوّل المبلغ لمحفظة المعلم */
  completeBooking: userProcedure
    .input(z.object({ bookingId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [booking] = await db
        .select()
        .from(bookings)
        .where(eq(bookings.id, input.bookingId))
        .limit(1);
      if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "الحجز غير موجود" });
      if (booking.teacherId !== ctx.user.id)
        throw new TRPCError({ code: "FORBIDDEN", message: "فقط المعلم يمكنه إنهاء الحصة" });
      if (booking.status !== "confirmed")
        throw new TRPCError({ code: "BAD_REQUEST", message: "الحجز غير مؤكد" });

      await db.update(bookings).set({ status: "completed" }).where(eq(bookings.id, booking.id));
      const [w] = await db
        .select()
        .from(walletCredits)
        .where(eq(walletCredits.userId, booking.teacherId))
        .limit(1);
      if (w) {
        await db
          .update(walletCredits)
          .set({ paidBalance: (Number(w.paidBalance) + Number(booking.amount)).toFixed(2) })
          .where(eq(walletCredits.id, w.id));
      }
      const [tp] = await db
        .select()
        .from(teacherProfiles)
        .where(eq(teacherProfiles.userId, booking.teacherId))
        .limit(1);
      if (tp) {
        await db
          .update(teacherProfiles)
          .set({ totalSessions: tp.totalSessions + 1 })
          .where(eq(teacherProfiles.id, tp.id));
      }
      await notify(
        booking.studentId,
        "انتهت الحصة",
        "شكراً لحضورك. قيّم معلمك لمساعدة الطلاب الآخرين.",
        "info",
      );
      return { ok: true };
    }),

  /** تقييم المعلم بعد الحصة */
  rateBooking: userProcedure
    .input(
      z.object({
        bookingId: z.string(),
        rating: z.number().int().min(1).max(5),
        review: z.string().max(1000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [booking] = await db
        .select()
        .from(bookings)
        .where(eq(bookings.id, input.bookingId))
        .limit(1);
      if (!booking) throw new TRPCError({ code: "NOT_FOUND", message: "الحجز غير موجود" });
      if (booking.studentId !== ctx.user.id)
        throw new TRPCError({ code: "FORBIDDEN", message: "فقط الطالب يمكنه التقييم" });
      if (booking.status !== "completed")
        throw new TRPCError({ code: "BAD_REQUEST", message: "يمكن التقييم بعد انتهاء الحصة" });
      if (booking.rating)
        throw new TRPCError({ code: "BAD_REQUEST", message: "تم تقييم هذه الحصة مسبقاً" });

      await db
        .update(bookings)
        .set({ rating: input.rating, review: input.review ?? null })
        .where(eq(bookings.id, booking.id));

      const rated = await db
        .select({ rating: bookings.rating })
        .from(bookings)
        .where(eq(bookings.teacherId, booking.teacherId));
      const nums = rated.map((r) => r.rating).filter((x): x is number => x != null);
      const avg = nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
      await db
        .update(teacherProfiles)
        .set({ rating: avg.toFixed(2) })
        .where(eq(teacherProfiles.userId, booking.teacherId));
      return { ok: true };
    }),
});
