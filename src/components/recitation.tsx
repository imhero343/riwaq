"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Mic, Pause, Play, Repeat, Square, Volume2, X } from "lucide-react";
import { useI18n } from "./i18n-provider";
import { RECITATION_MESSAGES, RECITERS, recitationUrls, splitAyat, type Ayah } from "@/lib/recitation";

const RECITER_KEY = "riwaq-reciter";
const MAX_RECORDING_MS = 90_000;

type Playing = "reciter" | "mine" | null;
interface Wave {
  peaks: number[];
  seconds: number;
}

const RecitationContext = createContext<{ open: (a: Ayah) => void; active: string | null } | null>(null);

/** Decodes a clip, cuts the silence at both ends, and reduces it to one bar per 40 ms. */
async function readWave(data: ArrayBuffer): Promise<Wave | null> {
  const ctx = new AudioContext();
  try {
    const buf = await ctx.decodeAudioData(data);
    const ch = buf.getChannelData(0);
    const step = Math.max(1, Math.floor(buf.sampleRate * 0.04));
    const bars: number[] = [];
    for (let i = 0; i < ch.length; i += step) {
      let sum = 0;
      const end = Math.min(i + step, ch.length);
      for (let k = i; k < end; k++) sum += ch[k] * ch[k];
      bars.push(Math.sqrt(sum / (end - i)));
    }
    const top = Math.max(...bars);
    if (!top) return null;
    const loud = (v: number) => v > top * 0.06;
    const first = bars.findIndex(loud);
    const last = bars.findLastIndex(loud);
    const peaks = bars.slice(first, last + 1).map((v) => v / top);
    return { peaks, seconds: peaks.length * 0.04 };
  } catch {
    return null;
  } finally {
    void ctx.close();
  }
}

function WaveRow({ label, wave, scale, color, seconds }: { label: string; wave: Wave; scale: number; color: string; seconds: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-[11px] font-bold text-[var(--text-muted)]">{label}</span>
      {/* Time runs left to right in both rows, whatever the page direction. */}
      <div dir="ltr" className="flex-1 h-9">
        <svg
          viewBox={`0 0 ${wave.peaks.length} 40`}
          preserveAspectRatio="none"
          className="h-full block"
          style={{ width: `${(wave.seconds / scale) * 100}%` }}
          aria-hidden
        >
          {wave.peaks.map((p, i) => (
            <rect key={i} x={i + 0.1} width={0.8} y={20 - p * 19} height={Math.max(1, p * 38)} fill={color} />
          ))}
        </svg>
      </div>
      <span className="w-12 shrink-0 text-[11px] tabular-nums text-[var(--text-muted)] text-end">
        {wave.seconds.toFixed(1)} {seconds}
      </span>
    </div>
  );
}

