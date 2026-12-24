import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  GitBranch,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import { studioApi, type StudioGitStatus } from './studioApi';

interface GitSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  status: StudioGitStatus | null;
  onStatusChange: (next: StudioGitStatus) => void;
  onContentChanged: () => void;
}

export const GitSyncModal: React.FC<GitSyncModalProps> = ({
  isOpen,
  onClose,
  status,
  onStatusChange,
  onContentChanged,
}) => {
  const [message, setMessage] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    studioApi
      .getGitStatus()
      .then((next) => onStatusChange(next))
      .catch(() => {
        // leave previous status
      });
  }, [isOpen, onStatusChange]);

  if (!isOpen) return null;

  const isBusy = busyAction !== null;

  const handleFetch = async () => {
    setBusyAction('fetch');
    setFeedback(null);
    try {
      const res = await studioApi.gitFetch();
      onStatusChange(res.status);
      if (res.ok) {
        setFeedback({
          type: 'ok',
          text:
            res.status.behind > 0
              ? `Сверено с GitHub. Найдено новых коммитов: ${res.status.behind}.`
              : 'Сверено с GitHub. Локальная ветка актуальна.',
        });
      } else {
        setFeedback({ type: 'error', text: res.error ?? 'Ошибка сверки с GitHub.' });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ошибка сверки с GitHub.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handlePull = async () => {
    setBusyAction('pull');
    setFeedback(null);
    try {
      const res = await studioApi.gitPull();
      onStatusChange(res.status);
      if (res.ok) {
        onContentChanged();
        setFeedback({
          type: 'ok',
          text: 'Обновления с GitHub успешно подтянуты. Данные перезагружены.',
        });
      } else {
        setFeedback({
          type: 'error',
          text: res.error ?? 'Не удалось подтянуть обновления.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Не удалось подтянуть обновления.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestore = async (filePath: string) => {
    setBusyAction(`restore:${filePath}`);
    setFeedback(null);
    try {
      const res = await studioApi.gitRestore(filePath);
      onStatusChange(res.status);
      onContentChanged();
      setFeedback({
        type: 'ok',
        text: `Файл восстановлен из Git (предыдущая версия сохранена в .studio-backups/): ${filePath}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ошибка восстановления файла.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleCommit = async (push: boolean) => {
    const trimmed = message.trim();
    if (!trimmed) {
      setFeedback({ type: 'error', text: 'Введите короткий комментарий к коммиту.' });
      return;
    }
    setBusyAction(push ? 'push' : 'commit');
    setFeedback(null);
    try {
      const res = await studioApi.gitCommit(trimmed, push);
      onStatusChange(res.status);
      if (res.ok) {
        setMessage('');
        if (res.pulled) onContentChanged();
        setFeedback({
          type: 'ok',
          text: push
            ? 'Материалы закоммичены и опубликованы на GitHub.'
            : 'Локальный коммит с материалами успешно сохранён.',
        });
      } else {
        setFeedback({
          type: 'error',
          text: res.error ?? 'Не удалось выполнить операцию Git.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Ошибка публикации.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Сверка с GitHub и публикация"
      onClick={onClose}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-md sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-surface-in flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B11]/88 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <GitBranch className="h-4 w-4 text-[#FAFAFA]" aria-hidden="true" />
            <h2 className="font-display text-sm font-semibold text-[#FAFAFA]">
              Сверка с GitHub и публикация
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно Git"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] transition-all duration-150 hover:bg-white/[0.08] hover:text-[#FAFAFA] active:scale-[0.95]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-scroll flex-1 space-y-4 overflow-y-auto p-5">
          {!status?.gitAvailable ? (
            <div className="rounded-xl border border-white/[0.10] bg-white/[0.03] p-4 text-xs leading-relaxed text-[#D4D4D8]">
              <p className="font-semibold text-[#FAFAFA]">Репозиторий .git не найден</p>
              <p className="mt-1.5 text-[#A1A1AA]">
                Публикация в GitHub недоступна в этой среде. Все изменения всё равно
                автоматически сохраняются на диск с резервными копиями в{' '}
                <code className="font-mono text-[#E4E4E7]">.studio-backups/</code> (последние 40 снимков).
              </p>
            </div>
          ) : (
            <>
              {/* Branch and counters */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.09] bg-[#07070B]/55 px-4 py-3">
                <div className="space-y-0.5">
                  <p className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                    Текущая ветка
                  </p>
                  <p className="font-mono text-xs font-semibold text-[#FAFAFA]">
                    {status.branch ?? 'неизвестно'}
                    {status.upstream ? ` -> ${status.upstream}` : ' (без upstream)'}
                  </p>
                </div>

                <div className="flex items-center gap-3 font-mono text-xs">
                  <span className="inline-flex items-center gap-1 text-[#D4D4D8]">
                    <ArrowUpFromLine className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                    ahead: <strong className="text-[#FAFAFA]">{status.ahead}</strong>
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#D4D4D8]">
                    <ArrowDownToLine className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                    behind: <strong className="text-[#FAFAFA]">{status.behind}</strong>
                  </span>
                </div>
              </div>

              {/* Sync buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleFetch}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-[#FAFAFA] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97] disabled:opacity-45"
                >
                  {busyAction === 'fetch' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Сверить с GitHub</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handlePull}
                  className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-[#FAFAFA] transition-all duration-150 hover:bg-white/[0.09] active:scale-[0.97] disabled:opacity-45"
                >
                  {busyAction === 'pull' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Подтянуть с GitHub</span>
                </button>
              </div>

              {status.hasOtherCodeChanges && (
                <div className="flex items-start gap-2 rounded-lg border border-white/[0.10] bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-[#A1A1AA]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#EAB308]" aria-hidden="true" />
                  <span>
                    Обнаружены локальные правки кода вне папок материалов. Они не попадут в коммит Студии.
                  </span>
                </div>
              )}

              {/* Changed files */}
              <div className="space-y-2">
                <p className="font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                  Изменённые файлы материалов ({status.changedFiles.length})
                </p>

                {status.changedFiles.length === 0 ? (
                  <p className="rounded-xl border border-white/[0.07] bg-[#07070B]/55 px-3.5 py-3 text-xs text-[#71717A]">
                    Нет несохранённых изменений в src/data/disciplines/ и public/images/.
                  </p>
                ) : (
                  <div className="space-scroll max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#07070B]/55 p-2">
                    {status.changedFiles.map((file) => (
                      <div
                        key={file.path}
                        className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 hover:bg-white/[0.04]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="shrink-0 font-mono text-[10px] font-semibold text-[#A1A1AA]">
                            {file.status}
                          </span>
                          <span className="truncate font-mono text-[11px] text-[#E4E4E7]">
                            {file.path}
                          </span>
                        </div>
                        {file.status !== '?' && file.status !== '??' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRestore(file.path)}
                            title="Откатить файл к HEAD"
                            className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.04] px-2 text-[11px] text-[#D4D4D8] transition-colors hover:border-white/[0.24] hover:text-[#FAFAFA] disabled:opacity-40"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>Восстановить</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Commit form */}
              <div className="space-y-2.5 border-t border-white/[0.08] pt-4">
                <label className="block font-mono text-[10px] tracking-wider text-[#71717A] uppercase">
                  Комментарий к коммиту (1-120 символов)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Обновлена лекция 12 по МДК 01.01"
                  className="min-h-[42px] w-full rounded-xl border border-white/[0.12] bg-[#07070B]/55 px-3.5 text-xs text-[#FAFAFA] outline-none placeholder:text-[#52525B] focus:border-white/[0.30]"
                />
                <p className="text-[11px] leading-relaxed text-[#71717A]">
                  Коммитит только лекции и картинки, автоматически подтягивает свежий код с GitHub перед отправкой.
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={isBusy || !message.trim()}
                    onClick={() => handleCommit(false)}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.05] px-4 text-xs font-medium text-[#FAFAFA] transition-all duration-150 hover:bg-white/[0.10] active:scale-[0.97] disabled:opacity-40"
                  >
                    {busyAction === 'commit' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Save className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Сохранить коммит</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || !message.trim()}
                    onClick={() => handleCommit(true)}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-all duration-150 hover:bg-[#E4E4E7] active:scale-[0.97] disabled:opacity-40"
                  >
                    {busyAction === 'push' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ArrowUpFromLine className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Опубликовать на GitHub</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {feedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                feedback.type === 'ok'
                  ? 'border-[#34D399]/30 bg-[#34D399]/10 text-[#A7F3D0]'
                  : 'border-[#F87171]/35 bg-[#F87171]/10 text-[#FECACA]'
              }`}
            >
              {feedback.text}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
