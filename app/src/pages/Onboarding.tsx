import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Award, GraduationCap, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import { GOALS, LEVELS, SPECIALTIES, TEACHER_COUNTRIES, FREE_SIGNUP_TOKENS } from "@contracts/types";
import { errMsg } from "@/lib/errors";

function StudentForm() {
  const navigate = useNavigate();
  const [level, setLevel] = useState<"beginner" | "intermediate" | "advanced">("beginner");
  const [goal, setGoal] = useState<string>(GOALS[0]);
  const complete = trpc.auth.completeProfile.useMutation({
    onSuccess: () => {
      toast.success("تم حفظ ملفك — لنبدأ رحلة الإتقان!");
      navigate("/dashboard");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        complete.mutate({ level, goal });
      }}
      className="space-y-6"
    >
      <div className="space-y-3">
        <Label className="text-base font-bold">ما مستواك في التلاوة؟</Label>
        <div className="grid grid-cols-3 gap-3">
          {LEVELS.map((l) => (
            <button
              type="button"
              key={l.value}
              onClick={() => setLevel(l.value)}
              className={cn(
                "rounded-2xl border-2 py-3 font-bold transition-all",
                level === l.value
                  ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-800/30 dark:text-brand-200"
                  : "border-border text-muted-foreground hover:border-brand-300",
              )}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        <Label className="text-base font-bold">ما هدفك من تِبيان؟</Label>
        <div className="grid gap-2 sm:grid-cols-2">
          {GOALS.map((g) => (
            <button
              type="button"
              key={g}
              onClick={() => setGoal(g)}
              className={cn(
                "rounded-2xl border-2 px-4 py-3 text-sm font-bold transition-all",
                goal === g
                  ? "border-olive-500 bg-olive-50 text-olive-700 dark:bg-olive-800/30 dark:text-olive-200"
                  : "border-border text-muted-foreground hover:border-olive-300",
              )}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <Button type="submit" className="h-12 w-full rounded-xl text-base font-bold" disabled={complete.isPending}>
        حفظ والانتقال للوحة التحكم
      </Button>
    </form>
  );
}

function TeacherForm() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [bio, setBio] = useState("");
  const [country, setCountry] = useState<(typeof TEACHER_COUNTRIES)[number]>("اليمن");
  const [hourlyRate, setHourlyRate] = useState("10");
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [certs, setCerts] = useState<{ name: string; url: string }[]>([{ name: "", url: "" }]);

  const apply = trpc.teachers.submitApplication.useMutation({
    onSuccess: async () => {
      await refresh();
      toast.success("تم إرسال طلبك — سنراجع شهاداتك ونرد خلال 48 ساعة");
      navigate("/dashboard");
    },
    onError: (e) => toast.error(errMsg(e)),
  });

  const toggleSpec = (s: string) =>
    setSpecialties((prev) => (prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const certificates = certs.filter((c) => c.name.trim() && c.url.trim());
    apply.mutate({
      bio,
      country,
      hourlyRate: Number(hourlyRate),
      specialties,
      certificates,
    });
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor="bio">نبذة عنك وخبراتك (20 حرفاً على الأقل)</Label>
        <Textarea
          id="bio"
          required
          minLength={20}
          rows={4}
          className="rounded-xl"
          placeholder="إجازاتك، سنوات خبرتك، أسلوبك في التدريس…"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>البلد</Label>
          <div className="grid grid-cols-3 gap-2">
            {TEACHER_COUNTRIES.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setCountry(c)}
                className={cn(
                  "rounded-xl border-2 py-2.5 text-sm font-bold",
                  country === c
                    ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-800/30 dark:text-brand-200"
                    : "border-border text-muted-foreground",
                )}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rate">سعر الساعة (بالدولار)</Label>
          <Input
            id="rate"
            type="number"
            min={1}
            max={200}
            dir="ltr"
            required
            className="h-11 rounded-xl text-left"
            value={hourlyRate}
            onChange={(e) => setHourlyRate(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>تخصصاتك</Label>
        <div className="flex flex-wrap gap-2">
          {SPECIALTIES.map((s) => (
            <button
              type="button"
              key={s}
              onClick={() => toggleSpec(s)}
              className={cn(
                "rounded-full border-2 px-4 py-1.5 text-sm font-bold",
                specialties.includes(s)
                  ? "border-olive-500 bg-olive-50 text-olive-700 dark:bg-olive-800/30 dark:text-olive-200"
                  : "border-border text-muted-foreground",
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label>الشهادات والإجازات (اسم + رابط)</Label>
        {certs.map((c, i) => (
          <div key={i} className="flex gap-2">
            <Input
              placeholder="اسم الشهادة"
              className="rounded-xl"
              value={c.name}
              onChange={(e) =>
                setCerts((prev) => prev.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))
              }
            />
            <Input
              placeholder="رابط الملف"
              dir="ltr"
              className="rounded-xl text-left"
              value={c.url}
              onChange={(e) =>
                setCerts((prev) => prev.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))
              }
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0"
              onClick={() => setCerts((prev) => prev.filter((_, j) => j !== i))}
              disabled={certs.length === 1}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1 rounded-xl"
          onClick={() => setCerts((prev) => [...prev, { name: "", url: "" }])}
        >
          <Plus className="h-4 w-4" /> إضافة شهادة
        </Button>
      </div>

      <Button type="submit" className="h-12 w-full gap-2 rounded-xl text-base font-bold" disabled={apply.isPending}>
        <GraduationCap className="h-5 w-5" />
        إرسال طلب الانضمام
      </Button>
      {apply.error && <p className="text-sm text-red-600">{apply.error.message}</p>}
    </form>
  );
}

export default function Onboarding() {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();

  if (!isLoading && !user) {
    navigate("/login");
    return null;
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-2xl px-4 py-12">
        <div className="mb-8 text-center">
          <Badge className="mb-3 gap-1 rounded-full bg-olive-100 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100">
            <Sparkles className="h-3.5 w-3.5" />
            رصيدك المجاني ({FREE_SIGNUP_TOKENS} توكن) بانتظارك في المحفظة
          </Badge>
          <h1 className="text-3xl font-black text-brand-900 dark:text-brand-50">
            {user?.userType === "teacher" ? "طلب الانضمام كمعلم" : "أكمل ملفك الشخصي"}
          </h1>
          <p className="mt-2 text-muted-foreground">
            {user?.userType === "teacher"
              ? "شاركنا إجازاتك وخبراتك ليبدأ فريقنا المراجعة"
              : "خطوة أخيرة لنخصص لك التجربة المثالية"}
          </p>
        </div>

        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              {user?.userType === "teacher" ? (
                <GraduationCap className="h-5 w-5 text-brand-600" />
              ) : (
                <Award className="h-5 w-5 text-brand-600" />
              )}
              {user?.userType === "teacher" ? "بيانات الاعتماد" : "مستواك وهدفك"}
            </CardTitle>
          </CardHeader>
          <CardContent>{user?.userType === "teacher" ? <TeacherForm /> : <StudentForm />}</CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