/** Makes every cited verse inside it tappable, with one shared panel to listen, record and compare. */
export function RecitationProvider({ resetKey, children }: { resetKey: unknown; children: React.ReactNode }) {
  const { locale, dir } = useI18n();
  const m = RECITATION_MESSAGES[locale];
  const [ayah, setAyah] = useState<Ayah | null>(null);
  const [reciter, setReciter] = useState<string>(RECITERS[0].id);
  const [playing, setPlaying] = useState<Playing>(null);
  const [loading, setLoading] = useState(false);
  const [slow, setSlow] = useState(false);
  const [recording, setRecording] = useState(false);
  const [mine, setMine] = useState<{ url: string; wave: Wave | null } | null>(null);
  const [theirs, setTheirs] = useState<Wave | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [full, setFull] = useState<{ key: string; text: string } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  // Bumped whenever the verse changes or the panel closes, so late results are dropped.
  const sessionRef = useRef(0);
  const mineUrlRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(RECITER_KEY);
      if (saved && RECITERS.some((r) => r.id === saved)) setReciter(saved);
    } catch {
      // storage unavailable: keep the default reciter
    }
  }, []);

  const stopAudio = useCallback(() => {
    const a = audioRef.current;
    if (a) {
      a.onended = a.onerror = a.onplaying = null;
      a.pause();
    }
    setPlaying(null);
    setLoading(false);
  }, []);

  const playUrl = useCallback(
    (urls: string[], who: Exclude<Playing, null>, rate: number, then?: () => void) => {
      stopAudio();
      // One element for everything: phones only let an element play that a tap has started.
      const a = (audioRef.current ??= new Audio());
      setError(null);
      setPlaying(who);
      setLoading(true);
      let at = 0;
      const start = () => {
        const mine = at;
        // Both the error event and the rejected play() report one failure: act on it once.
        const fail = () => {
          if (mine !== at) return;
          at++;
          if (at < urls.length) return start();
          stopAudio();
          setError(m.errAudio);
        };
        a.onerror = fail;
        a.src = urls[mine];
        a.playbackRate = rate;
        a.play().catch((e: DOMException) => {
          // AbortError only means another clip replaced this one.
          if (e.name !== "AbortError") fail();
        });
      };
      a.onplaying = () => setLoading(false);
      a.onended = () => {
        stopAudio();
        then?.();
      };
      start();
    },
    [m.errAudio, stopAudio]
  );

  const discardMine = useCallback(() => {
    if (mineUrlRef.current) URL.revokeObjectURL(mineUrlRef.current);
    mineUrlRef.current = null;
    setMine(null);
  }, []);

  const endSession = useCallback(() => {
    sessionRef.current++;
    window.clearTimeout(timerRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    recorderRef.current = null;
    setRecording(false);
    stopAudio();
    discardMine();
    setTheirs(null);
    setError(null);
  }, [discardMine, stopAudio]);

  const close = useCallback(() => {
    endSession();
    setAyah(null);
  }, [endSession]);

  // Another lesson, or leaving the page.
  useEffect(() => close, [resetKey, close]);

  const open = useCallback(
    (next: Ayah) => {
      if (next.key !== ayah?.key || next.text !== ayah.text) {
        endSession();
        setAyah(next);
      }
      if (recorderRef.current?.state === "recording") return;
      playUrl(recitationUrls(reciter, next.key), "reciter", slow ? 0.75 : 1);
    },
    [ayah, endSession, playUrl, reciter, slow]
  );

  // The reciter reads the whole verse, so show all of it. The quoted words alone remain if this fails.
  const key = ayah?.key;
  useEffect(() => {
    if (!key) return;
    let live = true;
    fetch(`/quran/${Number(key.slice(0, 3))}.json`)
      .then((r) => (r.ok ? (r.json() as Promise<string[]>) : Promise.reject(new Error(String(r.status)))))
      .then((verses) => live && setFull({ key, text: verses[Number(key.slice(3)) - 1] }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [key]);

  // The reciter's shape is needed only once there is something to compare it with.
  const hasMine = mine !== null;
  useEffect(() => {
    if (!hasMine || !ayah) return;
    let live = true;
    setTheirs(null);
    const [ours, source] = recitationUrls(reciter, ayah.key);
    const load = (url: string) => fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))));
    load(ours)
      .catch(() => load(source))
      .then(readWave)
      .then((w) => live && setTheirs(w))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [hasMine, ayah, reciter]);

  async function startRecording() {
    stopAudio();
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return setError(m.errNoMic);
    const session = sessionRef.current;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      if (session === sessionRef.current) setError(m.errMic);
      return;
    }
    const release = () => stream.getTracks().forEach((t) => t.stop());
    if (session !== sessionRef.current) return release();
    discardMine();
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      release();
      window.clearTimeout(timerRef.current);
      if (session !== sessionRef.current) return;
      setRecording(false);
      const blob = new Blob(chunks, { type: rec.mimeType });
      const wave = await readWave(await blob.arrayBuffer());
      if (session !== sessionRef.current) return;
      mineUrlRef.current = URL.createObjectURL(blob);
      setMine({ url: mineUrlRef.current, wave });
    };
    recorderRef.current = rec;
    rec.start();
    setRecording(true);
    timerRef.current = window.setTimeout(() => rec.state === "recording" && rec.stop(), MAX_RECORDING_MS);
  }

  const rate = slow ? 0.75 : 1;
  const playReciter = () => ayah && playUrl(recitationUrls(reciter, ayah.key), "reciter", rate);
  const playMine = () => mine && playUrl([mine.url], "mine", 1);
  const compare = () => ayah && mine && playUrl(recitationUrls(reciter, ayah.key), "reciter", 1, playMine);

  const verse = full && full.key === key ? full.text : null;
  const quoteAt = verse && ayah ? verse.indexOf(ayah.text) : -1;

  const active = ayah ? ayah.key + ayah.text : null;
  const value = useMemo(() => ({ open, active }), [open, active]);

  const btn =
    "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-bold transition cursor-pointer disabled:opacity-45 disabled:cursor-default";
  const plain = `${btn} border border-[var(--border-soft)] text-[var(--text-main)] hover:border-[var(--gold)]`;
  const icon = (who: Playing) =>
    playing !== who ? <Play className="w-4 h-4" aria-hidden /> : loading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden /> : <Pause className="w-4 h-4" aria-hidden />;
  const waves = mine?.wave && theirs ? { mine: mine.wave, theirs } : null;
  const scale = waves ? Math.max(waves.mine.seconds, waves.theirs.seconds) : 1;

  return (
    <RecitationContext.Provider value={value}>
      {children}
      {ayah &&
        createPortal(
          <section
            dir={dir}
            aria-label={m.listenTo}
            className="riwaq-card fixed z-50 inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:bottom-5 lg:inset-x-auto lg:end-5 lg:w-[26rem] max-h-[75dvh] overflow-y-auto p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p dir="rtl" className="font-classical text-lg leading-loose text-[var(--text-main)] max-h-32 overflow-y-auto">
                  ﴿
                  {verse && ayah && quoteAt >= 0 ? (
                    <>
                      {verse.slice(0, quoteAt)}
                      <span className="text-[var(--gold-dark)] font-bold">{ayah.text}</span>
                      {verse.slice(quoteAt + ayah.text.length)}
                    </>
                  ) : (
                    verse ?? ayah.text
                  )}
                  ﴾
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {ayah.label} · {m.wholeAyah}
                </p>
              </div>
              <button type="button" onClick={close} aria-label={m.close} className="p-2 -m-1 rounded-xl text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer">
                <X className="w-4 h-4" aria-hidden />
              </button>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              {m.reciter}
              <select
                value={reciter}
                disabled={recording}
                onChange={(e) => {
                  const id = e.target.value;
                  setReciter(id);
                  try {
                    localStorage.setItem(RECITER_KEY, id);
                  } catch {
                    // storage unavailable: the choice lasts for this visit
                  }
                  playUrl(recitationUrls(id, ayah.key), "reciter", rate);
                }}
                className="flex-1 min-w-0 rounded-xl border border-[var(--border-soft)] bg-[var(--surface)] text-[var(--text-main)] px-3 py-2 text-base sm:text-sm"
              >
                {RECITERS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name[locale]}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={recording} onClick={playing === "reciter" ? stopAudio : playReciter} className={plain}>
                {icon("reciter")}
                {playing === "reciter" ? m.stop : m.play}
              </button>
              <button
                type="button"
                aria-pressed={slow}
                onClick={() => {
                  setSlow(!slow);
                  if (audioRef.current && playing === "reciter") audioRef.current.playbackRate = slow ? 1 : 0.75;
                }}
                className={slow ? `${btn} bg-[var(--gold-soft)] border border-[var(--gold)] text-[var(--text-main)]` : plain}
              >
                {m.slow} ×0.75
              </button>
              <button
                type="button"
                onClick={recording ? () => recorderRef.current?.stop() : startRecording}
                className={`${btn} col-span-2 text-white ${recording ? "bg-red-600 animate-pulse" : "bg-[var(--gold-dark)]"}`}
              >
                {recording ? <Square className="w-4 h-4" aria-hidden /> : <Mic className="w-4 h-4" aria-hidden />}
                {recording ? m.stopRecording : m.record}
              </button>
              {mine && !recording && (
                <>
                  <button type="button" onClick={playing === "mine" ? stopAudio : playMine} className={plain}>
                    {icon("mine")}
                    {playing === "mine" ? m.stop : m.mine}
                  </button>
                  <button type="button" onClick={compare} className={plain}>
                    <Repeat className="w-4 h-4" aria-hidden />
                    {m.compare}
                  </button>
                </>
              )}
            </div>

            {waves && !recording && (
              <div className="space-y-1.5">
                <WaveRow label={m.reciter} wave={waves.theirs} scale={scale} color="var(--gold)" seconds={m.seconds} />
                <WaveRow label={m.you} wave={waves.mine} scale={scale} color="#16a34a" seconds={m.seconds} />
                <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">{m.hint}</p>
              </div>
            )}

            <p role="status" className="text-xs leading-relaxed text-red-600 dark:text-red-400 empty:hidden">{error}</p>
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              {m.privacy}{" "}
              <a href="https://everyayah.com" target="_blank" rel="noopener noreferrer" className="underline">
                {m.source}
              </a>
            </p>
          </section>,
          document.body
        )}
    </RecitationContext.Provider>
  );
}

