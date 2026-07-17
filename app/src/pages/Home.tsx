import { Link } from "react-router";
import {
  ArrowLeft,
  BadgeCheck,
  BookOpenText,
  Coins,
  CreditCard,
  GraduationCap,
  Mic,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
  Waves,
  Zap,
} from "lucide-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { FREE_SIGNUP_TOKENS } from "@contracts/types";

function Waveform({ bars = 28 }: { bars?: number }) {
  return (
    <div className="flex h-12 items-center justify-center gap-1" aria-hidden>
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          className="wave-bar w-1 rounded-full bg-gradient-to-t from-brand-500 to-olive-400"
          style={{
            height: `${18 + Math.abs(Math.sin(i * 1.7)) * 70}%`,
            animationDelay: `${i * 0.08}s`,
          }}
        />
      ))}
    </div>
  );
}

const FEATURES = [
  {
    icon: Mic,
    title: "التسميع الآلي بالذكاء الاصطناعي",
    desc: "سجّل تلاوتك، وخلال ثوانٍ يحوّل Whisper صوتك إلى نص ويقارنه بالآيات كلمةً كلمة: صحيح، خطأ، أو مفقود.",
    color: "bg-brand-100 text-brand-700 dark:bg-brand-800/40 dark:text-brand-200",
  },
  {
    icon: GraduationCap,
    title: "معلمون مجازون من قلب الميدان",
    desc: "احجز حصصاً مباشرة مع معلمين مجازين من اليمن وسوريا وفلسطين — علمٌ أصيل ودخلٌ يصل أهله.",
    color: "bg-olive-100 text-olive-700 dark:bg-olive-800/40 dark:text-olive-200",
  },
  {
    icon: Wallet,
    title: "محفظة برصيد مجاني يبدأ رحلتك",
    desc: `فور تسجيلك تصلك ${FREE_SIGNUP_TOKENS} توكن مجانية للتسميع الآلي، مع طرق دفع محلية ودولية للشحن.`,
    color: "bg-amber-100 text-amber-700 dark:bg-amber-800/30 dark:text-amber-200",
  },
];

const STEPS = [
  { n: "١", title: "أنشئ حسابك", desc: "بضغطة Google أو بريدك — ويُودع رصيدك المجاني فوراً" },
  { n: "٢", title: "اختر السورة والآيات", desc: "من جزء عمّ والفاتحة، مع عرض التكلفة قبل البدء" },
  { n: "٣", title: "سجّل واحصل على تقريرك", desc: "تلوين الكلمات + تحليل تجويدي + خصم من رصيدك المجاني أولاً" },
];

const TEACHERS_PREVIEW = [
  { name: "الشيخ عبدالرحمن الحميري", country: "اليمن", rate: 8, rating: 4.9, tag: "إجازة بالسند" },
  { name: "الشيخ أبو بكر الشامي", country: "سوريا", rate: 10, rating: 4.8, tag: "حفظ وقراءات" },
  { name: "الأستاذة مريم القدسية", country: "فلسطين", rate: 7, rating: 5.0, tag: "تأسيس وأطفال" },
];

