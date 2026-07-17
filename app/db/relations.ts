import { relations } from "drizzle-orm";
import {
  users,
  adminUsers,
  sessions,
  adminSessions,
  walletCredits,
  aiSessions,
  teacherProfiles,
  bookings,
  teacherApplications,
  paymentMethods,
  transactions,
  notifications,
  surahs,
  ayahs,
} from "./schema";

export const usersRelations = relations(users, ({ one, many }) => ({
  wallet: one(walletCredits, {
    fields: [users.id],
    references: [walletCredits.userId],
  }),
  teacherProfile: one(teacherProfiles, {
    fields: [users.id],
    references: [teacherProfiles.userId],
  }),
  sessions: many(sessions),
  aiSessions: many(aiSessions),
  studentBookings: many(bookings, { relationName: "student" }),
  teacherBookings: many(bookings, { relationName: "teacher" }),
  applications: many(teacherApplications),
  transactions: many(transactions),
  notifications: many(notifications),
}));

export const adminUsersRelations = relations(adminUsers, ({ many }) => ({
  sessions: many(adminSessions),
}));

export const sessionsRelations = relations(sessions, ({ one }) => ({
  user: one(users, { fields: [sessions.userId], references: [users.id] }),
}));

export const adminSessionsRelations = relations(adminSessions, ({ one }) => ({
  admin: one(adminUsers, {
    fields: [adminSessions.adminId],
    references: [adminUsers.id],
  }),
}));

export const walletCreditsRelations = relations(walletCredits, ({ one }) => ({
  user: one(users, { fields: [walletCredits.userId], references: [users.id] }),
}));

export const aiSessionsRelations = relations(aiSessions, ({ one }) => ({
  user: one(users, { fields: [aiSessions.userId], references: [users.id] }),
}));

export const teacherProfilesRelations = relations(
  teacherProfiles,
  ({ one }) => ({
    user: one(users, {
      fields: [teacherProfiles.userId],
      references: [users.id],
    }),
  }),
);

export const bookingsRelations = relations(bookings, ({ one }) => ({
  student: one(users, {
    fields: [bookings.studentId],
    references: [users.id],
    relationName: "student",
  }),
  teacher: one(users, {
    fields: [bookings.teacherId],
    references: [users.id],
    relationName: "teacher",
  }),
}));

export const teacherApplicationsRelations = relations(
  teacherApplications,
  ({ one }) => ({
    user: one(users, {
      fields: [teacherApplications.userId],
      references: [users.id],
    }),
  }),
);

export const paymentMethodsRelations = relations(
  paymentMethods,
  ({ many }) => ({
    transactions: many(transactions),
  }),
);

export const transactionsRelations = relations(transactions, ({ one }) => ({
  user: one(users, { fields: [transactions.userId], references: [users.id] }),
  paymentMethod: one(paymentMethods, {
    fields: [transactions.paymentMethodId],
    references: [paymentMethods.id],
  }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, {
    fields: [notifications.userId],
    references: [users.id],
  }),
}));

export const surahsRelations = relations(surahs, ({ many }) => ({
  ayahs: many(ayahs),
}));

export const ayahsRelations = relations(ayahs, ({ one }) => ({
  surah: one(surahs, {
    fields: [ayahs.surahNumber],
    references: [surahs.number],
  }),
}));
