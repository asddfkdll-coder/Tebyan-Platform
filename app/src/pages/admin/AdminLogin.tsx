import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { AlertCircle, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { trpc } from "@/providers/trpc";
import { errMsg } from "@/lib/errors";

export default function AdminLogin() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const utils = trpc.useUtils();

  const login = trpc.adminAuth.login.useMutation({
    onSuccess: async () => {
      await utils.adminAuth.me.invalidate();
      navigate("/admin/dashboard");
    },
    onError: (e) => setError(errMsg(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    login.mutate({ username, password });
  };

  return (
    <div className="pattern-islamic flex min-h-screen flex-col bg-background">
      <div className="flex items-center justify-between p-4">
        <Logo />
        <ThemeToggle />
      </div>
      <div className="flex flex-1 items-center justify-center px-4 pb-16">
        <div className="w-full max-w-sm">
          <div className="mb-6 text-center">
            <span className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-3xl gradient-brand text-white">
              <ShieldCheck className="h-8 w-8" />
            </span>
            <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">بوابة الإدارة</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              دخول منفصل للمشرفين فقط — لا يقبل حسابات Google
            </p>
          </div>
          <Card className="rounded-3xl">
            <CardContent className="p-6">
              <form onSubmit={submit} className="space-y-4">
                {error && (
                  <Alert variant="destructive" className="rounded-xl">
                    <AlertCircle className="h-4 w-4" />
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="username">اسم المستخدم</Label>
                  <Input
                    id="username"
                    dir="ltr"
                    required
                    autoComplete="username"
                    className="h-12 rounded-xl text-left"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password">كلمة المرور</Label>
                  <Input
                    id="password"
                    type="password"
                    dir="ltr"
                    required
                    autoComplete="current-password"
                    className="h-12 rounded-xl text-left"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" className="h-12 w-full rounded-xl text-base font-bold" disabled={login.isPending}>
                  {login.isPending ? "جارٍ التحقق…" : "دخول لوحة الإدارة"}
                </Button>
              </form>
            </CardContent>
          </Card>
          <p className="mt-4 text-center text-[11px] text-muted-foreground">
            كل المحاولات مسجلة (IP + المتصفح) · 5 محاولات فاشلة = حظر 15 دقيقة
          </p>
        </div>
      </div>
    </div>
  );
}
