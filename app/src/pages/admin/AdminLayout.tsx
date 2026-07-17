import { useState, type FormEvent, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router";
import {
  BookOpenText,
  CreditCard,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Receipt,
  ShieldCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useAdminAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import { errMsg } from "@/lib/errors";

const ADMIN_NAV = [
  { to: "/admin/dashboard", label: "الإحصائيات", icon: LayoutDashboard },
  { to: "/admin/users", label: "المستخدمون", icon: Users },
  { to: "/admin/teachers", label: "المعلمون", icon: GraduationCap },
  { to: "/admin/transactions", label: "المعاملات", icon: Receipt },
  { to: "/admin/payments", label: "طرق الدفع", icon: CreditCard },
  { to: "/admin/content", label: "المحتوى والسجل", icon: BookOpenText },
];

const ROLE_LABELS: Record<string, string> = {
  super_admin: "مشرف أعلى",
  moderator: "مشرف",
  support: "دعم",
};

/** نافذة إجبارية غير قابلة للإغلاق لتغيير كلمة المرور الافتراضية */
function ForcePasswordChange() {
  const { refresh } = useAdminAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const change = trpc.adminAuth.changePassword.useMutation({
    onSuccess: async () => {
      toast.success("تم تحديث كلمة المرور — أهلاً بك في لوحة الإدارة");
      await refresh();
    },
    onError: (e) => setError(errMsg(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    change.mutate({ currentPassword, newPassword, confirmPassword });
  };

  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent
        className="rounded-3xl sm:max-w-md"
        onPointerDownOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-amber-600">
            <KeyRound className="h-5 w-5" />
            تغيير كلمة المرور إلزامي
          </DialogTitle>
          <DialogDescription>
            أنت تستخدم كلمة المرور الافتراضية. لأسباب أمنية يجب تعيين كلمة مرور جديدة
            (8 أحرف، أرقام، رموز — ولا تطابق «admin») قبل الوصول لأي قسم.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>كلمة المرور الحالية</Label>
            <Input
              type="password"
              dir="ltr"
              required
              className="h-11 rounded-xl text-left"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>كلمة المرور الجديدة</Label>
            <Input
              type="password"
              dir="ltr"
              required
              className="h-11 rounded-xl text-left"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>تأكيد كلمة المرور الجديدة</Label>
            <Input
              type="password"
              dir="ltr"
              required
              className="h-11 rounded-xl text-left"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
          {error && <p className="text-sm font-bold text-red-600">{error}</p>}
          <Button type="submit" className="h-12 w-full rounded-xl font-bold" disabled={change.isPending}>
            {change.isPending ? "جارٍ التحديث…" : "تعيين كلمة المرور والدخول"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AdminLayout({ children }: { children: ReactNode }) {
  const { admin, isLoading, logout } = useAdminAuth();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
      </div>
    );
  }
  if (!admin) {
    navigate("/admin/login");
    return null;
  }

  return (
    <div className="flex min-h-screen bg-background">
      {admin.mustChangePassword && <ForcePasswordChange />}

      {/* الشريط الجانبي */}
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col bg-sidebar text-sidebar-foreground md:flex">
        <div className="border-b border-sidebar-border p-4">
          <NavLink to="/admin/dashboard" className="flex items-center gap-2.5">
            <img src="/brand/logo-emblem.png" alt="تبيان" className="h-10 w-10 rounded-xl bg-white/95 p-1 object-contain" />
            <span className="leading-none">
              <span className="block text-lg font-black text-white">تِبيان</span>
              <span className="block text-[9px] font-bold tracking-widest text-sidebar-foreground/60">لوحة الإدارة</span>
            </span>
          </NavLink>
          <Badge className="mt-2 rounded-full bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent">
            <ShieldCheck className="ml-1 h-3 w-3" />
            {ROLE_LABELS[admin.role] ?? admin.role}
          </Badge>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {ADMIN_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors",
                  isActive
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )
              }
            >
              <item.icon className="h-4.5 w-4.5 h-[18px] w-[18px]" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <p className="mb-2 truncate px-2 text-xs text-sidebar-foreground/60">{admin.username}</p>
          <Button
            variant="ghost"
            className="w-full justify-start gap-2 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            onClick={async () => {
              await logout();
              navigate("/admin/login");
            }}
          >
            <LogOut className="h-4 w-4" />
            خروج
          </Button>
        </div>
      </aside>

      {/* المحتوى */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-card/90 px-4 backdrop-blur md:hidden">
          <Logo size="sm" to="/admin/dashboard" />
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <Button
              variant="ghost"
              size="icon"
              onClick={async () => {
                await logout();
                navigate("/admin/login");
              }}
            >
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </header>
        <nav className="flex gap-1 overflow-x-auto border-b bg-card px-3 py-2 md:hidden">
          {ADMIN_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold",
                  isActive ? "bg-brand-600 text-white" : "text-muted-foreground",
                )
              }
            >
              <item.icon className="h-3.5 w-3.5" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
