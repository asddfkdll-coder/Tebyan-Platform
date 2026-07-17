import { TRPCError } from "@trpc/server";
import { eq, and, gt, isNull } from "drizzle-orm";
import { createRouter, publicQuery } from "./middleware";
import type { TrpcContext } from "./context";
import { getDb } from "./queries/connection";
import { adminSessions, adminUsers, sessions, users } from "@db/schema";
import {
  ADMIN_COOKIE,
  USER_COOKIE,
  readCookie,
  verifyToken,
} from "./lib/auth-utils";

type UserRow = typeof users.$inferSelect;
type AdminRow = typeof adminUsers.$inferSelect;

export async function resolveUser(ctx: TrpcContext): Promise<UserRow | null> {
  const token = readCookie(ctx.req, USER_COOKIE);
  if (!token) return null;
  const payload = await verifyToken(token, "user");
  if (!payload) return null;
  const db = getDb();
  const [session] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.id, payload.sid),
        eq(sessions.userId, payload.sub),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!session) return null;
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, payload.sub))
    .limit(1);
  if (!user || !user.isActive) return null;
  return user;
}

export async function resolveAdmin(
  ctx: TrpcContext,
): Promise<AdminRow | null> {
  const token = readCookie(ctx.req, ADMIN_COOKIE);
  if (!token) return null;
  const payload = await verifyToken(token, "admin");
  if (!payload) return null;
  const db = getDb();
  const [session] = await db
    .select()
    .from(adminSessions)
    .where(
      and(
        eq(adminSessions.id, payload.sid),
        eq(adminSessions.adminId, payload.sub),
        isNull(adminSessions.revokedAt),
        gt(adminSessions.expiresAt, new Date()),
      ),
    )
    .limit(1);
  if (!session) return null;
  const [admin] = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.id, payload.sub))
    .limit(1);
  if (!admin || !admin.isActive) return null;
  return admin;
}

/** إجراء يتطلب مستخدماً مسجّلاً */
export const userProcedure = publicQuery.use(async ({ ctx, next }) => {
  const user = await resolveUser(ctx);
  if (!user) throw new TRPCError({ code: "UNAUTHORIZED", message: "يجب تسجيل الدخول" });
  return next({ ctx: { ...ctx, user } });
});

/** إجراء يتطلب مشرفاً */
export const adminProcedure = publicQuery.use(async ({ ctx, next }) => {
  const admin = await resolveAdmin(ctx);
  if (!admin)
    throw new TRPCError({ code: "UNAUTHORIZED", message: "صلاحيات المشرف مطلوبة" });
  return next({ ctx: { ...ctx, admin } });
});

/** مشرف أعلى فقط */
export const superAdminProcedure = adminProcedure.use(async ({ ctx, next }) => {
  if (ctx.admin.role !== "super_admin")
    throw new TRPCError({ code: "FORBIDDEN", message: "هذه العملية للمشرف الأعلى فقط" });
  return next({ ctx });
});

export { createRouter, publicQuery };