/** Text in which each cited verse is a button that recites it. `render` draws every piece of text. */
export function AyahText({ text, render }: { text: string; render: (s: string) => React.ReactNode }) {
  const ctx = useContext(RecitationContext);
  const { locale } = useI18n();
  if (!ctx || !text.includes("﴿")) return render(text);
  return splitAyat(text).map((p, i) =>
    "plain" in p ? (
      <span key={i}>{render(p.plain)}</span>
    ) : (
      <button
        key={i}
        type="button"
        onClick={() => ctx.open(p.ayah)}
        title={RECITATION_MESSAGES[locale].listenTo}
        className={`inline text-start cursor-pointer rounded-lg px-1 -mx-1 transition hover:bg-[var(--gold-soft)] ${
          ctx.active === p.ayah.key + p.ayah.text ? "bg-[var(--gold-soft)]" : ""
        }`}
      >
        <Volume2 className="inline w-4 h-4 me-1.5 -mt-0.5 text-[var(--gold-dark)]" aria-hidden />
        {render(p.raw)}
      </button>
    )
  );
}

/** One line above the lesson telling the student the verses can be tapped. */
export function RecitationHint() {
  const { locale } = useI18n();
  return (
    <p className="rounded-xl px-4 py-2.5 text-[13px] leading-relaxed text-start bg-[var(--gold-soft)] text-[var(--text-main)]">
      <Volume2 className="inline w-4 h-4 me-1.5 -mt-0.5 text-[var(--gold-dark)]" aria-hidden />
      {RECITATION_MESSAGES[locale].tapHint}
    </p>
  );
}
