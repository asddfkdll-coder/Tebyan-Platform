import { createRouter, publicQuery } from "./middleware";
import { authRouter } from "./routers/auth";
import { adminAuthRouter } from "./routers/adminAuth";
import { adminRouter } from "./routers/admin";
import { quranRouter } from "./routers/quran";
import { recitationRouter } from "./routers/recitation";
import { teachersRouter } from "./routers/teachers";
import { paymentsRouter } from "./routers/payments";
import { notificationsRouter } from "./routers/notifications";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  adminAuth: adminAuthRouter,
  admin: adminRouter,
  quran: quranRouter,
  recitation: recitationRouter,
  teachers: teachersRouter,
  payments: paymentsRouter,
  notifications: notificationsRouter,
});

export type AppRouter = typeof appRouter;