export default function Home() {
  const { isAuthenticated } = useAuth();
  const ctaTo = isAuthenticated ? "/dashboard" : "/register";

  return (
    <AppLayout>
      {/* البطل */}
      <section className="pattern-islamic relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 -z-10 h-72 gradient-brand opacity-10 dark:opacity-25" />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 md:grid-cols-2 md:py-24">
          <div className="text-center md:text-right">
            <Badge className="mb-4 gap-1 rounded-full bg-olive-100 px-3 py-1 text-olive-800 hover:bg-olive-100 dark:bg-olive-800/40 dark:text-olive-100">
              <Sparkles className="h-3.5 w-3.5" />
              هدية التسجيل: {FREE_SIGNUP_TOKENS} توكن مجاني
            </Badge>
            <h1 className="text-balance text-4xl font-black leading-tight text-brand-900 dark:text-brand-50 md:text-5xl">
              أتقِن تلاوتك…
              <span className="block text-brand-600 dark:text-brand-300">
                بذكاءٍ يصغي ويصحّح
              </span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground md:mx-0">
              تِبيان منصة هجينة: تصحيح فوري لتلاوتك بالذكاء الاصطناعي الصوتي،
              وحصص متقدمة مع معلمين مجازين من اليمن وسوريا وفلسطين.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row md:justify-start sm:justify-center">
              <Button size="lg" className="h-12 w-full gap-2 rounded-full px-8 text-base sm:w-auto" asChild>
                <Link to={ctaTo}>
                  ابدأ مجاناً الآن
                  <ArrowLeft className="h-4 w-4" />
                </Link>
              </Button>
              <Button size="lg" variant="outline" className="h-12 w-full gap-2 rounded-full px-8 text-base sm:w-auto" asChild>
                <Link to="/teachers">
                  <GraduationCap className="h-5 w-5" />
                  تعرّف على المعلمين
                </Link>
              </Button>
            </div>
            <div className="mt-8 flex items-center justify-center gap-6 text-sm text-muted-foreground md:justify-start">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-brand-600" /> دفع آمن
              </span>
              <span className="flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-brand-600" /> نتيجة فورية
              </span>
              <span className="flex items-center gap-1.5">
                <BadgeCheck className="h-4 w-4 text-brand-600" /> معلمون مجازون
              </span>
            </div>
          </div>

          <div className="relative">
            <Card className="overflow-hidden rounded-3xl border-brand-100 shadow-2xl shadow-brand-900/10 dark:border-brand-800">
              <div className="gradient-brand p-8 text-center text-white">
                <img
                  src="/brand/logo-full.png"
                  alt="تبيان — Tibyan AI"
                  className="mx-auto h-40 w-auto rounded-2xl bg-white/95 p-3 object-contain"
                />
                <Waveform />
                <p className="mt-2 text-sm text-white/85">صوتك… يُسمع ويُصحَّح</p>
              </div>
              <CardContent className="grid grid-cols-3 divide-x divide-x-reverse divide-border p-0 text-center">
                {[
                  { v: "68+", l: "آية للتسميع" },
                  { v: "3", l: "دول للمعلمين" },
                  { v: `${FREE_SIGNUP_TOKENS}`, l: "توكن هدية" },
                ].map((s) => (
                  <div key={s.l} className="py-5">
                    <p className="text-2xl font-black text-brand-700 dark:text-brand-300">{s.v}</p>
                    <p className="text-xs text-muted-foreground">{s.l}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* كيف يعمل */}
      <section className="mx-auto max-w-7xl px-4 py-16">
        <h2 className="text-center text-3xl font-black text-brand-900 dark:text-brand-50">
          كيف تعمل المنصة؟
        </h2>
        <p className="mt-2 text-center text-muted-foreground">ثلاث خطوات تفصلك عن أول تقرير تصحيح</p>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {STEPS.map((s) => (
            <Card key={s.n} className="rounded-2xl transition-shadow hover:shadow-lg">
              <CardContent className="p-6 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-600 text-xl font-black text-white">
                  {s.n}
                </span>
                <h3 className="mt-4 text-lg font-bold">{s.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{s.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* الميزات */}
      <section className="bg-secondary/60 py-16 dark:bg-secondary/20">
        <div className="mx-auto max-w-7xl px-4">
          <h2 className="text-center text-3xl font-black text-brand-900 dark:text-brand-50">
            ثلاث ركائز… منصة واحدة
          </h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {FEATURES.map((f) => (
              <Card key={f.title} className="rounded-2xl border-0 shadow-md">
                <CardContent className="p-6">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${f.color}`}>
                    <f.icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-4 text-lg font-bold">{f.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* المعلمون */}
      <section className="mx-auto max-w-7xl px-4 py-16">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-3xl font-black text-brand-900 dark:text-brand-50">معلمونا المجازون</h2>
            <p className="mt-2 text-muted-foreground">
              علمٌ يصلك من حيث يحتاجه أهله — حصصك تدعم معلمين في مناطق الصراع
            </p>
          </div>
          <Button variant="ghost" className="hidden gap-1 sm:flex" asChild>
            <Link to="/teachers">
              الدليل الكامل <ArrowLeft className="h-4 w-4" />
            </Link>
          </Button>
        </div>
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {TEACHERS_PREVIEW.map((t) => (
            <Card key={t.name} className="rounded-2xl transition-shadow hover:shadow-lg">
              <CardContent className="p-6">
                <div className="flex items-start justify-between">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full gradient-olive text-xl font-black text-white">
                    {t.name.replace("الشيخ ", "").replace("الأستاذة ", "").slice(0, 1)}
                  </span>
                  <Badge variant="secondary" className="rounded-full">{t.country}</Badge>
                </div>
                <h3 className="mt-4 font-bold">{t.name}</h3>
                <p className="text-xs text-muted-foreground">{t.tag}</p>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="flex items-center gap-1 font-bold text-amber-600">
                    <Star className="h-4 w-4 fill-amber-500 text-amber-500" /> {t.rating}
                  </span>
                  <span className="font-bold text-brand-700 dark:text-brand-300">{t.rate}$ / ساعة</span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* الرصيد المجاني + الدفع */}
      <section className="mx-auto max-w-7xl px-4 pb-20">
        <div className="overflow-hidden rounded-3xl gradient-brand">
          <div className="grid items-center gap-8 p-8 text-white md:grid-cols-2 md:p-12">
            <div>
              <h2 className="text-3xl font-black">ابدأ بـ {FREE_SIGNUP_TOKENS} توكن… على حسابنا</h2>
              <p className="mt-3 leading-relaxed text-white/85">
                كل حساب جديد يُرصَّد تلقائياً بـ {FREE_SIGNUP_TOKENS} توكن مجانية (لا تنتهي صلاحيتها)
                لجلسات التسميع الآلي. وعند الحاجة للمزيد: Stripe، بنك الكريمي، ومحفظة جوالي بانتظارك.
              </p>
              <Button size="lg" variant="secondary" className="mt-6 h-12 gap-2 rounded-full px-8 font-bold" asChild>
                <Link to={ctaTo}>
                  <Coins className="h-5 w-5" />
                  احصل على رصيدك المجاني
                </Link>
              </Button>
            </div>
            <div className="grid gap-3">
              {[
                { icon: CreditCard, name: "Stripe — بطاقات دولية", note: "Visa · Mastercard · Apple Pay · Google Pay" },
                { icon: Wallet, name: "بنك الكريمي — اليمن", note: "تحويل محلي + رفع الإيصال" },
                { icon: Waves, name: "محفظة جوالي — اليمن", note: "تحويل فوري من جوالك" },
              ].map((p) => (
                <div key={p.name} className="flex items-center gap-4 rounded-2xl bg-white/10 p-4 backdrop-blur">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/20">
                    <p.icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-bold">{p.name}</p>
                    <p className="text-xs text-white/75">{p.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <p className="mt-10 flex items-center justify-center gap-2 text-center text-sm text-muted-foreground">
          <BookOpenText className="h-4 w-4 text-brand-600" />
          «خيركم من تعلّم القرآن وعلّمه»
        </p>
      </section>
    </AppLayout>
  );
}
