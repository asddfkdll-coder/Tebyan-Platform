// محرك التطبيع والمقارنة النصية للعربية — يعمل محلياً بالكامل

const DIACRITICS =
  /[ً-ْٰۖ-ۜ۟-۪ۨ-ۭـ]/g;

/** تطبيع نص عربي للمقارنة العادلة */
export function normalizeArabic(input: string): string {
  return input
    .replace(DIACRITICS, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[،؛؟!.:\-—()"«»\[\]{}0-9٠-٩]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function tokenize(input: string): string[] {
  const n = normalizeArabic(input);
  return n.length ? n.split(" ") : [];
}

export type WordStatus = "correct" | "wrong" | "missing" | "extra";

export interface ComparedWord {
  word: string; // الكلمة كما وردت في النص المرجعي (أو المنطوق للزائدة)
  display?: string; // ما نطقه الطالب عند الخطأ
  status: WordStatus;
  refIndex: number | null; // موقعها في النص المرجعي
}

export interface ComparisonResult {
  words: ComparedWord[]; // مرتبة حسب النص المرجعي مع إدراج الزوائد في مكانها
  totalRef: number;
  correct: number;
  wrong: number;
  missing: number;
  extra: number;
  score: number; // 0-100
}

/**
 * مقارنة تلاوة الطالب بالنص المرجعي على مستوى الكلمات
 * باستخدام محاذاة LCS (أطول تسلسل مشترك)
 */
export function compareRecitation(
  reference: string,
  recited: string,
): ComparisonResult {
  const refWords = reference.replace(DIACRITICS, "").split(/\s+/).filter(Boolean);
  const refNorm = tokenize(reference);
  const recNorm = tokenize(recited);

  const m = refNorm.length;
  const n = recNorm.length;

  // جدول LCS
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] =
        refNorm[i] === recNorm[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  // استرجاع المحاذاة
  type Op =
    | { kind: "match"; i: number; j: number }
    | { kind: "sub"; i: number; j: number }
    | { kind: "del"; i: number }
    | { kind: "ins"; j: number };

  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (refNorm[i] === recNorm[j]) {
      ops.push({ kind: "match", i, j });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      // حذف من المرجع... لكن قد يكون استبدالاً؛ نقرر لاحقاً بدمج del+ins متجاورتين
      ops.push({ kind: "del", i });
      i++;
    } else {
      ops.push({ kind: "ins", j });
      j++;
    }
  }
  while (i < m) ops.push({ kind: "del", i: i++ });
  while (j < n) ops.push({ kind: "ins", j: j++ });

  // دمج (del يليها ins أو العكس) إلى substitution
  const merged: Op[] = [];
  for (let k = 0; k < ops.length; k++) {
    const cur = ops[k];
    const next = ops[k + 1];
    if (cur.kind === "del" && next?.kind === "ins") {
      merged.push({ kind: "sub", i: cur.i, j: next.j });
      k++;
    } else if (cur.kind === "ins" && next?.kind === "del") {
      merged.push({ kind: "sub", i: next.i, j: cur.j });
      k++;
    } else {
      merged.push(cur);
    }
  }

  const words: ComparedWord[] = [];
  let correct = 0;
  let wrong = 0;
  let missing = 0;
  let extra = 0;

  for (const op of merged) {
    if (op.kind === "match") {
      correct++;
      words.push({ word: refWords[op.i], status: "correct", refIndex: op.i });
    } else if (op.kind === "sub") {
      wrong++;
      words.push({
        word: refWords[op.i],
        display: recNorm[op.j],
        status: "wrong",
        refIndex: op.i,
      });
    } else if (op.kind === "del") {
      missing++;
      words.push({ word: refWords[op.i], status: "missing", refIndex: op.i });
    } else {
      extra++;
      words.push({ word: recNorm[op.j], status: "extra", refIndex: null });
    }
  }

  // النتيجة: صحيح - جزاء بسيط على الزوائد
  const raw = m === 0 ? 0 : ((correct + wrong * 0.25) / m) * 100;
  const penalty = Math.min(10, extra * 1.5);
  const score = Math.max(0, Math.min(100, Math.round((raw - penalty) * 10) / 10));

  return {
    words,
    totalRef: m,
    correct,
    wrong,
    missing,
    extra,
    score,
  };
}

/** توليد تلاوة محاكاة واقعية (وضع التطوير فقط — عند غياب مفتاح Groq) */
export function simulateTranscription(reference: string, seed: number): string {
  const words = reference.split(/\s+/).filter(Boolean);
  const rand = mulberry32(seed);
  const out: string[] = [];
  for (const w of words) {
    const r = rand();
    if (r < 0.82) {
      out.push(w); // نطق صحيح
    } else if (r < 0.9) {
      continue; // إسقاط الكلمة
    } else if (r < 0.97) {
      out.push(mutateWord(w, rand)); // استبدال
    } else {
      out.push(w);
      out.push(w); // تكرار (تلعثم)
    }
  }
  return out.join(" ");
}

function mutateWord(w: string, rand: () => number): string {
  const groups = [
    ["ا", "ع", "ه"],
    ["س", "ص", "ث"],
    ["ت", "ط"],
    ["د", "ض", "ذ"],
    ["ح", "خ", "ه"],
    ["ق", "ك"],
    ["ب", "م", "ن"],
    ["ر", "ل"],
  ];
  const chars = w.split("");
  const idx = Math.floor(rand() * chars.length);
  const g = groups.find((grp) => grp.includes(chars[idx]));
  if (g) chars[idx] = g[Math.floor(rand() * g.length)];
  else chars[idx] = "ا";
  return chars.join("");
}

function mulberry32(a: number): () => number {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
