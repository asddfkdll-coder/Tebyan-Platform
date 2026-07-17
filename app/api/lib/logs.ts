import { getDb } from "../queries/connection";
import { auditLogs, authLogs, notifications } from "@db/schema";
import { newId } from "./auth-utils";

export async function logAuthAttempt(input: {
  email?: string;
  ip?: string;
  userAgent?: string;
  success: boolean;
  provider: string;
}): Promise<void> {
  try {
    await getDb().insert(authLogs).values({
      id: newId(),
      email: input.email ?? null,
      ipAddress: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      success: input.success,
      authProvider: input.provider,
    });
  } catch (e) {
    console.error("auth log failed", e);
  }
}

export async function audit(input: {
  actorId?: string;
  actorType: "user" | "admin";
  action: string;
  targetTable?: string;
  targetId?: string;
  oldData?: Record<string, unknown>;
  newData?: Record<string, unknown>;
  ip?: string;
}): Promise<void> {
  try {
    await getDb().insert(auditLogs).values({
      id: newId(),
      actorId: input.actorId ?? null,
      actorType: input.actorType,
      action: input.action,
      targetTable: input.targetTable ?? null,
      targetId: input.targetId ?? null,
      oldData: input.oldData ?? null,
      newData: input.newData ?? null,
      ipAddress: input.ip ?? null,
    });
  } catch (e) {
    console.error("audit log failed", e);
  }
}

export async function notify(
  userId: string,
  title: string,
  body: string,
  type: "info" | "success" | "warning" | "error" = "info",
): Promise<void> {
  try {
    await getDb()
      .insert(notifications)
      .values({ id: newId(), userId, title, body, type });
  } catch (e) {
    console.error("notify failed", e);
  }
}
