import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Mail, Send } from "lucide-react";
import { AuthShell } from "./Login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { trpc } from "@/providers/trpc";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [devLink, setDevLink] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const forgot = trpc.auth.forgotPassword.useMutation({
    onSuccess: (res) => {
      setSent(true);
      setDevLink(res.devResetLink);
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    forgot.mutate({ email });
  };

  return (
    <AuthShell title="استعادة كلمة المرور" subtitle="أدخل بريدك وسنرسل لك رابط إعادة التعيين">
      {sent ? (
        <div className="space-y-4 text-center">
          <Alert className="rounded-xl border-olive-300 bg-olive-50 text-right dark:bg-olive-900/20">
            <AlertDescription>
              إن كان البريد مسجلاً لدينا فقد أرسلنا رابط إعادة التعيين (صالح لساعة واحدة).
              تحقق من صندوق الوارد والرسائل غير المرغوبة.
            </AlertDescription>
          </Alert>
          {devLink && (
            <Alert className="rounded-xl text-right">
              <AlertDescription className="text-xs">
                بيئة التطوير (لا يوجد خادم بريد):{" "}
                <Link to={devLink} className="font-bold text-brand-600 underline break-all dark:text-brand-300">
                  اضغط هنا لإعادة التعيين
                </Link>
              </AlertDescription>
            </Alert>
          )}
          <Button variant="outline" className="w-full rounded-xl" asChild>
            <Link to="/login">العودة لتسجيل الدخول</Link>
          </Button>
        </div>
      ) : (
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
                className="h-12 rounded-xl pr-10 text-left"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>
          {forgot.error && (
            <p className="text-sm text-red-600">{forgot.error.message}</p>
          )}
          <Button type="submit" className="h-12 w-full gap-2 rounded-xl font-bold" disabled={forgot.isPending}>
            <Send className="h-4 w-4" />
            إرسال رابط الاستعادة
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            تذكرتها؟{" "}
            <Link to="/login" className="font-bold text-brand-600 hover:underline dark:text-brand-300">
              تسجيل الدخول
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
