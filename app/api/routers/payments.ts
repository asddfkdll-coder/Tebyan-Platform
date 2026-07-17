import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { asc, desc, eq } from "drizzle-orm";
import Stripe from "stripe";
import { createRouter, publicQuery, userProcedure } from "../procedures";
import { getDb } from "../queries/connection";
import {
  paymentMethods,
  transactions,
  walletCredits,
} from "@db/schema";
import { clientIp, newId } from "../lib/auth-utils";
import { audit, notify } from "../lib/logs";

function stripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key);
}

export const paymentsRouter = createRouter({
  stripeConfigured: publicQuery.query(() => ({
    configured: Boolean(process.env.STRIPE_SECRET_KEY),
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? null,
  })),

  /** طرق الدفع المفعّلة للمستخدم */
  activeMethods: userProcedure.query(async () => {
    return getDb()
      .select()
      .from(paymentMethods)
      .where(eq(paymentMethods.isActive, true))
      .orderBy(asc(paymentMethods.sortOrder));
  }),

  /** إنشاء جلسة Stripe Checkout حقيقية */
  createStripeCheckout: userProcedure
    .input(z.object({ amountUsd: z.number().min(5).max(1000) }))
    .mutation(async ({ ctx, input }) => {
      const stripe = stripeClient();
      if (!stripe) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "STRIPE_NOT_CONFIGURED",
        });
      }
      const origin = new URL(ctx.req.url).origin;
      const tokens = input.amountUsd * 100; // كل دولار = 100 توكن

      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        payment_method_types: ["card"],
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "usd",
              unit_amount: Math.round(input.amountUsd * 100),
              product_data: {
                name: "Tibyan AI — شحن محفظة",
                description: `${tokens} توكن (رصيد مدفوع)`,
              },
            },
          },
        ],
        metadata: { userId: ctx.user.id, tokens: String(tokens) },
        success_url: `${origin}/wallet?stripe_session={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/wallet?stripe_cancelled=1`,
      });

      await audit({
        actorId: ctx.user.id,
        actorType: "user",
        action: "stripe_checkout_created",
        newData: { sessionId: session.id, amountUsd: input.amountUsd },
        ip: clientIp(ctx.req),
      });
      return { url: session.url };
    }),

  /** تأكيد الدفع بعد عودة المستخدم من Stripe (idempotent) */
  confirmStripeDeposit: userProcedure
    .input(z.object({ sessionId: z.string().min(5) }))
    .mutation(async ({ ctx, input }) => {
      const stripe = stripeClient();
      if (!stripe)
        throw new TRPCError({ code: "PRECONDITION_FAILED", message: "STRIPE_NOT_CONFIGURED" });
      const db = getDb();

      const session = await stripe.checkout.sessions.retrieve(input.sessionId);
      if (session.payment_status !== "paid")
        throw new TRPCError({ code: "BAD_REQUEST", message: "لم يكتمل الدفع بعد" });
      if (session.metadata?.userId !== ctx.user.id)
        throw new TRPCError({ code: "FORBIDDEN", message: "هذه الجلسة لا تخصك" });

      const intentId =
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id ?? session.id;

      // منع الازدواجية
      const [existing] = await db
        .select()
        .from(transactions)
        .where(eq(transactions.stripePaymentIntentId, intentId))
        .limit(1);
      if (existing) return { ok: true, alreadyCredited: true, amount: Number(existing.amount) };

      const tokens = Number(session.metadata?.tokens ?? "0");
      if (!tokens) throw new TRPCError({ code: "BAD_REQUEST", message: "بيانات الجلسة ناقصة" });

      const [stripeMethod] = await db
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.type, "stripe"))
        .limit(1);

      const [wallet] = await db
        .select()
        .from(walletCredits)
        .where(eq(walletCredits.userId, ctx.user.id))
        .limit(1);
      if (!wallet) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "المحفظة غير موجودة" });

      await db
        .update(walletCredits)
        .set({ paidBalance: (Number(wallet.paidBalance) + tokens).toFixed(2) })
        .where(eq(walletCredits.id, wallet.id));
      await db.insert(transactions).values({
        id: newId(),
        userId: ctx.user.id,
        type: "deposit",
        amount: tokens.toFixed(2),
        status: "completed",
        paymentMethodId: stripeMethod?.id ?? null,
        stripePaymentIntentId: intentId,
        metadata: { stripeSessionId: session.id },
      });
      await notify(
        ctx.user.id,
        "✅ تم شحن محفظتك",
        `أُضيف ${tokens} توكن إلى رصيدك المدفوع عبر Stripe.`,
        "success",
      );
      await audit({
        actorId: ctx.user.id,
        actorType: "user",
        action: "stripe_deposit_completed",
        newData: { tokens, intentId },
        ip: clientIp(ctx.req),
      });
      return { ok: true, alreadyCredited: false, amount: tokens };
    }),

  /** إيداع عبر طريقة محلية مع رفع إيصال (Krem / Jawali / تحويل بنكي...) */
  submitReceipt: userProcedure
    .input(
      z.object({
        paymentMethodId: z.string(),
        amount: z.number().min(1).max(5000),
        receiptDataUrl: z
          .string()
          .regex(/^data:image\/(png|jpeg|jpg|webp);base64,/, "صيغة الإيصال غير مدعومة")
          .max(2_000_000, "حجم الإيصال كبير — اضغط الصورة"),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const [method] = await db
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.id, input.paymentMethodId))
        .limit(1);
      if (!method || !method.isActive)
        throw new TRPCError({ code: "NOT_FOUND", message: "طريقة الدفع غير متاحة" });
      if (input.amount < Number(method.minAmount))
        throw new TRPCError({ code: "BAD_REQUEST", message: `الحد الأدنى ${method.minAmount}$` });
      if (method.maxAmount && input.amount > Number(method.maxAmount))
        throw new TRPCError({ code: "BAD_REQUEST", message: `الحد الأقصى ${method.maxAmount}$` });

      const id = newId();
      await db.insert(transactions).values({
        id,
        userId: ctx.user.id,
        type: "deposit",
        amount: input.amount.toFixed(2),
        status: "pending_verification",
        paymentMethodId: method.id,
        receiptUrl: input.receiptDataUrl,
      });
      await notify(
        ctx.user.id,
        "📤 استلمنا إيصالك",
        "معاملتك قيد التحقق الآن، وسيُضاف الرصيد بعد مراجعة الإدارة.",
        "info",
      );
      await audit({
        actorId: ctx.user.id,
        actorType: "user",
        action: "receipt_submitted",
        targetTable: "transactions",
        targetId: id,
        newData: { amount: input.amount, method: method.name },
        ip: clientIp(ctx.req),
      });
      return { ok: true, transactionId: id };
    }),

  /** طلب سحب (للمعلمين) — خصم فوري واعتماد إداري */
  requestWithdrawal: userProcedure
    .input(
      z.object({
        paymentMethodId: z.string(),
        amount: z.number().min(5).max(10000),
        accountDetails: z.string().min(4).max(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.userType !== "teacher")
        throw new TRPCError({ code: "FORBIDDEN", message: "السحب متاح للمعلمين فقط" });
      const db = getDb();
      const [method] = await db
        .select()
        .from(paymentMethods)
        .where(eq(paymentMethods.id, input.paymentMethodId))
        .limit(1);
      if (!method || !method.isActive)
        throw new TRPCError({ code: "NOT_FOUND", message: "طريقة السحب غير متاحة" });

      const [wallet] = await db
        .select()
        .from(walletCredits)
        .where(eq(walletCredits.userId, ctx.user.id))
        .limit(1);
      const paid = Number(wallet?.paidBalance ?? 0);
      if (paid < input.amount)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `رصيدك المدفوع (${paid.toFixed(2)}$) لا يغطي المبلغ المطلوب`,
        });

      const id = newId();
      await db
        .update(walletCredits)
        .set({ paidBalance: (paid - input.amount).toFixed(2) })
        .where(eq(walletCredits.id, wallet!.id));
      await db.insert(transactions).values({
        id,
        userId: ctx.user.id,
        type: "withdrawal",
        amount: input.amount.toFixed(2),
        status: "pending",
        paymentMethodId: method.id,
        metadata: { accountDetails: input.accountDetails },
      });
      await audit({
        actorId: ctx.user.id,
        actorType: "user",
        action: "withdrawal_requested",
        targetTable: "transactions",
        targetId: id,
        newData: { amount: input.amount, method: method.name },
        ip: clientIp(ctx.req),
      });
      return { ok: true, transactionId: id };
    }),

  myTransactions: userProcedure
    .input(z.object({ limit: z.number().min(1).max(100).default(30) }))
    .query(async ({ ctx, input }) => {
      const db = getDb();
      return db
        .select({ tx: transactions, methodName: paymentMethods.name })
        .from(transactions)
        .leftJoin(paymentMethods, eq(paymentMethods.id, transactions.paymentMethodId))
        .where(eq(transactions.userId, ctx.user.id))
        .orderBy(desc(transactions.createdAt))
        .limit(input.limit);
    }),
});
