import React from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Headphones,
  ListMusic,
  Loader2,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Square,
  X,
} from 'lucide-react';
import {
  AUDIO_SPEED_OPTIONS,
  type AudioSleepOption,
  type TicketAudioPlayerState,
} from '../hooks/useTicketAudioPlayer';
import { formatAudioTime, type AudioPlaybackMode } from '../utils/audioTextPrep';

interface TicketAudioBarProps {
  player: TicketAudioPlayerState;
  questionNumber: number | null;
  questionTitle: string;
  itemLabel?: string;
  badgePrefix?: string;
  hideSkipMastered?: boolean;
}

const MODE_META: Record<AudioPlaybackMode, { label: string; short: string }> = {
  single: { label: 'Один билет', short: 'Один' },
  'loop-one': { label: 'По кругу (1)', short: 'Круг 1' },
  playlist: { label: 'Все по порядку', short: 'Подряд' },
  'loop-all': { label: 'Все по кругу', short: 'Круг все' },
};

function getSleepLabel(option: AudioSleepOption, remainingSec: number | null): string {
  if (option === 'off') return 'Сон';
  if (option === 'end') return 'До конца';
  if (remainingSec !== null) {
    const mins = Math.floor(remainingSec / 60);
    const secs = remainingSec % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }
  return `${option} мин`;
}

function renderModeIcon(mode: AudioPlaybackMode) {
  if (mode === 'loop-one') return <Repeat1 className="h-3.5 w-3.5" aria-hidden="true" />;
  if (mode === 'loop-all') return <Repeat className="h-3.5 w-3.5" aria-hidden="true" />;
  if (mode === 'playlist') return <ListMusic className="h-3.5 w-3.5" aria-hidden="true" />;
  return <Headphones className="h-3.5 w-3.5" aria-hidden="true" />;
}

