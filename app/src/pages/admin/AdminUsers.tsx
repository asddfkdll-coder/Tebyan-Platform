import { useState } from "react";
import { Search, UserCheck, UserX } from "lucide-react";
import { toast } from "sonner";
import { AdminLayout } from "./AdminLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { trpc } from "@/providers/trpc";
import { errMsg } from "@/lib/errors";

const TYPE_LABELS: Record<string, string> = { student: "طالب", teacher: "معلم", admin: "إدارة" };

export default function AdminUsers() {
  const [search, setSearch] = useState("");
  const [userType, setUserType] = useState<"student" | "teacher" | "all">("all");
  const utils = trpc.useUtils();

  const { data: users, isLoading } = trpc.admin.listUsers.useQuery({ search, userType });
  const toggle = trpc.admin.toggleUser.useMutation({
    onSuccess: () => {
      utils.admin.listUsers.invalidate();
      toast.success("تم تحديث الحساب");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <AdminLayout>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">إدارة المستخدمين</h1>
          <div className="flex gap-2">
            <div className="relative">
              <Search className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="بحث بالاسم أو البريد…"
                className="w-64 rounded-xl pr-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Select value={userType} onValueChange={(v) => setUserType(v as typeof userType)}>
              <SelectTrigger className="w-32 rounded-xl">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">الكل</SelectItem>
                <SelectItem value="student">الطلاب</SelectItem>
                <SelectItem value="teacher">المعلمون</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Card className="rounded-2xl">
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-right">الاسم</TableHead>
                  <TableHead className="text-right">البريد</TableHead>
                  <TableHead className="text-right">النوع</TableHead>
                  <TableHead className="text-right">التسجيل عبر</TableHead>
                  <TableHead className="text-right">الرصيد (مجاني/مدفوع)</TableHead>
                  <TableHead className="text-right">الحالة</TableHead>
                  <TableHead className="text-right">إجراء</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center">جارٍ التحميل…</TableCell>
                  </TableRow>
                )}
                {!isLoading && !users?.length && (
                  <TableRow>
                    <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">لا نتائج</TableCell>
                  </TableRow>
                )}
                {users?.map((u) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-bold">{u.fullName ?? "—"}</TableCell>
                    <TableCell dir="ltr" className="text-left text-sm">{u.email}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{TYPE_LABELS[u.userType] ?? u.userType}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge className={u.authProvider === "google" ? "bg-brand-100 text-brand-800 hover:bg-brand-100 dark:bg-brand-800/40 dark:text-brand-100" : "bg-olive-100 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100"}>
                        {u.authProvider === "google" ? "Google" : "بريد"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm tabular-nums">
                      {Number(u.freeBalance ?? 0).toFixed(0)} / {Number(u.paidBalance ?? 0).toFixed(2)}$
                    </TableCell>
                    <TableCell>
                      {u.isActive ? (
                        <Badge className="bg-olive-100 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100">نشط</Badge>
                      ) : (
                        <Badge variant="destructive">معطّل</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button
                        size="sm"
                        variant={u.isActive ? "outline" : "default"}
                        className="gap-1 rounded-full"
                        onClick={() => toggle.mutate({ userId: u.id, isActive: !u.isActive })}
                      >
                        {u.isActive ? (
                          <>
                            <UserX className="h-3.5 w-3.5" /> تعطيل
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5" /> تفعيل
                          </>
                        )}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
