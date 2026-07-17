import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Mail, Lock, LogIn, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { trpc } from "@/providers/trpc";
import { errMsg } from "@/lib/errors";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.57 5.57 0 0 1-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29A7.2 7.2 0 0 1 4.89 12c0-.8.14-1.57.38-2.29V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42A11.98 11.98 0 0 0 12 0 11.99 11.99 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75z" />
    </svg>
  );
}

export function GoogleButton({ label, disabled }: { label: string; disabled?: boolean }) {
  return (
    <Button
      type="button"
      variant="outline"
      disabled={disabled}
      className="h-12 min-h-[48px] w-full gap-3 rounded-xl border-2 text-base font-bold"
      onClick={() => {
        window.location.href = "/api/auth/google/initiate";
      }}
    >
      <GoogleIcon />
      {label}
    </Button>
  );
}

export function AuthShell({ children, title, subtitle }: { children: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="pattern-islamic flex min-h-screen flex-col bg-background">
      <div className="flex items-center justify-between p-4">
        <Logo />
        <ThemeToggle />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md">
          <div className="mb-6 text-center">
            <img src="/brand/logo-emblem.png" alt="" className="mx-auto mb-3 h-16 w-16 object-contain" />
            <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">{title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
          </div>
          <Card className="rounded-3xl border-brand-100 shadow-xl shadow-brand-900/5 dark:border-brand-800">
            <CardContent className="p-6 sm:p-8">{children}</CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: googleCfg } = trpc.auth.googleConfigured.useQuery();
  const utils = trpc.useUtils();
  const login = trpc.auth.login.useMutation({
    onSuccess: async (res) => {
      await utils.auth.me.invalidate();
      toast.success("أهلاً بعودتك!");
      navigate(res.profileComplete ? "/dashboard" : "/onboarding");
    },
    onError: (e) => setError(errMsg(e)),
  });

  useEffect(() => {
    const oauth = params.get("oauth");
    if (oauth === "unconfigured")
      setError("تسجيل الدخول عبر Google غير مُفعّل بعد — أضف مفاتيح GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET في الخادم. استخدم البريد الإلكتروني حالياً.");
    else if (oauth === "failed") setError("تعذّر إتمام الدخول عبر Google — حاول مجدداً");
    else if (oauth === "denied") setError("تم إلغاء الدخول عبر Google");
    else if (params.get("error") === "disabled") setError("هذا الحساب معطّل — تواصل مع الدعم");
  }, [params]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    login.mutate({ email, password, rememberMe });
  };

  return (
    <AuthShell title="أهلاً بعودتك" subtitle="سجّل دخولك لمتابعة رحلة إتقان التلاوة">
      <div className="space-y-4">
        {error && (
          <Alert variant="destructive" className="rounded-xl">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <GoogleButton label="الدخول بحساب Google" disabled={googleCfg ? !googleCfg.configured : false} />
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

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password">كلمة المرور</Label>
              <Link to="/forgot-password" className="text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">
                نسيت كلمة المرور؟
              </Link>
            </div>
            <div className="relative">
              <Lock className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type="password"
                dir="ltr"
                required
                autoComplete="current-password"
                className="h-12 rounded-xl pr-10 text-left"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={rememberMe}
              onCheckedChange={(v) => setRememberMe(Boolean(v))}
              id="remember"
            />
            <span>تذكرني (جلسة 30 يوماً بدلاً من 7)</span>
          </label>

          <Button type="submit" className="h-12 w-full gap-2 rounded-xl text-base font-bold" disabled={login.isPending}>
            {login.isPending ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
            ) : (
              <LogIn className="h-5 w-5" />
            )}
            تسجيل الدخول
          </Button>
        </form>

        <p className="text-center text-sm text-muted-foreground">
          ليس لديك حساب؟{" "}
          <Link to="/register" className="font-bold text-brand-600 hover:underline dark:text-brand-300">
            أنشئ حساباً واحصل على 1000 توكن
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
