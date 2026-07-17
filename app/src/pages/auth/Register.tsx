import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { AlertCircle, Check, GraduationCap, Mail, User, Lock, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { AuthShell, GoogleButton } from "./Login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import { FREE_SIGNUP_TOKENS } from "@contracts/types";
import { errMsg } from "@/lib/errors";

export default function Register() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [userType, setUserType] = useState<"student" | "teacher">("student");
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: googleCfg } = trpc.auth.googleConfigured.useQuery();
  const utils = trpc.useUtils();
  const register = trpc.auth.register.useMutation({
    onSuccess: async (res) => {
      await utils.auth.me.invalidate();
      toast.success(`🎉 أهلاً بك! أُودع ${res.freeTokens} توكن مجاني في محفظتك`);
      navigate("/onboarding");
    },
    onError: (e) => setError(errMsg(e)),
  });

  const rules = [
    { ok: password.length >= 8, label: "8 أحرف على الأقل" },
    { ok: /[0-9]/.test(password), label: "رقم واحد على الأقل" },
    { ok: /[^A-Za-z0-9]/.test(password), label: "رمز واحد (!@#$…)" },
    { ok: password.length > 0 && password === confirmPassword, label: "تطابق كلمتي المرور" },
  ];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    register.mutate({ fullName, email, password, confirmPassword, userType, acceptTerms: acceptTerms as true });
  };

  return (
    <AuthShell title="أنشئ حسابك مجاناً" subtitle={`وسيصلك فوراً ${FREE_SIGNUP_TOKENS} توكن هدية للتسميع الآلي`}>
      <div className="space-y-4">
        {error && (
          <Alert variant="destructive" className="rounded-xl">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <GoogleButton label="التسجيل بحساب Google" disabled={googleCfg ? !googleCfg.configured : false} />
        {googleCfg && !googleCfg.configured && (
          <p className="-mt-2 text-center text-[11px] text-muted-foreground">
            يتطلب إعداد مفاتيح Google OAuth في الخادم
          </p>
        )}

        <div className="flex items-center gap-3">
          <span className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">أو بالبريد الإلكتروني</span>
          <span className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={submit} className="space-y-4">
          {/* نوع الحساب */}
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                { v: "student", label: "أنا طالب", desc: "أريد تصحيح تلاوتي", icon: User },
                { v: "teacher", label: "أنا معلم", desc: "مجاز وأريد التدريس", icon: GraduationCap },
              ] as const
            ).map((opt) => (
              <button
                type="button"
                key={opt.v}
                onClick={() => setUserType(opt.v)}
                className={cn(
                  "rounded-2xl border-2 p-3.5 text-center transition-all",
                  userType === opt.v
                    ? "border-brand-500 bg-brand-50 dark:bg-brand-800/30"
                    : "border-border hover:border-brand-300",
                )}
              >
                <opt.icon className={cn("mx-auto h-6 w-6", userType === opt.v ? "text-brand-600" : "text-muted-foreground")} />
                <p className="mt-1.5 text-sm font-bold">{opt.label}</p>
                <p className="text-[11px] text-muted-foreground">{opt.desc}</p>
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fullName">الاسم الكامل</Label>
            <div className="relative">
              <User className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="fullName"
                required
                minLength={3}
                className="h-12 rounded-xl pr-10"
                placeholder="الاسم الثلاثي"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="email">البريد الإلكتروني</Label>
            <div className="relative">
              <Mail className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="email"
                type="email"
                dir="ltr"
                required
                autoComplete="email"
                className="h-12 rounded-xl pr-10 text-left"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="password">كلمة المرور</Label>
              <div className="relative">
                <Lock className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="password"
                  type="password"
                  dir="ltr"
                  required
                  autoComplete="new-password"
                  className="h-12 rounded-xl pr-10 text-left"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm">تأكيد كلمة المرور</Label>
              <Input
                id="confirm"
                type="password"
                dir="ltr"
                required
                autoComplete="new-password"
                className="h-12 rounded-xl text-left"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>

          <ul className="grid grid-cols-2 gap-1.5 text-xs">
            {rules.map((r) => (
              <li key={r.label} className={cn("flex items-center gap-1", r.ok ? "text-olive-600 dark:text-olive-300" : "text-muted-foreground")}>
                <Check className={cn("h-3.5 w-3.5", !r.ok && "opacity-30")} />
                {r.label}
              </li>
            ))}
          </ul>

          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <Checkbox
              checked={acceptTerms}
              onCheckedChange={(v) => setAcceptTerms(Boolean(v))}
              id="terms"
              className="mt-0.5"
            />
            <span className="text-xs leading-relaxed text-muted-foreground">
              أوافق على <span className="font-bold text-foreground">شروط الاستخدام</span> و
              <span className="font-bold text-foreground"> سياسة الخصوصية</span>، وأقر بأن الرصيد المجاني غير قابل للسحب ويُستخدم لجلسات التسميع الآلي فقط.
            </span>
          </label>

          <Button type="submit" className="h-12 w-full gap-2 rounded-xl text-base font-bold" disabled={register.isPending}>
            {register.isPending ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : (
              <UserPlus className="h-5 w-5" />
            )}
            إنشاء الحساب واستلام {FREE_SIGNUP_TOKENS} توكن
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          لديك حساب بالفعل؟{" "}
          <Link to="/login" className="font-bold text-brand-600 hover:underline dark:text-brand-300">
            سجّل دخولك
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
