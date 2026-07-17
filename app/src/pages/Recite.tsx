import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  AlertTriangle,
  BookOpenText,
  CheckCircle2,
  ChevronLeft,
  Coins,
  Loader2,
  Mic,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/AppLayout";
import { AudioRecorder, type RecordedAudio } from "@/components/AudioRecorder";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { cn } from "@/lib/utils";
import { errMsg } from "@/lib/errors";

type Phase = "setup" | "record" | "processing" | "result";

interface ComparedWord {
  word: string;
  display?: string;
  status: "correct" | "wrong" | "missing" | "extra";
  refIndex: number | null;
}

interface SubmitResult {
  sessionId: string;
  surahName: string;
  reference: string;
  comparison: {
    words: ComparedWord[];
    totalRef: number;
    correct: number;
    wrong: number;
    missing: number;
    extra: number;
    score: number;
  };
  analysis: string;
  cost: number;
  billedFrom: "free" | "paid" | "mixed";
  balances: { free: number; paid: number };
}

const WORD_STYLES: Record<ComparedWord["status"], string> = {
  correct:
    "bg-olive-100 text-olive-800 border-olive-300 dark:bg-olive-900/30 dark:text-olive-100 dark:border-olive-700",
  wrong:
    "bg-red-100 text-red-800 border-red-300 dark:bg-red-900/30 dark:text-red-100 dark:border-red-700",
  missing:
    "bg-gray-100 text-gray-400 border-gray-300 line-through dark:bg-gray-800/40 dark:text-gray-500 dark:border-gray-600",
  extra:
    "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/30 dark:text-amber-100 dark:border-amber-700",
};

