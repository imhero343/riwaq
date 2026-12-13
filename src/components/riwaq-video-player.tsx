"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FastForward,
  Gauge,
  Layers,
  Loader2,
  Maximize,
  Minimize,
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
import {
  getOfflineMediaBlobUrl,
  OFFLINE_MEDIA_CHANGED_EVENT,
} from "@/lib/offline-media";
import {
  formatSeconds,
  getYouTubeThumbnail,
  type LessonVideoView,
} from "@/lib/video";
import { MediaDownloadBar } from "./media-download-bar";

/* Minimal TypeScript declarations for YouTube IFrame Player API */
interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getVideoLoadedFraction: () => number;
  getPlayerState: () => number;
  setPlaybackRate: (rate: number) => void;
  getPlaybackRate: () => number;
  getAvailablePlaybackRates?: () => number[];
  setVolume: (vol: number) => void;
  getVolume: () => number;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  loadVideoById: (opts: {
    videoId: string;
    startSeconds?: number;
    endSeconds?: number;
  }) => void;
  cueVideoById: (opts: {
    videoId: string;
    startSeconds?: number;
    endSeconds?: number;
  }) => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    el: HTMLElement,
    config: {
      host?: string;
      width?: string | number;
      height?: string | number;
      videoId: string;
      playerVars?: Record<string, string | number | undefined>;
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onPlaybackRateChange?: (ev: { data: number }) => void;
        onError?: (ev: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
    __riwaqYtPromise?: Promise<YTNamespace>;
  }
}

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("SSR"));
  }
  if (window.YT && window.YT.Player) {
    return Promise.resolve(window.YT);
  }
  if (window.__riwaqYtPromise) {
    return window.__riwaqYtPromise;
  }

  window.__riwaqYtPromise = new Promise<YTNamespace>((resolve, reject) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      if (window.YT) resolve(window.YT);
      else reject(new Error("YouTube IFrame API failed to initialize"));
    };

    const existing = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => reject(new Error("Failed to load YouTube IFrame API"));
      document.head.appendChild(script);
    }
  });

  return window.__riwaqYtPromise;
}

const SPEED_STORAGE_KEY = "riwaq-video-playback-rate";
const VOLUME_STORAGE_KEY = "riwaq-video-volume";
const SPEED_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

export interface SiblingSegmentItem {
  videoId: number;
  topicId: number | null;
  title: string;
  topicTitle?: string | null;
  startSeconds: number;
  endSeconds: number | null;
}

