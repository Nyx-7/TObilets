import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ExamQuestion, QuestionStatus } from '../types/exam';
import {
  extractQuestionAudioSegments,
  findActiveCueAtTime,
  findSeekTimeMs,
  resolveNextQuestionId,
  type ActiveAudioCue,
  type AudioManifest,
  type AudioPlaybackMode,
  type AudioSeekTarget,
  type AudioTextSegment,
  type AudioTimingsFile,
} from '../utils/audioTextPrep';

const AUDIO_CACHE_NAME = 'baza-audio-v1';
const SPEED_STORAGE_KEY = 'studium_audio_speed_v1';
const MODE_STORAGE_KEY = 'studium_audio_mode_v1';
const SKIP_MASTERED_STORAGE_KEY = 'studium_audio_skip_mastered_v1';

export const AUDIO_SPEED_OPTIONS = [0.85, 1.0, 1.15, 1.3, 1.5] as const;
export type AudioSleepOption = 'off' | '15' | '30' | 'end';

export interface UseTicketAudioPlayerOptions {
  disciplineId: string;
  disciplineLabel: string;
  questions: ExamQuestion[];
  activeQuestion: ExamQuestion | null;
  questionStatuses: Record<string, QuestionStatus>;
  onSelectQuestion: (questionId: string) => void;
  enabled: boolean;
}

export interface TicketAudioPlayerState {
  isPanelOpen: boolean;
  isMinimized: boolean;
  isPlaying: boolean;
  hasStarted: boolean;
  isLoading: boolean;
  sourceKind: 'neural' | 'speech';
  manifestVoice: string | null;
  manifestEngine: string | null;
  hasAnyNeuralAudio: boolean;
  currentHasNeuralAudio: boolean;
  currentTimeMs: number;
  durationMs: number;
  playbackRate: number;
  mode: AudioPlaybackMode;
  skipMastered: boolean;
  sleepOption: AudioSleepOption;
  sleepRemainingSec: number | null;
  activeCue: ActiveAudioCue | null;
  captionText: string;
  captionWords: string[];
  activeCaptionWordIndex: number;
  cachedCount: number;
  totalNeuralCount: number;
  isDownloadingOffline: boolean;
  offlineProgressText: string | null;
  currentIsCached: boolean;
  errorMessage: string | null;
  audioInteractive: boolean;
  togglePanel: () => void;
  closePanel: () => void;
  setMinimized: (minimized: boolean) => void;
  play: () => void;
  pause: () => void;
  togglePlayPause: () => void;
  stop: () => void;
  seekByMs: (deltaMs: number) => void;
  seekToMs: (ms: number) => void;
  seekToTarget: (target: AudioSeekTarget) => void;
  stepQuestion: (direction: 1 | -1) => void;
  setPlaybackRate: (rate: number) => void;
  cycleMode: () => void;
  setMode: (mode: AudioPlaybackMode) => void;
  toggleSkipMastered: () => void;
  cycleSleepOption: () => void;
  downloadCurrentOffline: () => Promise<void>;
  downloadAllOffline: () => Promise<void>;
}

const MODE_ORDER: AudioPlaybackMode[] = ['single', 'loop-one', 'playlist', 'loop-all'];
const SLEEP_ORDER: AudioSleepOption[] = ['off', '15', '30', 'end'];

function readStoredSpeed(): number {
  try {
    const raw = window.localStorage.getItem(SPEED_STORAGE_KEY);
    const parsed = raw ? Number.parseFloat(raw) : 1.0;
    return AUDIO_SPEED_OPTIONS.includes(parsed as (typeof AUDIO_SPEED_OPTIONS)[number])
      ? parsed
      : 1.0;
  } catch {
    return 1.0;
  }
}

function readStoredMode(): AudioPlaybackMode {
  try {
    const raw = window.localStorage.getItem(MODE_STORAGE_KEY) as AudioPlaybackMode | null;
    if (raw && MODE_ORDER.includes(raw)) return raw;
  } catch {
    // ignore storage errors
  }
  return 'single';
}

