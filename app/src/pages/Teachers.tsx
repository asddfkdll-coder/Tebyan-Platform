import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { BadgeCheck, CalendarClock, GraduationCap, Star, Wallet } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { BOOKING_STATUS_LABELS } from "@contracts/types";
import { errMsg } from "@/lib/errors";

type TeacherRow = {
  profile: {
    id: string;
    userId: string;
    country: string;
    bio: string | null;
    specialties: string[] | null;
    hourlyRate: string;
    rating: string;
    totalSessions: number;
  };
  fullName: string | null;
  avatarUrl: string | null;
};

function BookingDialog({
  teacher,
  open,
  onClose,
}: {
  teacher: TeacherRow | null;
  open: boolean;
  onClose: () => void;
}) {
  const { wallet, refresh } = useAuth();
  const [when, setWhen] = useState("");
  const [duration, setDuration] = useState(60);
  const utils = trpc.useUtils();
  const book = trpc.teachers.createBooking.useMutation({
    onSuccess: async (res) => {
      toast.success(`تم إرسال طلب الحجز (${res.amount.toFixed(2)}$) — بانتظار قبول المعلم`);
      await refresh();
      utils.teachers.myBookings.invalidate();
      onClose();
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  if (!teacher) return null;
  const amount = (Number(teacher.profile.hourlyRate) * duration) / 60;
  const paid = Number(wallet?.paidBalance ?? 0);

  const minDateTime = new Date(Date.now() + 45 * 60 * 1000).toISOString().slice(0, 16);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!when) {
      toast.error("اختر موعد الحصة");
      return;
    }
    book.mutate({
      teacherProfileId: teacher.profile.id,
      scheduledAt: new Date(when).toISOString(),
      durationMinutes: duration,
    });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-brand-600" />
            حجز حصة مع {teacher.fullName}
          </DialogTitle>
          <DialogDescription>
            تُدفع الحصص مع المعلمين من الرصيد المدفوع فقط (وليس من التوكن المجاني)
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="when">موعد الحصة</Label>
            <Input
              id="when"
              type="datetime-local"
              dir="ltr"
              required
              min={minDateTime}
              className="h-12 rounded-xl"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>المدة</Label>
            <div className="grid grid-cols-3 gap-2">
              {[30, 60, 90].map((d) => (
                <button
                  type="button"
                  key={d}
                  onClick={() => setDuration(d)}
                  className={`rounded-xl border-2 py-2.5 text-sm font-bold ${
                    duration === d
                      ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-800/30 dark:text-brand-200"
                      : "border-border text-muted-foreground"
                  }`}
                >
                  {d} دقيقة
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-muted p-4 text-sm">
            <div className="flex justify-between">
              <span>التكلفة ({duration} د × {Number(teacher.profile.hourlyRate).toFixed(0)}$/ساعة)</span>
              <b className="text-brand-700 dark:text-brand-300">{amount.toFixed(2)}$</b>
            </div>
            <div className="mt-1 flex justify-between text-muted-foreground">
              <span>رصيدك المدفوع</span>
              <span>{paid.toFixed(2)}$</span>
            </div>
          </div>

          {paid < amount ? (
            <Button type="button" className="h-12 w-full gap-2 rounded-xl font-bold" asChild>
              <Link to="/wallet" onClick={onClose}>
                <Wallet className="h-5 w-5" />
                رصيدك لا يكفي — اشحن محفظتك أولاً
              </Link>
            </Button>
          ) : (
            <Button type="submit" className="h-12 w-full rounded-xl font-bold" disabled={book.isPending}>
              {book.isPending ? "جارٍ الحجز…" : `تأكيد الحجز والدفع (${amount.toFixed(2)}$)`}
            </Button>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function Teachers() {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const { data: teachers, isLoading: loadingTeachers } = trpc.teachers.directory.useQuery(undefined, {
    enabled: Boolean(user),
  });
  const { data: myBookings } = trpc.teachers.myBookings.useQuery(undefined, { enabled: Boolean(user) });
  const [selected, setSelected] = useState<TeacherRow | null>(null);
  const rate = trpc.teachers.rateBooking.useMutation({
    onSuccess: () => {
      utils.teachers.myBookings.invalidate();
      toast.success("شكراً لتقييمك!");
    },
    onError: (e) => toast.error(errMsg(e)),
  });
  const utils = trpc.useUtils();
  const [ratingBooking, setRatingBooking] = useState<string | null>(null);
  const [stars, setStars] = useState(5);

  if (!isLoading && !user) {
    navigate("/login");
    return null;
  }

  const completedUnrated = (myBookings ?? []).filter(
    (b) => b.role === "student" && b.booking.status === "completed" && !b.booking.rating,
  );

  return (
    <AppLayout>
      <div className="mx-auto max-w-7xl px-4 py-8">
        <div className="mb-8 text-center">
          <h1 className="flex items-center justify-center gap-2 text-3xl font-black text-brand-900 dark:text-brand-50">
            <GraduationCap className="h-8 w-8 text-brand-600" />
            دليل المعلمين المجازين
          </h1>
          <p className="mt-2 text-muted-foreground">
            معلمون مجازون من اليمن وسوريا وفلسطين — حصتك دعمٌ مباشر لأهل العلم في مناطق الصراع
          </p>
        </div>

        {/* تقييم الحصص المنتهية */}
        {completedUnrated.length > 0 && (
          <Card className="mb-6 rounded-2xl border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20">
            <CardContent className="p-4">
              <p className="mb-2 text-sm font-bold">قيّم حصصك المنتهية:</p>
              {completedUnrated.map((b) => (
                <div key={b.booking.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-card p-3">
                  <span className="text-sm">حصة مع {b.teacherName}</span>
                  {ratingBooking === b.booking.id ? (
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button key={s} onClick={() => setStars(s)} aria-label={`${s} نجوم`}>
                          <Star className={`h-5 w-5 ${s <= stars ? "fill-amber-500 text-amber-500" : "text-muted-foreground"}`} />
                        </button>
                      ))}
                      <Button
                        size="sm"
                        className="mr-2 rounded-full"
                        onClick={() => {
                          rate.mutate({ bookingId: b.booking.id, rating: stars });
                          setRatingBooking(null);
                        }}
                      >
                        إرسال
                      </Button>
                    </div>
                  ) : (
                    <Button size="sm" variant="outline" className="rounded-full" onClick={() => setRatingBooking(b.booking.id)}>
                      تقييم
                    </Button>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {loadingTeachers ? (
          <div className="flex h-48 items-center justify-center">
            <span className="h-10 w-10 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {(teachers ?? []).map((t) => (
              <Card key={t.profile.id} className="rounded-3xl transition-shadow hover:shadow-xl">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <Avatar className="h-16 w-16 border-2 border-olive-200 dark:border-olive-700">
                      <AvatarImage src={t.avatarUrl ?? undefined} />
                      <AvatarFallback className="gradient-olive text-2xl font-black text-white">
                        {(t.fullName ?? "م").replace("الشيخ ", "").replace("الأستاذة ", "").slice(0, 1)}
                      </AvatarFallback>
                    </Avatar>
                    <Badge className="rounded-full bg-brand-100 text-brand-800 hover:bg-brand-100 dark:bg-brand-800/40 dark:text-brand-100">
                      {t.profile.country}
                    </Badge>
                  </div>

                  <h3 className="mt-4 flex items-center gap-1.5 text-lg font-bold">
                    {t.fullName}
                    <BadgeCheck className="h-5 w-5 text-brand-600" />
                  </h3>

                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(t.profile.specialties ?? []).map((s) => (
                      <Badge key={s} variant="secondary" className="rounded-full text-[11px]">
                        {s}
                      </Badge>
                    ))}
                  </div>

                  <p className="mt-3 line-clamp-3 text-sm leading-relaxed text-muted-foreground">
                    {t.profile.bio}
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t pt-4">
                    <div className="flex items-center gap-3 text-sm">
                      <span className="flex items-center gap-1 font-bold text-amber-600">
                        <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                        {Number(t.profile.rating).toFixed(1)}
                      </span>
                      <span className="text-xs text-muted-foreground">{t.profile.totalSessions} حصة</span>
                    </div>
                    <span className="text-lg font-black text-brand-700 dark:text-brand-300">
                      {Number(t.profile.hourlyRate).toFixed(0)}$
                      <span className="text-xs font-normal text-muted-foreground"> /ساعة</span>
                    </span>
                  </div>

                  <Button className="mt-4 h-11 w-full rounded-xl font-bold" onClick={() => setSelected(t)}>
                    احجز الآن
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {!loadingTeachers && !(teachers ?? []).length && (
          <p className="py-16 text-center text-muted-foreground">لا يوجد معلمون معتمدون حالياً</p>
        )}

        {/* حجوزاتي */}
        {(myBookings ?? []).filter((b) => b.role === "student").length > 0 && (
          <div className="mt-12">
            <h2 className="mb-4 text-xl font-black text-brand-900 dark:text-brand-50">حجوزاتي</h2>
            <div className="grid gap-3">
              {(myBookings ?? [])
                .filter((b) => b.role === "student")
                .map((b) => (
                  <Card key={b.booking.id} className="rounded-2xl">
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      <div>
                        <p className="font-bold">{b.teacherName}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(b.booking.scheduledAt).toLocaleString("ar")} · {b.booking.durationMinutes} د · {Number(b.booking.amount).toFixed(2)}$
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">{BOOKING_STATUS_LABELS[b.booking.status]}</Badge>
                        {b.booking.status === "confirmed" && (
                          <Button size="sm" className="rounded-full" asChild>
                            <a href={b.booking.meetingLink ?? "#"} target="_blank" rel="noreferrer">
                              دخول الحصة
                            </a>
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>
          </div>
        )}
      </div>

      <BookingDialog teacher={selected} open={Boolean(selected)} onClose={() => setSelected(null)} />
    </AppLayout>
  );
}