export default function Recite() {
  const { user, isLoading, refresh } = useAuth();
  const navigate = useNavigate();
  const [phase, setPhase] = useState<Phase>("setup");
  const [surahNumber, setSurahNumber] = useState<number>(1);
  const [ayahStart, setAyahStart] = useState(1);
  const [ayahEnd, setAyahEnd] = useState(3);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [simulated, setSimulated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: surahs } = trpc.quran.listSurahs.useQuery();
  const surah = useMemo(() => surahs?.find((s) => s.number === surahNumber), [surahs, surahNumber]);
  const maxAyah = surah?.availableCount ?? 1;

  const { data: ayahRows } = trpc.quran.getAyahs.useQuery(
    { surahNumber, from: ayahStart, to: Math.min(ayahEnd, maxAyah) },
    { enabled: phase !== "result" },
  );

  const precheck = trpc.recitation.precheck.useQuery(
    { surahNumber, ayahStart, ayahEnd: Math.min(ayahEnd, maxAyah) },
    { enabled: phase === "setup" || phase === "record" },
  );

  const submit = trpc.recitation.submit.useMutation();

  if (!isLoading && !user) {
    navigate("/login");
    return null;
  }

  const onSurahChange = (v: string) => {
    const n = Number(v);
    setSurahNumber(n);
    setAyahStart(1);
    const s = surahs?.find((x) => x.number === n);
    setAyahEnd(Math.min(3, s?.availableCount ?? 1));
  };

  const handleRecorded = async (audio: RecordedAudio) => {
    setPhase("processing");
    setError(null);
    try {
      const form = new FormData();
      form.append("audio", audio.blob, `recitation.${audio.ext}`);
      form.append("ext", audio.ext);
      form.append("surahNumber", String(surahNumber));
      form.append("ayahStart", String(ayahStart));
      form.append("ayahEnd", String(Math.min(ayahEnd, maxAyah)));

      const res = await fetch("/api/audio/transcribe", {
        method: "POST",
        body: form,
        credentials: "include",
      });
      const data = (await res.json()) as { text?: string; simulated?: boolean; error?: string };
      if (!res.ok || !data.text) {
        throw new Error(data.error || "فشل تفريغ الصوت");
      }
      setSimulated(Boolean(data.simulated));

      const out = await submit.mutateAsync({
        surahNumber,
        ayahStart,
        ayahEnd: Math.min(ayahEnd, maxAyah),
        transcribedText: data.text,
        simulated: Boolean(data.simulated),
      });
      setResult(out as SubmitResult);
      setPhase("result");
      await refresh();
    } catch (e) {
      setError(errMsg(e));
      setPhase("setup");
      toast.error(errMsg(e));
    }
  };

  const cost = precheck.data?.cost ?? 0;
  const canAfford = precheck.data?.canAfford ?? false;

  return (
    <AppLayout>
      <div className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-black text-brand-900 dark:text-brand-50">
              <Mic className="h-6 w-6 text-brand-600" />
              غرفة التسميع الآلي
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              اختر المقطع، سجّل تلاوتك، واحصل على تقرير فوري ملوّن
            </p>
          </div>
          {phase === "result" && (
            <Button variant="outline" className="gap-1 rounded-full" onClick={() => { setPhase("setup"); setResult(null); }}>
              <RotateCcw className="h-4 w-4" /> جلسة جديدة
            </Button>
          )}
        </div>

        {error && (
          <Alert variant="destructive" className="mb-4 rounded-2xl">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {phase !== "result" && (
          <div className="grid gap-4 lg:grid-cols-5">
            {/* الإعداد */}
            <Card className="rounded-3xl lg:col-span-2">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base font-bold">
                  <BookOpenText className="h-5 w-5 text-brand-600" />
                  اختيار المقطع
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-bold">السورة</label>
                  <Select value={String(surahNumber)} onValueChange={onSurahChange} disabled={phase === "processing"}>
                    <SelectTrigger className="h-12 rounded-xl">
                      <SelectValue placeholder="اختر السورة" />
                    </SelectTrigger>
                    <SelectContent>
                      {surahs?.map((s) => (
                        <SelectItem key={s.number} value={String(s.number)}>
                          {s.number}. سورة {s.nameAr} ({s.availableCount} آيات)
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold">من الآية</label>
                    <Select value={String(ayahStart)} onValueChange={(v) => { const n = Number(v); setAyahStart(n); if (ayahEnd < n) setAyahEnd(n); }} disabled={phase === "processing"}>
                      <SelectTrigger className="h-12 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: maxAyah }, (_, i) => i + 1).map((n) => (
                          <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-bold">إلى الآية</label>
                    <Select value={String(Math.min(ayahEnd, maxAyah))} onValueChange={(v) => setAyahEnd(Number(v))} disabled={phase === "processing"}>
                      <SelectTrigger className="h-12 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: maxAyah - ayahStart + 1 }, (_, i) => ayahStart + i).map((n) => (
                          <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* بطاقة التكلفة */}
                <div className={cn(
                  "rounded-2xl border-2 p-4",
                  canAfford ? "border-olive-200 bg-olive-50 dark:border-olive-800 dark:bg-olive-900/20" : "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20",
                )}>
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 font-bold">
                      <Coins className="h-4 w-4 text-olive-600" />
                      تكلفة الجلسة
                    </span>
                    <span className="text-lg font-black">{cost} توكن</span>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                    <p>سيُخصم من رصيدك المجاني أولاً ({(precheck.data?.freeBalance ?? 0).toFixed(0)} متبقٍ)</p>
                    {precheck.data?.billedFrom !== "free" && (
                      <p>ثم من المدفوع ({(precheck.data?.paidBalance ?? 0).toFixed(2)}$)</p>
                    )}
                  </div>
                  {!canAfford && (
                    <Button size="sm" className="mt-3 w-full rounded-xl" asChild>
                      <Link to="/wallet">اشحن محفظتك للمتابعة</Link>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* النص + التسجيل */}
            <Card className="rounded-3xl lg:col-span-3">
              <CardContent className="space-y-6 p-6">
                <div className="rounded-2xl border border-brand-100 bg-brand-50/50 p-5 text-center dark:border-brand-800 dark:bg-brand-900/20">
                  <p className="mb-2 text-xs font-bold text-brand-600 dark:text-brand-300">
                    سورة {surah?.nameAr} · الآيات {ayahStart}–{Math.min(ayahEnd, maxAyah)}
                  </p>
                  <p className="font-quran text-xl leading-loose text-brand-900 dark:text-brand-50 md:text-2xl">
                    {ayahRows?.length
                      ? ayahRows.map((a) => (
                          <span key={a.id}>
                            {a.textUthmani}
                            <span className="mx-1 text-brand-500">﴿{a.ayahNumber.toLocaleString("ar-EG")}﴾</span>
                          </span>
                        ))
                      : "…"}
                  </p>
                </div>

                {phase === "processing" ? (
                  <div className="flex flex-col items-center gap-4 py-8">
                    <Loader2 className="h-12 w-12 animate-spin text-brand-600" />
                    <div className="text-center">
                      <p className="font-bold">يستمع Whisper إلى تلاوتك…</p>
                      <p className="text-sm text-muted-foreground">تفريغ الصوت ثم المقارنة كلمةً كلمة</p>
                    </div>
                  </div>
                ) : (
                  <AudioRecorder
                    disabled={!canAfford}
                    onRecorded={handleRecorded}
                  />
                )}

                <p className="text-center text-[11px] text-muted-foreground">
                  يُضغط الصوت بصيغة WebM/Opus قبل الإرسال · الصيغ المدعومة: webm, mp3, wav, m4a, mp4
                </p>
              </CardContent>
            </Card>
          </div>
        )}

        {/* النتيجة */}
        {phase === "result" && result && (
          <div className="space-y-4">
            {simulated && (
              <Alert className="rounded-2xl border-amber-300 bg-amber-50 dark:bg-amber-900/20">
                <Sparkles className="h-4 w-4 text-amber-600" />
                <AlertDescription className="text-amber-800 dark:text-amber-100">
                  وضع التطوير: لم يُضبط GROQ_API_KEY، فولّد الخادم تفريغاً محاكى من النص المرجعي لاختبار المنظومة كاملة. في الإنتاج يُفرَّغ صوتك الحقيقي عبر whisper-large-v3.
                </AlertDescription>
              </Alert>
            )}

            <Card className="overflow-hidden rounded-3xl">
              <div className="gradient-brand p-6 text-center text-white">
                <p className="text-sm text-white/80">نتيجتك في سورة {result.surahName}</p>
                <p className="mt-1 text-6xl font-black tabular-nums">{result.comparison.score.toFixed(0)}%</p>
                <div className="mx-auto mt-3 grid max-w-md grid-cols-4 gap-2 text-center text-xs">
                  <span className="rounded-full bg-white/15 px-2 py-1">✓ صحيح: {result.comparison.correct}</span>
                  <span className="rounded-full bg-white/15 px-2 py-1">✗ خطأ: {result.comparison.wrong}</span>
                  <span className="rounded-full bg-white/15 px-2 py-1">— مفقود: {result.comparison.missing}</span>
                  <span className="rounded-full bg-white/15 px-2 py-1">+ زائد: {result.comparison.extra}</span>
                </div>
              </div>

              <CardContent className="space-y-6 p-6">
                {/* الكلمات الملونة */}
                <div>
                  <h3 className="mb-3 flex items-center gap-2 font-bold">
                    <CheckCircle2 className="h-5 w-5 text-olive-600" />
                    تلاوتك كلمةً كلمة
                  </h3>
                  <div className="flex flex-wrap gap-1.5 rounded-2xl border bg-muted/40 p-4">
                    {result.comparison.words.map((w, i) => (
                      <span
                        key={i}
                        title={w.status === "wrong" ? `نطقتها: ${w.display}` : w.status === "extra" ? "كلمة زائدة عن النص" : undefined}
                        className={cn("rounded-lg border px-2 py-1 font-quran text-lg", WORD_STYLES[w.status])}
                      >
                        {w.word}
                        {w.status === "wrong" && w.display && (
                          <span className="mr-1 text-xs opacity-70">← {w.display}</span>
                        )}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-olive-300" /> صحيح</span>
                    <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-red-300" /> خطأ (مرر لترى نطقك)</span>
                    <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-gray-300" /> مفقود</span>
                    <span className="flex items-center gap-1"><span className="h-3 w-3 rounded bg-amber-300" /> زائد</span>
                  </div>
                </div>

                {/* التحليل */}
                <div className="rounded-2xl border border-brand-100 bg-brand-50/50 p-5 dark:border-brand-800 dark:bg-brand-900/20">
                  <h3 className="mb-2 flex items-center gap-2 font-bold text-brand-800 dark:text-brand-100">
                    <Sparkles className="h-5 w-5" />
                    تحليل المعلم الآلي
                  </h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed">{result.analysis}</p>
                </div>

                {/* الفاتورة */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-muted p-4 text-sm">
                  <span className="flex items-center gap-2">
                    <Coins className="h-4 w-4 text-olive-600" />
                    خُصم <b>{result.cost} توكن</b>
                    {result.billedFrom === "free" && "من رصيدك المجاني"}
                    {result.billedFrom === "paid" && "من رصيدك المدفوع"}
                    {result.billedFrom === "mixed" && "من الرصيدين معاً"}
                  </span>
                  <span className="text-muted-foreground">
                    المتبقي — مجاني: <b>{result.balances.free.toFixed(0)}</b> · مدفوع: <b>{result.balances.paid.toFixed(2)}$</b>
                  </span>
                </div>

                <Progress value={result.comparison.score} className="h-3" />

                <div className="flex gap-3">
                  <Button className="h-12 flex-1 gap-2 rounded-xl font-bold" onClick={() => { setPhase("setup"); setResult(null); }}>
                    <ChevronLeft className="h-4 w-4" />
                    تسميع مقطع آخر
                  </Button>
                  <Button variant="outline" className="h-12 flex-1 gap-2 rounded-xl font-bold" asChild>
                    <Link to="/dashboard">
                      <XCircle className="hidden" />
                      العودة للوحة التحكم
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
