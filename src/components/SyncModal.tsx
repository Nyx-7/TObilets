import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  Link2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Unlink,
  X,
} from 'lucide-react';
import type { ConsentState, QuestionStatus, SyncState } from '../types/exam';
import { encodeProgressCode, normalizeSyncId } from '../utils/progressCodec';

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  consent: ConsentState;
  onAcceptConsent: () => void;
  syncId: string | null;
  syncRev: number;
  syncState: SyncState;
  syncError: string | null;
  lastSyncedAt: number | null;
  autoApplyRemote: boolean;
  onToggleAutoApplyRemote: (value: boolean) => void;
  onCreateCloudSync: () => Promise<{ ok: boolean; id: string | null; error?: string }>;
  onConnectCloudSync: (
    id: string,
    mode: 'merge' | 'replace',
  ) => Promise<{ ok: boolean; found: boolean; unconfigured?: boolean; error?: string }>;
  onRetrySync: () => Promise<boolean>;
  onDisconnectCloudSync: () => void;
  questionIds: string[];
  questionStatuses: Record<string, QuestionStatus>;
  flashcardIds: string[];
  masteredFlashcardIds: string[];
  onApplyOfflineCode: (code: string, mode: 'merge' | 'replace') => { ok: boolean; error?: string };
}

type SyncTab = 'cloud' | 'offline';

