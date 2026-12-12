"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FastForward,
  Gauge,
  Headphones,
  Layers,
  Loader2,
  Pause,
  Play,
  Rewind,
  RotateCcw,
  RotateCw,
  Scissors,
  Volume2,
  VolumeX,
} from "lucide-react";
import { getFileUrl } from "@/lib/files";
import { formatSeconds } from "@/lib/video";
import {
  type LessonAudioView,
  type SiblingAudioSegmentItem,
} from "@/lib/audio";
import {
  getOfflineMediaBlobUrl,
  OFFLINE_MEDIA_CHANGED_EVENT,
  saveMediaToPhone,
} from "@/lib/offline-media";
import { MediaDownloadBar } from "./media-download-bar";

const AUDIO_SPEED_STORAGE_KEY = "riwaq-audio-playback-rate";
const AUDIO_VOLUME_STORAGE_KEY = "riwaq-audio-volume";
const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export function RiwaqAudioPlayer({
  audio,
  teacherName,
  teacherTitle,
  bookTitle,
  bookSlug,
  topicTitle,
  siblingSegments = [],
  onSelectSegment,
  onNextTopic,
  hasNextTopic = false,
  hideDownloadBar = false,
}: {
  audio: LessonAudioView;
  teacherName?: string;
  teacherTitle?: string | null;
  bookTitle?: string | null;
  bookSlug?: string | null;
  topicTitle?: string | null;
  siblingSegments?: SiblingAudioSegmentItem[];
  onSelectSegment?: (seg: SiblingAudioSegmentItem) => void;
  onNextTopic?: () => void;
  hasNextTopic?: boolean;
  hideDownloadBar?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const loadedFilePathRef = useRef<string | null>(null);
  const shouldResumeAfterLoadRef = useRef(false);

  const isClipped = audio.startSeconds > 0 || audio.endSeconds !== null;
  const [clipMode, setClipMode] = useState<boolean>(isClipped);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [segmentEnded, setSegmentEnded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState<number>(audio.startSeconds);
  const [mediaDuration, setMediaDuration] = useState<number>(
    audio.durationSeconds ?? audio.endSeconds ?? 0
  );
  const [bufferedRatio, setBufferedRatio] = useState(0);

  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [hoverTime, setHoverTime] = useState<{ pct: number; sec: number } | null>(
    null
  );

  // Double-tap / double-click ±10s visual feedback
  const [seekFeedback, setSeekFeedback] = useState<{
    side: "left" | "right";
    delta: number;
    key: number;
  } | null>(null);
  const seekFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTapRef = useRef<{ time: number; side: "left" | "right" }>({
    time: 0,
    side: "right",
  });
  const singleTapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveTickRef = useRef(0);

  const clipModeRef = useRef(clipMode);
  const audioDataRef = useRef(audio);
  const playbackRateRef = useRef(playbackRate);
  const isPlayingRef = useRef(isPlaying);

  useEffect(() => {
    clipModeRef.current = clipMode;
  }, [clipMode]);
  useEffect(() => {
    audioDataRef.current = audio;
  }, [audio]);
  useEffect(() => {
    playbackRateRef.current = playbackRate;
  }, [playbackRate]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  const resolvedSrc = useMemo(
    () => getFileUrl(audio.filePath) ?? audio.filePath,
    [audio.filePath]
  );

  // Automatically play from local In-App Cache Storage if this audio was saved offline!
  const [offlineBlobUrl, setOfflineBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let currentObjUrl: string | null = null;

    const loadCached = async () => {
      const nextUrl = await getOfflineMediaBlobUrl(resolvedSrc);
      if (!active) {
        if (nextUrl) URL.revokeObjectURL(nextUrl);
        return;
      }
      if (currentObjUrl && currentObjUrl !== nextUrl) {
        URL.revokeObjectURL(currentObjUrl);
      }
      currentObjUrl = nextUrl;
      setOfflineBlobUrl(nextUrl);
    };

    loadCached();
    window.addEventListener(OFFLINE_MEDIA_CHANGED_EVENT, loadCached);
    return () => {
      active = false;
      window.removeEventListener(OFFLINE_MEDIA_CHANGED_EVENT, loadCached);
      if (currentObjUrl) URL.revokeObjectURL(currentObjUrl);
    };
  }, [resolvedSrc]);

  const effectiveAudioSrc = offlineBlobUrl ?? resolvedSrc;

  // Load persisted speed & volume on mount (always start audible — never restore 0/muted!)
  useEffect(() => {
    try {
      const rawSpeed = localStorage.getItem(AUDIO_SPEED_STORAGE_KEY);
      if (rawSpeed !== null && rawSpeed !== "") {
        const savedSpeed = Number(rawSpeed);
        if (Number.isFinite(savedSpeed) && savedSpeed >= 0.5 && savedSpeed <= 2) {
          setPlaybackRate(savedSpeed);
          if (audioRef.current) audioRef.current.playbackRate = savedSpeed;
        }
      }
      const rawVol = localStorage.getItem(AUDIO_VOLUME_STORAGE_KEY);
      if (rawVol !== null && rawVol !== "") {
        const savedVol = Number(rawVol);
        if (Number.isFinite(savedVol) && savedVol > 0 && savedVol <= 1) {
          setVolume(savedVol);
          if (audioRef.current) {
            audioRef.current.volume = savedVol;
            audioRef.current.muted = false;
          }
        }
      }
    } catch {
      // ignore storage errors
    }

    return () => {
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      if (seekFeedbackTimerRef.current) clearTimeout(seekFeedbackTimerRef.current);
    };
  }, []);

  // Reset segment state & seek cleanly whenever audio item or segment changes
  useEffect(() => {
    const clipped = audio.startSeconds > 0 || audio.endSeconds !== null;
    setClipMode(clipped);
    setSegmentEnded(false);
    setLoadError(null);
    setSpeedOpen(false);

    // Check saved resume position inside this segment
    let initialPos = audio.startSeconds;
    try {
      const savedPos = Number(localStorage.getItem(`riwaq-audio-pos-${audio.id}`));
      if (
        Number.isFinite(savedPos) &&
        savedPos > audio.startSeconds + 3 &&
        (audio.endSeconds === null || savedPos < audio.endSeconds - 3)
      ) {
        initialPos = savedPos;
      }
    } catch {
      // ignore
    }
    setCurrentTime(initialPos);

    const el = audioRef.current;
    if (!el) return;

    const sameFile = loadedFilePathRef.current === audio.filePath;
    loadedFilePathRef.current = audio.filePath;

    if (sameFile && el.readyState >= 1) {
      // Same uploaded audio file split across topics -> instant zero-buffer jump!
      try {
        el.currentTime = initialPos;
        el.playbackRate = playbackRateRef.current;
        if (isPlayingRef.current) {
          el.play().catch(() => {});
        }
      } catch {
        // ignore
      }
    } else {
      shouldResumeAfterLoadRef.current = isPlayingRef.current;
      el.playbackRate = playbackRateRef.current;
      el.volume = volume;
      el.muted = isMuted;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audio.id, audio.filePath, audio.startSeconds, audio.endSeconds]);

  const effectiveStart = clipMode ? audio.startSeconds : 0;
  const effectiveEnd = useMemo(() => {
    if (clipMode && audio.endSeconds !== null) return audio.endSeconds;
    if (mediaDuration > 0) return mediaDuration;
    return audio.endSeconds ?? audio.durationSeconds ?? 0;
  }, [clipMode, audio.endSeconds, audio.durationSeconds, mediaDuration]);

  const displayDuration = Math.max(0, effectiveEnd - effectiveStart);
  const displayElapsed = Math.max(
    0,
    Math.min(displayDuration || Infinity, currentTime - effectiveStart)
  );
  const progressPct =
    displayDuration > 0
      ? Math.max(0, Math.min(100, (displayElapsed / displayDuration) * 100))
      : 0;

  const applyPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.round(Math.max(0.5, Math.min(2, rate)) * 20) / 20;
    setPlaybackRate(clamped);
    try {
      localStorage.setItem(AUDIO_SPEED_STORAGE_KEY, String(clamped));
    } catch {
      // ignore
    }
    if (audioRef.current) {
      audioRef.current.playbackRate = clamped;
    }
  }, []);

  const seekToAbsolute = useCallback(
    (targetSeconds: number, autoPlay = false) => {
      const minT = clipModeRef.current ? audioDataRef.current.startSeconds : 0;
      const maxT =
        clipModeRef.current && audioDataRef.current.endSeconds !== null
          ? audioDataRef.current.endSeconds
          : mediaDuration > 0
          ? mediaDuration
          : Infinity;
      const clamped = Math.max(minT, Math.min(maxT, targetSeconds));

      setSegmentEnded(false);
      setCurrentTime(clamped);

      const el = audioRef.current;
      if (el) {
        try {
          el.currentTime = clamped;
          if (autoPlay) {
            el.play().catch(() => {});
          }
        } catch {
          // ignore
        }
      }
    },
    [mediaDuration]
  );

  const togglePlay = useCallback(() => {
    setSpeedOpen(false);
    const el = audioRef.current;
    if (!el) return;

    if (segmentEnded) {
      setSegmentEnded(false);
      const restartAt = clipModeRef.current ? audioDataRef.current.startSeconds : 0;
      el.currentTime = restartAt;
      setCurrentTime(restartAt);
      el.playbackRate = playbackRateRef.current;
      el.play().catch(() => {});
      return;
    }

    if (el.paused) {
      if (!isMuted) {
        el.muted = false;
        el.volume = volume > 0 ? volume : 1;
      }
      if (
        clipModeRef.current &&
        el.currentTime < audioDataRef.current.startSeconds - 0.5
      ) {
        el.currentTime = audioDataRef.current.startSeconds;
      }
      el.playbackRate = playbackRateRef.current;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [segmentEnded, isMuted, volume]);

  const resumeFullAudio = useCallback(() => {
    setClipMode(false);
    clipModeRef.current = false;
    setSegmentEnded(false);
    const el = audioRef.current;
    if (el) {
      el.playbackRate = playbackRateRef.current;
      el.play().catch(() => {});
    }
  }, []);

  const seekBySeconds = useCallback(
    (delta: number, showVisualSide?: "left" | "right") => {
      const cur = audioRef.current ? audioRef.current.currentTime : currentTime;
      seekToAbsolute(cur + delta);

      const side = showVisualSide ?? (delta >= 0 ? "right" : "left");
      setSeekFeedback((prev) => {
        const accumulated =
          prev && prev.side === side ? prev.delta + delta : delta;
        return { side, delta: accumulated, key: Date.now() };
      });
      if (seekFeedbackTimerRef.current) clearTimeout(seekFeedbackTimerRef.current);
      seekFeedbackTimerRef.current = setTimeout(() => {
        setSeekFeedback(null);
      }, 720);
    },
    [currentTime, seekToAbsolute]
  );

  const handleVolumeChange = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    const muted = clamped === 0;
    setIsMuted(muted);
    if (clamped > 0) {
      try {
        localStorage.setItem(AUDIO_VOLUME_STORAGE_KEY, String(clamped));
      } catch {
        // ignore
      }
    }
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = muted;
    }
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (audioRef.current) {
      audioRef.current.muted = nextMuted;
      if (!nextMuted && audioRef.current.volume === 0) {
        audioRef.current.volume = 0.7;
        setVolume(0.7);
      }
    }
  }, [isMuted]);

  // Lock-screen / background playback controls via Media Session API
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: audio.title,
        artist: teacherName || "منصة رِواق",
        album: teacherTitle || "الدروس الصوتية الحوزوية",
      });
      navigator.mediaSession.setActionHandler("play", () => {
        audioRef.current?.play().catch(() => {});
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        audioRef.current?.pause();
      });
      navigator.mediaSession.setActionHandler("seekbackward", () => {
        seekBySeconds(-10, "left");
      });
      navigator.mediaSession.setActionHandler("seekforward", () => {
        seekBySeconds(10, "right");
      });
    } catch {
      // ignore unsupported MediaSession handlers
    }
  }, [audio.title, teacherName, teacherTitle, seekBySeconds]);

  // Unified stage gesture handler: single-tap (Play/Pause) & double-tap (±10s)
  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    setSpeedOpen(false);

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
    const side: "left" | "right" = relX >= 0.5 ? "right" : "left";
    const now = Date.now();

    if (
      now - lastTapRef.current.time < 280 &&
      lastTapRef.current.side === side
    ) {
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current = { time: now, side };
      seekBySeconds(side === "right" ? 10 : -10, side);
      return;
    }

    lastTapRef.current = { time: now, side };
    if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
    singleTapTimerRef.current = setTimeout(() => {
      singleTapTimerRef.current = null;
      togglePlay();
    }, 220);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (
      e.target instanceof HTMLInputElement ||
      e.target instanceof HTMLTextAreaElement
    ) {
      return;
    }
    if (e.code === "Space" || e.key.toLowerCase() === "k") {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "l") {
      e.preventDefault();
      seekBySeconds(10, "right");
    } else if (e.key === "ArrowLeft" || e.key.toLowerCase() === "j") {
      e.preventDefault();
      seekBySeconds(-10, "left");
    } else if (e.key.toLowerCase() === "m") {
      e.preventDefault();
      toggleMute();
    } else if (e.key === "]") {
      e.preventDefault();
      applyPlaybackRate(playbackRate + 0.1);
    } else if (e.key === "[") {
      e.preventDefault();
      applyPlaybackRate(playbackRate - 0.1);
    }
  };

  const handleTimelineClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const bar = progressBarRef.current;
    if (!bar || displayDuration <= 0) return;
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetSec = effectiveStart + pct * displayDuration;
    seekToAbsolute(targetSec);
  };

  const handleTimelineHover = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = progressBarRef.current;
    if (!bar || displayDuration <= 0) return;
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverTime({ pct: pct * 100, sec: effectiveStart + pct * displayDuration });
  };

  const speedPct = ((playbackRate - 0.5) / 1.5) * 100;

  return (
    <div className="space-y-2.5">
      {/* Main Riwaq Custom Audio Player Card */}
      <div
        tabIndex={0}
        onKeyDown={handleKeyDown}
        className="relative w-full overflow-hidden rounded-2xl sm:rounded-3xl border border-[#C6A15B]/30 bg-gradient-to-br from-[#0d192c] via-[#13233b] to-[#0a1424] text-white shadow-lg select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold)]"
      >
        {/* Hidden Native HTML5 Audio Engine */}
        <audio
          ref={audioRef}
          src={effectiveAudioSrc}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const el = e.currentTarget;
            if (Number.isFinite(el.duration) && el.duration > 0) {
              setMediaDuration(el.duration);
            }
            el.playbackRate = playbackRateRef.current;
            el.volume = volume;
            el.muted = isMuted;
            if (currentTime > 0 && currentTime < (el.duration || Infinity)) {
              try {
                el.currentTime = currentTime;
              } catch {
                // ignore
              }
            }
            if (shouldResumeAfterLoadRef.current) {
              shouldResumeAfterLoadRef.current = false;
              el.play().catch(() => {});
            }
          }}
          onPlay={() => {
            setIsPlaying(true);
            setIsBuffering(false);
            setSegmentEnded(false);
          }}
          onPause={() => {
            setIsPlaying(false);
            setIsBuffering(false);
          }}
          onWaiting={() => setIsBuffering(true)}
          onPlaying={() => {
            setIsPlaying(true);
            setIsBuffering(false);
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            const t = el.currentTime;
            setCurrentTime(t);

            if (el.buffered.length > 0 && el.duration > 0) {
              setBufferedRatio(
                el.buffered.end(el.buffered.length - 1) / el.duration
              );
            }

            // Persist resume position every ~3 seconds while playing
            saveTickRef.current++;
            if (!el.paused && saveTickRef.current % 10 === 0) {
              try {
                localStorage.setItem(
                  `riwaq-audio-pos-${audioDataRef.current.id}`,
                  String(Math.floor(t))
                );
              } catch {
                // ignore
              }
            }

            // Enforce segment endSeconds boundary in clipMode
            if (
              clipModeRef.current &&
              audioDataRef.current.endSeconds !== null &&
              !el.paused &&
              t >= audioDataRef.current.endSeconds
            ) {
              el.pause();
              setIsPlaying(false);
              setSegmentEnded(true);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            setIsBuffering(false);
            setSegmentEnded(true);
          }}
          onError={() => {
            setIsPlaying(false);
            setIsBuffering(false);
            setLoadError("تعذّر تحميل الملف الصوتي. تأكد من اتصالك بالإنترنت أو جرّب التحميل المباشر.");
          }}
        />

        {/* Top Info Header */}
        <div
          dir="rtl"
          className="px-4 sm:px-5 pt-3.5 pb-2 flex flex-wrap items-center justify-between gap-2 border-b border-white/10"
        >
          <div className="min-w-0 flex items-center gap-2">
            <span
              className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-[#142033] shrink-0 inline-flex items-center gap-1"
              style={{ backgroundColor: "#E3C582" }}
            >
              <Headphones className="w-3 h-3" />
              <span>صوت رِواق</span>
            </span>
            <span className="text-xs sm:text-sm font-bold text-white truncate">
              {audio.title}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isClipped && (
              <button
                type="button"
                onClick={() => {
                  const nextClip = !clipMode;
                  setClipMode(nextClip);
                  setSegmentEnded(false);
                  if (nextClip && currentTime < audio.startSeconds) {
                    seekToAbsolute(audio.startSeconds);
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition border ${
                  clipMode
                    ? "bg-[var(--gold)]/25 border-[#E3C582]/60 text-[#F6E2B3]"
                    : "bg-white/10 border-white/20 text-white/85 hover:bg-white/20"
                }`}
                title="التبديل بين المقطع المخصص لهذا الموضوع والملف الصوتي الكامل"
              >
                <Scissors className="w-3 h-3" />
                <span>{clipMode ? "نطاق الموضوع" : "الصوت الكامل"}</span>
              </button>
            )}

            {offlineBlobUrl && (
              <span
                className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 inline-flex items-center gap-1"
                title="يعمل الآن من الذاكرة المحلية داخل التطبيق بدون إنترنت"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>بدون إنترنت</span>
              </span>
            )}
          </div>
        </div>

        {/* Interactive Stage (Double-Tap Left = -10s, Right = +10s, Single-Tap = Play/Pause) */}
        <div
          dir="ltr"
          onPointerUp={handleStagePointerUp}
          className="relative px-4 sm:px-6 py-5 sm:py-6 cursor-pointer"
        >
          <div
            dir="rtl"
            className="flex flex-col sm:flex-row items-center gap-4 text-center sm:text-start"
          >
            {/* Central Play/Pause Disc + Equalizer Ring */}
            <div className="relative shrink-0">
              <div
                className={`w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-full flex items-center justify-center shadow-xl border-2 border-white/25 transition-transform duration-200 ${
                  isPlaying ? "scale-105" : "hover:scale-105"
                }`}
                style={{
                  background:
                    "linear-gradient(135deg, #D2B06B 0%, #A9833C 100%)",
                }}
              >
                {isBuffering ? (
                  <Loader2 className="w-7 h-7 text-white animate-spin" />
                ) : isPlaying ? (
                  <Pause className="w-7 h-7 text-white fill-white" />
                ) : (
                  <Play className="w-7 h-7 text-white fill-white translate-x-0.5" />
                )}
              </div>
              {isPlaying && (
                <span className="absolute -inset-1.5 rounded-full border border-[#E3C582]/45 animate-ping pointer-events-none" />
              )}
            </div>

            {/* Metadata + Animated Soundwave Visualizer */}
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                {teacherName && (
                  <span className="px-2.5 py-0.5 rounded-full bg-white/12 text-xs font-semibold text-[#F4E3BC]">
                    {teacherName}
                  </span>
                )}
                {teacherTitle && (
                  <span className="text-[11px] text-white/65 truncate">
                    {teacherTitle}
                  </span>
                )}
                {isClipped && (
                  <span
                    className="px-2 py-0.5 rounded-full bg-[var(--gold)]/25 text-[#F4E3BC] text-[11px] font-mono"
                    dir="ltr"
                  >
                    {formatSeconds(audio.startSeconds)}
                    {audio.endSeconds !== null
                      ? ` – ${formatSeconds(audio.endSeconds)}`
                      : " →"}
                  </span>
                )}
              </div>

              {/* Subtle Decorative Audio Bars */}
              <div
                dir="ltr"
                className="flex items-end justify-center sm:justify-start gap-1 h-5 pt-0.5"
                aria-hidden="true"
              >
                {[35, 70, 50, 95, 65, 40, 85, 60, 100, 55, 75, 45, 90, 50, 65, 35].map(
                  (h, i) => (
                    <span
                      key={i}
                      className={`w-1 rounded-full transition-all duration-300 ${
                        isPlaying
                          ? "bg-[#E3C582] animate-pulse"
                          : "bg-white/25"
                      }`}
                      style={{
                        height: `${isPlaying ? h : Math.max(22, Math.round(h * 0.45))}%`,
                        animationDelay: `${(i % 5) * 110}ms`,
                      }}
                    />
                  )
                )}
              </div>

              <div className="text-[10px] sm:text-[11px] text-white/55">
                ضغطتان يميناً للتقديم 10 ثوانٍ • ضغطتان يساراً للترجيع 10 ثوانٍ
              </div>
            </div>
          </div>

          {/* Double-Tap ±10s Animated Ripple Feedback */}
          {seekFeedback && (
            <div
              key={seekFeedback.key}
              className={`absolute inset-y-0 w-2/5 flex items-center justify-center pointer-events-none ${
                seekFeedback.side === "right"
                  ? "right-0 rounded-l-full bg-gradient-to-l from-white/20 to-transparent"
                  : "left-0 rounded-r-full bg-gradient-to-r from-white/20 to-transparent"
              }`}
            >
              <div className="flex flex-col items-center gap-0.5 px-3.5 py-2 rounded-2xl bg-black/70 border border-white/20 text-white shadow-xl">
                {seekFeedback.side === "right" ? (
                  <FastForward className="w-5 h-5 text-[#E6C987]" />
                ) : (
                  <Rewind className="w-5 h-5 text-[#E6C987]" />
                )}
                <span className="text-xs font-bold font-mono" dir="ltr">
                  {seekFeedback.delta > 0
                    ? `+${seekFeedback.delta}s`
                    : `${seekFeedback.delta}s`}
                </span>
                <span dir="rtl" className="text-[10px] text-white/80">
                  {seekFeedback.delta > 0 ? "تقديم" : "ترجيع"}
                </span>
              </div>
            </div>
          )}

          {/* Segment Ended Overlay */}
          {segmentEnded && !loadError && (
            <div
              dir="rtl"
              onPointerUp={(e) => e.stopPropagation()}
              className="absolute inset-0 z-20 bg-[#0b1526]/92 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center"
            >
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--gold)]/25 text-[#F0D9A3]">
                <Scissors className="w-3.5 h-3.5" />
                <span>
                  {clipMode && audio.endSeconds !== null
                    ? "انتهى المقطع الصوتي المخصص لهذا الموضوع"
                    : "انتهى الدرس الصوتي"}
                </span>
              </span>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => seekToAbsolute(effectiveStart, true)}
                  className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white/12 hover:bg-white/20 text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة المقطع</span>
                </button>
                {clipMode && audio.endSeconds !== null && (
                  <button
                    type="button"
                    onClick={resumeFullAudio}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white/12 hover:bg-white/20 text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>إكمال الصوت كاملاً</span>
                  </button>
                )}
                {hasNextTopic && onNextTopic && (
                  <button
                    type="button"
                    onClick={onNextTopic}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition shadow-md"
                    style={{ backgroundColor: "var(--gold)" }}
                  >
                    <span>الموضوع التالي</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Error Overlay */}
          {loadError && (
            <div
              dir="rtl"
              onPointerUp={(e) => e.stopPropagation()}
              className="absolute inset-0 z-20 bg-[#0b1526]/95 flex flex-col items-center justify-center gap-2.5 p-4 text-center"
            >
              <div className="text-xs sm:text-sm font-bold text-amber-300">
                {loadError}
              </div>
              <button
                type="button"
                onClick={() => saveMediaToPhone(resolvedSrc, audio.title, "audio")}
                className="px-4 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer"
                style={{ backgroundColor: "var(--gold)" }}
              >
                تنزيل الملف الصوتي داخل الهاتف
              </button>
            </div>
          )}
        </div>

        {/* Bottom Controls Bar (LTR timeline & controls) */}
        <div
          dir="ltr"
          onPointerUp={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          className="relative px-4 sm:px-5 pb-3.5 pt-1 bg-black/25 border-t border-white/10"
        >
          {/* Floating Speed Slider Popover (0.5x – 2.0x) */}
          {speedOpen && (
            <div
              dir="rtl"
              className="absolute bottom-14 sm:bottom-16 right-4 w-64 sm:w-72 rounded-2xl bg-[#0e1a2e]/98 border border-[#C6A15B]/45 p-3.5 shadow-2xl backdrop-blur-md space-y-3 z-30"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <Gauge className="w-4 h-4 text-[#E3C582]" />
                  <span>سرعة الصوت</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {playbackRate !== 1 && (
                    <button
                      type="button"
                      onClick={() => applyPlaybackRate(1)}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-white/10 hover:bg-white/20 text-white/85 cursor-pointer"
                    >
                      1x افتراضي
                    </button>
                  )}
                  <span
                    dir="ltr"
                    className="px-2 py-0.5 rounded-lg text-xs font-bold font-mono text-[#142033]"
                    style={{ backgroundColor: "#E3C582" }}
                  >
                    {playbackRate.toFixed(2).replace(/\.00$/, ".0")}x
                  </span>
                </div>
              </div>

              <div dir="ltr" className="space-y-1.5">
                <input
                  type="range"
                  min={0.5}
                  max={2}
                  step={0.05}
                  value={playbackRate}
                  aria-label="تغيير سرعة الصوت من 0.5 إلى 2"
                  onChange={(e) => applyPlaybackRate(Number(e.target.value))}
                  className="w-full h-2 rounded-full appearance-none cursor-pointer accent-[#D2B06B]"
                  style={{
                    background: `linear-gradient(to right, #D2B06B ${speedPct}%, rgba(255,255,255,0.22) ${speedPct}%)`,
                  }}
                />
                <div className="flex items-center justify-between text-[10px] font-mono text-white/65 px-0.5">
                  <span>0.5x</span>
                  <span>1.0x</span>
                  <span>1.5x</span>
                  <span>2.0x</span>
                </div>
              </div>

              <div dir="ltr" className="grid grid-cols-7 gap-1">
                {SPEED_PRESETS.map((preset) => {
                  const active = Math.abs(playbackRate - preset) < 0.03;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyPlaybackRate(preset)}
                      className={`py-1 rounded-lg text-[10px] font-bold font-mono cursor-pointer transition ${
                        active
                          ? "bg-[#D2B06B] text-[#142033]"
                          : "bg-white/10 text-white/80 hover:bg-white/20"
                      }`}
                    >
                      {preset}x
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Custom Seek Progress Bar */}
          <div
            ref={progressBarRef}
            onClick={handleTimelineClick}
            onMouseMove={handleTimelineHover}
            onMouseLeave={() => setHoverTime(null)}
            className="group relative w-full h-5 flex items-center cursor-pointer mb-1"
          >
            {hoverTime && (
              <div
                style={{ left: `${Math.max(6, Math.min(94, hoverTime.pct))}%` }}
                className="absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-md bg-black/90 border border-white/15 text-[10px] font-mono text-white pointer-events-none"
              >
                {formatSeconds(hoverTime.sec)}
              </div>
            )}

            <div className="relative w-full h-1.5 group-hover:h-2 transition-all rounded-full bg-white/20 overflow-hidden">
              {!clipMode && bufferedRatio > 0 && (
                <div
                  className="absolute inset-y-0 left-0 bg-white/30"
                  style={{ width: `${Math.min(100, bufferedRatio * 100)}%` }}
                />
              )}

              {!clipMode &&
                mediaDuration > 0 &&
                siblingSegments.map((seg) => {
                  const leftPct = (seg.startSeconds / mediaDuration) * 100;
                  return (
                    <div
                      key={seg.audioId}
                      style={{ left: `${Math.min(99, leftPct)}%` }}
                      className="absolute inset-y-0 w-0.5 bg-white/80 z-10"
                      title={seg.title}
                    />
                  );
                })}

              <div
                className="absolute inset-y-0 left-0 rounded-full"
                style={{
                  width: `${progressPct}%`,
                  background: "linear-gradient(90deg, #B89146 0%, #E8CC8C 100%)",
                }}
              />
            </div>

            <div
              style={{ left: `${progressPct}%` }}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-[#F2D99B] border-2 border-[#0b1526] shadow-md scale-90 group-hover:scale-110 transition-transform pointer-events-none"
            />
          </div>

          {/* Controls Row */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 text-white">
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
              <button
                type="button"
                onClick={togglePlay}
                disabled={Boolean(loadError)}
                aria-label={isPlaying ? "إيقاف مؤقت" : "تشغيل"}
                className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-white/12 hover:bg-white/22 flex items-center justify-center cursor-pointer transition disabled:opacity-50"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-white" />
                ) : (
                  <Play className="w-4 h-4 fill-white translate-x-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => seekBySeconds(-10, "left")}
                title="ترجيع 10 ثوانٍ (أو ضغطتين يساراً)"
                aria-label="ترجيع 10 ثوانٍ"
                className="px-2 h-8 sm:h-9 rounded-xl bg-white/8 hover:bg-white/20 inline-flex items-center gap-0.5 text-[11px] font-bold font-mono cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>10</span>
              </button>

              <button
                type="button"
                onClick={() => seekBySeconds(10, "right")}
                title="تقديم 10 ثوانٍ (أو ضغطتين يميناً)"
                aria-label="تقديم 10 ثوانٍ"
                className="px-2 h-8 sm:h-9 rounded-xl bg-white/8 hover:bg-white/20 inline-flex items-center gap-0.5 text-[11px] font-bold font-mono cursor-pointer transition"
              >
                <span>10</span>
                <RotateCw className="w-3.5 h-3.5" />
              </button>

              <div className="hidden sm:flex items-center gap-1 ms-0.5">
                <button
                  type="button"
                  onClick={toggleMute}
                  aria-label={isMuted ? "إلغاء كتم الصوت" : "كتم الصوت"}
                  className="w-8 h-8 rounded-xl hover:bg-white/15 flex items-center justify-center cursor-pointer transition"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-white/75" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  aria-label="مستوى الصوت"
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  className="w-16 h-1 rounded-full appearance-none cursor-pointer accent-[#E3C582] bg-white/30"
                />
              </div>

              <span className="text-[11px] sm:text-xs font-mono text-white/90 ms-1 tabular-nums truncate">
                {formatSeconds(displayElapsed)}
                <span className="text-white/45 mx-1">/</span>
                <span className="text-white/75">
                  {displayDuration > 0 ? formatSeconds(displayDuration) : "--:--"}
                </span>
              </span>
            </div>

            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? "إلغاء كتم الصوت" : "كتم الصوت"}
                className="sm:hidden w-8 h-8 rounded-xl hover:bg-white/15 flex items-center justify-center cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-white/75" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setSpeedOpen((o) => !o)}
                title="تغيير سرعة الصوت (0.5x – 2.0x)"
                className={`px-2.5 h-8 sm:h-9 rounded-xl text-[11px] sm:text-xs font-bold font-mono inline-flex items-center gap-1 cursor-pointer transition border ${
                  speedOpen || playbackRate !== 1
                    ? "bg-[#D2B06B] text-[#142033] border-[#E8CC8C]"
                    : "bg-white/10 text-white border-white/15 hover:bg-white/20"
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>{playbackRate.toFixed(2).replace(/\.00$/, "")}x</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Dual Download Controls: Save Inside App (Offline) + Save to Phone */}
      {!hideDownloadBar && (
        <MediaDownloadBar
          id={`audio:${audio.id}`}
          kind="audio"
          itemId={audio.id}
          mediaUrl={resolvedSrc}
          title={audio.title}
          teacherName={teacherName}
          teacherTitle={teacherTitle}
          bookTitle={bookTitle}
          bookSlug={bookSlug}
          topicTitle={topicTitle}
          startSeconds={audio.startSeconds}
          endSeconds={audio.endSeconds}
          durationSeconds={mediaDuration || audio.durationSeconds}
          mimeType={audio.mimeType}
          fileSizeBytes={audio.fileSizeBytes}
          notes={audio.notes}
        />
      )}

      {/* Sibling Split-Audio Segments Strip */}
      {siblingSegments.length > 1 && (
        <div className="riwaq-pill rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--gold-dark)]">
              <Layers className="w-3.5 h-3.5" />
              <span>تقسيمات هذا الملف الصوتي ({siblingSegments.length} أجزاء ومواضيع)</span>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              اضغط للانتقال المباشر للموضوع
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {siblingSegments.map((seg) => {
              const isActive = seg.audioId === audio.id;
              return (
                <button
                  key={seg.audioId}
                  type="button"
                  onClick={() => {
                    if (isActive) {
                      seekToAbsolute(seg.startSeconds, true);
                    } else if (onSelectSegment) {
                      onSelectSegment(seg);
                    } else {
                      seekToAbsolute(seg.startSeconds, true);
                    }
                  }}
                  className={`shrink-0 max-w-[230px] text-start rounded-xl px-3 py-2 text-xs transition cursor-pointer border space-y-0.5 ${
                    isActive
                      ? "bg-[var(--gold)] text-white border-[var(--gold)] font-semibold shadow-xs"
                      : "riwaq-pill-soft text-[var(--text-main)] hover:border-[var(--gold)]"
                  }`}
                >
                  <div
                    className="flex items-center gap-1.5 text-[10px] font-mono opacity-85"
                    dir="ltr"
                  >
                    <Clock className="w-3 h-3 shrink-0" />
                    <span>
                      {formatSeconds(seg.startSeconds)}
                      {seg.endSeconds !== null
                        ? ` – ${formatSeconds(seg.endSeconds)}`
                        : ""}
                    </span>
                  </div>
                  <div className="truncate font-semibold">{seg.title}</div>
                  {seg.topicTitle && seg.topicTitle !== seg.title && (
                    <div className="truncate text-[10px] opacity-80">
                      {seg.topicTitle}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Optional Lecture Notes */}
      {audio.notes && (
        <div className="riwaq-pill-soft rounded-2xl px-3.5 py-2.5 text-xs text-[var(--text-muted)] leading-relaxed flex items-start gap-2">
          <ChevronRight className="w-3.5 h-3.5 text-[var(--gold)] mt-0.5 shrink-0" />
          <span>{audio.notes}</span>
        </div>
      )}
    </div>
  );
}
