import { useMemo } from "react";
import { Link, useNavigate } from "react-router";
import {
  CalendarClock,
  CheckCircle2,
  Coins,
  Flame,
  GraduationCap,
  Mic,
  Star,
  TrendingUp,
  Video,
  Wallet as WalletIcon,
  XCircle,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { BOOKING_STATUS_LABELS } from "@contracts/types";
import { errMsg } from "@/lib/errors";

function dayKey(d: Date) {
  return d.toISOString().slice(0, 10);
}

function StudentDashboard() {
  const { user, wallet } = useAuth();
  const { data: sessions } = trpc.recitation.listMine.useQuery({ limit: 20 });
  const { data: bookings } = trpc.teachers.myBookings.useQuery();

  const stats = useMemo(() => {
    const list = sessions ?? [];
    const scores = list.map((s) => Number(s.session.score ?? 0));
    const xp = Math.round(scores.reduce((a, b) => a + b, 0));
    const days = [...new Set(list.map((s) => dayKey(new Date(s.session.createdAt))))].sort().reverse();
    let streak = 0;
    const cursor = new Date();
    if (days.length && dayKey(cursor) !== days[0]) cursor.setDate(cursor.getDate() - 1);
    for (const dk of days) {
      if (dk === dayKey(cursor)) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else break;
    }
    const chart = [...list]
      .reverse()
      .map((s, i) => ({
        name: `#${i + 1}`,
        النتيجة: Number(s.session.score ?? 0),
      }));
    return {
      count: list.length,
      avg: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
      best: scores.length ? Math.round(Math.max(...scores)) : 0,
      xp,
      streak,
      chart,
    };
  }, [sessions]);

  const free = Number(wallet?.freeBalance ?? 0);
  const paid = Number(wallet?.paidBalance ?? 0);
  const upcoming = (bookings ?? []).filter(
    (b) => b.role === "student" && (b.booking.status === "pending" || b.booking.status === "confirmed"),
  );

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      {/* الترحيب + الرصيد */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="rounded-3xl lg:col-span-2">
          <CardContent className="flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-center">
            <div>
              <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">
                أهلاً {user?.fullName?.split(" ")[0] ?? "بك"} 👋
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {user?.goal ? `هدفك: ${user.goal}` : "جاهز لجلسة تسميع جديدة؟"}
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <Badge className="gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-amber-800 hover:bg-amber-100 dark:bg-amber-900/40 dark:text-amber-100">
                  <Flame className="h-4 w-4" /> سلسلة {stats.streak} {stats.streak === 1 ? "يوم" : "أيام"}
                </Badge>
                <Badge className="gap-1.5 rounded-full bg-brand-100 px-3 py-1.5 text-brand-800 hover:bg-brand-100 dark:bg-brand-800/40 dark:text-brand-100">
                  <Star className="h-4 w-4" /> {stats.xp} نقطة خبرة
                </Badge>
              </div>
            </div>
            <Button size="lg" className="h-14 gap-2 rounded-2xl px-8 text-lg font-black" asChild>
              <Link to="/recite">
                <Mic className="h-6 w-6" />
                ابدأ التسميع
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-olive-200 bg-gradient-to-br from-olive-50 to-white dark:border-olive-800 dark:from-olive-900/30 dark:to-card">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-bold text-olive-700 dark:text-olive-200">
                <Coins className="h-4 w-4" /> رصيدك المجاني
              </span>
              <Badge variant="outline" className="rounded-full text-[10px]">غير قابل للسحب</Badge>
            </div>
            <p className="mt-2 text-4xl font-black text-olive-700 dark:text-olive-200">
              {free.toFixed(0)}
              <span className="text-base font-bold text-muted-foreground"> توكن</span>
            </p>
            <Progress value={(free / 1000) * 100} className="mt-3 h-2" />
            <div className="mt-3 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">
                المدفوع: <b className="text-brand-700 dark:text-brand-300">{paid.toFixed(2)}$</b>
              </span>
              <Link to="/wallet" className="font-bold text-brand-600 hover:underline dark:text-brand-300">
                شحن المحفظة ←
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* إحصائيات + الرسم */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid grid-cols-3 gap-4 lg:col-span-1 lg:grid-cols-1">
          {[
            { label: "جلسات التسميع", value: stats.count, icon: Mic },
            { label: "متوسط الدقة", value: `${stats.avg}%`, icon: TrendingUp },
            { label: "أفضل نتيجة", value: `${stats.best}%`, icon: Star },
          ].map((s) => (
            <Card key={s.label} className="rounded-2xl">
              <CardContent className="flex items-center gap-3 p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700 dark:bg-brand-800/40 dark:text-brand-200">
                  <s.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xl font-black">{s.value}</p>
                  <p className="text-[11px] text-muted-foreground">{s.label}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="rounded-2xl lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-bold">تطور الدقة عبر الجلسات</CardTitle>
          </CardHeader>
          <CardContent className="h-48">
            {stats.chart.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={stats.chart} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#46b7c7" stopOpacity={0.5} />
                      <stop offset="100%" stopColor="#46b7c7" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" fontSize={11} />
                  <YAxis domain={[0, 100]} fontSize={11} />
                  <Tooltip />
                  <Area type="monotone" dataKey="النتيجة" stroke="#1f7a8c" strokeWidth={2.5} fill="url(#scoreGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full flex-col items-center justify-center text-muted-foreground">
                <Mic className="mb-2 h-8 w-8 opacity-40" />
                <p className="text-sm">لا جلسات بعد — ابدأ أول تسميع لترى تقدمك هنا</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* الجلسات الأخيرة + الحجوزات */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="rounded-2xl">
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-bold">جلساتي الأخيرة</CardTitle>
            <Link to="/recite" className="text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">
              جلسة جديدة ←
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {!sessions?.length && (
              <p className="py-6 text-center text-sm text-muted-foreground">لم تسمّع بعد — جرّب الآن، رصيدك المجاني يغطيك</p>
            )}
            {sessions?.slice(0, 5).map((s) => (
              <div key={s.session.id} className="flex items-center justify-between rounded-xl border p-3">
                <div>
                  <p className="text-sm font-bold">
                    سورة {s.surahName ?? s.session.surahNumber} · الآيات {s.session.ayahStart}–{s.session.ayahEnd}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {new Date(s.session.createdAt).toLocaleString("ar")} · {s.session.tokensUsed} توكن
                    {s.session.billedFrom === "free" && " (من المجاني)"}
                  </p>
                </div>
                <Badge
                  className={
                    Number(s.session.score) >= 80
                      ? "bg-olive-100 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100"
                      : Number(s.session.score) >= 60
                        ? "bg-amber-100 text-amber-800 hover:bg-amber-100"
                        : "bg-red-100 text-red-800 hover:bg-red-100"
                  }
                >
                  {Number(s.session.score).toFixed(0)}%
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-2xl">
          <CardHeader className="flex-row items-center justify-between pb-2">
            <CardTitle className="text-base font-bold">حصصي القادمة</CardTitle>
            <Link to="/teachers" className="text-xs font-bold text-brand-600 hover:underline dark:text-brand-300">
              احجز معلماً ←
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {!upcoming.length && (
              <p className="py-6 text-center text-sm text-muted-foreground">لا حصص قادمة — تصفح دليل المعلمين المجازين</p>
            )}
            {upcoming.slice(0, 4).map((b) => (
              <div key={b.booking.id} className="flex items-center justify-between rounded-xl border p-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-olive-100 text-olive-700 dark:bg-olive-800/40 dark:text-olive-200">
                    <CalendarClock className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-bold">{b.teacherName ?? "معلم"}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {new Date(b.booking.scheduledAt).toLocaleString("ar")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {b.booking.status === "confirmed" && (
                    <Button size="sm" variant="outline" className="gap-1 rounded-full" asChild>
                      <a href={b.booking.meetingLink ?? "#"} target="_blank" rel="noreferrer">
                        <Video className="h-3.5 w-3.5" /> دخول
                      </a>
                    </Button>
                  )}
                  <Badge variant="secondary">{BOOKING_STATUS_LABELS[b.booking.status]}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function TeacherDashboard() {
  const { user, wallet } = useAuth();
  const utils = trpc.useUtils();
  const { data: application } = trpc.teachers.myApplication.useQuery();
  const { data: bookings } = trpc.teachers.myBookings.useQuery();
  const respond = trpc.teachers.respondBooking.useMutation({
    onSuccess: () => {
      utils.teachers.myBookings.invalidate();
      toast.success("تم تحديث الحجز");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const complete = trpc.teachers.completeBooking.useMutation({
    onSuccess: () => {
      utils.teachers.myBookings.invalidate();
      utils.auth.me.invalidate();
      toast.success("تم إنهاء الحصة وإضافة المبلغ لمحفظتك");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const incoming = (bookings ?? []).filter((b) => b.role === "teacher");
  const pending = incoming.filter((b) => b.booking.status === "pending");
  const confirmed = incoming.filter((b) => b.booking.status === "confirmed");
  const completedCount = incoming.filter((b) => b.booking.status === "completed").length;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="rounded-3xl lg:col-span-2">
          <CardContent className="p-6">
            <h1 className="text-2xl font-black text-brand-900 dark:text-brand-50">
              أهلاً {user?.fullName} 🕌
            </h1>
            {application?.status === "pending" && (
              <div className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-100">
                طلب انضمامك <b>قيد المراجعة</b> — سيصلك إشعار فور البت فيه.
              </div>
            )}
            {application?.status === "approved" && (
              <div className="mt-4 flex items-center gap-2 rounded-2xl border border-olive-300 bg-olive-50 p-4 text-sm text-olive-900 dark:bg-olive-900/20 dark:text-olive-100">
                <CheckCircle2 className="h-5 w-5" />
                حسابك معتمد — يمكنك استقبال الحجوزات الآن.
              </div>
            )}
            {application?.status === "rejected" && (
              <div className="mt-4 rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900 dark:bg-red-900/20 dark:text-red-100">
                لم يُقبل طلبك هذه المرة — حسّن ملفك وقدّم مجدداً.
              </div>
            )}
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              {[
                { v: pending.length, l: "طلبات بانتظارك" },
                { v: confirmed.length, l: "حصص مؤكدة" },
                { v: completedCount, l: "حصص منجزة" },
              ].map((s) => (
                <div key={s.l} className="rounded-2xl bg-muted p-3">
                  <p className="text-2xl font-black text-brand-700 dark:text-brand-300">{s.v}</p>
                  <p className="text-[11px] text-muted-foreground">{s.l}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-brand-200 bg-gradient-to-br from-brand-50 to-white dark:border-brand-800 dark:from-brand-900/30 dark:to-card">
          <CardContent className="p-6">
            <span className="flex items-center gap-2 text-sm font-bold text-brand-700 dark:text-brand-200">
              <WalletIcon className="h-4 w-4" /> أرباحك (الرصيد المدفوع)
            </span>
            <p className="mt-2 text-4xl font-black text-brand-700 dark:text-brand-200">
              {Number(wallet?.paidBalance ?? 0).toFixed(2)}
              <span className="text-base font-bold text-muted-foreground">$</span>
            </p>
            <Button className="mt-4 w-full rounded-xl" variant="outline" asChild>
              <Link to="/wallet">طلب سحب الأرباح</Link>
            </Button>
          </CardContent>
        </Card>
      </div>

      <Card className="rounded-2xl">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base font-bold">
            <GraduationCap className="h-5 w-5 text-brand-600" />
            إدارة الحجوزات الواردة
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {!incoming.length && (
            <p className="py-8 text-center text-sm text-muted-foreground">لا حجوزات واردة بعد</p>
          )}
          {incoming.slice(0, 8).map((b) => (
            <div key={b.booking.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
              <div>
                <p className="text-sm font-bold">
                  الطالب: {b.studentName ?? "—"} · {Number(b.booking.amount).toFixed(2)}$
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {new Date(b.booking.scheduledAt).toLocaleString("ar")} · {b.booking.durationMinutes} دقيقة
                </p>
              </div>
              <div className="flex items-center gap-2">
                {b.booking.status === "pending" && (
                  <>
                    <Button
                      size="sm"
                      className="gap-1 rounded-full"
                      onClick={() => respond.mutate({ bookingId: b.booking.id, decision: "confirmed" })}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> قبول
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1 rounded-full text-red-600"
                      onClick={() => respond.mutate({ bookingId: b.booking.id, decision: "cancelled" })}
                    >
                      <XCircle className="h-3.5 w-3.5" /> اعتذار
                    </Button>
                  </>
                )}
                {b.booking.status === "confirmed" && (
                  <>
                    <Button size="sm" variant="outline" className="gap-1 rounded-full" asChild>
                      <a href={b.booking.meetingLink ?? "#"} target="_blank" rel="noreferrer">
                        <Video className="h-3.5 w-3.5" /> بدء الحصة
                      </a>
                    </Button>
                    <Button
                      size="sm"
                      className="rounded-full"
                      onClick={() => complete.mutate({ bookingId: b.booking.id })}
                    >
                      إنهاء واستلام المبلغ
                    </Button>
                  </>
                )}
                {(b.booking.status === "completed" || b.booking.status === "cancelled") && (
                  <Badge variant="secondary">{BOOKING_STATUS_LABELS[b.booking.status]}</Badge>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export default function Dashboard() {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex h-96 items-center justify-center">
          <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
        </div>
      </AppLayout>
    );
  }
  if (!user) {
    navigate("/login");
    return null;
  }
  if (!user.level && user.userType !== "teacher") {
    navigate("/onboarding");
    return null;
  }

  return <AppLayout>{user.userType === "teacher" ? <TeacherDashboard /> : <StudentDashboard />}</AppLayout>;
}
