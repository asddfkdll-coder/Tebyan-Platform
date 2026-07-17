import {
  BookOpenText,
  Coins,
  GraduationCap,
  Mic,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend,
} from "recharts";
import { AdminLayout } from "./AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/providers/trpc";

const PROVIDER_COLORS = ["#46b7c7", "#7d8d4e"];

export default function AdminDashboard() {
  const { data: stats, isLoading } = trpc.admin.stats.useQuery();

  if (isLoading || !stats) {
    return (
      <AdminLayout>
        <div className="flex h-64 items-center justify-center">
          <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        </div>
      </AdminLayout>
    );
  }

  const cards = [
    { label: "إجمالي المستخدمين", value: stats.totalUsers, icon: Users, sub: `${stats.totalStudents} طالب · ${stats.totalTeachers} معلم` },
    { label: "النشطون اليوم (DAU)", value: stats.dau, icon: TrendingUp, sub: "جلسات تسميع اليوم" },
    { label: "جلسات التسميع", value: stats.totalSessions, icon: Mic, sub: `متوسط الدقة ${stats.avgScore}%` },
    { label: "الحجوزات", value: stats.totalBookings, icon: GraduationCap, sub: `${stats.pendingApps} طلب انضمام معلّق` },
    { label: "الإيرادات (إيداعات مكتملة)", value: `${stats.revenue.toFixed(2)}$`, icon: Wallet, sub: `${stats.pendingReceipts} إيصال بانتظار التحقق` },
    { label: "إجمالي ما أُنفق", value: `${stats.freeCredit.totalSpent.toFixed(0)}`, icon: Receipt, sub: "توكن (مجاني + مدفوع)" },
  ];

  const providerData = [
    { name: "Google", value: stats.googleUsers },
    { name: "بريد إلكتروني", value: stats.emailUsers },
  ];
  const creditData = [
    { name: "مُستهلك", value: stats.freeCredit.consumed },
    { name: "متبقٍ", value: stats.freeCredit.remaining },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">نظرة عامة</h1>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map((c) => (
            <Card key={c.label} className="rounded-2xl">
              <CardContent className="flex items-start gap-3 p-5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-brand-700 dark:bg-brand-800/40 dark:text-brand-200">
                  <c.icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-2xl font-black tabular-nums">{c.value}</p>
                  <p className="text-xs font-bold">{c.label}</p>
                  <p className="text-[11px] text-muted-foreground">{c.sub}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="rounded-2xl">
            <CardHeader className="pb-0">
              <CardTitle className="text-base font-bold">توزيع طرق التسجيل</CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={providerData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={4} label>
                    {providerData.map((_, i) => (
                      <Cell key={i} fill={PROVIDER_COLORS[i % PROVIDER_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader className="pb-0">
              <CardTitle className="flex items-center gap-2 text-base font-bold">
                <Coins className="h-5 w-5 text-olive-600" />
                الرصيد المجاني — التوزيع والاستهلاك
              </CardTitle>
            </CardHeader>
            <CardContent className="h-64">
              <div className="mb-2 flex flex-wrap gap-2 text-xs">
                <Badge variant="secondary">موزّع: {stats.freeCredit.distributed.toLocaleString("ar")} توكن</Badge>
                <Badge variant="secondary">مستهلك: {stats.freeCredit.consumed.toLocaleString("ar")}</Badge>
                <Badge variant="secondary">متبقٍ: {stats.freeCredit.remaining.toLocaleString("ar")}</Badge>
                <Badge variant="secondary">أرصدة مدفوعة: {stats.freeCredit.paidBalanceTotal.toFixed(2)}$</Badge>
              </div>
              <ResponsiveContainer width="100%" height="75%">
                <BarChart data={creditData} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" fontSize={12} />
                  <YAxis fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="value" name="توكن" radius={[8, 8, 0, 0]}>
                    <Cell fill="#46b7c7" />
                    <Cell fill="#7d8d4e" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <Card className="rounded-2xl">
          <CardContent className="flex items-center gap-3 p-5 text-sm text-muted-foreground">
            <BookOpenText className="h-5 w-5 shrink-0 text-brand-600" />
            أداء الذكاء الاصطناعي: متوسط دقة التصحيح عبر كل الجلسات هو
            <b className="text-brand-700 dark:text-brand-300">{stats.avgScore}%</b>
            — يُحسب من نتائج المقارنة النصية لكل جلسة تسميع.
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