export function RiwaqVideoPlayer({
  video,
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
  video: LessonVideoView;
  teacherName?: string;
  teacherTitle?: string | null;
  bookTitle?: string | null;
  bookSlug?: string | null;
  topicTitle?: string | null;
  siblingSegments?: SiblingSegmentItem[];
  onSelectSegment?: (seg: SiblingSegmentItem) => void;
  onNextTopic?: () => void;
  hasNextTopic?: boolean;
  hideDownloadBar?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const ytHostRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const loadedYoutubeIdRef = useRef<string | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);

  // Downloadable direct MP4/WebM URL (either direct upload/link OR optional attached MP4 on a YouTube lesson)
  const downloadableVideoUrl = useMemo(() => {
    if (video.sourceType === "direct") {
      return getFileUrl(video.videoUrl) ?? video.videoUrl;
    }
    if (video.downloadFilePath) {
      return getFileUrl(video.downloadFilePath) ?? video.downloadFilePath;
    }
    return null;
  }, [video.sourceType, video.videoUrl, video.downloadFilePath]);

  // Automatically load from In-App Offline Cache if student saved this video inside the app!
  const [offlineBlobUrl, setOfflineBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    let currentObjUrl: string | null = null;

    const loadCached = async () => {
      if (!downloadableVideoUrl) {
        setOfflineBlobUrl(null);
        return;
      }
      const nextUrl = await getOfflineMediaBlobUrl(downloadableVideoUrl);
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
  }, [downloadableVideoUrl]);

  const effectiveSourceType: "youtube" | "direct" = offlineBlobUrl
    ? "direct"
    : video.sourceType;
  const resolvedDirectVideoUrl =
    offlineBlobUrl ?? (getFileUrl(video.videoUrl) ?? video.videoUrl);
  const effectiveSourceTypeRef = useRef<"youtube" | "direct">(effectiveSourceType);
  useEffect(() => {
    effectiveSourceTypeRef.current = effectiveSourceType;
  }, [effectiveSourceType]);

  const isClipped = video.startSeconds > 0 || video.endSeconds !== null;
  const [clipMode, setClipMode] = useState<boolean>(isClipped);
  const [hasStarted, setHasStarted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [segmentEnded, setSegmentEnded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [currentTime, setCurrentTime] = useState<number>(video.startSeconds);
  const [mediaDuration, setMediaDuration] = useState<number>(
    video.endSeconds ?? video.durationSeconds ?? 0
  );
  const [bufferedRatio, setBufferedRatio] = useState(0);

  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [actualRate, setActualRate] = useState<number>(1);
  const [speedOpen, setSpeedOpen] = useState(false);

  const [volume, setVolume] = useState<number>(1);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [cssFullscreen, setCssFullscreen] = useState<boolean>(false);
  const [videoOrientation, setVideoOrientation] = useState<
    "landscape" | "portrait"
  >(() => (video.videoUrl.includes("/shorts/") ? "portrait" : "landscape"));
  const [viewportIsPortrait, setViewportIsPortrait] = useState<boolean>(false);
  const [manualCssRotate, setManualCssRotate] = useState<boolean | null>(null);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [isLongPressBoost, setIsLongPressBoost] = useState<boolean>(false);
  const [isScrubbing, setIsScrubbing] = useState<boolean>(false);
  const [scrubPreview, setScrubPreview] = useState<{
    pct: number;
    sec: number;
  } | null>(null);
  const isScrubbingRef = useRef(false);
  const controlsVisibleRef = useRef(true);
  const speedOpenRef = useRef(false);
  const isBufferingRef = useRef(false);
  const lastPointerTypeRef = useRef<string>("mouse");
  const lastTouchTimeRef = useRef<number>(0);
  const stageDownHudVisibleRef = useRef<boolean>(true);
  const isLongPressBoostRef = useRef<boolean>(false);
  const preBoostRateRef = useRef<number>(1);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    isScrubbingRef.current = isScrubbing;
  }, [isScrubbing]);
  useEffect(() => {
    controlsVisibleRef.current = controlsVisible;
  }, [controlsVisible]);
  useEffect(() => {
    speedOpenRef.current = speedOpen;
  }, [speedOpen]);
  useEffect(() => {
    isBufferingRef.current = isBuffering;
  }, [isBuffering]);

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
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const hasStartedRef = useRef(false);
  const isPlayingRef = useRef(false);
  const segmentEndedRef = useRef(false);
  const clipModeRef = useRef(clipMode);
  const videoRef = useRef(video);
  const playbackRateRef = useRef(playbackRate);
  const volumeRef = useRef(volume);
  const isMutedRef = useRef(isMuted);
  const pendingPlayRef = useRef(false);
  const userPausedAtRef = useRef(0);
  const userPlayedAtRef = useRef(0);
  const lastPolledTimeRef = useRef<number | null>(null);

  useEffect(() => {
    hasStartedRef.current = hasStarted;
  }, [hasStarted]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    segmentEndedRef.current = segmentEnded;
  }, [segmentEnded]);
  useEffect(() => {
    clipModeRef.current = clipMode;
  }, [clipMode]);
  useEffect(() => {
    videoRef.current = video;
  }, [video]);
  useEffect(() => {
    playbackRateRef.current = playbackRate;
  }, [playbackRate]);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  // Load persisted speed & volume on mount (always start audible — never restore 0/muted!)
  useEffect(() => {
    try {
      const rawSpeed = localStorage.getItem(SPEED_STORAGE_KEY);
      if (rawSpeed !== null && rawSpeed !== "") {
        const savedSpeed = Number(rawSpeed);
        if (Number.isFinite(savedSpeed) && savedSpeed >= 0.5 && savedSpeed <= 2) {
          setPlaybackRate(savedSpeed);
          setActualRate(savedSpeed);
        }
      }
      const rawVol = localStorage.getItem(VOLUME_STORAGE_KEY);
      if (rawVol !== null && rawVol !== "") {
        const savedVol = Number(rawVol);
        if (Number.isFinite(savedVol) && savedVol > 0 && savedVol <= 1) {
          setVolume(savedVol);
          volumeRef.current = savedVol;
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Detect viewport orientation for smart fullscreen rotation
  useEffect(() => {
    const syncViewport = () => {
      if (typeof window !== "undefined") {
        const isPort = window.innerHeight > window.innerWidth;
        setViewportIsPortrait(isPort);
        if (!isPort) setManualCssRotate(null);
      }
    };
    syncViewport();
    window.addEventListener("resize", syncViewport);
    window.addEventListener("orientationchange", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", syncViewport);
    };
  }, []);

  // Detect video intrinsic aspect orientation (Portrait vs Landscape)
  useEffect(() => {
    const hintPortrait = video.videoUrl.includes("/shorts/");
    setVideoOrientation(hintPortrait ? "portrait" : "landscape");

    if (video.sourceType === "youtube" && video.youtubeId) {
      let aborted = false;
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${video.youtubeId}`
      )}&format=json`;
      fetch(oembedUrl)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (aborted || !data) return;
          const w = Number(data.width);
          const h = Number(data.height);
          if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
            setVideoOrientation(h > w ? "portrait" : "landscape");
          }
        })
        .catch(() => {});
      return () => {
        aborted = true;
      };
    }
  }, [video.sourceType, video.youtubeId, video.videoUrl]);

  // Reset segment state cleanly whenever video item changes
  useEffect(() => {
    const clipped = video.startSeconds > 0 || video.endSeconds !== null;
    setClipMode(clipped);
    setSegmentEnded(false);
    setLoadError(null);
    setSpeedOpen(false);
    lastPolledTimeRef.current = null;

    // Check saved resume position within this segment
    let initialPos = video.startSeconds;
    try {
      const savedPos = Number(localStorage.getItem(`riwaq-video-pos-${video.id}`));
      if (
        Number.isFinite(savedPos) &&
        savedPos > video.startSeconds + 3 &&
        (video.endSeconds === null || savedPos < video.endSeconds - 3)
      ) {
        initialPos = savedPos;
      }
    } catch {
      // ignore
    }
    setCurrentTime(initialPos);
  }, [video.id, video.startSeconds, video.endSeconds]);

  const effectiveStart = clipMode ? video.startSeconds : 0;
  const effectiveEnd = useMemo(() => {
    if (clipMode && video.endSeconds !== null) return video.endSeconds;
    if (mediaDuration > 0) return mediaDuration;
    return video.endSeconds ?? video.durationSeconds ?? 0;
  }, [clipMode, video.endSeconds, video.durationSeconds, mediaDuration]);

  const displayDuration = Math.max(0, effectiveEnd - effectiveStart);
  const displayElapsed = Math.max(
    0,
    Math.min(displayDuration || Infinity, currentTime - effectiveStart)
  );
  const progressPct =
    displayDuration > 0
      ? Math.max(0, Math.min(100, (displayElapsed / displayDuration) * 100))
      : 0;

  const wakeControls = useCallback(() => {
    setControlsVisible(true);
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    if (
      isPlayingRef.current &&
      !isBufferingRef.current &&
      !isScrubbingRef.current &&
      !speedOpenRef.current
    ) {
      hideControlsTimerRef.current = setTimeout(() => {
        if (isScrubbingRef.current || speedOpenRef.current || isBufferingRef.current) {
          return;
        }
        setControlsVisible(false);
      }, 6000);
    }
  }, []);

  const applyEngineRateOnly = useCallback((rate: number) => {
    if (effectiveSourceTypeRef.current === "youtube" && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setPlaybackRate(rate);
      } catch {
        // ignore
      }
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.playbackRate = rate;
    }
  }, []);

  const endLongPressBoost = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
    if (isLongPressBoostRef.current) {
      isLongPressBoostRef.current = false;
      setIsLongPressBoost(false);
      const restore = preBoostRateRef.current || playbackRateRef.current || 1;
      applyEngineRateOnly(restore);
      setActualRate(restore);
      return true;
    }
    return false;
  }, [applyEngineRateOnly]);

  const applyPlaybackRate = useCallback((rate: number) => {
    const clamped = Math.round(Math.max(0.5, Math.min(2, rate)) * 20) / 20;
    setPlaybackRate(clamped);
    try {
      localStorage.setItem(SPEED_STORAGE_KEY, String(clamped));
    } catch {
      // ignore
    }

    if (effectiveSourceTypeRef.current === "youtube" && ytPlayerRef.current) {
      try {
        const p = ytPlayerRef.current;
        const avail = p.getAvailablePlaybackRates?.() ?? [];
        if (avail.length > 0 && !avail.includes(clamped)) {
          // Try exact first, then fall back to closest supported rate if YouTube rejects non-quarter step
          p.setPlaybackRate(clamped);
          const applied = p.getPlaybackRate?.();
          if (applied && Math.abs(applied - clamped) > 0.06) {
            const nearest = avail.reduce((best, r) =>
              Math.abs(r - clamped) < Math.abs(best - clamped) ? r : best
            );
            p.setPlaybackRate(nearest);
            setActualRate(nearest);
          } else {
            setActualRate(applied || clamped);
          }
        } else {
          p.setPlaybackRate(clamped);
          setActualRate(clamped);
        }
      } catch {
        setActualRate(clamped);
      }
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.playbackRate = clamped;
      setActualRate(clamped);
    } else {
      setActualRate(clamped);
    }
  }, []);

  const seekToAbsolute = useCallback(
    (targetSeconds: number, autoPlayIfEnded = false) => {
      const minT = clipModeRef.current ? videoRef.current.startSeconds : 0;
      const maxT =
        clipModeRef.current && videoRef.current.endSeconds !== null
          ? videoRef.current.endSeconds
          : mediaDuration > 0
          ? mediaDuration
          : Infinity;
      const clamped = Math.max(minT, Math.min(maxT, targetSeconds));

      setSegmentEnded(false);
      segmentEndedRef.current = false;
      setCurrentTime(clamped);
      lastPolledTimeRef.current = clamped;

      if (effectiveSourceTypeRef.current === "youtube" && ytPlayerRef.current) {
        try {
          ytPlayerRef.current.seekTo?.(clamped, true);
          if (autoPlayIfEnded) {
            userPlayedAtRef.current = Date.now();
            userPausedAtRef.current = 0;
            setHasStarted(true);
            hasStartedRef.current = true;
            setIsPlaying(true);
            isPlayingRef.current = true;
            ytPlayerRef.current.playVideo?.();
          }
        } catch {
          // ignore
        }
      } else if (htmlVideoRef.current) {
        htmlVideoRef.current.currentTime = clamped;
        if (autoPlayIfEnded) {
          setHasStarted(true);
          hasStartedRef.current = true;
          htmlVideoRef.current.play().catch(() => {});
        }
      }
    },
    [mediaDuration]
  );

  const resumeFullVideo = useCallback(() => {
    setClipMode(false);
    clipModeRef.current = false;
    setSegmentEnded(false);
    segmentEndedRef.current = false;
    setHasStarted(true);
    hasStartedRef.current = true;
    userPlayedAtRef.current = Date.now();
    userPausedAtRef.current = 0;

    if (effectiveSourceTypeRef.current === "youtube") {
      const p = ytPlayerRef.current;
      if (!p || typeof p.playVideo !== "function") {
        pendingPlayRef.current = true;
        setIsBuffering(true);
        return;
      }
      setIsPlaying(true);
      isPlayingRef.current = true;
      try {
        p.playVideo();
      } catch {
        // ignore
      }
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.play().catch(() => {});
    }
  }, []);

  const togglePlay = useCallback(() => {
    setSpeedOpen(false);
    setHasStarted(true);
    hasStartedRef.current = true;

    if (effectiveSourceTypeRef.current === "youtube") {
      const p = ytPlayerRef.current;
      if (!p || typeof p.playVideo !== "function") {
        pendingPlayRef.current = true;
        userPlayedAtRef.current = Date.now();
        userPausedAtRef.current = 0;
        setIsPlaying(true);
        isPlayingRef.current = true;
        setIsBuffering(true);
        return;
      }
      try {
        if (segmentEndedRef.current) {
          const restartAt = clipModeRef.current
            ? videoRef.current.startSeconds
            : 0;
          setSegmentEnded(false);
          segmentEndedRef.current = false;
          userPlayedAtRef.current = Date.now();
          userPausedAtRef.current = 0;
          lastPolledTimeRef.current = restartAt;
          setCurrentTime(restartAt);
          setIsPlaying(true);
          isPlayingRef.current = true;
          setIsBuffering(true);
          p.seekTo(restartAt, true);
          p.playVideo();
          return;
        }
        const st = p.getPlayerState?.();
        if (st === 1 || isPlayingRef.current) {
          userPausedAtRef.current = Date.now();
          userPlayedAtRef.current = 0;
          pendingPlayRef.current = false;
          setIsPlaying(false);
          isPlayingRef.current = false;
          setIsBuffering(false);
          setControlsVisible(true);
          p.pauseVideo();
        } else {
          userPlayedAtRef.current = Date.now();
          userPausedAtRef.current = 0;
          setIsPlaying(true);
          isPlayingRef.current = true;
          setIsBuffering(true);
          if (!isMutedRef.current) {
            const targetVol = volumeRef.current > 0 ? volumeRef.current : 1;
            p.unMute?.();
            p.setVolume?.(Math.round(targetVol * 100));
          }
          p.playVideo();
        }
      } catch {
        // ignore
      }
    } else {
      const el = htmlVideoRef.current;
      if (!el) return;
      if (!isMutedRef.current) {
        const targetVol = volumeRef.current > 0 ? volumeRef.current : 1;
        el.muted = false;
        el.volume = targetVol;
      }
      if (segmentEndedRef.current) {
        setSegmentEnded(false);
        segmentEndedRef.current = false;
        el.currentTime = clipModeRef.current ? videoRef.current.startSeconds : 0;
        el.play().catch(() => {});
        return;
      }
      if (el.paused) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    }
  }, []);

  const seekBySeconds = useCallback(
    (delta: number, showVisualSide?: "left" | "right") => {
      let cur = currentTime;
      if (effectiveSourceTypeRef.current === "youtube" && ytPlayerRef.current) {
        try {
          const ytTime = ytPlayerRef.current.getCurrentTime?.();
          if (Number.isFinite(ytTime)) cur = ytTime;
        } catch {
          // ignore
        }
      } else if (htmlVideoRef.current) {
        cur = htmlVideoRef.current.currentTime;
      }

      seekToAbsolute(cur + delta);
      wakeControls();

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
    [currentTime, seekToAbsolute, wakeControls]
  );

  // Initialize / update YouTube IFrame Player
  useEffect(() => {
    if (effectiveSourceType !== "youtube" || !video.youtubeId) {
      // Tear down YT if switching to direct video
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
        loadedYoutubeIdRef.current = null;
      }
      return;
    }

    // effectAborted ONLY guards the async API load before YT.Player creation;
    // persistent YT.Player callbacks MUST check mountedRef.current so they never
    // go dead when switching topics/segments via the fast path or in StrictMode!
    let effectAborted = false;
    const targetYtId = video.youtubeId;
    const startAt = video.startSeconds;

    // Fast path: player already exists!
    if (ytPlayerRef.current && loadedYoutubeIdRef.current) {
      if (loadedYoutubeIdRef.current === targetYtId) {
        // Same YouTube video split into another topic -> instant jump!
        try {
          lastPolledTimeRef.current = startAt;
          if (hasStartedRef.current) {
            userPlayedAtRef.current = Date.now();
            userPausedAtRef.current = 0;
            setSegmentEnded(false);
            segmentEndedRef.current = false;
            setIsPlaying(true);
            isPlayingRef.current = true;
            ytPlayerRef.current.seekTo?.(startAt, true);
            ytPlayerRef.current.playVideo?.();
          } else {
            setIsPlaying(false);
            isPlayingRef.current = false;
            setIsBuffering(false);
            ytPlayerRef.current.cueVideoById?.({
              videoId: targetYtId,
              startSeconds: startAt,
            });
          }
          applyPlaybackRate(playbackRateRef.current);
        } catch {
          // ignore
        }
        return;
      } else {
        // Switching to a different teacher's YouTube video -> loadVideoById smoothly!
        loadedYoutubeIdRef.current = targetYtId;
        lastPolledTimeRef.current = startAt;
        try {
          if (hasStartedRef.current) {
            setIsBuffering(true);
            userPlayedAtRef.current = Date.now();
            userPausedAtRef.current = 0;
            setSegmentEnded(false);
            segmentEndedRef.current = false;
            setIsPlaying(true);
            isPlayingRef.current = true;
            ytPlayerRef.current.loadVideoById?.({
              videoId: targetYtId,
              startSeconds: startAt,
            });
          } else {
            setIsPlaying(false);
            isPlayingRef.current = false;
            setIsBuffering(false);
            ytPlayerRef.current.cueVideoById?.({
              videoId: targetYtId,
              startSeconds: startAt,
            });
          }
          setTimeout(() => applyPlaybackRate(playbackRateRef.current), 350);
        } catch {
          // ignore
        }
        return;
      }
    }

    // First-time mount of YouTube player
    setLoadError(null);
    loadYouTubeIframeApi()
      .then((YT) => {
        if (
          effectAborted ||
          !mountedRef.current ||
          !ytHostRef.current ||
          ytPlayerRef.current
        ) {
          return;
        }
        ytHostRef.current.innerHTML = "";
        const innerMount = document.createElement("div");
        innerMount.style.width = "100%";
        innerMount.style.height = "100%";
        ytHostRef.current.appendChild(innerMount);

        loadedYoutubeIdRef.current = targetYtId;

        ytPlayerRef.current = new YT.Player(innerMount, {
          host: "https://www.youtube-nocookie.com",
          width: "100%",
          height: "100%",
          videoId: targetYtId,
          playerVars: {
            controls: 0,
            rel: 0,
            modestbranding: 1,
            iv_load_policy: 3,
            playsinline: 1,
            disablekb: 1,
            fs: 0,
            cc_load_policy: 0,
            enablejsapi: 1,
            mute: 0,
            start: startAt,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (!mountedRef.current) return;
              // Ensure iOS/Android WebKit never routes touches or focus directly into YouTube's iframe
              try {
                const iframe = ytHostRef.current?.querySelector("iframe");
                if (iframe) {
                  iframe.style.pointerEvents = "none";
                  iframe.setAttribute("tabindex", "-1");
                }
              } catch {
                // ignore
              }
              const dur = ev.target.getDuration?.() ?? 0;
              if (dur > 0) setMediaDuration(dur);
              try {
                const initVol = volumeRef.current > 0 ? volumeRef.current : 1;
                ev.target.setVolume(Math.round(initVol * 100));
                if (isMutedRef.current) ev.target.mute();
                else ev.target.unMute();
                applyPlaybackRate(playbackRateRef.current);
                if (pendingPlayRef.current) {
                  pendingPlayRef.current = false;
                  userPlayedAtRef.current = Date.now();
                  userPausedAtRef.current = 0;
                  setHasStarted(true);
                  hasStartedRef.current = true;
                  setIsPlaying(true);
                  isPlayingRef.current = true;
                  ev.target.playVideo();
                }
              } catch {
                // ignore
              }
            },
            onStateChange: (ev) => {
              if (!mountedRef.current) return;
              const st = ev.data;
              if (st === 1) {
                // PLAYING
                userPausedAtRef.current = 0;
                setHasStarted(true);
                hasStartedRef.current = true;
                setIsPlaying(true);
                isPlayingRef.current = true;
                setIsBuffering(false);
                setSegmentEnded(false);
                segmentEndedRef.current = false;
                const dur = ev.target.getDuration?.() ?? 0;
                if (dur > 0) setMediaDuration(dur);
                applyPlaybackRate(playbackRateRef.current);
              } else if (st === 2) {
                // PAUSED
                setIsPlaying(false);
                isPlayingRef.current = false;
                setIsBuffering(false);
                setControlsVisible(true);
              } else if (st === 3) {
                // BUFFERING
                setIsBuffering(true);
              } else if (st === 0) {
                // ENDED
                setIsPlaying(false);
                isPlayingRef.current = false;
                setIsBuffering(false);
                setSegmentEnded(true);
                segmentEndedRef.current = true;
                setControlsVisible(true);
              }
            },
            onPlaybackRateChange: (ev) => {
              if (mountedRef.current && Number.isFinite(ev.data)) {
                setActualRate(ev.data);
              }
            },
            onError: () => {
              if (mountedRef.current) {
                setIsBuffering(false);
                setIsPlaying(false);
                isPlayingRef.current = false;
                setLoadError(
                  "تعذّر تشغيل هذا الدرس المرئي حالياً (قد يكون المصدر خاصاً أو معطّلاً خارجياً)."
                );
              }
            },
          },
        });
      })
      .catch(() => {
        if (!effectAborted && mountedRef.current) {
          setLoadError("تعذّر تحميل مشغّل الفيديو، تحقق من اتصالك بالإنترنت.");
        }
      });

    return () => {
      effectAborted = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveSourceType, video.youtubeId, video.startSeconds]);

  // Destroy YouTube player cleanly on component unmount
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
        loadedYoutubeIdRef.current = null;
      }
      if (singleTapTimerRef.current) clearTimeout(singleTapTimerRef.current);
      if (seekFeedbackTimerRef.current) clearTimeout(seekFeedbackTimerRef.current);
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    };
  }, []);

  // Poll YouTube state, time & buffered progress + enforce segment end boundary + save resume time
  useEffect(() => {
    if (effectiveSourceType !== "youtube") return;
    let tickCount = 0;
    const id = setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        const st = p.getPlayerState?.();
        const t = p.getCurrentTime?.();
        const dur = p.getDuration?.();
        const frac = p.getVideoLoadedFraction?.();
        const now = Date.now();
        const recentlyClickedPlay = now - userPlayedAtRef.current < 1500;
        const recentlyPaused = now - userPausedAtRef.current < 900;

        if (Number.isFinite(dur) && dur > 0) setMediaDuration(dur);
        if (Number.isFinite(frac)) setBufferedRatio(frac);

        // Authoritative sync with YouTube player state
        if (st === 1) {
          if (!recentlyPaused) {
            setHasStarted(true);
            hasStartedRef.current = true;
            setIsPlaying(true);
            isPlayingRef.current = true;
            setIsBuffering(false);
            setSegmentEnded(false);
            segmentEndedRef.current = false;
          }
        } else if (st === 3) {
          if (!recentlyPaused) {
            setIsBuffering(true);
          }
        } else if (st === 2) {
          if (!recentlyClickedPlay) {
            setIsPlaying(false);
            isPlayingRef.current = false;
            setIsBuffering(false);
          }
        } else if (st === 0) {
          if (!recentlyClickedPlay) {
            setIsPlaying(false);
            isPlayingRef.current = false;
            setIsBuffering(false);
            setSegmentEnded(true);
            segmentEndedRef.current = true;
          }
        } else if (
          (st === 5 || st === -1) &&
          isPlayingRef.current &&
          !recentlyClickedPlay
        ) {
          // Autoplay / play request didn't start — restore Play button cleanly
          setIsPlaying(false);
          isPlayingRef.current = false;
          setIsBuffering(false);
        }

        if (Number.isFinite(t)) {
          const prevT = lastPolledTimeRef.current;
          lastPolledTimeRef.current = t;
          setCurrentTime(t);

          // Self-healing fallback: if playback time is actively advancing, video IS playing!
          if (
            prevT !== null &&
            t > prevT + 0.06 &&
            t - prevT < 3 &&
            !recentlyPaused
          ) {
            setHasStarted(true);
            hasStartedRef.current = true;
            setIsPlaying(true);
            isPlayingRef.current = true;
            setIsBuffering(false);
            setSegmentEnded(false);
            segmentEndedRef.current = false;
          }

          // Save resume timestamp every ~3 seconds while playing
          tickCount++;
          if (isPlayingRef.current && tickCount % 12 === 0) {
            try {
              localStorage.setItem(
                `riwaq-video-pos-${videoRef.current.id}`,
                String(Math.floor(t))
              );
            } catch {
              // ignore
            }
          }
          // Enforce segment endSeconds boundary in clipMode
          if (
            clipModeRef.current &&
            videoRef.current.endSeconds !== null &&
            isPlayingRef.current &&
            t >= videoRef.current.endSeconds
          ) {
            userPausedAtRef.current = Date.now();
            userPlayedAtRef.current = 0;
            p.pauseVideo();
            setIsPlaying(false);
            isPlayingRef.current = false;
            setIsBuffering(false);
            setSegmentEnded(true);
            segmentEndedRef.current = true;
            setControlsVisible(true);
          }
        }
      } catch {
        // ignore transient player read errors
      }
    }, 250);

    return () => clearInterval(id);
  }, [effectiveSourceType]);

  // Direct HTML5 <video> setup on video change
  useEffect(() => {
    if (effectiveSourceType !== "direct") return;
    const el = htmlVideoRef.current;
    if (!el) return;
    el.playbackRate = playbackRateRef.current;
    el.volume = volume;
    el.muted = isMuted;
  }, [effectiveSourceType, resolvedDirectVideoUrl, volume, isMuted]);

  const anyFullscreen = isFullscreen || cssFullscreen;
  const shouldRotateLandscapeCss =
    cssFullscreen &&
    viewportIsPortrait &&
    (manualCssRotate !== null
      ? manualCssRotate
      : videoOrientation === "landscape");

  // Sync fullscreen state with browser events + auto-unlock screen orientation on exit
  useEffect(() => {
    const onFsChange = () => {
      const active = document.fullscreenElement === containerRef.current;
      setIsFullscreen(active);
      if (!active) {
        setManualCssRotate(null);
        try {
          (
            screen.orientation as ScreenOrientation & { unlock?: () => void }
          )?.unlock?.();
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    if (!cssFullscreen) {
      setManualCssRotate(null);
      try {
        (
          screen.orientation as ScreenOrientation & { unlock?: () => void }
        )?.unlock?.();
      } catch {
        // ignore
      }
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCssFullscreen(false);
    };
    window.addEventListener("keydown", onEsc);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onEsc);
    };
  }, [cssFullscreen]);

  // Auto-hide controls smoothly only after 6s of true inactivity (never while paused, buffering, scrubbing, or adjusting speed!)
  useEffect(() => {
    if (!isPlaying || isBuffering || isScrubbing || speedOpen) {
      setControlsVisible(true);
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    } else {
      wakeControls();
    }
  }, [isPlaying, isBuffering, isScrubbing, speedOpen, wakeControls]);

  const tryLockOrientationForVideo = useCallback(
    async (orient: "portrait" | "landscape"): Promise<boolean> => {
      try {
        const so = screen.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        if (so && typeof so.lock === "function") {
          await so.lock(orient);
          return true;
        }
      } catch {
        // iOS Safari / desktop may throw NotSupportedError — handled gracefully by CSS fallback
      }
      return false;
    },
    []
  );

  const toggleFullscreen = useCallback(async () => {
    const el = containerRef.current;
    if (!el) return;

    const targetOrient: "portrait" | "landscape" =
      videoOrientation === "portrait" ? "portrait" : "landscape";

    if (cssFullscreen) {
      setCssFullscreen(false);
      return;
    }

    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
        return;
      }
      if (typeof el.requestFullscreen === "function") {
        await el.requestFullscreen();
        const locked = await tryLockOrientationForVideo(targetOrient);
        // On iOS/browsers that grant fullscreen without honoring orientation lock:
        // if video is landscape on an upright phone, fall back to rotated CSS Cinema Fullscreen!
        if (
          !locked &&
          targetOrient === "landscape" &&
          typeof window !== "undefined" &&
          window.innerHeight > window.innerWidth
        ) {
          await document.exitFullscreen().catch(() => {});
          setCssFullscreen(true);
        }
        return;
      }
      const webkitEl = el as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (typeof webkitEl.webkitRequestFullscreen === "function") {
        await webkitEl.webkitRequestFullscreen();
        await tryLockOrientationForVideo(targetOrient);
        return;
      }
    } catch {
      // Fall back cleanly to CSS Cinema Fullscreen (handles iPhone Safari upright/landscape smoothly!)
    }

    // Also attempt orientation lock in installed PWA mode alongside CSS fullscreen
    tryLockOrientationForVideo(targetOrient);
    setCssFullscreen(true);
  }, [cssFullscreen, videoOrientation, tryLockOrientationForVideo]);

  const handleVolumeChange = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    volumeRef.current = clamped;
    const muted = clamped === 0;
    setIsMuted(muted);
    isMutedRef.current = muted;
    if (clamped > 0) {
      try {
        localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
      } catch {
        // ignore
      }
    }
    if (effectiveSourceTypeRef.current === "youtube" && ytPlayerRef.current) {
      try {
        ytPlayerRef.current.setVolume(Math.round(clamped * 100));
        if (muted) ytPlayerRef.current.mute();
        else ytPlayerRef.current.unMute();
      } catch {
        // ignore
      }
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.volume = clamped;
      htmlVideoRef.current.muted = muted;
    }
  }, []);

  const toggleMute = useCallback(() => {
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (effectiveSourceTypeRef.current === "youtube" && ytPlayerRef.current) {
      try {
        if (nextMuted) ytPlayerRef.current.mute();
        else {
          ytPlayerRef.current.unMute();
          if (volume === 0) {
            setVolume(0.7);
            ytPlayerRef.current.setVolume(70);
          }
        }
      } catch {
        // ignore
      }
    } else if (htmlVideoRef.current) {
      htmlVideoRef.current.muted = nextMuted;
      if (!nextMuted && htmlVideoRef.current.volume === 0) {
        htmlVideoRef.current.volume = 0.7;
        setVolume(0.7);
      }
    }
  }, [isMuted, volume]);

  // Ensure long-press boost safely restores normal speed if finger lifts outside container or window loses focus
  useEffect(() => {
    const handleGlobalRelease = () => {
      endLongPressBoost();
    };
    window.addEventListener("pointerup", handleGlobalRelease);
    window.addEventListener("pointercancel", handleGlobalRelease);
    window.addEventListener("blur", handleGlobalRelease);
    return () => {
      window.removeEventListener("pointerup", handleGlobalRelease);
      window.removeEventListener("pointercancel", handleGlobalRelease);
      window.removeEventListener("blur", handleGlobalRelease);
    };
  }, [endLongPressBoost]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    lastPointerTypeRef.current = e.pointerType || "touch";
    if (e.pointerType === "touch") {
      lastTouchTimeRef.current = Date.now();
    }
    // Capture HUD state BEFORE synthetic mousemove/click events can mutate it
    stageDownHudVisibleRef.current = controlsVisibleRef.current;

    // Start 360ms Long-Press detector for temporary 2x speed while finger is held!
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (hasStarted && isPlayingRef.current && !segmentEnded && !loadError) {
      longPressOriginRef.current = { x: e.clientX, y: e.clientY };
      longPressTimerRef.current = setTimeout(() => {
        longPressTimerRef.current = null;
        if (!isPlayingRef.current || !mountedRef.current) return;
        preBoostRateRef.current = playbackRateRef.current;
        isLongPressBoostRef.current = true;
        setIsLongPressBoost(true);
        applyEngineRateOnly(2);
        setActualRate(2);
        try {
          navigator.vibrate?.(12);
        } catch {
          // ignore
        }
      }, 360);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const origin = longPressOriginRef.current;
    if (origin && longPressTimerRef.current) {
      const dist = Math.hypot(e.clientX - origin.x, e.clientY - origin.y);
      if (dist > 14) {
        // User is scrolling/dragging — cancel long-press 2x timer
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
        longPressOriginRef.current = null;
      }
    }
  };

  // Mobile-first touch & desktop mouse gesture handler:
  // - Long-press (≥360ms): temporary 2x speed until finger lifts
  // - Double-tap left/right (±10s seek) on BOTH touch and mouse
  // - On touch while playing: single-tap toggles HUD controls reliably (6s auto-hide)
  // - On desktop mouse (or before first play / while paused): single-tap toggles Play/Pause
  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;

    if (endLongPressBoost()) {
      // Just released from 2x temporary speed boost — don't toggle Play/Pause or HUD!
      if (singleTapTimerRef.current) {
        clearTimeout(singleTapTimerRef.current);
        singleTapTimerRef.current = null;
      }
      lastTapRef.current.time = 0;
      return;
    }

    if (!hasStarted || (!isPlayingRef.current && !isBuffering)) {
      setSpeedOpen(false);
      togglePlay();
      wakeControls();
      return;
    }

    const isTouch = e.pointerType === "touch";
    lastPointerTypeRef.current = e.pointerType || "touch";
    if (isTouch) {
      lastTouchTimeRef.current = Date.now();
    }
    const wasHudVisible = stageDownHudVisibleRef.current;

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = shouldRotateLandscapeCss
      ? (e.clientY - rect.top) / Math.max(1, rect.height)
      : (e.clientX - rect.left) / Math.max(1, rect.width);
    const side: "left" | "right" = relX >= 0.5 ? "right" : "left";
    const now = Date.now();

    if (
      now - lastTapRef.current.time < 340 &&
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
      if (isTouch) {
        if (wasHudVisible) {
          setControlsVisible(false);
          setSpeedOpen(false);
          if (hideControlsTimerRef.current) {
            clearTimeout(hideControlsTimerRef.current);
          }
        } else {
          wakeControls();
        }
      } else {
        setSpeedOpen(false);
        togglePlay();
        wakeControls();
      }
    }, 240);
  };

  // Keyboard shortcuts when player is focused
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
    } else if (e.key.toLowerCase() === "f") {
      e.preventDefault();
      toggleFullscreen();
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

  // Pointer-capture touch + mouse drag scrubbing on timeline (works in both normal & 90° rotated fullscreen!)
  const calcScrubFromPointer = (clientX: number, clientY: number) => {
    const bar = progressBarRef.current;
    if (!bar || displayDuration <= 0) return null;
    const rect = bar.getBoundingClientRect();
    const ratio = shouldRotateLandscapeCss
      ? Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)))
      : Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return { pct: ratio * 100, sec: effectiveStart + ratio * displayDuration };
  };

  const handleScrubPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const pos = calcScrubFromPointer(e.clientX, e.clientY);
    if (!pos) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    setIsScrubbing(true);
    setScrubPreview(pos);
    wakeControls();
  };

  const handleScrubPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pos = calcScrubFromPointer(e.clientX, e.clientY);
    if (!pos) return;
    if (isScrubbingRef.current || e.pointerType === "mouse") {
      setScrubPreview(pos);
    }
  };

  const handleScrubPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isScrubbingRef.current) return;
    e.stopPropagation();
    const pos = calcScrubFromPointer(e.clientX, e.clientY) ?? scrubPreview;
    setIsScrubbing(false);
    setScrubPreview(null);
    if (pos) {
      setHasStarted(true);
      hasStartedRef.current = true;
      seekToAbsolute(pos.sec);
      wakeControls();
    }
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const posterUrl =
    video.sourceType === "youtube" && video.youtubeId
      ? getYouTubeThumbnail(video.youtubeId)
      : null;

  const speedPct = ((playbackRate - 0.5) / 1.5) * 100;
  const activeProgressPct =
    isScrubbing && scrubPreview ? scrubPreview.pct : progressPct;
  const shownElapsed =
    isScrubbing && scrubPreview
      ? Math.max(0, scrubPreview.sec - effectiveStart)
      : displayElapsed;

  const renderSpeedPanel = (inFullscreenOverlay: boolean) => (
    <div
      dir="rtl"
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className={`rounded-2xl bg-[#0e1a2e]/98 border border-[#C6A15B]/45 p-3.5 shadow-2xl backdrop-blur-md space-y-3 text-white ${
        inFullscreenOverlay
          ? "absolute bottom-20 inset-x-3 sm:left-auto sm:right-4 sm:w-80 z-30"
          : "w-full"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
          <Gauge className="w-4 h-4 text-[#E3C582]" />
          <span>سرعة الفيديو</span>
        </div>
        <div className="flex items-center gap-1.5">
          {playbackRate !== 1 && (
            <button
              type="button"
              onClick={() => applyPlaybackRate(1)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white/90 cursor-pointer"
            >
              1x افتراضي
            </button>
          )}
          <span
            dir="ltr"
            className="px-2.5 py-1 rounded-lg text-xs font-bold font-mono text-[#142033]"
            style={{ backgroundColor: "#E3C582" }}
          >
            {playbackRate.toFixed(2).replace(/\.00$/, ".0")}x
          </span>
        </div>
      </div>

      {/* Continuous Slider 0.5 → 2.0 */}
      <div dir="ltr" className="space-y-1.5">
        <input
          type="range"
          min={0.5}
          max={2}
          step={0.05}
          value={playbackRate}
          aria-label="تغيير سرعة الفيديو من 0.5 إلى 2"
          onChange={(e) => applyPlaybackRate(Number(e.target.value))}
          className="w-full h-2.5 rounded-full appearance-none cursor-pointer accent-[#D2B06B]"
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

      {/* Quick Speed Presets (Thumb-friendly 4-col on mobile, 7-col on desktop) */}
      <div dir="ltr" className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
        {SPEED_PRESETS.map((preset) => {
          const active = Math.abs(playbackRate - preset) < 0.03;
          return (
            <button
              key={preset}
              type="button"
              onClick={() => applyPlaybackRate(preset)}
              className={`py-2 rounded-xl text-xs font-bold font-mono cursor-pointer transition ${
                active
                  ? "bg-[#D2B06B] text-[#142033]"
                  : "bg-white/10 text-white/85 hover:bg-white/20"
              }`}
            >
              {preset}x
            </button>
          );
        })}
      </div>

      {effectiveSourceType === "youtube" &&
        Math.abs(actualRate - playbackRate) > 0.04 && (
          <div className="text-[11px] text-amber-200/85 leading-snug">
            تم تطبيق أقرب سرعة مدعومة من المصدر ({actualRate}x).
          </div>
        )}
    </div>
  );

  return (
    <div className="space-y-2.5 min-w-0">
      {/* Fullscreen dark backdrop (ensures zero background peek behind rotated iOS screen) */}
      {cssFullscreen && (
        <div
          className="fixed inset-0 z-40 bg-[#070e1a]"
          aria-hidden="true"
        />
      )}

      {/* Comfortable outer mobile breathing margin when inline (not hugging screen edges) */}
      <div className={anyFullscreen ? "" : "px-1.5 sm:px-0"}>
        {/* Main Riwaq Cinema Player Container (Supports native + iOS CSS Cinema Fullscreen + Auto Orientation!) */}
        <div
          ref={containerRef}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onMouseMove={(e) => {
            // Ignore synthetic mousemove fired by mobile browsers after touch taps
            if (Date.now() - lastTouchTimeRef.current < 900) return;
            if (e.movementX !== 0 || e.movementY !== 0) {
              lastPointerTypeRef.current = "mouse";
              wakeControls();
            }
          }}
          onMouseLeave={() => {
            if (Date.now() - lastTouchTimeRef.current < 1200) return;
            // Only auto-hide on mouse leave for genuine desktop mouse — never kill mobile touch HUD!
            if (
              lastPointerTypeRef.current === "mouse" &&
              isPlaying &&
              !isBuffering &&
              !isScrubbingRef.current &&
              !speedOpenRef.current
            ) {
              if (hideControlsTimerRef.current) {
                clearTimeout(hideControlsTimerRef.current);
              }
              hideControlsTimerRef.current = setTimeout(() => {
                if (!isScrubbingRef.current && !speedOpenRef.current) {
                  setControlsVisible(false);
                }
              }, 900);
            }
          }}
          className={`relative overflow-hidden bg-[#0b1526] select-none outline-none focus-visible:ring-2 focus-visible:ring-[var(--gold)] ${
            shouldRotateLandscapeCss
              ? "fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 w-[100dvh] h-[100dvw] z-50 rounded-none"
              : cssFullscreen
              ? "fixed inset-0 z-50 h-dvh w-screen rounded-none"
              : isFullscreen
              ? "w-full h-screen rounded-none"
              : videoOrientation === "portrait"
              ? "aspect-[9/16] w-full max-w-[340px] max-h-[70dvh] mx-auto rounded-2xl sm:rounded-3xl border border-[var(--border-soft)] shadow-lg"
              : "w-full aspect-video rounded-2xl sm:rounded-3xl border border-[var(--border-soft)] shadow-lg"
          }`}
        >
        {/* Underlying Media Engine (Pointer-events disabled so Riwaq overlay handles ALL clicks/double-taps/long-press!) */}
        {effectiveSourceType === "youtube" ? (
          <div
            ref={ytHostRef}
            className="absolute inset-0 w-full h-full pointer-events-none select-none [&_iframe]:pointer-events-none [&_iframe]:select-none"
          />
        ) : (
          <video
            ref={htmlVideoRef}
            src={resolvedDirectVideoUrl}
            playsInline
            preload="metadata"
            className="absolute inset-0 w-full h-full object-contain bg-black pointer-events-none"
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              if (Number.isFinite(el.duration) && el.duration > 0) {
                setMediaDuration(el.duration);
              }
              if (el.videoWidth > 0 && el.videoHeight > 0) {
                setVideoOrientation(
                  el.videoHeight > el.videoWidth ? "portrait" : "landscape"
                );
              }
              el.currentTime = currentTime;
              el.playbackRate = playbackRateRef.current;
            }}
            onPlay={() => {
              setHasStarted(true);
              setIsPlaying(true);
              setIsBuffering(false);
              setSegmentEnded(false);
            }}
            onPause={() => {
              setIsPlaying(false);
              setControlsVisible(true);
            }}
            onWaiting={() => setIsBuffering(true)}
            onPlaying={() => setIsBuffering(false)}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              const t = el.currentTime;
              setCurrentTime(t);
              if (el.buffered.length > 0 && el.duration > 0) {
                setBufferedRatio(
                  el.buffered.end(el.buffered.length - 1) / el.duration
                );
              }
              if (
                clipModeRef.current &&
                videoRef.current.endSeconds !== null &&
                !el.paused &&
                t >= videoRef.current.endSeconds
              ) {
                el.pause();
                setIsPlaying(false);
                setSegmentEnded(true);
                setControlsVisible(true);
              }
            }}
            onEnded={() => {
              setIsPlaying(false);
              setSegmentEnded(true);
              setControlsVisible(true);
            }}
            onError={() => {
              setIsBuffering(false);
              setLoadError("تعذّر تحميل ملف الفيديو المباشر.");
            }}
          />
        )}

        {/* Interactive Full-Stage Gesture Layer (LTR coordinates: Left=-10s, Right=+10s, LongPress=2x) */}
        <div
          dir="ltr"
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={() => endLongPressBoost()}
          onContextMenu={(e) => e.preventDefault()}
          style={{
            WebkitTouchCallout: "none",
            WebkitUserSelect: "none",
            touchAction: anyFullscreen ? "none" : "pan-y",
          }}
          className="absolute inset-0 z-10 cursor-pointer"
        >
          {/* Floating Long-Press 2x Temporary Speed Boost Pill */}
          {isLongPressBoost && (
            <div
              dir="rtl"
              className="absolute top-12 sm:top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-none px-3.5 py-1.5 rounded-full bg-black/82 border border-[#E3C582]/65 text-white shadow-xl backdrop-blur-md inline-flex items-center gap-1.5 text-xs font-bold"
            >
              <FastForward className="w-3.5 h-3.5 text-[#E3C582]" />
              <span dir="ltr" className="font-mono text-[#E3C582]">
                2x
              </span>
              <span>تسريع مؤقت</span>
            </div>
          )}
          {/* Pre-play Poster OR Paused Cover (Cleanly hides YouTube's pause/related suggestions!) */}
          {(!hasStarted || (!isPlaying && !isBuffering && !segmentEnded)) &&
            !loadError && (
              <div
                className={`absolute inset-0 flex flex-col items-center justify-center transition-opacity duration-300 ${
                  !hasStarted
                    ? "bg-gradient-to-t from-[#0b1526]/95 via-[#0b1526]/65 to-[#0b1526]/45"
                    : "bg-[#0b1526]/40"
                }`}
              >
                {!hasStarted && posterUrl && (
                  <img
                    src={posterUrl}
                    alt={video.title}
                    className="absolute inset-0 w-full h-full object-cover opacity-45 -z-10"
                  />
                )}

                {!hasStarted ? (
                  <div className="flex flex-col items-center gap-2 sm:gap-3 px-4 text-center">
                    <div
                      className="w-14 h-14 sm:w-20 sm:h-20 rounded-full flex items-center justify-center shadow-2xl border-2 border-white/25 transition-transform duration-200 hover:scale-105 active:scale-95"
                      style={{
                        background:
                          "linear-gradient(135deg, #D2B06B 0%, #A9833C 100%)",
                      }}
                    >
                      <Play className="w-6 h-6 sm:w-9 sm:h-9 text-white fill-white translate-x-0.5" />
                    </div>
                    <div dir="rtl" className="space-y-1 max-w-md">
                      <div className="text-xs sm:text-base font-bold text-white drop-shadow line-clamp-1 sm:line-clamp-2">
                        {video.title}
                      </div>
                      <div className="hidden sm:flex flex-wrap items-center justify-center gap-2 text-xs text-white/80">
                        {teacherName && (
                          <span className="px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-xs">
                            {teacherName}
                          </span>
                        )}
                        {isClipped && (
                          <span
                            className="px-2.5 py-0.5 rounded-full bg-[var(--gold)]/30 text-[#F4E3BC] font-mono"
                            dir="ltr"
                          >
                            {formatSeconds(video.startSeconds)}
                            {video.endSeconds !== null
                              ? ` – ${formatSeconds(video.endSeconds)}`
                              : " →"}
                          </span>
                        )}
                      </div>
                      <div className="hidden sm:block text-[11px] text-white/60 pt-1">
                        ضغطتان يميناً للتقديم 10 ثوانٍ • ضغطتان يساراً للترجيع 10 ثوانٍ
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2 px-4 text-center">
                    <div
                      className="w-13 h-13 sm:w-16 sm:h-16 rounded-full flex items-center justify-center shadow-2xl border-2 border-white/30 transition-transform duration-200 hover:scale-105 active:scale-95"
                      style={{
                        background:
                          "linear-gradient(135deg, #D2B06B 0%, #A9833C 100%)",
                      }}
                    >
                      <Play className="w-6 h-6 sm:w-7 sm:h-7 text-white fill-white translate-x-0.5" />
                    </div>
                    <span
                      dir="rtl"
                      className="hidden sm:inline-block px-3 py-1 rounded-full bg-black/55 border border-white/15 text-[11px] font-semibold text-white/90"
                    >
                      متوقف مؤقتاً — اضغط للمتابعة
                    </span>
                  </div>
                )}
              </div>
            )}

          {/* YouTube-Mobile Centered Thumb Controls (-10s | Pause | +10s) when HUD is visible while playing */}
          {hasStarted &&
            isPlaying &&
            controlsVisible &&
            !isBuffering &&
            !segmentEnded &&
            !loadError && (
              <div
                onPointerUp={(e) => e.stopPropagation()}
                onClick={(e) => e.stopPropagation()}
                className="sm:hidden absolute inset-0 flex items-center justify-center gap-6 pointer-events-none"
              >
                <button
                  type="button"
                  onClick={() => seekBySeconds(-10, "left")}
                  aria-label="ترجيع 10 ثوانٍ"
                  className="pointer-events-auto w-11 h-11 rounded-full bg-black/60 border border-white/20 text-white flex flex-col items-center justify-center active:scale-90 transition shadow-lg"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span className="text-[9px] font-bold font-mono leading-none mt-0.5">
                    10
                  </span>
                </button>

                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label="إيقاف مؤقت"
                  className="pointer-events-auto w-13 h-13 rounded-full bg-black/65 border border-[#E3C582]/55 text-white flex items-center justify-center active:scale-90 transition shadow-xl"
                >
                  <Pause className="w-6 h-6 fill-white" />
                </button>

                <button
                  type="button"
                  onClick={() => seekBySeconds(10, "right")}
                  aria-label="تقديم 10 ثوانٍ"
                  className="pointer-events-auto w-11 h-11 rounded-full bg-black/60 border border-white/20 text-white flex flex-col items-center justify-center active:scale-90 transition shadow-lg"
                >
                  <RotateCw className="w-4 h-4" />
                  <span className="text-[9px] font-bold font-mono leading-none mt-0.5">
                    10
                  </span>
                </button>
              </div>
            )}

          {/* Buffering Spinner */}
          {isBuffering && !loadError && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none">
              <div className="w-12 h-12 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">
                <Loader2 className="w-6 h-6 text-[#DFC48C] animate-spin" />
              </div>
            </div>
          )}

          {/* Double-Tap ±10s Animated Ripple Feedback */}
          {seekFeedback && (
            <div
              key={seekFeedback.key}
              className={`absolute inset-y-0 w-2/5 flex items-center justify-center pointer-events-none transition-opacity ${
                seekFeedback.side === "right"
                  ? "right-0 rounded-l-full bg-gradient-to-l from-white/22 to-transparent"
                  : "left-0 rounded-r-full bg-gradient-to-r from-white/22 to-transparent"
              }`}
            >
              <div className="flex flex-col items-center gap-1 px-4 py-2.5 rounded-2xl bg-black/65 border border-white/20 text-white shadow-xl backdrop-blur-sm">
                {seekFeedback.side === "right" ? (
                  <FastForward className="w-6 h-6 text-[#E6C987]" />
                ) : (
                  <Rewind className="w-6 h-6 text-[#E6C987]" />
                )}
                <span className="text-xs sm:text-sm font-bold font-mono" dir="ltr">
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
              className="absolute inset-0 z-20 bg-[#0b1526]/90 backdrop-blur-sm flex flex-col items-center justify-center gap-4 p-5 text-center"
            >
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--gold)]/25 text-[#F0D9A3]">
                  <Scissors className="w-3.5 h-3.5" />
                  <span>
                    {clipMode && video.endSeconds !== null
                      ? "انتهى المقطع المخصص لهذا الموضوع"
                      : "انتهى الدرس المرئي"}
                  </span>
                </span>
                <div className="text-base sm:text-lg font-bold text-white pt-1">
                  {video.title}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    seekToAbsolute(effectiveStart, true);
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/12 hover:bg-white/20 text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة المقطع</span>
                </button>

                {clipMode && video.endSeconds !== null && (
                  <button
                    type="button"
                    onClick={resumeFullVideo}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-white/12 hover:bg-white/20 text-white inline-flex items-center gap-1.5 cursor-pointer transition"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>إكمال الفيديو كاملاً</span>
                  </button>
                )}

                {hasNextTopic && onNextTopic && (
                  <button
                    type="button"
                    onClick={onNextTopic}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer transition shadow-md"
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
              className="absolute inset-0 z-20 bg-[#0b1526]/95 flex flex-col items-center justify-center gap-3 p-6 text-center"
            >
              <div className="text-sm font-bold text-amber-300">{loadError}</div>
              <a
                href={video.videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 rounded-xl text-xs font-bold text-white"
                style={{ backgroundColor: "var(--gold)" }}
              >
                فتح الفيديو في نافذة جديدة
              </a>
            </div>
          )}
        </div>

        {/* Top Floating Info Bar (Title + Orientation Toggle in iOS Fullscreen + Clip/Full Video Switcher) */}
        <div
          dir="rtl"
          onPointerDown={(e) => {
            e.stopPropagation();
            wakeControls();
          }}
          onPointerUp={(e) => e.stopPropagation()}
          className={`absolute top-0 inset-x-0 z-20 ${
            anyFullscreen
              ? "px-[max(1.25rem,env(safe-area-inset-top))] pt-[max(0.9rem,env(safe-area-inset-top))] pb-6"
              : "px-3.5 sm:px-4 pt-3 pb-5 sm:pb-6"
          } bg-gradient-to-b from-black/82 via-black/45 to-transparent flex items-center justify-between gap-2 transition-opacity duration-200 ${
            controlsVisible || !isPlaying
              ? "opacity-100"
              : "opacity-0 pointer-events-none"
          }`}
        >
          <div className="min-w-0 flex items-center gap-1.5 sm:gap-2">
            <span
              className="px-1.5 sm:px-2 py-0.5 rounded-md sm:rounded-lg text-[9px] sm:text-[10px] font-bold text-[#142033] shrink-0"
              style={{ backgroundColor: "#E3C582" }}
            >
              رِواق
            </span>
            <span className="text-[11px] sm:text-xs font-semibold text-white truncate">
              {video.title}
            </span>
            {teacherTitle && (
              <span className="hidden md:inline text-[11px] text-white/65 truncate">
                — {teacherTitle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {offlineBlobUrl && (
              <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-semibold bg-emerald-500/25 border border-emerald-400/50 text-emerald-100 inline-flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                <span className="hidden sm:inline">بدون إنترنت</span>
              </span>
            )}
            {isClipped && (
              <button
                type="button"
                onClick={() => {
                  const nextClip = !clipMode;
                  setClipMode(nextClip);
                  setSegmentEnded(false);
                  if (nextClip && currentTime < video.startSeconds) {
                    seekToAbsolute(video.startSeconds);
                  }
                }}
                className={`shrink-0 px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition border ${
                  clipMode
                    ? "bg-[var(--gold)]/25 border-[#E3C582]/60 text-[#F6E2B3]"
                    : "bg-white/10 border-white/20 text-white/85 hover:bg-white/20"
                }`}
                title="التبديل بين المقطع المخصص لهذا الموضوع والفيديو الكامل"
              >
                <Scissors className="w-3 h-3" />
                <span>{clipMode ? "نطاق الموضوع" : "الفيديو الكامل"}</span>
              </button>
            )}
          </div>
        </div>

        {/* Bottom Custom Control Bar (dir="ltr" so timeline & volume progress left-to-right!) */}
        <div
          dir="ltr"
          onPointerDown={(e) => {
            e.stopPropagation();
            wakeControls();
          }}
          onPointerUp={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            wakeControls();
          }}
          className={`absolute bottom-0 inset-x-0 z-20 ${
            anyFullscreen
              ? "px-[max(1.25rem,env(safe-area-inset-top))] pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-8"
              : "px-3.5 sm:px-4 pb-2.5 sm:pb-3 pt-6 sm:pt-8"
          } bg-gradient-to-t from-black/92 via-black/65 to-transparent transition-opacity duration-200 ${
            controlsVisible || !isPlaying || isScrubbing || speedOpen
              ? "opacity-100"
              : "opacity-0 pointer-events-none"
          }`}
        >
          {/* In Fullscreen Mode, overlay speed drawer cleanly inside fullscreen */}
          {anyFullscreen && speedOpen && renderSpeedPanel(true)}

          {/* Touch-Friendly Draggable Seek Progress Bar (32px–36px touch hit area) */}
          <div
            ref={progressBarRef}
            onPointerDown={handleScrubPointerDown}
            onPointerMove={handleScrubPointerMove}
            onPointerUp={handleScrubPointerUp}
            onPointerCancel={handleScrubPointerUp}
            onPointerLeave={() => {
              if (!isScrubbingRef.current) setScrubPreview(null);
            }}
            className="group relative w-full h-8 sm:h-6 flex items-center cursor-pointer touch-none -mb-0.5 sm:mb-1"
          >
            {/* Hover / Drag Timestamp Tooltip */}
            {scrubPreview && (
              <div
                style={{
                  left: `${Math.max(8, Math.min(92, scrubPreview.pct))}%`,
                }}
                className="absolute -top-6 -translate-x-1/2 px-2 py-0.5 rounded-md bg-black/90 border border-[#E3C582]/40 text-[11px] font-bold font-mono text-[#F4E3BC] pointer-events-none shadow"
              >
                {formatSeconds(Math.max(0, scrubPreview.sec - effectiveStart))}
              </div>
            )}

            <div className="relative w-full h-1.5 sm:h-1.5 group-hover:h-2 transition-all rounded-full bg-white/25 overflow-hidden">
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
                      key={seg.videoId}
                      style={{ left: `${Math.min(99, leftPct)}%` }}
                      className="absolute inset-y-0 w-0.5 bg-white/80 z-10"
                      title={seg.title}
                    />
                  );
                })}

              <div
                className="absolute inset-y-0 left-0 rounded-full"
                style={{
                  width: `${activeProgressPct}%`,
                  background: "linear-gradient(90deg, #B89146 0%, #E8CC8C 100%)",
                }}
              />
            </div>

            <div
              style={{ left: `${activeProgressPct}%` }}
              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F2D99B] border-2 border-[#0b1526] shadow-md transition-transform pointer-events-none ${
                isScrubbing
                  ? "w-4.5 h-4.5 scale-115"
                  : "w-3.5 h-3.5 group-hover:scale-110"
              }`}
            />
          </div>

          {/* Zero-Crowding Mobile-First Controls Row */}
          <div className="flex items-center justify-between gap-1.5 sm:gap-2 text-white">
            {/* Left Group: Play/Pause, Desktop -10/+10 & Volume, Clean Time */}
            <div className="flex items-center gap-1 sm:gap-1.5 min-w-0">
              <button
                type="button"
                onClick={togglePlay}
                disabled={Boolean(loadError)}
                aria-label={isPlaying ? "إيقاف مؤقت" : "تشغيل"}
                className="w-9 h-9 rounded-xl bg-white/12 hover:bg-white/22 active:scale-95 flex items-center justify-center cursor-pointer transition disabled:opacity-50 shrink-0"
              >
                {isPlaying ? (
                  <Pause className="w-4 h-4 fill-white" />
                ) : (
                  <Play className="w-4 h-4 fill-white translate-x-0.5" />
                )}
              </button>

              {/* -10s / +10s inline on tablet/desktop (on mobile they live in the spacious center thumb overlay + double-tap!) */}
              <button
                type="button"
                onClick={() => seekBySeconds(-10, "left")}
                title="ترجيع 10 ثوانٍ (أو ضغطتين يساراً)"
                aria-label="ترجيع 10 ثوانٍ"
                className="hidden sm:inline-flex px-2 h-9 rounded-xl bg-white/8 hover:bg-white/20 items-center gap-0.5 text-[11px] font-bold font-mono cursor-pointer transition"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>10</span>
              </button>

              <button
                type="button"
                onClick={() => seekBySeconds(10, "right")}
                title="تقديم 10 ثوانٍ (أو ضغطتين يميناً)"
                aria-label="تقديم 10 ثوانٍ"
                className="hidden sm:inline-flex px-2 h-9 rounded-xl bg-white/8 hover:bg-white/20 items-center gap-0.5 text-[11px] font-bold font-mono cursor-pointer transition"
              >
                <span>10</span>
                <RotateCw className="w-3.5 h-3.5" />
              </button>

              {/* Volume Control (Desktop) */}
              <div className="hidden sm:flex items-center gap-1 group/vol ms-0.5">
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

              {/* Clean Never-Truncated Time Display */}
              <span className="text-[11px] sm:text-xs font-mono text-white/95 ms-1 tabular-nums whitespace-nowrap">
                {formatSeconds(shownElapsed)}
                <span className="text-white/45 mx-0.5 sm:mx-1">/</span>
                <span className="text-white/75">
                  {displayDuration > 0 ? formatSeconds(displayDuration) : "--:--"}
                </span>
              </span>
            </div>

            {/* Right Group: Mobile Mute, Speed Slider Button, Fullscreen */}
            <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? "إلغاء كتم الصوت" : "كتم الصوت"}
                className="sm:hidden w-9 h-9 rounded-xl bg-white/8 hover:bg-white/20 active:scale-95 flex items-center justify-center cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-white/75" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              {/* Speed Slider Trigger Button */}
              <button
                type="button"
                onClick={() => setSpeedOpen((o) => !o)}
                title="تغيير سرعة التشغيل (0.5x – 2.0x)"
                className={`px-2.5 h-9 rounded-xl text-[11px] sm:text-xs font-bold font-mono inline-flex items-center gap-1 cursor-pointer active:scale-95 transition border ${
                  speedOpen || playbackRate !== 1
                    ? "bg-[#D2B06B] text-[#142033] border-[#E8CC8C]"
                    : "bg-white/10 text-white border-white/15 hover:bg-white/20"
                }`}
              >
                <Gauge className="w-3.5 h-3.5" />
                <span>{playbackRate.toFixed(2).replace(/\.00$/, "")}x</span>
              </button>

              {cssFullscreen && viewportIsPortrait && (
                <button
                  type="button"
                  onClick={() =>
                    setManualCssRotate((prev) =>
                      prev !== null ? !prev : !shouldRotateLandscapeCss
                    )
                  }
                  title="تدوير الشاشة (بالطول / بالعرض)"
                  aria-label="تدوير الشاشة"
                  className="px-2 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center gap-1 cursor-pointer transition text-[11px] font-semibold"
                >
                  <RotateCw className="w-3.5 h-3.5 text-[#E3C582]" />
                  <span className="hidden xs:inline">تدوير</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleFullscreen}
                aria-label={anyFullscreen ? "الخروج من ملء الشاشة" : "ملء الشاشة"}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center cursor-pointer transition"
              >
                {anyFullscreen ? (
                  <Minimize className="w-4 h-4" />
                ) : (
                  <Maximize className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
        </div>
      </div>

      {/* Unclipped Inline Speed Slider Drawer directly beneath video when NOT in fullscreen */}
      {!anyFullscreen && speedOpen && renderSpeedPanel(false)}

      {/* Dual Download Controls: Save Inside App (Offline) + Save to Phone */}
      {!hideDownloadBar && (
        <MediaDownloadBar
          id={`video:${video.id}`}
          kind="video"
          itemId={video.id}
          mediaUrl={downloadableVideoUrl}
          title={video.title}
          teacherName={teacherName}
          teacherTitle={teacherTitle}
          bookTitle={bookTitle}
          bookSlug={bookSlug}
          topicTitle={topicTitle}
          startSeconds={video.startSeconds}
          endSeconds={video.endSeconds}
          durationSeconds={mediaDuration || video.durationSeconds}
          mimeType="video/mp4"
          fileSizeBytes={video.downloadFileSizeBytes ?? null}
          notes={video.notes}
          youtubeFallbackUrl={
            video.sourceType === "youtube" ? video.videoUrl : null
          }
        />
      )}

      {/* Sibling Video Segments Strip (when ONE video is split into MULTIPLE topics!) */}
      {siblingSegments.length > 1 && (
        <div className="riwaq-pill rounded-2xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--gold-dark)]">
              <Layers className="w-3.5 h-3.5" />
              <span>تقسيمات هذا الفيديو ({siblingSegments.length} أجزاء ومواضيع)</span>
            </div>
            <span className="text-[11px] text-[var(--text-muted)]">
              اضغط للانتقال المباشر للموضوع
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {siblingSegments.map((seg) => {
              const isActive = seg.videoId === video.id;
              return (
                <button
                  key={seg.videoId}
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
                  <div className="flex items-center gap-1.5 text-[10px] font-mono opacity-85" dir="ltr">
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
      {video.notes && (
        <div className="riwaq-pill-soft rounded-2xl px-3.5 py-2.5 text-xs text-[var(--text-muted)] leading-relaxed flex items-start gap-2">
          <ChevronRight className="w-3.5 h-3.5 text-[var(--gold)] mt-0.5 shrink-0" />
          <span>{video.notes}</span>
        </div>
      )}
    </div>
  );
}
