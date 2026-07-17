import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, Square, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface RecordedAudio {
  blob: Blob;
  ext: string;
  seconds: number;
}

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];

function pickMime(): { mime: string; ext: string } {
  if (typeof MediaRecorder === "undefined") return { mime: "", ext: "webm" };
  for (const m of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(m)) {
      const ext = m.includes("mp4") ? "mp4" : m.includes("ogg") ? "ogg" : "webm";
      return { mime: m, ext };
    }
  }
  return { mime: "", ext: "webm" };
}

export function AudioRecorder({
  onRecorded,
  disabled,
}: {
  onRecorded: (audio: RecordedAudio) => void;
  disabled?: boolean;
}) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number>(0);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    audioCtxRef.current?.close().catch(() => undefined);
    cancelAnimationFrame(rafRef.current);
    timerRef.current = null;
    audioCtxRef.current = null;
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const startLevelMeter = (stream: MediaStream) => {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setLevel(Math.min(1, avg / 90));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // المقياس البصري تجميلي — نتجاهل فشله
    }
  };

  const start = async () => {
    setMicError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const { mime, ext } = pickMime();
      const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        cleanup();
        setRecording(false);
        onRecorded({ blob, ext, seconds });
      };
      recorder.start(250);
      startLevelMeter(stream);
      setSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setMicError("تعذّر الوصول للمايكروفون — اسمح بالوصول من إعدادات المتصفح ثم حاول مجدداً");
    }
  };

  const stop = () => {
    recorderRef.current?.stop();
  };

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="relative">
        <button
          type="button"
          onClick={recording ? stop : start}
          disabled={disabled}
          aria-label={recording ? "إيقاف التسجيل" : "بدء التسجيل"}
          className={cn(
            "flex h-24 w-24 items-center justify-center rounded-full text-white shadow-xl transition-all active:scale-95 disabled:opacity-40",
            recording ? "bg-red-600 recording-pulse" : "gradient-brand hover:scale-105",
          )}
        >
          {recording ? <Square className="h-9 w-9" /> : <Mic className="h-10 w-10" />}
        </button>
        {recording && (
          <span className="absolute -bottom-2 right-1/2 translate-x-1/2 rounded-full bg-red-600 px-3 py-0.5 text-xs font-bold text-white tabular-nums">
            {mm}:{ss}
          </span>
        )}
      </div>

      {recording && (
        <div className="flex h-8 items-end gap-1" aria-hidden>
          {Array.from({ length: 16 }).map((_, i) => (
            <span
              key={i}
              className="w-1.5 rounded-full bg-red-500 transition-all duration-100"
              style={{ height: `${8 + level * 24 * (0.4 + Math.abs(Math.sin(i * 1.3 + seconds)))}px` }}
            />
          ))}
        </div>
      )}

      <p className="text-sm font-bold text-muted-foreground">
        {recording ? "جارٍ التسجيل… اضغط للإيقاف عند الانتهاء" : "اضغط وابدأ التلاوة"}
      </p>

      {micError && (
        <div className="flex items-center gap-2 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-200">
          <RotateCcw className="h-4 w-4" />
          {micError}
        </div>
      )}
      {!recording && (
        <Button variant="ghost" size="sm" onClick={start} disabled={disabled} className="rounded-full">
          إعادة التسجيل
        </Button>
      )}
    </div>
  );
}
