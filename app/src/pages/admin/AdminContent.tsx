import { useState } from "react";
import { BookOpenText, Megaphone, ScrollText, ShieldPlus, Power } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "./AdminLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAdminAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { errMsg } from "@/lib/errors";

function SurahsSection() {
  const utils = trpc.useUtils();
  const { data: surahs } = trpc.admin.listSurahs.useQuery();
  const toggle = trpc.admin.toggleSurah.useMutation({
    onSuccess: () => {
      utils.admin.listSurahs.invalidate();
      toast.success("تم التحديث");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-bold">
          <BookOpenText className="h-5 w-5 text-brand-600" />
          السور المتاحة للتسميع
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {surahs?.map((s) => (
          <div key={s.number} className="flex items-center justify-between rounded-xl border p-3">
            <div>
              <p className="text-sm font-bold">
                {s.number}. {s.nameAr}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {s.availableCount} من {s.ayahCount} آية · {s.revelationType === "meccan" ? "مكية" : "مدنية"}
              </p>
            </div>
            <Button
              size="sm"
              variant={s.isActive ? "outline" : "default"}
              className="gap-1 rounded-full"
              onClick={() => toggle.mutate({ number: s.number, isActive: !s.isActive })}
            >
              <Power className="h-3.5 w-3.5" />
              {s.isActive ? "إيقاف" : "تفعيل"}
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function BroadcastSection() {
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [type, setType] = useState<"info" | "success" | "warning" | "error">("info");
  const broadcast = trpc.admin.broadcastNotification.useMutation({
    onSuccess: (res) => {
      toast.success(`أُرسل الإشعار إلى ${res.count} مستخدماً`);
      setTitle("");
      setBody("");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-bold">
          <Megaphone className="h-5 w-5 text-brand-600" />
          إشعار جماعي
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Label>العنوان</Label>
            <Input className="mt-1 rounded-xl" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="عنوان الإشعار" />
          </div>
          <div>
            <Label>النوع</Label>
            <Select value={type} onValueChange={(v) => setType(v as typeof type)}>
              <SelectTrigger className="mt-1 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="info">معلومة</SelectItem>
                <SelectItem value="success">نجاح</SelectItem>
                <SelectItem value="warning">تنبيه</SelectItem>
                <SelectItem value="error">هام</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label>نص الإشعار</Label>
          <Textarea rows={3} className="mt-1 rounded-xl" value={body} onChange={(e) => setBody(e.target.value)} placeholder="نص الرسالة لجميع المستخدمين النشطين…" />
        </div>
        <Button
          className="rounded-xl font-bold"
          disabled={broadcast.isPending || title.length < 2 || body.length < 2}
          onClick={() => broadcast.mutate({ title, body, type })}
        >
          {broadcast.isPending ? "جارٍ الإرسال…" : "إرسال للجميع"}
        </Button>
      </CardContent>
    </Card>
  );
}

function AuditSection() {
  const { data: logs } = trpc.admin.listAuditLogs.useQuery({ limit: 100 });
  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-bold">
          <ScrollText className="h-5 w-5 text-brand-600" />
          سجل العمليات الحساسة (آخر 100)
        </CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0 pb-4">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-right">الفاعل</TableHead>
              <TableHead className="text-right">العملية</TableHead>
              <TableHead className="text-right">الجدول</TableHead>
              <TableHead className="text-right">IP</TableHead>
              <TableHead className="text-right">الوقت</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!logs?.length && (
              <TableRow>
                <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">السجل فارغ</TableCell>
              </TableRow>
            )}
            {logs?.map((l) => (
              <TableRow key={l.id}>
                <TableCell>
                  <Badge variant={l.actorType === "admin" ? "default" : "secondary"}>
                    {l.actorType === "admin" ? "مشرف" : "مستخدم"}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm" dir="ltr">{l.action}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{l.targetTable ?? "—"}</TableCell>
                <TableCell className="text-xs" dir="ltr">{l.ipAddress ?? "—"}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{new Date(l.createdAt).toLocaleString("ar")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function AdminsSection() {
  const { admin } = useAdminAuth();
  const utils = trpc.useUtils();
  const { data: admins } = trpc.admin.listAdmins.useQuery(undefined, {
    enabled: admin?.role === "super_admin",
  });
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"super_admin" | "moderator" | "support">("moderator");
  const create = trpc.admin.createAdmin.useMutation({
    onSuccess: () => {
      utils.admin.listAdmins.invalidate();
      setUsername("");
      setPassword("");
      toast.success("أُنشئ حساب المشرف — سيُطلب منه تغيير كلمة المرور عند أول دخول");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (admin?.role !== "super_admin") return null;

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg font-bold">
          <ShieldPlus className="h-5 w-5 text-brand-600" />
          حسابات المشرفين
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-4">
          <Input className="rounded-xl" placeholder="اسم المستخدم" dir="ltr" value={username} onChange={(e) => setUsername(e.target.value)} />
          <Input className="rounded-xl text-left" placeholder="كلمة مرور مؤقتة" dir="ltr" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
            <SelectTrigger className="rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="moderator">مشرف</SelectItem>
              <SelectItem value="support">دعم</SelectItem>
              <SelectItem value="super_admin">مشرف أعلى</SelectItem>
            </SelectContent>
          </Select>
          <Button
            className="rounded-xl font-bold"
            disabled={create.isPending || username.length < 3 || password.length < 8}
            onClick={() => create.mutate({ username, password, role })}
          >
            إضافة مشرف
          </Button>
        </div>
        <div className="space-y-2">
          {admins?.map((a) => (
            <div key={a.id} className="flex items-center justify-between rounded-xl border p-3 text-sm">
              <span className="font-bold" dir="ltr">{a.username}</span>
              <div className="flex gap-2">
                <Badge variant="secondary">
                  {a.role === "super_admin" ? "مشرف أعلى" : a.role === "moderator" ? "مشرف" : "دعم"}
                </Badge>
                {a.mustChangePassword && <Badge variant="outline">لم يغيّر كلمة المرور</Badge>}
                {!a.isActive && <Badge variant="destructive">معطّل</Badge>}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminContent() {
  return (
    <AdminLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">المحتوى والسجل</h1>
        <SurahsSection />
        <BroadcastSection />
        <AdminsSection />
        <AuditSection />
      </div>
    </AdminLayout>
  );
}
