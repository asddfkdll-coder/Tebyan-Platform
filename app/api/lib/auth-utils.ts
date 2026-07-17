import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { randomUUID, createHash } from "crypto";
import { env } from "./env";

const secret = new TextEncoder().encode(
  (env.appSecret || "tibyan-dev-secret") + "::jwt-signing-key",
);

export const USER_COOKIE = "tibyan_session";
export const ADMIN_COOKIE = "tibyan_admin_session";

export const SESSION_DAYS = 7;
export const REMEMBER_SESSION_DAYS = 30;
export const ADMIN_SESSION_HOURS = 12;

// ─── كلمات المرور ────────────────────────────────────────────────────────────
const SALT_ROUNDS = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function passwordIssues(plain: string): string[] {
  const issues: string[] = [];
  if (plain.length < 8) issues.push("8 أحرف على الأقل");
  if (!/[0-9]/.test(plain)) issues.push("رقم واحد على الأقل");
  if (!/[^A-Za-z0-9]/.test(plain)) issues.push("رمز واحد على الأقل (!@#$...)");
  return issues;
}

// ─── JWT ─────────────────────────────────────────────────────────────────────
export type TokenAudience = "user" | "admin";

export async function signToken(
  subject: string,
  sessionId: string,
  audience: TokenAudience,
  expiresInSeconds: number,
): Promise<string> {
  return new SignJWT({ sid: sessionId, aud: audience })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(subject)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
    .sign(secret);
}

export async function verifyToken(
  token: string,
  audience: TokenAudience,
): Promise<{ sub: string; sid: string } | null> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      audience: undefined,
    });
    if (payload.aud !== audience || !payload.sub || !payload.sid) return null;
    return { sub: payload.sub, sid: payload.sid as string };
  } catch {
    return null;
  }
}

// ─── الكوكيز ─────────────────────────────────────────────────────────────────
export function serializeCookie(
  name: string,
  value: string,
  maxAgeSeconds: number,
): string {
  const parts = [
    `${name}=${value}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (env.isProduction) parts.push("Secure");
  return parts.join("; ");
}

export function clearCookie(name: string): string {
  return serializeCookie(name, "", 0);
}

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const pair of header.split(";")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    if (pair.slice(0, idx).trim() === name)
      return decodeURIComponent(pair.slice(idx + 1).trim());
  }
  return null;
}

// ─── أدوات متفرقة ────────────────────────────────────────────────────────────
export function newId(): string {
  return randomUUID();
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "127.0.0.1"
  );
}

// ─── تحديد المعدل (Rate Limiting) في الذاكرة ────────────────────────────────
type Bucket = { fails: number; lockedUntil: number };
const buckets = new Map<string, Bucket>();

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000; // 15 دقيقة

export function rateLimitCheck(key: string): {
  allowed: boolean;
  retryAfterSeconds?: number;
} {
  const b = buckets.get(key);
  if (!b) return { allowed: true };
  if (b.lockedUntil > Date.now()) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((b.lockedUntil - Date.now()) / 1000),
    };
  }
  return { allowed: true };
}

export function rateLimitFail(key: string): void {
  const b = buckets.get(key) ?? { fails: 0, lockedUntil: 0 };
  b.fails += 1;
  if (b.fails >= MAX_FAILS) {
    b.lockedUntil = Date.now() + LOCK_MS;
    b.fails = 0;
  }
  buckets.set(key, b);
}

export function rateLimitReset(key: string): void {
  buckets.delete(key);
}