function readStoredSkipMastered(): boolean {
  try {
    return window.localStorage.getItem(SKIP_MASTERED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function pickBestRussianVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const ruVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('ru'));
  if (!ruVoices.length) return null;
  const preferredNames = ['svetlana', 'irina', 'milena', 'katya', 'dariya', 'elena', 'google'];
  for (const name of preferredNames) {
    const found = ruVoices.find((v) => v.name.toLowerCase().includes(name));
    if (found) return found;
  }
  return ruVoices[0];
}

function isValidManifestPayload(val: unknown): val is AudioManifest {
  return Boolean(
    val &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      typeof (val as AudioManifest).disciplineId === 'string' &&
      (val as AudioManifest).items &&
      typeof (val as AudioManifest).items === 'object',
  );
}

export function useTicketAudioPlayer({
  disciplineId,
  disciplineLabel,
  questions,
  activeQuestion,
  questionStatuses,
  onSelectQuestion,
  enabled,
}: UseTicketAudioPlayerOptions): TicketAudioPlayerState {
  const [manifest, setManifest] = useState<AudioManifest | null>(null);
  const [timingsMap, setTimingsMap] = useState<Record<string, AudioTimingsFile>>({});
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [playbackRate, setPlaybackRateState] = useState<number>(() => readStoredSpeed());
  const [mode, setModeState] = useState<AudioPlaybackMode>(() => readStoredMode());
  const [skipMastered, setSkipMastered] = useState<boolean>(() => readStoredSkipMastered());
  const [sleepOption, setSleepOption] = useState<AudioSleepOption>('off');
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number | null>(null);
  const [speechCue, setSpeechCue] = useState<ActiveAudioCue | null>(null);
  const [speechSegIdx, setSpeechSegIdx] = useState(0);
  const [cachedIds, setCachedIds] = useState<Set<string>>(new Set());
  const [isDownloadingOffline, setIsDownloadingOffline] = useState(false);
  const [offlineProgressText, setOfflineProgressText] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fadeRafRef = useRef<number | null>(null);
  const pendingAutoPlayRef = useRef(false);
  const speechActiveRef = useRef(false);
  const speechSegIdxRef = useRef(0);
  const speechSegmentsRef = useRef<AudioTextSegment[]>([]);
  const speechWordTimerRef = useRef<number | null>(null);
  const sleepDeadlineRef = useRef<number | null>(null);
  const sleepFadingRef = useRef(false);
  const nextTimerRef = useRef<number | null>(null);
  const playRef = useRef<() => void>(() => {});
  const pauseRef = useRef<() => void>(() => {});
  const stopRef = useRef<() => void>(() => {});
  const handleTrackEndedRef = useRef<() => void>(() => {});
  const activeQuestionRef = useRef(activeQuestion);
  const modeRef = useRef(mode);
  const skipMasteredRef = useRef(skipMastered);
  const statusesRef = useRef(questionStatuses);
  const questionsRef = useRef(questions);
  const sleepOptionRef = useRef(sleepOption);
  const playbackRateRef = useRef(playbackRate);

  activeQuestionRef.current = activeQuestion;
  modeRef.current = mode;
  skipMasteredRef.current = skipMastered;
  statusesRef.current = questionStatuses;
  questionsRef.current = questions;
  sleepOptionRef.current = sleepOption;
  playbackRateRef.current = playbackRate;

  const currentQuestionId = activeQuestion?.id ?? null;
  const manifestItem = currentQuestionId && manifest ? manifest.items[currentQuestionId] ?? null : null;
  const currentHasNeuralAudio = Boolean(manifestItem);
  const hasAnyNeuralAudio = Boolean(manifest && Object.keys(manifest.items).length > 0);
  const sourceKind: 'neural' | 'speech' = currentHasNeuralAudio ? 'neural' : 'speech';
  const currentTimings = currentQuestionId ? timingsMap[currentQuestionId] ?? null : null;

  const activeSegments = useMemo(
    () => (activeQuestion ? extractQuestionAudioSegments(activeQuestion) : []),
    [activeQuestion],
  );

  // Clear fade/timers helper
  const clearFade = useCallback(() => {
    if (fadeRafRef.current !== null) {
      cancelAnimationFrame(fadeRafRef.current);
      fadeRafRef.current = null;
    }
  }, []);

  const clearSpeechTimers = useCallback(() => {
    if (speechWordTimerRef.current !== null) {
      window.clearTimeout(speechWordTimerRef.current);
      speechWordTimerRef.current = null;
    }
  }, []);

  const cancelSpeech = useCallback(() => {
    speechActiveRef.current = false;
    clearSpeechTimers();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore synthesis errors
      }
    }
  }, [clearSpeechTimers]);

  const fadeVolume = useCallback(
    (audio: HTMLAudioElement, from: number, to: number, ms: number, onDone?: () => void) => {
      clearFade();
      const start = performance.now();
      audio.volume = Math.max(0, Math.min(1, from));
      const tick = (now: number) => {
        const progress = Math.min(1, (now - start) / Math.max(1, ms));
        audio.volume = Math.max(0, Math.min(1, from + (to - from) * progress));
        if (progress < 1) {
          fadeRafRef.current = requestAnimationFrame(tick);
        } else {
          fadeRafRef.current = null;
          onDone?.();
        }
      };
      fadeRafRef.current = requestAnimationFrame(tick);
    },
    [clearFade],
  );

  // Load manifest quietly when discipline changes
  useEffect(() => {
    let cancelled = false;
    setManifest(null);
    setTimingsMap({});
    setCachedIds(new Set());

    if (!enabled) return () => { cancelled = true; };

    const manifestUrl = `/audio/${encodeURIComponent(disciplineId)}/manifest.json`;
    fetch(manifestUrl, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) return null;
        return res.json();
      })
      .then((json) => {
        if (cancelled) return;
        if (isValidManifestPayload(json)) {
          setManifest(json);
        }
      })
      .catch(() => {
        // Silent fallback when manifest does not exist yet
      });

    return () => {
      cancelled = true;
    };
  }, [disciplineId, enabled]);

  // Refresh offline cache membership
  const refreshCachedIds = useCallback(async (activeManifest: AudioManifest | null) => {
    if (!activeManifest || typeof window === 'undefined' || !('caches' in window)) {
      setCachedIds(new Set());
      return;
    }
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const found = new Set<string>();
      for (const [qid, item] of Object.entries(activeManifest.items)) {
        const match = await cache.match(window.location.origin + item.src);
        if (match) found.add(qid);
      }
      setCachedIds(found);
    } catch {
      // ignore cache API errors
    }
  }, []);

  useEffect(() => {
    void refreshCachedIds(manifest);
  }, [manifest, refreshCachedIds]);

  // Lazy-load timings JSON for current question
  useEffect(() => {
    if (!currentQuestionId || !manifestItem || timingsMap[currentQuestionId]) return;
    let cancelled = false;
    fetch(manifestItem.timingsSrc)
      .then(async (res) => {
        if (!res.ok) return null;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.includes('application/json')) return null;
        return res.json();
      })
      .then((json: AudioTimingsFile | null) => {
        if (cancelled || !json || !Array.isArray(json.words)) return;
        setTimingsMap((prev) => ({ ...prev, [currentQuestionId]: json }));
      })
      .catch(() => {
        // ignore missing timings
      });
    return () => {
      cancelled = true;
    };
  }, [currentQuestionId, manifestItem, timingsMap]);

  // Create persistent audio element once
  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.preservesPitch = true;
    audioRef.current = audio;

    const onTimeUpdate = () => {
      setCurrentTimeMs(audio.currentTime * 1000);
    };
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationMs(audio.duration * 1000);
      }
      setIsLoading(false);
    };
    const onWaiting = () => setIsLoading(true);
    const onCanPlay = () => setIsLoading(false);
    const onEnded = () => {
      handleTrackEndedRef.current();
    };
    const onError = () => {
      setIsLoading(false);
      setIsPlaying(false);
      setErrorMessage('Не удалось загрузить аудиофайл.');
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      clearFade();
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audio.src = '';
      audioRef.current = null;
    };
  }, [clearFade]);

  // Keep playbackRate synced
  useEffect(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.playbackRate = playbackRate;
      audio.preservesPitch = true;
    }
    try {
      window.localStorage.setItem(SPEED_STORAGE_KEY, String(playbackRate));
    } catch {
      // ignore storage errors
    }
  }, [playbackRate]);

  useEffect(() => {
    try {
      window.localStorage.setItem(MODE_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  }, [mode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SKIP_MASTERED_STORAGE_KEY, skipMastered ? '1' : '0');
    } catch {
      // ignore
    }
  }, [skipMastered]);

  // Stop speech/audio cleanly on unmount
  useEffect(() => {
    return () => {
      if (nextTimerRef.current !== null) window.clearTimeout(nextTimerRef.current);
      cancelSpeech();
    };
  }, [cancelSpeech]);

  const speakSegmentAt = useCallback(
    (segIdx: number) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setErrorMessage('Браузер не поддерживает системный синтез речи.');
        setIsPlaying(false);
        return;
      }
      const list = speechSegmentsRef.current;
      if (segIdx < 0 || segIdx >= list.length) {
        speechActiveRef.current = false;
        handleTrackEndedRef.current();
        return;
      }

      clearSpeechTimers();
      speechSegIdxRef.current = segIdx;
      setSpeechSegIdx(segIdx);
      const seg = list[segIdx];
      setCurrentTimeMs(segIdx * 1000);
      setDurationMs(Math.max(1000, list.length * 1000));
      setSpeechCue({
        blockIndex: seg.blockIndex,
        ...(seg.itemIndex !== undefined ? { itemIndex: seg.itemIndex } : {}),
        wordIndex: 0,
        wordText: seg.tokens[0]?.raw,
      });

      const utterance = new SpeechSynthesisUtterance(seg.text);
      utterance.lang = 'ru-RU';
      utterance.rate = Math.max(0.75, Math.min(1.6, playbackRateRef.current));
      const voice = pickBestRussianVoice();
      if (voice) utterance.voice = voice;

      utterance.onboundary = (event) => {
        if (!speechActiveRef.current) return;
        if (event.name && event.name !== 'word') return;
        const charIdx = event.charIndex ?? 0;
        const before = seg.text.slice(0, charIdx);
        const wordMatches = before.match(/[A-Za-zА-Яа-яЁё0-9]+/g);
        const approxIdx = Math.min(
          Math.max(0, seg.tokens.length - 1),
          wordMatches ? wordMatches.length : 0,
        );
        setSpeechCue({
          blockIndex: seg.blockIndex,
          ...(seg.itemIndex !== undefined ? { itemIndex: seg.itemIndex } : {}),
          wordIndex: approxIdx,
          wordText: seg.tokens[approxIdx]?.raw,
        });
      };

      utterance.onend = () => {
        if (!speechActiveRef.current) return;
        speechWordTimerRef.current = window.setTimeout(() => {
          if (speechActiveRef.current) {
            speakSegmentAt(segIdx + 1);
          }
        }, 220);
      };

      utterance.onerror = () => {
        if (!speechActiveRef.current) return;
        speechActiveRef.current = false;
        setIsPlaying(false);
      };

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    },
    [clearSpeechTimers],
  );

  const pause = useCallback(() => {
    clearFade();
    pendingAutoPlayRef.current = false;
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    const audio = audioRef.current;
    if (audio && !audio.paused) {
      audio.pause();
    }
    if (speechActiveRef.current) {
      speechActiveRef.current = false;
      clearSpeechTimers();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    }
    setIsPlaying(false);
  }, [clearFade, clearSpeechTimers]);

  const stop = useCallback(() => {
    pause();
    setHasStarted(false);
    setCurrentTimeMs(0);
    setSpeechCue(null);
    setSpeechSegIdx(0);
    speechSegIdxRef.current = 0;
    sleepDeadlineRef.current = null;
    setSleepRemainingSec(null);
    sleepFadingRef.current = false;
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = 0;
      audio.volume = 1;
    }
  }, [pause]);

  const play = useCallback(() => {
    if (!activeQuestion) return;
    setErrorMessage(null);
    setHasStarted(true);
    setIsPanelOpen(true);

    if (currentHasNeuralAudio && manifestItem && audioRef.current) {
      cancelSpeech();
      const audio = audioRef.current;
      const absoluteSrc = window.location.origin + manifestItem.src;
      if (audio.src !== absoluteSrc) {
        audio.src = manifestItem.src;
        audio.load();
      }
      audio.playbackRate = playbackRateRef.current;
      audio.preservesPitch = true;
      audio.volume = 0;
      setIsLoading(true);
      audio
        .play()
        .then(() => {
          setIsLoading(false);
          setIsPlaying(true);
          fadeVolume(audio, 0, 1, 350);
        })
        .catch(() => {
          setIsLoading(false);
          setIsPlaying(false);
          setErrorMessage('Браузер заблокировал воспроизведение. Нажмите «Слушать» ещё раз.');
        });
      return;
    }

    // Hybrid browser speech fallback
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
    }
    speechSegmentsRef.current = activeSegments;
    if (activeSegments.length === 0) {
      setErrorMessage('В этом билете нет текста для озвучки.');
      return;
    }
    speechActiveRef.current = true;
    setIsPlaying(true);
    const startIdx =
      speechSegIdxRef.current >= 0 && speechSegIdxRef.current < activeSegments.length
        ? speechSegIdxRef.current
        : 0;
    speakSegmentAt(startIdx);
  }, [activeQuestion, activeSegments, cancelSpeech, currentHasNeuralAudio, fadeVolume, manifestItem, speakSegmentAt]);

  playRef.current = play;
  pauseRef.current = pause;
  stopRef.current = stop;

  // Handle switching between questions while player is open
  useEffect(() => {
    const audio = audioRef.current;
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    cancelSpeech();
    setSpeechCue(null);
    setSpeechSegIdx(0);
    speechSegIdxRef.current = 0;
    setCurrentTimeMs(0);
    setErrorMessage(null);

    if (!activeQuestion) {
      if (audio) audio.pause();
      setIsPlaying(false);
      setDurationMs(0);
      return;
    }

    if (manifestItem) {
      setDurationMs(manifestItem.durationMs || 0);
      if (audio) {
        const nextSrc = window.location.origin + manifestItem.src;
        if (audio.src !== nextSrc) {
          audio.pause();
          audio.src = manifestItem.src;
          audio.load();
        }
      }
    } else {
      if (audio) audio.pause();
      setDurationMs(Math.max(1000, activeSegments.length * 1000));
    }

    if (pendingAutoPlayRef.current) {
      pendingAutoPlayRef.current = false;
      nextTimerRef.current = window.setTimeout(() => {
        playRef.current();
      }, 280);
    } else {
      setIsPlaying(false);
    }
  }, [activeQuestion?.id, manifestItem?.src]);

  // End-of-track transition logic
  handleTrackEndedRef.current = () => {
    if (sleepOptionRef.current === 'end') {
      setSleepOption('off');
      setSleepRemainingSec(null);
      sleepDeadlineRef.current = null;
      stopRef.current();
      return;
    }

    const current = activeQuestionRef.current;
    if (!current) {
      setIsPlaying(false);
      return;
    }

    const nextId = resolveNextQuestionId({
      questions: questionsRef.current,
      currentId: current.id,
      direction: 1,
      mode: modeRef.current,
      skipMastered: skipMasteredRef.current,
      questionStatuses: statusesRef.current,
    });

    if (!nextId) {
      setIsPlaying(false);
      setCurrentTimeMs(0);
      return;
    }

    if (nextId === current.id) {
      setCurrentTimeMs(0);
      speechSegIdxRef.current = 0;
      if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      playRef.current();
      return;
    }

    setIsPlaying(false);
    pendingAutoPlayRef.current = true;
    nextTimerRef.current = window.setTimeout(() => {
      onSelectQuestion(nextId);
    }, 1200);
  };

  // Sleep timer countdown & graceful 3s fade-out
  useEffect(() => {
    if (sleepOption === 'off' || sleepOption === 'end') {
      sleepDeadlineRef.current = null;
      setSleepRemainingSec(null);
      sleepFadingRef.current = false;
      return;
    }

    const mins = Number.parseInt(sleepOption, 10);
    sleepDeadlineRef.current = Date.now() + mins * 60 * 1000;
    setSleepRemainingSec(mins * 60);
    sleepFadingRef.current = false;

    const timer = window.setInterval(() => {
      const deadline = sleepDeadlineRef.current;
      if (!deadline) return;
      const remainMs = deadline - Date.now();
      if (remainMs <= 0) {
        window.clearInterval(timer);
        setSleepRemainingSec(null);
        setSleepOption('off');
        sleepDeadlineRef.current = null;
        sleepFadingRef.current = false;
        pauseRef.current();
        if (audioRef.current) audioRef.current.volume = 1;
        return;
      }
      setSleepRemainingSec(Math.ceil(remainMs / 1000));
      if (remainMs <= 3000 && !sleepFadingRef.current && audioRef.current && !audioRef.current.paused) {
        sleepFadingRef.current = true;
        fadeVolume(audioRef.current, audioRef.current.volume, 0, remainMs);
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [sleepOption, fadeVolume]);

  const togglePlayPause = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, pause, play]);

  const togglePanel = useCallback(() => {
    setIsPanelOpen((prev) => {
      if (!prev) {
        setIsMinimized(false);
        return true;
      }
      if (isPlaying) {
        setIsMinimized(true);
        return true;
      }
      return false;
    });
  }, [isPlaying]);

  const closePanel = useCallback(() => {
    if (isPlaying) {
      setIsMinimized(true);
    } else {
      setIsPanelOpen(false);
      setIsMinimized(false);
    }
  }, [isPlaying]);

  const seekToMs = useCallback(
    (ms: number) => {
      const clamped = Math.max(0, Math.min(durationMs || ms, ms));
      if (currentHasNeuralAudio && audioRef.current) {
        audioRef.current.currentTime = clamped / 1000;
        setCurrentTimeMs(clamped);
        return;
      }
      const nextSegIdx = Math.max(
        0,
        Math.min(activeSegments.length - 1, Math.floor(clamped / 1000)),
      );
      speechSegIdxRef.current = nextSegIdx;
      setSpeechSegIdx(nextSegIdx);
      setCurrentTimeMs(nextSegIdx * 1000);
      if (isPlaying) {
        speakSegmentAt(nextSegIdx);
      }
    },
    [activeSegments.length, currentHasNeuralAudio, durationMs, isPlaying, speakSegmentAt],
  );

  const seekByMs = useCallback(
    (deltaMs: number) => {
      seekToMs(currentTimeMs + deltaMs);
    },
    [currentTimeMs, seekToMs],
  );

  const seekToTarget = useCallback(
    (target: AudioSeekTarget) => {
      if (!isPanelOpen) return;
      if (currentHasNeuralAudio && currentTimings) {
        const ms = findSeekTimeMs(currentTimings, target);
        if (ms !== null) {
          seekToMs(ms);
          if (!isPlaying) play();
        }
        return;
      }
      const segIdx = activeSegments.findIndex(
        (s) =>
          s.blockIndex === target.blockIndex &&
          (target.itemIndex === undefined || s.itemIndex === target.itemIndex),
      );
      if (segIdx >= 0) {
        speechSegIdxRef.current = segIdx;
        setSpeechSegIdx(segIdx);
        setCurrentTimeMs(segIdx * 1000);
        if (isPlaying) {
          speakSegmentAt(segIdx);
        } else {
          setSpeechCue({
            blockIndex: activeSegments[segIdx].blockIndex,
            ...(activeSegments[segIdx].itemIndex !== undefined
              ? { itemIndex: activeSegments[segIdx].itemIndex }
              : {}),
            wordIndex: 0,
            wordText: activeSegments[segIdx].tokens[0]?.raw,
          });
        }
      }
    },
    [activeSegments, currentHasNeuralAudio, currentTimings, isPanelOpen, isPlaying, play, seekToMs, speakSegmentAt],
  );

  const stepQuestion = useCallback(
    (direction: 1 | -1) => {
      if (!activeQuestion) return;
      const nextId = resolveNextQuestionId({
        questions,
        currentId: activeQuestion.id,
        direction,
        mode,
        skipMastered,
        questionStatuses,
        isManualSkip: true,
      });
      if (!nextId) return;
      pendingAutoPlayRef.current = isPlaying;
      onSelectQuestion(nextId);
    },
    [activeQuestion, isPlaying, mode, onSelectQuestion, questionStatuses, questions, skipMastered],
  );

  const cycleMode = useCallback(() => {
    setModeState((prev) => MODE_ORDER[(MODE_ORDER.indexOf(prev) + 1) % MODE_ORDER.length]);
  }, []);

  const cycleSleepOption = useCallback(() => {
    setSleepOption((prev) => SLEEP_ORDER[(SLEEP_ORDER.indexOf(prev) + 1) % SLEEP_ORDER.length]);
  }, []);

  const downloadOfflineItems = useCallback(
    async (entries: Array<[string, AudioManifest['items'][string]]>) => {
      if (typeof window === 'undefined' || !('caches' in window) || entries.length === 0) return;
      setIsDownloadingOffline(true);
      setErrorMessage(null);
      try {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const manifestUrl = `/audio/${encodeURIComponent(disciplineId)}/manifest.json`;
        try {
          const mRes = await fetch(manifestUrl, { cache: 'no-store' });
          if (mRes.ok) await cache.put(manifestUrl, mRes.clone());
        } catch {
          // ignore manifest cache failure
        }

        let done = 0;
        for (const [, item] of entries) {
          done += 1;
          setOfflineProgressText(`${done} / ${entries.length}`);
          const [audioRes, timingsRes] = await Promise.all([
            fetch(item.src),
            fetch(item.timingsSrc).catch(() => null),
          ]);
          if (audioRes.status === 200) {
            await cache.put(window.location.origin + item.src, audioRes.clone());
          }
          if (timingsRes && timingsRes.ok) {
            await cache.put(window.location.origin + item.timingsSrc, timingsRes.clone());
          }
        }
        await refreshCachedIds(manifest);
      } catch {
        setErrorMessage('Не удалось сохранить аудио в офлайн-кэш.');
      } finally {
        setIsDownloadingOffline(false);
        setOfflineProgressText(null);
      }
    },
    [disciplineId, manifest, refreshCachedIds],
  );

  const downloadCurrentOffline = useCallback(async () => {
    if (!currentQuestionId || !manifestItem) return;
    await downloadOfflineItems([[currentQuestionId, manifestItem]]);
  }, [currentQuestionId, downloadOfflineItems, manifestItem]);

  const downloadAllOffline = useCallback(async () => {
    if (!manifest) return;
    await downloadOfflineItems(Object.entries(manifest.items));
  }, [downloadOfflineItems, manifest]);

  // Compute live karaoke cue and caption preview line
  const activeCue: ActiveAudioCue | null = useMemo(() => {
    if (!isPanelOpen || !hasStarted) return null;
    if (currentHasNeuralAudio) {
      return findActiveCueAtTime(currentTimings, currentTimeMs);
    }
    return speechCue;
  }, [currentHasNeuralAudio, currentTimeMs, currentTimings, hasStarted, isPanelOpen, speechCue]);

  const { captionText, captionWords, activeCaptionWordIndex } = useMemo(() => {
    if (!activeQuestion) {
      return { captionText: '', captionWords: [] as string[], activeCaptionWordIndex: -1 };
    }
    if (!activeCue) {
      const preview = activeSegments[0]?.text ?? activeQuestion.title;
      return { captionText: preview, captionWords: [], activeCaptionWordIndex: -1 };
    }
    const seg =
      activeSegments.find(
        (s) =>
          s.blockIndex === activeCue.blockIndex &&
          (activeCue.itemIndex === undefined || s.itemIndex === activeCue.itemIndex),
      ) ?? activeSegments[speechSegIdx] ?? null;
    if (!seg) {
      return { captionText: activeQuestion.title, captionWords: [], activeCaptionWordIndex: -1 };
    }
    const words = seg.tokens.map((t) => t.raw);
    const activeIdx =
      activeCue.wordIndex !== undefined && activeCue.wordIndex >= 0 && activeCue.wordIndex < words.length
        ? activeCue.wordIndex
        : -1;
    return {
      captionText: seg.text,
      captionWords: words,
      activeCaptionWordIndex: activeIdx,
    };
  }, [activeCue, activeQuestion, activeSegments, speechSegIdx]);

  // Media Session API for lock-screen & Bluetooth headset controls
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || !activeQuestion) {
      return;
    }
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: `Билет №${String(activeQuestion.number).padStart(2, '0')} · ${activeQuestion.title}`,
        artist: `Studium · ${disciplineLabel}`,
        album: sourceKind === 'neural' ? 'ИИ-озвучка' : 'Системный голос',
        artwork: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
        ],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => play());
      navigator.mediaSession.setActionHandler('pause', () => pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => stepQuestion(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => stepQuestion(1));
      navigator.mediaSession.setActionHandler('seekbackward', (details) => {
        seekByMs(-((details?.seekOffset ?? 10) * 1000));
      });
      navigator.mediaSession.setActionHandler('seekforward', (details) => {
        seekByMs((details?.seekOffset ?? 10) * 1000);
      });
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details?.seekTime === 'number') {
          seekToMs(details.seekTime * 1000);
        }
      });
    } catch {
      // ignore unsupported Media Session actions
    }
  }, [activeQuestion, disciplineLabel, isPlaying, pause, play, seekByMs, seekToMs, sourceKind, stepQuestion]);

  return {
    isPanelOpen,
    isMinimized,
    isPlaying,
    hasStarted,
    isLoading,
    sourceKind,
    manifestVoice: manifestItem?.voice ?? manifest?.voice ?? null,
    manifestEngine: manifestItem?.engine ?? manifest?.engine ?? null,
    hasAnyNeuralAudio,
    currentHasNeuralAudio,
    currentTimeMs,
    durationMs,
    playbackRate,
    mode,
    skipMastered,
    sleepOption,
    sleepRemainingSec,
    activeCue,
    captionText,
    captionWords,
    activeCaptionWordIndex,
    cachedCount: cachedIds.size,
    totalNeuralCount: manifest ? Object.keys(manifest.items).length : 0,
    isDownloadingOffline,
    offlineProgressText,
    currentIsCached: currentQuestionId ? cachedIds.has(currentQuestionId) : false,
    errorMessage,
    audioInteractive: isPanelOpen && activeSegments.length > 0,
    togglePanel,
    closePanel,
    setMinimized: setIsMinimized,
    play,
    pause,
    togglePlayPause,
    stop,
    seekByMs,
    seekToMs,
    seekToTarget,
    stepQuestion,
    setPlaybackRate: setPlaybackRateState,
    cycleMode,
    setMode: setModeState,
    toggleSkipMastered: () => setSkipMastered((v) => !v),
    cycleSleepOption,
    downloadCurrentOffline,
    downloadAllOffline,
  };
}
