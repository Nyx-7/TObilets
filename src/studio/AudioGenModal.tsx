import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Headphones,
  Loader2,
  RefreshCw,
  Terminal,
  X,
} from 'lucide-react';
import { studioApi, type StudioAudioStatus } from './studioApi';

interface AudioGenModalProps {
  isOpen: boolean;
  disciplineId: string | null;
  disciplineLabel: string;
  selectedQuestionId: string | null;
  selectedQuestionNumber: number | null;
  onClose: () => void;
}

export const AudioGenModal: React.FC<AudioGenModalProps> = ({
  isOpen,
  disciplineId,
  disciplineLabel,
  selectedQuestionId,
  selectedQuestionNumber,
  onClose,
}) => {
  const [status, setStatus] = useState<StudioAudioStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [generating, setGenerating] = useState<'all' | 'one' | null>(null);
  const [outputLog, setOutputLog] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [installHint, setInstallHint] = useState<string | null>(null);

  const loadStatus = async () => {
    if (!disciplineId) return;
    setLoadingStatus(true);
    setErrorMsg(null);
    try {
      const next = await studioApi.getAudioStatus(disciplineId);
      setStatus(next);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось проверить статус озвучки.');
    } finally {
      setLoadingStatus(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !disciplineId) return;
    setOutputLog('');
    setErrorMsg(null);
    setInstallHint(null);
    void loadStatus();
  }, [isOpen, disciplineId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !generating) {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, generating, onClose]);

  if (!isOpen || !disciplineId) return null;

  const handleGenerate = async (mode: 'all' | 'one') => {
    setGenerating(mode);
    setErrorMsg(null);
    setInstallHint(null);
    setOutputLog('');
    try {
      const res = await studioApi.generateAudio(
        disciplineId,
        mode === 'one' ? selectedQuestionId ?? undefined : undefined,
      );
      setStatus(res.status);
      setOutputLog(res.output || '');
      if (!res.ok) {
        setErrorMsg(res.error || 'Не удалось сгенерировать озвучку.');
        setInstallHint(res.installHint ?? null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка запроса генерации.');
    } finally {
      setGenerating(null);
    }
  };

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Генерация ИИ-озвучки билетов"
      onClick={(e) => {
        if (e.target === e.currentTarget && !generating) onClose();
      }}
    >
      <div className="animate-palette-in flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B10]/94 shadow-[0_24px_80px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Headphones className="h-4 w-4 shrink-0 text-[#FAFAFA]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
                Озвучка ИИ (бесплатно)
              </h2>
            </div>
            <p className="mt-0.5 truncate text-xs text-[#A1A1AA]">
              {disciplineLabel} · ru-RU-SvetlanaNeural (локально, 0 руб.)
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(generating)}
            onClick={onClose}
            aria-label="Закрыть окно озвучки"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04] text-[#A1A1AA] transition-colors hover:bg-white/[0.10] hover:text-[#FAFAFA] disabled:opacity-40"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="space-scroll space-y-4 overflow-y-auto px-5 py-4">
          {/* Status card */}
          <div className="rounded-xl border border-white/[0.09] bg-white/[0.03] p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                  Статус озвучки
                </p>
                {loadingStatus ? (
                  <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>Проверяю окружение...</span>
                  </p>
                ) : status ? (
                  <p className="mt-1 text-sm font-semibold text-[#FAFAFA] tabular-nums">
                    Озвучено {status.voicedCount} / {status.totalQuestions} билетов
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-[#A1A1AA]">Нет данных</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => void loadStatus()}
                disabled={loadingStatus || Boolean(generating)}
                aria-label="Обновить статус"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04] text-[#A1A1AA] transition-colors hover:bg-white/[0.10] hover:text-[#FAFAFA] disabled:opacity-40"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingStatus ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              </button>
            </div>

            {status && (
              <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                    status.pythonAvailable
                      ? 'border-[#34D399]/30 bg-[#34D399]/10 text-[#34D399]'
                      : 'border-[#F87171]/30 bg-[#F87171]/10 text-[#FCA5A5]'
                  }`}
                >
                  {status.pythonAvailable ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{status.pythonAvailable ? `Python (${status.pythonBin})` : 'Python не найден'}</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${
                    status.edgeTtsInstalled
                      ? 'border-[#34D399]/30 bg-[#34D399]/10 text-[#34D399]'
                      : 'border-[#EAB308]/30 bg-[#EAB308]/10 text-[#FACC15]'
                  }`}
                >
                  {status.edgeTtsInstalled ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{status.edgeTtsInstalled ? 'edge-tts готов' : 'Нужен pip install edge-tts'}</span>
                </span>
              </div>
            )}
          </div>

          {/* Setup hint when edge-tts missing */}
          {(installHint || (status && !status.edgeTtsInstalled)) && (
            <div className="rounded-xl border border-[#EAB308]/25 bg-[#EAB308]/8 p-3 text-xs text-[#FDE68A]">
              <div className="flex items-center gap-1.5 font-medium">
                <Terminal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Одноразовая установка на ПК</span>
              </div>
              <p className="mt-1 font-mono text-[11px] text-[#FAFAFA]">
                {installHint || 'pip install edge-tts'}
              </p>
              <p className="mt-1 text-[11px] text-[#D4D4D8]">
                После установки озвучка работает бесплатно локально или через GitHub Actions с телефона.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-[#F87171]/30 bg-[#F87171]/10 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
              {errorMsg}
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={Boolean(generating) || loadingStatus}
              onClick={() => void handleGenerate('all')}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-45"
            >
              {generating === 'all' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Озвучить изменённые / новые билеты</span>
            </button>

            {selectedQuestionId && (
              <button
                type="button"
                disabled={Boolean(generating) || loadingStatus}
                onClick={() => void handleGenerate('one')}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.14] bg-white/[0.05] px-4 text-xs font-medium text-[#FAFAFA] transition-all hover:bg-white/[0.12] active:scale-[0.98] disabled:opacity-45"
              >
                {generating === 'one' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  Только #{String(selectedQuestionNumber ?? 0).padStart(2, '0')}
                </span>
              </button>
            )}
          </div>

          {outputLog && (
            <pre className="space-scroll max-h-40 overflow-auto rounded-xl border border-white/[0.08] bg-[#060609] p-3 font-mono text-[11px] leading-relaxed text-[#D4D4D8] whitespace-pre-wrap">
              {outputLog}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
};