export const TicketAudioBar: React.FC<TicketAudioBarProps> = ({
  player,
  questionNumber,
  questionTitle,
  itemLabel = 'билет',
  badgePrefix = '#',
  hideSkipMastered = false,
}) => {
  if (!player.isPanelOpen) return null;

  const progressPct =
    player.durationMs > 0
      ? Math.max(0, Math.min(100, (player.currentTimeMs / player.durationMs) * 100))
      : 0;
  const formattedNumber = questionNumber !== null ? String(questionNumber).padStart(2, '0') : '--';
  const modeInfo = MODE_META[player.mode];
  const capitalizedItem = itemLabel.charAt(0).toUpperCase() + itemLabel.slice(1);
  const voiceBadge = (() => {
    const voice = (player.manifestVoice || '').toLowerCase();
    const engine = (player.manifestEngine || '').toLowerCase();
    if (engine === 'gemini' || voice.includes('gemini')) {
      return 'Нейроголос · Gemini';
    }
    if (voice.includes('svetlana')) {
      return 'Нейроголос · Светлана';
    }
    return 'Нейроголос';
  })();

  // Quiet minimized capsule while playing
  if (player.isMinimized) {
    return (
      <div
        role="region"
        aria-label="Мини-плеер билета"
        className="fixed right-3 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] z-40 flex items-center gap-1.5 rounded-full border border-white/[0.16] bg-[#0B0B10]/92 px-2 py-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.62)] backdrop-blur-xl sm:right-5 lg:bottom-5"
      >
        <button
          type="button"
          onClick={player.togglePlayPause}
          aria-label={player.isPlaying ? 'Пауза' : 'Слушать'}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#FAFAFA] text-[#09090B] transition-transform active:scale-95"
        >
          {player.isPlaying ? (
            <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5 translate-x-[0.5px] fill-current" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={() => player.setMinimized(false)}
          className="max-w-[140px] truncate px-1 text-left text-xs font-medium text-[#FAFAFA]"
        >
          {capitalizedItem} {formattedNumber}
        </button>

        <button
          type="button"
          onClick={player.stop}
          aria-label="Остановить озвучку"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#A1A1AA] hover:bg-white/[0.10] hover:text-[#FAFAFA]"
        >
          <Square className="h-3 w-3 fill-current" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => player.setMinimized(false)}
          aria-label="Развернуть аудиоплеер"
          className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#A1A1AA] hover:bg-white/[0.10] hover:text-[#FAFAFA]"
        >
          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  // Build concise caption window around active word
  const captionDisplay = (() => {
    if (player.captionWords.length > 0 && player.activeCaptionWordIndex >= 0) {
      const start = Math.max(0, player.activeCaptionWordIndex - 5);
      const end = Math.min(player.captionWords.length, player.activeCaptionWordIndex + 9);
      return player.captionWords.slice(start, end).map((word, idx) => {
        const realIdx = start + idx;
        const isCurrent = realIdx === player.activeCaptionWordIndex;
        return (
          <span
            key={`${realIdx}-${word}`}
            className={
              isCurrent
                ? 'rounded bg-white/22 px-1 text-[#FAFAFA] shadow-[0_0_10px_rgba(255,255,255,0.18)]'
                : 'text-[#A1A1AA]'
            }
          >
            {word}{' '}
          </span>
        );
      });
    }
    return <span className="text-[#A1A1AA]">{player.captionText || questionTitle}</span>;
  })();

  return (
    <div
      role="region"
      aria-label="Аудиоплеер билета"
      data-audio-bar="true"
      className="animate-palette-in fixed right-2.5 bottom-[calc(4.8rem+env(safe-area-inset-bottom))] left-2.5 z-40 mx-auto max-w-[780px] rounded-2xl border border-white/[0.14] bg-[#0B0B10]/[0.98] px-3.5 pt-2.5 pb-3 shadow-[0_20px_56px_rgba(0,0,0,0.68),inset_0_1px_0_rgba(255,255,255,0.10)] backdrop-blur-2xl sm:right-4 sm:left-4 lg:bottom-4"
    >
      {/* Top row: ticket title + source note + collapse/close */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-md border border-white/[0.12] bg-white/[0.06] px-1.5 font-mono text-[10px] font-medium text-[#FAFAFA] tabular-nums">
            <Headphones className="h-3 w-3" aria-hidden="true" />
            <span>
              {badgePrefix}
              {formattedNumber}
            </span>
          </span>
          <p className="truncate text-[11px] text-[#A1A1AA]">
            {player.sourceKind === 'neural'
              ? voiceBadge
              : 'Озвучка ИИ ещё не сгенерирована · Системный голос'}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {player.isPlaying && (
            <button
              type="button"
              onClick={() => player.setMinimized(true)}
              aria-label="Свернуть плеер"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
            >
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={player.closePanel}
            aria-label={player.isPlaying ? 'Свернуть панель' : 'Закрыть аудиоплеер'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Live caption / karaoke preview line */}
      <p className="mt-1.5 line-clamp-2 min-h-[1.25rem] text-xs leading-snug">
        {captionDisplay}
      </p>

      {player.errorMessage && (
        <p className="mt-1 text-[11px] text-[#FCA5A5]">{player.errorMessage}</p>
      )}

      {/* Progress slider */}
      <div className="mt-2 flex items-center gap-2">
        <span className="w-10 shrink-0 font-mono text-[10px] text-[#A1A1AA] tabular-nums">
          {player.sourceKind === 'neural' ? formatAudioTime(player.currentTimeMs) : '00:00'}
        </span>
        <input
          type="range"
          min={0}
          max={Math.max(1000, player.durationMs)}
          value={Math.min(player.currentTimeMs, Math.max(1000, player.durationMs))}
          onChange={(e) => player.seekToMs(Number(e.target.value))}
          aria-label="Позиция воспроизведения"
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-full bg-white/[0.14] accent-[#FAFAFA]"
          style={{
            background: `linear-gradient(to right, rgba(250,250,250,0.85) ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
          }}
        />
        <span className="w-10 shrink-0 text-right font-mono text-[10px] text-[#A1A1AA] tabular-nums">
          {player.sourceKind === 'neural' ? formatAudioTime(player.durationMs) : 'Авто'}
        </span>
      </div>

      {/* Main controls row */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => player.stepQuestion(-1)}
            aria-label="Предыдущий билет"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-[#D4D4D8] transition-colors hover:bg-white/[0.10] hover:text-[#FAFAFA]"
          >
            <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => player.seekByMs(-10000)}
            aria-label="Назад на 10 секунд"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-[#D4D4D8] transition-colors hover:bg-white/[0.10] hover:text-[#FAFAFA]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={player.togglePlayPause}
            aria-label={player.isPlaying ? 'Пауза' : 'Слушать'}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#FAFAFA] px-3.5 text-xs font-semibold text-[#09090B] transition-all hover:opacity-90 active:scale-[0.97]"
          >
            {player.isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : player.isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
            )}
            <span>{player.isPlaying ? 'Пауза' : 'Слушать'}</span>
          </button>

          <button
            type="button"
            onClick={() => player.seekByMs(10000)}
            aria-label="Вперед на 10 секунд"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-[#D4D4D8] transition-colors hover:bg-white/[0.10] hover:text-[#FAFAFA]"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => player.stepQuestion(1)}
            aria-label="Следующий билет"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-[#D4D4D8] transition-colors hover:bg-white/[0.10] hover:text-[#FAFAFA]"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Secondary comfort controls */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={player.cycleMode}
            title={`Режим: ${modeInfo.label}`}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.04] px-2 text-[11px] font-medium text-[#E4E4E7] transition-colors hover:bg-white/[0.10]"
          >
            {renderModeIcon(player.mode)}
            <span>{modeInfo.short}</span>
          </button>

          {!hideSkipMastered && (
            <button
              type="button"
              onClick={player.toggleSkipMastered}
              aria-pressed={player.skipMastered}
              title="Пропускать выученные билеты"
              className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
                player.skipMastered
                  ? 'border-[#34D399]/35 bg-[#34D399]/14 text-[#34D399]'
                  : 'border-white/[0.10] bg-white/[0.04] text-[#A1A1AA] hover:text-[#FAFAFA]'
              }`}
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              <span className="hidden sm:inline">Без выученных</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              const idx = AUDIO_SPEED_OPTIONS.indexOf(
                player.playbackRate as (typeof AUDIO_SPEED_OPTIONS)[number],
              );
              const next = AUDIO_SPEED_OPTIONS[(idx + 1) % AUDIO_SPEED_OPTIONS.length];
              player.setPlaybackRate(next);
            }}
            aria-label="Скорость речи"
            className="inline-flex h-8 min-w-[44px] items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04] px-1.5 font-mono text-[11px] font-medium text-[#E4E4E7] tabular-nums transition-colors hover:bg-white/[0.10]"
          >
            {player.playbackRate === 1
              ? '1.0x'
              : `${player.playbackRate.toFixed(2).replace(/0$/, '')}x`}
          </button>

          <button
            type="button"
            onClick={player.cycleSleepOption}
            title="Таймер сна"
            className={`inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-medium transition-colors ${
              player.sleepOption !== 'off'
                ? 'border-white/[0.24] bg-white/[0.12] text-[#FAFAFA]'
                : 'border-white/[0.10] bg-white/[0.04] text-[#A1A1AA] hover:text-[#FAFAFA]'
            }`}
          >
            <Moon className="h-3 w-3" aria-hidden="true" />
            <span className="tabular-nums">
              {getSleepLabel(player.sleepOption, player.sleepRemainingSec)}
            </span>
          </button>

          {player.hasAnyNeuralAudio && (
            <button
              type="button"
              onClick={() => {
                if (player.currentHasNeuralAudio && !player.currentIsCached) {
                  void player.downloadCurrentOffline();
                } else {
                  void player.downloadAllOffline();
                }
              }}
              disabled={player.isDownloadingOffline}
              title={
                player.cachedCount === player.totalNeuralCount && player.totalNeuralCount > 0
                  ? 'Все билеты сохранены офлайн'
                  : 'Скачать озвучку для офлайна'
              }
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/[0.10] bg-white/[0.04] px-2 font-mono text-[10px] font-medium text-[#D4D4D8] tabular-nums transition-colors hover:bg-white/[0.10] disabled:opacity-50"
            >
              {player.isDownloadingOffline ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="h-3 w-3" aria-hidden="true" />
              )}
              <span>
                {player.offlineProgressText ??
                  `${player.cachedCount}/${player.totalNeuralCount}`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
