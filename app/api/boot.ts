import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { and, asc, eq, gte, lte } from "drizzle-orm";
import { appRouter } from "./router";
import { createContext } from "./context";
import { env } from "./lib/env";
import { getDb } from "./queries/connection";
import { ayahs, sessions, users } from "@db/schema";
import {
  USER_COOKIE,
  SESSION_DAYS,
  clientIp,
  newId,
  readCookie,
  serializeCookie,
  signToken,
  verifyToken,
} from "./lib/auth-utils";
import { MissingGroqKey, transcribeWithGroq } from "./lib/ai";
import { simulateTranscription } from "./lib/arabic";
import { provisionNewUser } from "./routers/auth";
import { audit, logAuthAttempt } from "./lib/logs";
import { SUPPORTED_AUDIO_FORMATS } from "@contracts/types";

const app = new Hono<{ Bindings: HttpBindings }>();

app.use(bodyLimit({ maxSize: 50 * 1024 * 1024 }));

// ─── المصادقة الداخلية لمسارات Hono ──────────────────────────────────────────
async function honoUser(req: Request) {
  const token = readCookie(req, USER_COOKIE);
  if (!token) return null;
  const payload = await verifyToken(token, "user");
  if (!payload) return null;
  const db = getDb();
  const [session] = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.id, payload.sid), eq(sessions.userId, payload.sub)))
    .limit(1);
  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  const [user] = await db.select().from(users).where(eq(users.id, payload.sub)).limit(1);
  if (!user || !user.isActive) return null;
  return user;
}

// ─── رفع الصوت والتفريغ عبر Groq Whisper ────────────────────────────────────
app.post("/api/audio/transcribe", async (c) => {
  const user = await honoUser(c.req.raw);
  if (!user) return c.json({ error: "يجب تسجيل الدخول" }, 401);

  const form = await c.req.raw.formData();
  const audio = form.get("audio");
  const surahNumber = Number(form.get("surahNumber"));
  const ayahStart = Number(form.get("ayahStart"));
  const ayahEnd = Number(form.get("ayahEnd"));

  if (!(audio instanceof Blob)) {
    return c.json({ error: "لم يتم إرفاق ملف صوتي" }, 400);
  }
  if (audio.size < 1000) {
    return c.json({ error: "التسجيل قصير جداً — سجّل التلاوة كاملة" }, 400);
  }
  if (audio.size > 25 * 1024 * 1024) {
    return c.json({ error: "حجم الملف يتجاوز 25MB" }, 400);
  }
  const ext = (form.get("ext") as string) || "webm";
  if (!SUPPORTED_AUDIO_FORMATS.includes(ext)) {
    return c.json({ error: `الصيغة غير مدعومة. المدعوم: ${SUPPORTED_AUDIO_FORMATS.join(", ")}` }, 400);
  }

  try {
    const { text } = await transcribeWithGroq(audio, `recitation.${ext}`);
    return c.json({ text, simulated: false });
  } catch (e) {
    if (e instanceof MissingGroqKey) {
      // وضع التطوير: محاكاة حتمية من النص المرجعي حتى تعمل المنظومة كاملة بدون مفتاح
      const db = getDb();
      const rows = await db
        .select()
        .from(ayahs)
        .where(
          and(
            eq(ayahs.surahNumber, surahNumber),
            gte(ayahs.ayahNumber, ayahStart),
            lte(ayahs.ayahNumber, ayahEnd),
          ),
        )
        .orderBy(asc(ayahs.ayahNumber));
      if (!rows.length) {
        return c.json(
          { error: "GROQ_API_KEY غير مُعدّ في الخادم، ولا يتوفر نص مرجعي للمحاكاة" },
          503,
        );
      }
      const reference = rows.map((r) => r.textUthmani).join(" ");
      const seed = (audio.size ^ Date.now()) >>> 0;
      return c.json({ text: simulateTranscription(reference, seed), simulated: true });
    }
    console.error("transcribe error", e);
    return c.json({ error: "فشل تفريغ الصوت — حاول مرة أخرى" }, 502);
  }
});

// ─── Google OAuth 2.0 ────────────────────────────────────────────────────────
app.get("/api/auth/google/initiate", (c) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId || !process.env.GOOGLE_CLIENT_SECRET) {
    return c.redirect("/login?oauth=unconfigured");
  }
  const origin = new URL(c.req.url).origin;
  const redirectUri = `${origin}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    access_type: "online",
    prompt: "select_account",
  });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

app.get("/api/auth/google/callback", async (c) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const origin = new URL(c.req.url).origin;
  const redirectUri = `${origin}/api/auth/google/callback`;
  const ip = clientIp(c.req.raw);
  const ua = c.req.raw.headers.get("user-agent") ?? "";

  if (!clientId || !clientSecret) return c.redirect("/login?oauth=unconfigured");
  const code = c.req.query("code");
  if (!code) return c.redirect("/login?oauth=denied");

  try {
    // استبدال الكود بـ tokens
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) throw new Error(`token exchange failed: ${tokenRes.status}`);
    const tokens = (await tokenRes.json()) as { access_token: string };

    // جلب بيانات المستخدم
    const infoRes = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    if (!infoRes.ok) throw new Error(`userinfo failed: ${infoRes.status}`);
    const info = (await infoRes.json()) as {
      id: string;
      email: string;
      name?: string;
      picture?: string;
    };
    const email = info.email.toLowerCase();
    const db = getDb();

    let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    let isNew = false;

    if (!user) {
      // إنشاء حساب تلقائياً + الرصيد المجاني
      const id = newId();
      await db.insert(users).values({
        id,
        email,
        fullName: info.name ?? email.split("@")[0],
        avatarUrl: info.picture ?? null,
        authProvider: "google",
        googleId: info.id,
        emailVerified: true,
        userType: "student",
      });
      await provisionNewUser(id);
      [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
      isNew = true;
      await audit({
        actorId: id,
        actorType: "user",
        action: "register_google",
        targetTable: "profiles",
        targetId: id,
        newData: { email },
        ip,
      });
    } else if (!user.googleId) {
      await db
        .update(users)
        .set({ googleId: info.id, avatarUrl: user.avatarUrl ?? info.picture ?? null })
        .where(eq(users.id, user.id));
    }

    if (!user!.isActive) return c.redirect("/login?error=disabled");

    await logAuthAttempt({ email, ip, userAgent: ua, success: true, provider: "google" });

    // إنشاء جلسة JWT
    const sid = newId();
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
    await db.insert(sessions).values({
      id: sid,
      userId: user!.id,
      rememberMe: false,
      expiresAt,
      ipAddress: ip,
      userAgent: ua,
    });
    const jwt = await signToken(user!.id, sid, "user", SESSION_DAYS * 24 * 3600);

    const dest = isNew || !user!.level ? "/onboarding" : "/dashboard";
    return new Response(null, {
      status: 302,
      headers: {
        Location: dest,
        "Set-Cookie": serializeCookie(USER_COOKIE, jwt, SESSION_DAYS * 24 * 3600),
      },
    });
  } catch (e) {
    console.error("google oauth error", e);
    await logAuthAttempt({ email: "unknown", ip, userAgent: ua, success: false, provider: "google" });
    return c.redirect("/login?oauth=failed");
  }
});

app.use("/api/trpc/*", async (c) => {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
  });
});
app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

export default app;

if (env.isProduction) {
  const { serve } = await import("@hono/node-server");
  const { serveStaticFiles } = await import("./lib/vite");
  serveStaticFiles(app);

  const port = parseInt(process.env.PORT || "3000");
  serve({ fetch: app.fetch, port }, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}
