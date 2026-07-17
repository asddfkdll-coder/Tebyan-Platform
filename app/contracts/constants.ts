// ثوابت مشتركة بين الواجهة والخادم

export const FREE_SIGNUP_TOKENS = 1000;

/** تكلفة جلسة التسميع بالتوكن حسب عدد الآيات */
export function sessionTokenCost(ayahCount: number): number {
  if (ayahCount <= 3) return 10;
  if (ayahCount <= 7) return 25;
  return 50;
}

export const LEVELS = [
  { value: "beginner", label: "مبتدئ" },
  { value: "intermediate", label: "متوسط" },
  { value: "advanced", label: "متقدم" },
] as const;

export const GOALS = [
  "تصحيح التلاوة والتجويد",
  "الحفظ والمراجعة",
  "الإجازة بالسند",
  "تعليم أطفالي",
] as const;

export const TEACHER_COUNTRIES = ["اليمن", "سوريا", "فلسطين"] as const;

export const SPECIALTIES = [
  "تجويد",
  "حفظ",
  "قراءات",
  "إجازة بالسند",
  "تأسيس نطق",
  "أطفال",
] as const;

export const PAYMENT_TYPE_LABELS: Record<string, string> = {
  stripe: "دفع إلكتروني (Stripe)",
  krem: "بنك الكريمي",
  jawali: "محفظة جوالي",
  bank_transfer: "تحويل بنكي",
  mobile_wallet: "محفظة جوال",
  cash: "نقدي",
  custom: "مخصص",
};

export const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  deposit: "إيداع",
  withdrawal: "سحب",
  booking_payment: "دفع حجز",
  refund: "استرداد",
  free_bonus: "رصيد مجاني",
  session_charge: "رسوم جلسة",
};

export const TRANSACTION_STATUS_LABELS: Record<string, string> = {
  pending: "قيد الانتظار",
  completed: "مكتملة",
  failed: "فاشلة",
  cancelled: "ملغاة",
  pending_verification: "بانتظار التحقق",
};

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending: "بانتظار القبول",
  confirmed: "مؤكد",
  completed: "مكتمل",
  cancelled: "ملغي",
};

export const SUPPORTED_AUDIO_FORMATS = ["webm", "mp3", "wav", "m4a", "mp4"];
