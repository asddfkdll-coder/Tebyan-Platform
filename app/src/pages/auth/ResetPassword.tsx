import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { AuthShell } from "./Login";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { trpc } from "@/providers/trpc";

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const reset = trpc.auth.resetPassword.useMutation({
    onSuccess: () => {
      toast.success("تم تغيير كلمة المرور — سجّل دخولك بكلمة المرور الجديدة");
      navigate("/login");
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    reset.mutate({ token, password, confirmPassword });
  };

  if (!token) {
    return (
      <AuthShell title="رابط غير صالح" subtitle="رابط إعادة التعيين مفقود أو منتهي">
        <Button className="w-full rounded-xl" asChild>
          <Link to="/forgot-password">اطلب رابطاً جديداً</Link>
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="كلمة مرور جديدة" subtitle="اختر كلمة مرور قوية: 8 أحرف، أرقام، ورموز">
      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="password">كلمة المرور الجديدة</Label>
          <Input
            id="password"
            type="password"
            dir="ltr"
            required
            className="h-12 rounded-xl text-left"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">تأكيد كلمة المرور</Label>
          <Input
            id="confirm"
            type="password"
            dir="ltr"
            required
            className="h-12 rounded-xl text-left"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>
        {reset.error && (
          <Alert variant="destructive" className="rounded-xl">
            <AlertDescription>{reset.error.message}</AlertDescription>
          </Alert>
        )}
        <Button type="submit" className="h-12 w-full gap-2 rounded-xl font-bold" disabled={reset.isPending}>
          <KeyRound className="h-4 w-4" />
          تعيين كلمة المرور
        </Button>
      </form>
    </AuthShell>
  );
}
