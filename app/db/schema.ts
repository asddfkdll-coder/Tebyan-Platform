import {
  mysqlTable,
  mysqlEnum,
  varchar,
  text,
  int,
  boolean,
  decimal,
  json,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/mysql-core";

// ─── 1. المستخدمون (profiles) ───────────────────────────────────────────────
export const users = mysqlTable(
  "profiles",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    fullName: varchar("full_name", { length: 255 }),
    email: varchar("email", { length: 255 }).notNull(),
    avatarUrl: text("avatar_url"),
    userType: mysqlEnum("user_type", ["student", "teacher", "admin"])
      .notNull()
      .default("student"),
    authProvider: mysqlEnum("auth_provider", ["google", "email"])
      .notNull()
      .default("email"),
    googleId: varchar("google_id", { length: 255 }),
    passwordHash: varchar("password_hash", { length: 255 }),
    emailVerified: boolean("email_verified").notNull().default(false),
    level: mysqlEnum("level", ["beginner", "intermediate", "advanced"]),
    goal: text("goal"),
    country: varchar("country", { length: 100 }),
    isActive: boolean("is_active").notNull().default(true),
    resetToken: varchar("reset_token", { length: 255 }),
    resetTokenExpiry: timestamp("reset_token_expiry"),
    verifyToken: varchar("verify_token", { length: 255 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [uniqueIndex("profiles_email_unique").on(t.email)],
);

// ─── 2. المشرفون (منفصلون تماماً) ───────────────────────────────────────────
export const adminUsers = mysqlTable(
  "admin_users",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    username: varchar("username", { length: 100 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    role: mysqlEnum("role", ["super_admin", "moderator", "support"])
      .notNull()
      .default("moderator"),
    mustChangePassword: boolean("must_change_password").notNull().default(true),
    lastPasswordChange: timestamp("last_password_change"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [uniqueIndex("admin_username_unique").on(t.username)],
);

// ─── 3. جلسات المستخدمين (لإدارة JWT و"تسجيل الخروج من كل الأجهزة") ─────────
export const sessions = mysqlTable(
  "sessions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rememberMe: boolean("remember_me").notNull().default(false),
    expiresAt: timestamp("expires_at").notNull(),
    revokedAt: timestamp("revoked_at"),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const adminSessions = mysqlTable(
  "admin_sessions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    adminId: varchar("admin_id", { length: 36 })
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at").notNull(),
    revokedAt: timestamp("revoked_at"),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("admin_sessions_idx").on(t.adminId)],
);

// ─── 4. المحفظة والرصيد (مجاني + مدفوع) ────────────────────────────────────
export const walletCredits = mysqlTable(
  "wallet_credits",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    freeBalance: decimal("free_balance", { precision: 10, scale: 2 })
      .notNull()
      .default("1000.00"),
    paidBalance: decimal("paid_balance", { precision: 10, scale: 2 })
      .notNull()
      .default("0.00"),
    totalSpent: decimal("total_spent", { precision: 10, scale: 2 })
      .notNull()
      .default("0.00"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [uniqueIndex("wallet_user_unique").on(t.userId)],
);

// ─── 5. جلسات التسميع الآلي ─────────────────────────────────────────────────
export const aiSessions = mysqlTable(
  "ai_sessions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    surahNumber: int("surah_number").notNull(),
    ayahStart: int("ayah_start").notNull(),
    ayahEnd: int("ayah_end").notNull(),
    audioUrl: text("audio_url"),
    transcribedText: text("transcribed_text"),
    originalText: text("original_text"),
    comparisonResult: json("comparison_result"),
    aiAnalysis: text("ai_analysis"),
    score: decimal("score", { precision: 5, scale: 2 }),
    tokensUsed: int("tokens_used").notNull().default(0),
    billedFrom: mysqlEnum("billed_from", ["free", "paid", "mixed"]),
    simulated: boolean("simulated").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("ai_sessions_user_idx").on(t.userId)],
);

// ─── 6. ملفات المعلمين العامة (الدليل) ──────────────────────────────────────
export const teacherProfiles = mysqlTable(
  "teacher_profiles",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    country: varchar("country", { length: 100 }).notNull(),
    bio: text("bio"),
    specialties: json("specialties").$type<string[]>(),
    hourlyRate: decimal("hourly_rate", { precision: 10, scale: 2 }).notNull(),
    rating: decimal("rating", { precision: 3, scale: 2 }).notNull().default("0"),
    totalSessions: int("total_sessions").notNull().default(0),
    isApproved: boolean("is_approved").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [uniqueIndex("teacher_user_unique").on(t.userId)],
);

// ─── 7. حجوزات المعلمين ─────────────────────────────────────────────────────
export const bookings = mysqlTable(
  "bookings",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    studentId: varchar("student_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    teacherId: varchar("teacher_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    scheduledAt: timestamp("scheduled_at").notNull(),
    durationMinutes: int("duration_minutes").notNull().default(60),
    status: mysqlEnum("status", [
      "pending",
      "confirmed",
      "completed",
      "cancelled",
    ])
      .notNull()
      .default("pending"),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    meetingLink: text("meeting_link"),
    rating: int("rating"),
    review: text("review"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [
    index("bookings_student_idx").on(t.studentId),
    index("bookings_teacher_idx").on(t.teacherId),
  ],
);

// ─── 8. طلبات انضمام المعلمين ───────────────────────────────────────────────
export const teacherApplications = mysqlTable(
  "teacher_applications",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    certificates: json("certificates").$type<
      { name: string; url: string }[]
    >(),
    bio: text("bio"),
    country: varchar("country", { length: 100 }),
    hourlyRate: decimal("hourly_rate", { precision: 10, scale: 2 }),
    status: mysqlEnum("status", ["pending", "approved", "rejected"])
      .notNull()
      .default("pending"),
    reviewedBy: varchar("reviewed_by", { length: 36 }),
    reviewedAt: timestamp("reviewed_at"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("teacher_apps_user_idx").on(t.userId)],
);

// ─── 9. طرق الدفع (قابلة للإدارة ديناميكياً) ────────────────────────────────
export const paymentMethods = mysqlTable("payment_methods", {
  id: varchar("id", { length: 36 }).primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  type: mysqlEnum("type", [
    "stripe",
    "krem",
    "jawali",
    "bank_transfer",
    "mobile_wallet",
    "cash",
    "custom",
  ]).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  config: json("config").$type<Record<string, string>>(),
  instructions: text("instructions"),
  platformFeePercent: decimal("platform_fee_percent", {
    precision: 5,
    scale: 2,
  })
    .notNull()
    .default("0.00"),
  minAmount: decimal("min_amount", { precision: 10, scale: 2 })
    .notNull()
    .default("0.00"),
  maxAmount: decimal("max_amount", { precision: 10, scale: 2 }),
  logoUrl: text("logo_url"),
  sortOrder: int("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
});

// ─── 10. المعاملات المالية ──────────────────────────────────────────────────
export const transactions = mysqlTable(
  "transactions",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: mysqlEnum("type", [
      "deposit",
      "withdrawal",
      "booking_payment",
      "refund",
      "free_bonus",
      "session_charge",
    ]).notNull(),
    amount: decimal("amount", { precision: 10, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    paymentMethodId: varchar("payment_method_id", { length: 36 }).references(
      () => paymentMethods.id,
    ),
    status: mysqlEnum("status", [
      "pending",
      "completed",
      "failed",
      "cancelled",
      "pending_verification",
    ])
      .notNull()
      .default("pending"),
    stripePaymentIntentId: varchar("stripe_payment_intent_id", {
      length: 255,
    }),
    receiptUrl: text("receipt_url"),
    metadata: json("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow().onUpdateNow(),
  },
  (t) => [index("transactions_user_idx").on(t.userId)],
);

// ─── 11. الإشعارات ──────────────────────────────────────────────────────────
export const notifications = mysqlTable(
  "notifications",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    userId: varchar("user_id", { length: 36 })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    body: text("body"),
    type: mysqlEnum("type", ["info", "success", "warning", "error"])
      .notNull()
      .default("info"),
    isRead: boolean("is_read").notNull().default(false),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("notifications_user_idx").on(t.userId)],
);

// ─── 12. سجل محاولات المصادقة ───────────────────────────────────────────────
export const authLogs = mysqlTable(
  "auth_logs",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    email: varchar("email", { length: 255 }),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    success: boolean("success").notNull(),
    authProvider: varchar("auth_provider", { length: 50 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("auth_logs_email_idx").on(t.email)],
);

// ─── 13. سجل العمليات الحساسة (Audit Log) ───────────────────────────────────
export const auditLogs = mysqlTable(
  "audit_logs",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    actorId: varchar("actor_id", { length: 36 }),
    actorType: mysqlEnum("actor_type", ["user", "admin"]).notNull(),
    action: varchar("action", { length: 255 }).notNull(),
    targetTable: varchar("target_table", { length: 100 }),
    targetId: varchar("target_id", { length: 36 }),
    oldData: json("old_data").$type<Record<string, unknown>>(),
    newData: json("new_data").$type<Record<string, unknown>>(),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (t) => [index("audit_logs_actor_idx").on(t.actorId)],
);

// ─── 14. السور والآيات ──────────────────────────────────────────────────────
export const surahs = mysqlTable("surahs", {
  number: int("number").primaryKey(),
  nameAr: varchar("name_ar", { length: 100 }).notNull(),
  nameEn: varchar("name_en", { length: 100 }).notNull(),
  ayahCount: int("ayah_count").notNull(),
  availableCount: int("available_count").notNull(),
  revelationType: mysqlEnum("revelation_type", ["meccan", "medinan"])
    .notNull()
    .default("meccan"),
  isActive: boolean("is_active").notNull().default(true),
});

export const ayahs = mysqlTable(
  "ayahs",
  {
    id: varchar("id", { length: 36 }).primaryKey(),
    surahNumber: int("surah_number")
      .notNull()
      .references(() => surahs.number, { onDelete: "cascade" }),
    ayahNumber: int("ayah_number").notNull(),
    textUthmani: text("text_uthmani").notNull(),
  },
  (t) => [
    uniqueIndex("ayahs_surah_ayah_unique").on(t.surahNumber, t.ayahNumber),
  ],
);