function formatSyncTime(ts: number | null): string | null {
  if (!ts) return null;
  try {
    return new Date(ts).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return null;
  }
}

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  onClose,
  triggerRef,
  consent,
  onAcceptConsent,
  syncId,
  syncRev,
  syncState,
  syncError,
  lastSyncedAt,
  autoApplyRemote,
  onToggleAutoApplyRemote,
  onCreateCloudSync,
  onConnectCloudSync,
  onRetrySync,
  onDisconnectCloudSync,
  questionIds,
  questionStatuses,
  flashcardIds,
  masteredFlashcardIds,
  onApplyOfflineCode,
}) => {
  const [tab, setTab] = useState<SyncTab>('cloud');
  const [inputId, setInputId] = useState<string>('');
  const [inputCode, setInputCode] = useState<string>('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrDataUrlCloud, setQrDataUrlCloud] = useState<string>('');
  const [qrDataUrlOffline, setQrDataUrlOffline] = useState<string>('');
  const wasOpenRef = useRef(false);

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://tobilets.vercel.app';

  const offlineCode = useMemo(
    () => encodeProgressCode(questionIds, questionStatuses, flashcardIds, masteredFlashcardIds),
    [questionIds, questionStatuses, flashcardIds, masteredFlashcardIds],
  );
  const offlineLink = `${origin}/?code=${encodeURIComponent(offlineCode)}`;
  const cloudLink = syncId ? `${origin}/?sync=${encodeURIComponent(syncId)}` : '';

  useEffect(() => {
    if (!isOpen && wasOpenRef.current) {
      triggerRef.current?.focus();
    }
    if (isOpen && !wasOpenRef.current) {
      setFeedback(null);
      if (syncState === 'unconfigured') {
        setTab('offline');
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, syncState, triggerRef]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  // Dynamic import of qrcode keeps main JS chunk lean; render via data URL <img> (zero dangerouslySetInnerHTML)
  useEffect(() => {
    if (!isOpen) return;
    let active = true;

    void import('qrcode')
      .then(async (mod) => {
        const QR = mod.default ?? mod;
        const offlineUrl = await QR.toDataURL(offlineLink, {
          width: 184,
          margin: 1,
          color: { dark: '#050507', light: '#FAFAFA' },
        });
        if (active) setQrDataUrlOffline(offlineUrl);

        if (cloudLink) {
          const cloudUrl = await QR.toDataURL(cloudLink, {
            width: 184,
            margin: 1,
            color: { dark: '#050507', light: '#FAFAFA' },
          });
          if (active) setQrDataUrlCloud(cloudUrl);
        } else if (active) {
          setQrDataUrlCloud('');
        }
      })
      .catch(() => {
        // Non-fatal QR generation error
      });

    return () => {
      active = false;
    };
  }, [isOpen, offlineLink, cloudLink]);

  if (!isOpen) {
    return null;
  }

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setFeedback({ tone: 'err', text: 'Не удалось скопировать - выделите текст вручную.' });
    }
  };

  const handleCreate = async () => {
    setFeedback(null);
    const res = await onCreateCloudSync();
    if (res.ok && res.id) {
      setFeedback({ tone: 'ok', text: `Защищённый ID ${res.id} создан и прогресс сохранён.` });
    } else if (res.error) {
      setFeedback({ tone: 'err', text: res.error });
    }
  };

  const handleConnect = async (mode: 'merge' | 'replace') => {
    setFeedback(null);
    const res = await onConnectCloudSync(inputId, mode);
    if (res.ok) {
      setFeedback({
        tone: 'ok',
        text: `Подключён ID ${normalizeSyncId(inputId)}. Авто-синхронизация включена.`,
      });
      setInputId('');
    } else if (res.unconfigured) {
      setTab('offline');
    } else if (res.error) {
      setFeedback({ tone: 'err', text: res.error });
    }
  };

  const handleApplyOffline = (mode: 'merge' | 'replace') => {
    setFeedback(null);
    const raw = inputCode.trim();
    const extracted = raw.includes('code=')
      ? new URLSearchParams(raw.split('?')[1] ?? '').get('code') ?? raw
      : raw;
    const res = onApplyOfflineCode(extracted, mode);
    if (res.ok) {
      setFeedback({ tone: 'ok', text: 'Прогресс успешно перенесён по коду.' });
      setInputCode('');
    } else if (res.error) {
      setFeedback({ tone: 'err', text: res.error });
    }
  };

  const formattedTime = formatSyncTime(lastSyncedAt);

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-[#050507]/80 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Синхронизация и перенос прогресса"
    >
      <div
        className="obs-glass-strong animate-surface-in flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-white/[0.12] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between gap-3 border-b border-white/[0.08] px-5 py-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
              Синхронизация прогресса
            </h2>
            <p className="mt-0.5 text-xs text-[#A1A1AA]">
              Переносите статусы билетов между телефоном и ПК без аккаунтов.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно синхронизации"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/[0.07] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <div className="border-b border-white/[0.07] px-5 pt-3">
          <div role="tablist" className="flex gap-5">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'cloud'}
              onClick={() => {
                setTab('cloud');
                setFeedback(null);
              }}
              className={`relative inline-flex items-center gap-1.5 pb-2.5 text-xs font-medium transition-colors ${
                tab === 'cloud' ? 'text-[#FAFAFA]' : 'text-[#A1A1AA] hover:text-[#D4D4D8]'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Облачный ID</span>
              {tab === 'cloud' && (
                <span aria-hidden="true" className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#FAFAFA]" />
              )}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'offline'}
              onClick={() => {
                setTab('offline');
                setFeedback(null);
              }}
              className={`relative inline-flex items-center gap-1.5 pb-2.5 text-xs font-medium transition-colors ${
                tab === 'offline' ? 'text-[#FAFAFA]' : 'text-[#A1A1AA] hover:text-[#D4D4D8]'
              }`}
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Офлайн-код / QR</span>
              {tab === 'offline' && (
                <span aria-hidden="true" className="absolute right-0 bottom-0 left-0 h-0.5 bg-[#FAFAFA]" />
              )}
            </button>
          </div>
        </div>

        <div className="space-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {feedback && (
            <div
              role="status"
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                feedback.tone === 'ok'
                  ? 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200'
                  : 'border-rose-400/35 bg-rose-500/12 text-rose-200'
              }`}
            >
              {feedback.tone === 'ok' ? (
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {tab === 'cloud' && (
            <>
              {consent !== 'accepted' ? (
                <div className="rounded-xl border border-white/[0.1] bg-white/[0.03] p-4">
                  <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#D4D4D8]">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#FAFAFA]" aria-hidden="true" />
                    <div>
                      <p className="font-medium text-[#FAFAFA]">
                        Сначала разрешите сохранение прогресса
                      </p>
                      <p className="mt-1 text-[#A1A1AA]">
                        Чтобы привязать облачный ID к этому устройству и не вводить его после
                        перезагрузки, включите локальное сохранение.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onAcceptConsent}
                    className="mt-3.5 inline-flex min-h-[42px] w-full items-center justify-center rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white"
                  >
                    Разрешить сохранение
                  </button>
                </div>
              ) : (
                <>
                  {syncState === 'error' && syncError && (
                    <div className="flex flex-col gap-2.5 rounded-xl border border-rose-400/35 bg-rose-500/10 p-3.5 text-xs text-rose-200 sm:flex-row sm:items-center sm:justify-between">
                      <span className="leading-relaxed">{syncError}</span>
                      <button
                        type="button"
                        onClick={() => void onRetrySync()}
                        className="inline-flex min-h-[36px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-rose-400/40 bg-rose-400/15 px-3 font-medium text-rose-100 hover:bg-rose-400/25"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Повторить</span>
                      </button>
                    </div>
                  )}

                  {syncState === 'unconfigured' && (
                    <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3.5 text-xs leading-relaxed text-amber-200">
                      <p className="font-medium text-amber-100">Облачный Redis не подключён</p>
                      <p className="mt-1">
                        В Vercel подключите Upstash Redis (Storage → Create Database → Upstash Redis → Redeploy). Пока сервер не настроен, используйте{' '}
                        <button
                          type="button"
                          onClick={() => setTab('offline')}
                          className="underline hover:text-white"
                        >
                          «Офлайн-код / QR»
                        </button>
                        .
                      </p>
                    </div>
                  )}

                  {syncId ? (
                    <div className="space-y-4">
                      <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.07] p-4">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-emerald-300">
                            <span
                              className={`h-2 w-2 rounded-full ${
                                syncState === 'saving'
                                  ? 'animate-pulse bg-[#FAFAFA]'
                                  : syncState === 'conflict'
                                    ? 'bg-amber-400'
                                    : syncState === 'error'
                                      ? 'bg-rose-400'
                                      : 'bg-emerald-400'
                              }`}
                              aria-hidden="true"
                            />
                            <span>
                              {syncState === 'saving'
                                ? 'Сохраняем в облаке…'
                                : syncState === 'conflict'
                                  ? 'Есть свежая версия на сервере'
                                  : syncState === 'saved'
                                    ? `Сохранено в облаке · rev ${syncRev}`
                                    : 'Облачный ID активен'}
                            </span>
                          </span>
                          {formattedTime && (
                            <span className="font-mono text-[11px] text-[#A1A1AA]">
                              {formattedTime}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <span className="font-mono text-xl font-semibold tracking-wider text-[#FAFAFA] sm:text-2xl">
                            {syncId}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyText('id', syncId)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.06] px-3 text-xs font-medium text-[#D4D4D8] hover:bg-white/[0.1] hover:text-[#FAFAFA]"
                          >
                            {copiedKey === 'id' ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>{copiedKey === 'id' ? 'OK' : 'Копировать'}</span>
                          </button>
                        </div>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void copyText('cloudLink', cloudLink)}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-[#D4D4D8] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                          >
                            {copiedKey === 'cloudLink' ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                            ) : (
                              <Link2 className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                            )}
                            <span>
                              {copiedKey === 'cloudLink' ? 'Скопирована' : 'Ссылка восстановления'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={onDisconnectCloudSync}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 text-xs text-[#A1A1AA] hover:text-amber-200"
                          >
                            <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Отключить</span>
                          </button>
                        </div>
                      </div>

                      {/* Auto-apply remote updates toggle */}
                      <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.025] px-4 py-3">
                        <span className="min-w-0">
                          <span className="block text-xs font-medium text-[#FAFAFA]">
                            Автоматически применять обновления с других устройств
                          </span>
                          <span className="mt-0.5 block text-[11px] text-[#A1A1AA]">
                            Если выключено - появится уведомление с кнопкой «Обновить».
                          </span>
                        </span>
                        <input
                          type="checkbox"
                          checked={autoApplyRemote}
                          onChange={(e) => onToggleAutoApplyRemote(e.target.checked)}
                          className="h-4 w-4 shrink-0 accent-white"
                        />
                      </label>

                      {qrDataUrlCloud && (
                        <div className="flex flex-col items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                          <img
                            src={qrDataUrlCloud}
                            alt="QR-код для подключения облачного ID"
                            width={184}
                            height={184}
                            className="rounded-xl bg-[#FAFAFA] p-2"
                          />
                          <p className="text-center text-xs text-[#A1A1AA]">
                            Отсканируйте на телефоне, чтобы подключить тот же ID.
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.025] p-4">
                      <p className="text-sm font-medium text-[#FAFAFA]">Создать защищённый облачный ID</p>
                      <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                        Генерируется криптостойкий код вида{' '}
                        <span className="font-mono text-[#D4D4D8]">TO-XXXX-XXXX</span> (40 бит
                        энтропии). На сервере хранится только SHA-256 хеш.
                      </p>
                      <button
                        type="button"
                        disabled={syncState === 'saving'}
                        onClick={() => void handleCreate()}
                        className="mt-3.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:opacity-50"
                      >
                        <Cloud className="h-4 w-4" aria-hidden="true" />
                        <span>{syncState === 'saving' ? 'Создаём ID…' : 'Создать мой ID'}</span>
                      </button>
                    </div>
                  )}

                  {/* Restore by ID (supports both TO-XXXX-XXXX and legacy TO-XXXX) */}
                  <div className="border-t border-white/[0.07] pt-4">
                    <label htmlFor="sync-id-input" className="block text-xs font-medium text-[#FAFAFA]">
                      Восстановить прогресс по ID
                    </label>
                    <p className="mt-0.5 text-[11px] text-[#A1A1AA]">
                      Поддерживаются новые коды TO-XXXX-XXXX и старые TO-XXXX.
                    </p>
                    <div className="mt-2 flex gap-2">
                      <input
                        id="sync-id-input"
                        type="text"
                        value={inputId}
                        onChange={(e) => setInputId(e.target.value.toUpperCase())}
                        placeholder="TO-7K4M-9P2X"
                        className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-[#09090B] px-3 font-mono text-sm tracking-wider text-[#FAFAFA] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!inputId.trim() || syncState === 'loading'}
                        onClick={() => void handleConnect('merge')}
                        className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 text-xs font-medium text-[#FAFAFA] hover:bg-white/[0.12] disabled:opacity-40"
                      >
                        {syncState === 'loading' ? 'Загрузка…' : 'Подключить'}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {tab === 'offline' && (
            <div className="space-y-5">
              <div className="flex flex-col items-center gap-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                {qrDataUrlOffline && (
                  <img
                    src={qrDataUrlOffline}
                    alt="QR-код офлайн-переноса прогресса"
                    width={184}
                    height={184}
                    className="rounded-xl bg-[#FAFAFA] p-2"
                  />
                )}
                <p className="text-center text-xs text-[#A1A1AA]">
                  Наведите камеру телефона на QR-код - прогресс по текущей дисциплине перенесётся
                  мгновенно, даже без сервера.
                </p>

                <div className="w-full space-y-2 pt-1">
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.09] bg-[#09090B] px-3 py-2">
                    <span className="truncate font-mono text-xs text-[#D4D4D8]">{offlineCode}</span>
                    <button
                      type="button"
                      onClick={() => void copyText('code', offlineCode)}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
                    >
                      {copiedKey === 'code' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedKey === 'code' ? 'OK' : 'Код'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void copyText('offlineLink', offlineLink)}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-[#D4D4D8] hover:bg-white/[0.08] hover:text-[#FAFAFA]"
                  >
                    {copiedKey === 'offlineLink' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                    )}
                    <span>
                      {copiedKey === 'offlineLink' ? 'Ссылка скопирована' : 'Скопировать ссылку переноса'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="border-t border-white/[0.07] pt-4">
                <label htmlFor="offline-code-input" className="block text-xs font-medium text-[#FAFAFA]">
                  Импортировать код или ссылку
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id="offline-code-input"
                    type="text"
                    value={inputCode}
                    onChange={(e) => setInputCode(e.target.value)}
                    placeholder="Вставьте код или ссылку…"
                    className="h-11 min-w-0 flex-1 rounded-xl border border-white/[0.1] bg-[#09090B] px-3 font-mono text-xs text-[#FAFAFA] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!inputCode.trim()}
                    onClick={() => handleApplyOffline('merge')}
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white disabled:opacity-40"
                  >
                    Применить
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
