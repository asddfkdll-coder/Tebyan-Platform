import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, gte, lte } from "drizzle-orm";
import { createRouter, userProcedure } from "../procedures";
import { getDb } from "../queries/connection";
import {
  aiSessions,
  ayahs,
  surahs,
  transactions,
  walletCredits,
} from "@db/schema";
import { clientIp, newId } from "../lib/auth-utils";
import { compareRecitation } from "../lib/arabic";
import { analyzeWithGPT } from "../lib/ai";
import { audit } from "../lib/logs";
import { sessionTokenCost } from "@contracts/types";

const rangeSchema = z.object({
  surahNumber: z.number().int().min(1).max(114),
  ayahStart: z.number().int().min(1),
  ayahEnd: z.number().int().min(1),
});

async function referenceText(
  surahNumber: number,
  from: number,
  to: number,
): Promise<{ text: string; surahName: string }> {
  const db = getDb();
  const [surah] = await db
    .select()
    .from(surahs)
    .where(eq(surahs.number, surahNumber))
    .limit(1);
  if (!surah || !surah.isActive)
    throw new TRPCError({ code: "NOT_FOUND", message: "السورة غير متاحة" });
  const rows = await db
    .select()
    .from(ayahs)
    .where(
      and(
        eq(ayahs.surahNumber, surahNumber),
        gte(ayahs.ayahNumber, from),
        lte(ayahs.ayahNumber, to),
      ),
    )
    .orderBy(asc(ayahs.ayahNumber));
  if (!rows.length)
    throw new TRPCError({ code: "NOT_FOUND", message: "نطاق الآيات غير متاح حالياً" });
  return {
    text: rows.map((r) => r.textUthmani).join(" "),
    surahName: surah.nameAr,
  };
}

export const recitationRouter = createRouter({
  /** فحص مسبق: التكلفة والرصيد قبل السماح بالتسجيل */
  precheck: userProcedure.input(rangeSchema).query(async ({ ctx, input }) => {
    if (input.ayahEnd < input.ayahStart)
      throw new TRPCError({ code: "BAD_REQUEST", message: "نطاق الآيات غير صالح" });
    const count = input.ayahEnd - input.ayahStart + 1;
    const cost = sessionTokenCost(count);
    const db = getDb();
    const [wallet] = await db
      .select()
      .from(walletCredits)
      .where(eq(walletCredits.userId, ctx.user.id))
      .limit(1);
    const free = Number(wallet?.freeBalance ?? 0);
    const paid = Number(wallet?.paidBalance ?? 0);
    return {
      ayahCount: count,
      cost,
      freeBalance: free,
      paidBalance: paid,
      canAfford: free + paid >= cost,
      billedFrom: free >= cost ? ("free" as const) : free > 0 && free + paid >= cost ? ("mixed" as const) : ("paid" as const),
    };
  }),

  /** إرسال نتيجة التفريغ للمقارنة والتحليل والخصم */
  submit: userProcedure
    .input(
      rangeSchema.extend({
        transcribedText: z.string().min(1, "لم يتم التقاط أي نص من التسجيل").max(20000),
        simulated: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.ayahEnd < input.ayahStart)
        throw new TRPCError({ code: "BAD_REQUEST", message: "نطاق الآيات غير صالح" });
      const db = getDb();
      const { text: reference, surahName } = await referenceText(
        input.surahNumber,
        input.ayahStart,
        input.ayahEnd,
      );

      const count = input.ayahEnd - input.ayahStart + 1;
      const cost = sessionTokenCost(count);

      // الخصم: الرصيد المجاني أولاً ثم المدفوع
      const [wallet] = await db
        .select()
        .from(walletCredits)
        .where(eq(walletCredits.userId, ctx.user.id))
        .limit(1);
      if (!wallet) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "المحفظة غير موجودة" });
      let free = Number(wallet.freeBalance);
      let paid = Number(wallet.paidBalance);
      if (free + paid < cost) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `رصيدك غير كافٍ (${(free + paid).toFixed(0)} توكن). تحتاج ${cost} توكن — يرجى إعادة الشحن`,
        });
      }

      const comparison = compareRecitation(reference, input.transcribedText);
      const analysis = await analyzeWithGPT({
        surahName,
        reference,
        comparison,
      });

      let billedFrom: "free" | "paid" | "mixed";
      if (free >= cost) {
        free -= cost;
        billedFrom = "free";
      } else if (free > 0) {
        const rest = cost - free;
        free = 0;
        paid -= rest;
        billedFrom = "mixed";
      } else {
        paid -= cost;
        billedFrom = "paid";
      }

      const sessionId = newId();
      await db.insert(aiSessions).values({
        id: sessionId,
        userId: ctx.user.id,
        surahNumber: input.surahNumber,
        ayahStart: input.ayahStart,
        ayahEnd: input.ayahEnd,
        transcribedText: input.transcribedText,
        originalText: reference,
        comparisonResult: comparison as unknown as Record<string, unknown>,
        aiAnalysis: analysis,
        score: comparison.score.toFixed(2),
        tokensUsed: cost,
        billedFrom,
        simulated: input.simulated,
      });
      await db
        .update(walletCredits)
        .set({
          freeBalance: free.toFixed(2),
          paidBalance: paid.toFixed(2),
          totalSpent: (Number(wallet.totalSpent) + cost).toFixed(2),
        })
        .where(eq(walletCredits.id, wallet.id));
      await db.insert(transactions).values({
        id: newId(),
        userId: ctx.user.id,
        type: "session_charge",
        amount: cost.toFixed(2),
        status: "completed",
        metadata: {
          surahNumber: input.surahNumber,
          ayahStart: input.ayahStart,
          ayahEnd: input.ayahEnd,
          billedFrom,
          sessionId,
        },
      });
      await audit({
        actorId: ctx.user.id,
        actorType: "user",
        action: "ai_session_completed",
        targetTable: "ai_sessions",
        targetId: sessionId,
        newData: { score: comparison.score, cost, billedFrom },
        ip: clientIp(ctx.req),
      });

      return {
        sessionId,
        surahName,
        reference,
        comparison,
        analysis,
        cost,
        billedFrom,
        balances: { free, paid },
      };
    }),

  listMine: userProcedure
    .input(z.object({ limit: z.number().min(1).max(50).default(10) }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const rows = await db
        .select({
          session: aiSessions,
          surahName: surahs.nameAr,
        })
        .from(aiSessions)
        .leftJoin(surahs, eq(surahs.number, aiSessions.surahNumber))
        .where(eq(aiSessions.userId, ctx.user.id))
        .orderBy(desc(aiSessions.createdAt))
        .limit(input.limit);
      return rows;
    }),

  getOne: userProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      const [row] = await db
        .select()
        .from(aiSessions)
        .where(and(eq(aiSessions.id, input.id), eq(aiSessions.userId, ctx.user.id)))
        .limit(1);
      if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "الجلسة غير موجودة" });
      return row;
    }),
});
