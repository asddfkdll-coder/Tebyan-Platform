// تحويل رسائل أخطاء tRPC/Zod إلى عربية مقروءة

const FIELD_AR: Record<string, string> = {
  fullName: "الاسم الكامل",
  email: "البريد الإلكتروني",
  password: "كلمة المرور",
  confirmPassword: "تأكيد كلمة المرور",
  currentPassword: "كلمة المرور الحالية",
  newPassword: "كلمة المرور الجديدة",
  username: "اسم المستخدم",
  bio: "النبذة",
  hourlyRate: "السعر",
  amount: "المبلغ",
  amountUsd: "المبلغ",
  receiptDataUrl: "الإيصال",
  transcribedText: "النص المفرّغ",
  accountDetails: "تفاصيل الحساب",
  certificates: "الشهادات",
  specialties: "التخصصات",
  title: "العنوان",
  body: "النص",
  name: "الاسم",
  instructions: "التعليمات",
  token: "الرابط",
  acceptTerms: "الموافقة على الشروط",
  scheduledAt: "الموعد",
  paymentMethodId: "طريقة الدفع",
  search: "البحث",
};

function translateZod(message?: string): string {
  if (!message) return "قيمة غير صالحة";
  const m = message.match(/Too small: expected .* to have >=(\d+) characters?/);
  if (m) return `قصير — الحد الأدنى ${m[1]} أحرف`;
  if (message.includes("Invalid email")) return "بريد إلكتروني غير صالح";
  if (message.includes("Too big")) return "أطول من الحد المسموح";
  if (message.includes("Required")) return "حقل مطلوب";
  if (message.includes("expected true")) return "يجب الموافقة";
  if (message.includes("Invalid input")) return "قيمة غير صالحة";
  if (message.includes("Unrecognized")) return "قيمة غير معروفة";
  return message;
}

export function errMsg(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e ?? "حدث خطأ غير متوقع");
  const t = msg.trim();
  if (t.startsWith("[")) {
    try {
      const issues = JSON.parse(t) as { path?: (string | number)[]; message?: string }[];
      if (Array.isArray(issues) && issues.length) {
        return issues
          .slice(0, 3)
          .map((i) => {
            const field = typeof i.path?.[0] === "string" ? FIELD_AR[i.path[0] as string] : undefined;
            const text = translateZod(i.message);
            return field ? `${field}: ${text}` : text;
          })
          .join(" — ");
      }
    } catch {
      // ليس JSON — نعيد الرسالة كما هي
    }
  }
  return msg;
}
