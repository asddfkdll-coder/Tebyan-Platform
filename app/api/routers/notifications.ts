import { z } from "zod";
import { and, desc, eq, sql } from "drizzle-orm";
import { createRouter, userProcedure } from "../procedures";
import { getDb } from "../queries/connection";
import { notifications } from "@db/schema";

export const notificationsRouter = createRouter({
  list: userProcedure
    .input(z.object({ limit: z.number().min(1).max(50).default(20) }))
    .query(async ({ ctx, input }) => {
      return getDb()
        .select()
        .from(notifications)
        .where(eq(notifications.userId, ctx.user.id))
        .orderBy(desc(notifications.createdAt))
        .limit(input.limit);
    }),

  unreadCount: userProcedure.query(async ({ ctx }) => {
    const [row] = await getDb()
      .select({ c: sql<number>`count(*)` })
      .from(notifications)
      .where(and(eq(notifications.userId, ctx.user.id), eq(notifications.isRead, false)));
    return { count: Number(row?.c ?? 0) };
  }),

  markRead: userProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await getDb()
        .update(notifications)
        .set({ isRead: true })
        .where(and(eq(notifications.id, input.id), eq(notifications.userId, ctx.user.id)));
      return { ok: true };
    }),

  markAllRead: userProcedure.mutation(async ({ ctx }) => {
    await getDb()
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, ctx.user.id));
    return { ok: true };
  }),
});
