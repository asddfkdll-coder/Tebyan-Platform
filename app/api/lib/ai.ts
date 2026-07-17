import type { ComparisonResult } from "./arabic";

// ─── Groq Whisper: تحويل الصوت إلى نص ────────────────────────────────────────
// يستخدم النموذج الحقيقي whisper-large-v3 عند توفر GROQ_API_KEY.
// في وضع التطوير بدون مفتاح: تُعاد إشارة واضحة ليستخدم الخادم المحاكاة المحلية.

export class MissingGroqKey extends Error {
  constructor() {
    super("GROQ_API_KEY is not configured");
    this.name = "MissingGroqKey";
  }
}

export async function transcribeWithGroq(
  audio: Blob,
  filename: string,
): Promise<{ text: string }> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new MissingGroqKey();

  const form = new FormData();
  form.append("file", audio, filename);
  form.append("model", "whisper-large-v3");
  form.append("language", "ar");
  form.append("response_format", "json");

  const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });

  if (!res.ok) {
    const detail = await res.text();
    throw new Error(`Groq transcription failed (${res.status}): ${detail}`);
  }
  const data = (await res.json()) as { text: string };
  return { text: data.text ?? "" };
}

// ─── GPT-4o-mini: تحليل الأخطاء وإرشاد التجويد ──────────────────────────────

export async function analyzeWithGPT(input: {
  surahName: string;
  reference: string;
  comparison: ComparisonResult;
}): Promise<string> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return ruleBasedAnalysis(input);

  const wrongWords = input.comparison.words
    .filter((w) => w.status === "wrong")
    .map((w) => `«${w.word}» نُطقت «${w.display}»`)
    .join("، ");
  const missingWords = input.comparison.words
    .filter((w) => w.status === "missing")
    .map((w) => `«${w.word}»`)
    .join("، ");

  const prompt = `أنت معلم تجويد قرآن كريم خبير. حلّل أخطاء تلاوة طالب في سورة ${input.surahName}.
النص المرجعي: ${input.reference}
الكلمات الخاطئة: ${wrongWords || "لا يوجد"}
الكلمات المحذوفة: ${missingWords || "لا يوجد"}
النتيجة: ${input.comparison.score}/100
اكتب تقريراً عربياً موجزاً (4-6 أسطر): أبرز الأخطاء الصوتية/المخارج المحتملة، نصيحة تجويدية محددة، وكلمة تشجيع.`;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      max_tokens: 400,
      temperature: 0.4,
    }),
  });

  if (!res.ok) return ruleBasedAnalysis(input);
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data.choices?.[0]?.message?.content ?? ruleBasedAnalysis(input);
}

/** تحليل محلي قائم على القواعد — يعمل دائماً حتى بدون مفتاح OpenAI */
export function ruleBasedAnalysis(input: {
  surahName: string;
  comparison: ComparisonResult;
}): string {
  const c = input.comparison;
  const lines: string[] = [];

  if (c.score >= 95) {
    lines.push("ما شاء الله، تلاوة ممتازة ومتقنة. حافظ على هذا المستوى.");
  } else if (c.score >= 80) {
    lines.push("تلاوة جيدة جداً مع بعض الأخطاء البسيطة التي تحتاج مراجعة.");
  } else if (c.score >= 60) {
    lines.push("تلاوة مقبولة، لكن تحتاج إلى مزيد من التدريب على المقاطع المشار إليها.");
  } else {
    lines.push("التلاوة تحتاج إلى مراجعة جادة. ننصح بإعادة الاستماع للمقطع ثم المحاولة مجدداً.");
  }

  const wrong = c.words.filter((w) => w.status === "wrong");
  if (wrong.length) {
    const sample = wrong
      .slice(0, 3)
      .map((w) => `«${w.word}» ونُطقت «${w.display}»`)
      .join("، ");
    lines.push(`أخطاء الاستبدال (${wrong.length}): ${sample}. راجع مخارج هذه الحروف.`);
  }
  const missing = c.words.filter((w) => w.status === "missing");
  if (missing.length) {
    lines.push(
      `كلمات أُسقطت (${missing.length}): ${missing
        .slice(0, 4)
        .map((w) => `«${w.word}»`)
        .join("، ")}. انتبه لاكتمال النص أثناء القراءة.`,
    );
  }
  if (c.extra > 0) {
    lines.push(`توجد ${c.extra} كلمات زائدة عن النص — غالباً تكرار أو تلعثم.`);
  }
  lines.push("نصيحة: اقرأ المقطع بتلاوة متأنية (الترتيل) مركزاً على الكلمات الحمراء.");
  return lines.join("\n");
}
