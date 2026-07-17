import { useState } from "react";
import { CheckCircle2, ExternalLink, GraduationCap, Power, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "./AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { trpc } from "@/providers/trpc";
import { errMsg } from "@/lib/errors";

export default function AdminTeachers() {
  const [status, setStatus] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const utils = trpc.useUtils();

  const { data: apps } = trpc.admin.listTeacherApplications.useQuery({ status });
  const { data: teachers } = trpc.admin.listTeachers.useQuery();
  const review = trpc.admin.reviewTeacherApplication.useMutation({
    onSuccess: () => {
      utils.admin.listTeacherApplications.invalidate();
      utils.admin.listTeachers.invalidate();
      utils.admin.stats.invalidate();
      toast.success("تمت المراجعة");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const toggleApproval = trpc.admin.toggleTeacherApproval.useMutation({
    onSuccess: () => {
      utils.admin.listTeachers.invalidate();
      toast.success("تم التحديث");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">إدارة المعلمين</h1>
          <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
            <SelectTrigger className="w-44 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pending">طلبات معلّقة</SelectItem>
              <SelectItem value="approved">مقبولة</SelectItem>
              <SelectItem value="rejected">مرفوضة</SelectItem>
              <SelectItem value="all">كل الطلبات</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* طلبات الانضمام */}
        <div className="grid gap-4">
          {!apps?.length && (
            <Card className="rounded-2xl">
              <CardContent className="py-10 text-center text-muted-foreground">
                <GraduationCap className="mx-auto mb-2 h-8 w-8 opacity-40" />
                لا طلبات في هذه القائمة
              </CardContent>
            </Card>
          )}
          {apps?.map(({ app, fullName, email }) => (
            <Card key={app.id} className="rounded-2xl">
              <CardContent className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-bold">{fullName}</h3>
                      <Badge variant="secondary">{app.country}</Badge>
                      <Badge
                        className={
                          app.status === "approved"
                            ? "bg-olive-100 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100"
                            : app.status === "rejected"
                              ? "bg-red-100 text-red-800 hover:bg-red-100"
                              : "bg-amber-100 text-amber-800 hover:bg-amber-100"
                        }
                      >
                        {app.status === "approved" ? "مقبول" : app.status === "rejected" ? "مرفوض" : "معلّق"}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground" dir="ltr">{email}</p>
                    <p className="mt-2 text-sm leading-relaxed">{app.bio}</p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      <Badge variant="outline">السعر: {Number(app.hourlyRate ?? 0).toFixed(0)}$/ساعة</Badge>
                      {(app.certificates ?? []).map((c, i) => (
                        <a key={i} href={c.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-brand-600 hover:underline dark:text-brand-300">
                          <ExternalLink className="h-3 w-3" />
                          {c.name}
                        </a>
                      ))}
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      قُدّم في {new Date(app.createdAt).toLocaleString("ar")}
                    </p>
                  </div>
                  {app.status === "pending" && (
                    <div className="flex shrink-0 gap-2">
                      <Button
                        size="sm"
                        className="gap-1 rounded-full"
                        onClick={() => review.mutate({ applicationId: app.id, decision: "approved" })}
                      >
                        <CheckCircle2 className="h-4 w-4" /> قبول
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1 rounded-full text-red-600"
                        onClick={() => review.mutate({ applicationId: app.id, decision: "rejected" })}
                      >
                        <XCircle className="h-4 w-4" /> رفض
                      </Button>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* المعلمون الحاليون */}
        <Card className="rounded-2xl">
          <CardHeader>
            <CardTitle className="text-lg font-bold">المعلمون المسجلون ({teachers?.length ?? 0})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {teachers?.map(({ profile, fullName, email, isActive }) => (
              <div key={profile.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
                <div>
                  <p className="text-sm font-bold">
                    {fullName} · {profile.country}
                    {!isActive && <Badge variant="destructive" className="mr-2">حساب معطّل</Badge>}
                  </p>
                  <p className="text-xs text-muted-foreground" dir="ltr">{email}</p>
                  <p className="text-xs text-muted-foreground">
                    {Number(profile.hourlyRate).toFixed(0)}$/ساعة · ★{Number(profile.rating).toFixed(1)} · {profile.totalSessions} حصة
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={profile.isApproved ? "bg-olive-100 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100" : "bg-gray-100 text-gray-600 hover:bg-gray-100"}>
                    {profile.isApproved ? "ظاهر في الدليل" : "مخفي"}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1 rounded-full"
                    onClick={() => toggleApproval.mutate({ profileId: profile.id, isApproved: !profile.isApproved })}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {profile.isApproved ? "إخفاء" : "إظهار"}
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
