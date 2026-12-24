import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  Link2,
  QrCode,
  RefreshCw,
  ScanLine,
  Unlink,
  X,
} from 'lucide-react';
import type { ConsentState, QuestionStatus, SyncState } from '../types/exam';
import { encodeProgressCode, normalizeSyncId } from '../utils/progressCodec';
import { QrScannerView } from './QrScannerView';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';
import { useSwipeSheet } from '../hooks/useSwipeSheet';

interface SyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: React.RefObject<HTMLElement | null>;
  consent?: ConsentState;
  onAcceptConsent?: () => void;
  syncId: string | null;
  syncState: SyncState;
  syncError: string | null;
  lastSyncedAt: number | null;
  hasPendingUpdate?: boolean;
  pendingDisciplineLabels?: string[];
  onApplyPendingUpdate?: () => void;
  autoApplyRemote: boolean;
  onToggleAutoApplyRemote: (value: boolean) => void;
  onCreateCloudSync: (options?: {
    turnstileToken?: string;
    website?: string;
  }) => Promise<{ ok: boolean; id: string | null; error?: string }>;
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

const TURNSTILE_SITE_KEY =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_TURNSTILE_SITE_KEY
    ? String(import.meta.env.VITE_TURNSTILE_SITE_KEY).trim()
    : '';

interface TurnstileGlobal {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'dark' | 'light' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
}

function formatSyncTime(ts: number | null): string | null {
  if (!ts) return null;
  const diffMs = Date.now() - ts;
  if (diffMs >= 0 && diffMs < 60_000) {
    return 'только что';
  }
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

function detectMobileScannerPreferred(): boolean {
  if (typeof window === 'undefined') return false;
  const narrow = window.matchMedia('(max-width: 767px)').matches;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const mobileUa = /android|iphone|ipad|ipod|mobile/i.test(window.navigator.userAgent);
  return narrow || (coarse && mobileUa);
}

const IosSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-[22px] w-10 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
      checked
        ? 'border-[#FAFAFA]/80 bg-[#FAFAFA]'
        : 'border-white/[0.16] bg-white/[0.08]'
    }`}
  >
    <span
      aria-hidden="true"
      className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
        checked ? 'translate-x-[20px] bg-[#09090B]' : 'translate-x-[2px] bg-[#A1A1AA]'
      }`}
    />
  </button>
);

export const SyncModal: React.FC<SyncModalProps> = ({
  isOpen,
  onClose,
  triggerRef,
  syncId,
  syncState,
  syncError,
  lastSyncedAt,
  hasPendingUpdate = false,
  pendingDisciplineLabels = [],
  onApplyPendingUpdate,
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
  const [honeypot, setHoneypot] = useState<string>('');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [qrDataUrlCloud, setQrDataUrlCloud] = useState<string>('');
  const [qrDataUrlOffline, setQrDataUrlOffline] = useState<string>('');
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(false);
  const [showQrOnMobile, setShowQrOnMobile] = useState<boolean>(false);
  const [scannerOpen, setScannerOpen] = useState<boolean>(false);
  const [turnstileToken, setTurnstileToken] = useState<string>('');

  const wasOpenRef = useRef(false);
  const turnstileRef = useRef<HTMLDivElement>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://tobilets.vercel.app';

  const offlineCode = useMemo(
    () => encodeProgressCode(questionIds, questionStatuses, flashcardIds, masteredFlashcardIds),
    [questionIds, questionStatuses, flashcardIds, masteredFlashcardIds],
  );
  const offlineLink = `${origin}/?code=${encodeURIComponent(offlineCode)}`;
  const cloudLink = syncId ? `${origin}/?sync=${encodeURIComponent(syncId)}` : '';

  useEffect(() => {
    const updateDevice = () => setIsMobileDevice(detectMobileScannerPreferred());
    updateDevice();
    window.addEventListener('resize', updateDevice);
    return () => window.removeEventListener('resize', updateDevice);
  }, []);

  useEffect(() => {
    if (!isOpen && wasOpenRef.current) {
      setScannerOpen(false);
      setShowQrOnMobile(false);
      triggerRef.current?.focus();
    }
    if (isOpen && !wasOpenRef.current) {
      setFeedback(null);
      setShowQrOnMobile(false);
      if (syncState === 'unconfigured') {
        setTab('offline');
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, syncState, triggerRef]);

  useModalHistoryBack(isOpen, onClose, 'sync');
  useModalHistoryBack(scannerOpen, () => setScannerOpen(false), 'qr-scanner');

  const isMobileSheetViewport =
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false;
  const sheet = useSwipeSheet({
    isOpen,
    onClose,
    enabled: isOpen && isMobileSheetViewport && !scannerOpen,
  });

  useEffect(() => {
    if (!isOpen || scannerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        sheet.handleAnimatedClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, scannerOpen, sheet.handleAnimatedClose]);

  // Lazy-load qrcode only when QR is needed
  const shouldGenerateQr = isOpen && (!isMobileDevice || showQrOnMobile);
  useEffect(() => {
    if (!shouldGenerateQr) return;
    let active = true;

    void import('qrcode')
      .then(async (mod) => {
        const QR = mod.default ?? mod;
        const offlineUrl = await QR.toDataURL(offlineLink, {
          width: 176,
          margin: 1,
          color: { dark: '#050507', light: '#FAFAFA' },
        });
        if (active) setQrDataUrlOffline(offlineUrl);

        if (cloudLink) {
          const cloudUrl = await QR.toDataURL(cloudLink, {
            width: 176,
            margin: 1,
            color: { dark: '#050507', light: '#FAFAFA' },
          });
          if (active) setQrDataUrlCloud(cloudUrl);
        } else if (active) {
          setQrDataUrlCloud('');
        }
      })
      .catch(() => {
        // non-fatal
      });

    return () => {
      active = false;
    };
  }, [shouldGenerateQr, offlineLink, cloudLink]);

  // Lazy-load Cloudflare Turnstile ONLY when creating a new ID and site key is configured
  useEffect(() => {
    if (!isOpen || tab !== 'cloud' || syncId || !TURNSTILE_SITE_KEY) {
      return;
    }

    let cancelled = false;
    const renderWidget = () => {
      if (cancelled || !turnstileRef.current) return;
      const api = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
      if (!api) return;
      if (turnstileWidgetIdRef.current) {
        try {
          api.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
      }
      turnstileWidgetIdRef.current = api.render(turnstileRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        theme: 'dark',
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-studium-turnstile="1"]',
    );
    if ((window as unknown as { turnstile?: TurnstileGlobal }).turnstile) {
      renderWidget();
    } else if (existingScript) {
      existingScript.addEventListener('load', renderWidget, { once: true });
    } else {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.dataset.studiumTurnstile = '1';
      script.addEventListener('load', renderWidget, { once: true });
      document.head.appendChild(script);
    }

    return () => {
      cancelled = true;
      setTurnstileToken('');
      const api = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
      if (api && turnstileWidgetIdRef.current) {
        try {
          api.remove(turnstileWidgetIdRef.current);
        } catch {
          // ignore
        }
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [isOpen, tab, syncId]);

  if (!isOpen) {
    return null;
  }

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setFeedback({ tone: 'err', text: 'Не удалось скопировать - выделите текст вручную.' });
    }
  };

  const handleCreate = async () => {
    setFeedback(null);
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setFeedback({ tone: 'err', text: 'Подтвердите проверку защиты от ботов перед созданием ID.' });
      return;
    }
    const res = await onCreateCloudSync({
      turnstileToken: turnstileToken || undefined,
      website: honeypot,
    });
    if (res.ok && res.id) {
      setFeedback({ tone: 'ok', text: `Код ${res.id} создан и прогресс сохранён.` });
    } else if (res.error) {
      setFeedback({ tone: 'err', text: res.error });
      const api = (window as unknown as { turnstile?: TurnstileGlobal }).turnstile;
      if (api && turnstileWidgetIdRef.current) {
        api.reset(turnstileWidgetIdRef.current);
        setTurnstileToken('');
      }
    }
  };

  const handleConnect = async (rawId: string, mode: 'merge' | 'replace' = 'merge') => {
    setFeedback(null);
    const res = await onConnectCloudSync(rawId, mode);
    if (res.ok) {
      setFeedback({
        tone: 'ok',
        text: `Подключён код ${normalizeSyncId(rawId)}. Синхронизация активна.`,
      });
      setInputId('');
    } else if (res.unconfigured) {
      setTab('offline');
    } else if (res.error) {
      setFeedback({ tone: 'err', text: res.error });
    }
  };

  const handleApplyOffline = (rawValue: string, mode: 'merge' | 'replace' = 'merge') => {
    setFeedback(null);
    const raw = rawValue.trim();
    const extracted = raw.includes('code=')
      ? new URLSearchParams(raw.split('?')[1] ?? '').get('code') ?? raw
      : raw;
    const res = onApplyOfflineCode(extracted, mode);
    if (res.ok) {
      setFeedback({ tone: 'ok', text: 'Прогресс успешно перенесён.' });
      setInputCode('');
    } else if (res.error) {
      setFeedback({ tone: 'err', text: res.error });
    }
  };

  const handleQrDetected = (payload: { type: 'sync' | 'code'; value: string }) => {
    setScannerOpen(false);
    if (payload.type === 'sync') {
      setTab('cloud');
      void handleConnect(payload.value, 'merge');
    } else {
      setTab('offline');
      handleApplyOffline(payload.value, 'merge');
    }
  };

  const formattedTime = formatSyncTime(lastSyncedAt);
  const needsSync = Boolean(hasPendingUpdate || syncState === 'conflict');
  const statusLabel =
    syncState === 'saving'
      ? 'Сохранение...'
      : syncState === 'error'
        ? 'Офлайн-режим'
        : needsSync
          ? 'Нужна синхронизация'
          : syncState === 'unconfigured'
            ? 'Офлайн-режим'
            : formattedTime
              ? formattedTime === 'только что'
                ? 'Синхронизировано только что'
                : `Синхронизировано · ${formattedTime}`
              : 'Синхронизация активна';

  const statusDotClass =
    syncState === 'saving'
      ? 'animate-pulse bg-[#FAFAFA]'
      : needsSync
        ? 'bg-[#EAB308]'
        : syncState === 'error' || syncState === 'unconfigured'
          ? 'bg-[#F87171]'
          : 'bg-[#34D399]';

  const renderQrOrScanner = (qrUrl: string, altText: string, hintText: string) => {
    if (isMobileDevice && !showQrOnMobile) {
      return (
        <div className="space-y-2.5 text-center">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-4 text-sm font-medium text-[#09090B] transition-colors hover:bg-[#E4E4E7] active:scale-[0.99]"
          >
            <ScanLine className="h-4 w-4" aria-hidden="true" />
            <span>Отсканировать QR-код</span>
          </button>
          <button
            type="button"
            onClick={() => setShowQrOnMobile(true)}
            className="text-xs text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
          >
            Показать мой QR-код
          </button>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center gap-2.5">
        {qrUrl ? (
          <img
            src={qrUrl}
            alt={altText}
            width={176}
            height={176}
            data-theme-keep-light="true"
            className="rounded-xl bg-[#FAFAFA] p-2"
          />
        ) : (
          <div className="flex h-[176px] w-[176px] items-center justify-center rounded-xl bg-white/[0.04]">
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/15 border-t-[#FAFAFA]" />
          </div>
        )}
        <p className="max-w-xs text-center text-xs text-[#A1A1AA]">{hintText}</p>
        {isMobileDevice && showQrOnMobile && (
          <button
            type="button"
            onClick={() => setShowQrOnMobile(false)}
            className="text-xs text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
          >
            Вернуться к сканеру
          </button>
        )}
      </div>
    );
  };

  return (
    <>
      <div
        ref={sheet.backdropRef}
        className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 backdrop-blur-md sm:items-center sm:p-5"
        onClick={sheet.handleAnimatedClose}
        role="dialog"
        aria-modal="true"
        aria-label="Синхронизация прогресса"
      >
        <div
          ref={sheet.sheetRef}
          className="animate-sheet-up sm:animate-surface-in flex max-h-[90vh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-2xl border-t border-white/[0.12] bg-[#0D0D12]/92 pb-[env(safe-area-inset-bottom,0px)] shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl sm:rounded-2xl sm:border sm:pb-0"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header + mobile drag handle */}
          <div {...sheet.dragHandleProps} className="group/handle">
            <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
              <span className="h-1 w-10 rounded-full bg-white/20 transition-colors group-active/handle:bg-white/40" />
            </div>
            <div className="flex items-start justify-between gap-3 px-5 pt-2.5 pb-4 sm:pt-5">
              <div>
                <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
                  Синхронизация
                </h2>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  Переносите прогресс между ПК и телефоном без аккаунтов.
                </p>
              </div>
              <button
                type="button"
                onClick={sheet.handleAnimatedClose}
                aria-label="Закрыть окно синхронизации"
                className="group inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.07] hover:text-[#FAFAFA]"
              >
                <X
                  className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90"
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* Segmented control */}
          <div className="px-5 pb-4">
            <div
              role="tablist"
              aria-label="Способ синхронизации"
              className="relative grid grid-cols-2 rounded-xl bg-white/[0.05] p-1"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-lg bg-[#FAFAFA] transition-transform duration-200"
                style={{ transform: tab === 'cloud' ? 'translateX(0%)' : 'translateX(100%)' }}
              />
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'cloud'}
                onClick={() => {
                  setTab('cloud');
                  setFeedback(null);
                }}
                className={`group relative z-10 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === 'cloud' ? 'text-[#09090B]' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <Cloud
                  className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[1.5px] group-hover:scale-110"
                  aria-hidden="true"
                />
                <span>Облачный код</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'offline'}
                onClick={() => {
                  setTab('offline');
                  setFeedback(null);
                }}
                className={`group relative z-10 inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === 'offline' ? 'text-[#09090B]' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                <QrCode
                  className="h-3.5 w-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:rotate-[6deg]"
                  aria-hidden="true"
                />
                <span>Офлайн-перенос</span>
              </button>
            </div>
          </div>

          {/* Body separated by subtle horizontal hairlines (zero nested boxes) */}
          <div
            ref={sheet.scrollBodyRef}
            className="space-scroll flex-1 overflow-y-auto border-t border-white/[0.07]"
          >
            {feedback && (
              <div
                role="status"
                className={`flex items-start gap-2 border-b border-white/[0.07] px-5 py-3 text-xs ${
                  feedback.tone === 'ok'
                    ? 'bg-emerald-500/[0.08] text-emerald-200'
                    : 'bg-rose-500/[0.08] text-rose-200'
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
              <div className="divide-y divide-white/[0.07]">
                    {needsSync && onApplyPendingUpdate && (
                      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#EAB308]/[0.09] px-5 py-3 text-xs text-[#FEF08A]">
                        <span className="min-w-0 leading-relaxed">
                          {pendingDisciplineLabels.length > 0
                            ? `Ожидают синхронизации: ${pendingDisciplineLabels.join(', ')}.`
                            : 'На другом устройстве есть новые данные. Нажмите, чтобы безопасно объединить изменения.'}
                        </span>
                        <button
                          type="button"
                          onClick={onApplyPendingUpdate}
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-[#EAB308] px-3 font-semibold text-[#09090B] transition-colors hover:bg-[#FACC15]"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Синхронизировать</span>
                        </button>
                      </div>
                    )}

                    {syncState === 'error' && syncError && (
                      <div className="flex items-center justify-between gap-3 bg-rose-500/[0.07] px-5 py-3 text-xs text-rose-200">
                        <span className="min-w-0 leading-relaxed">{syncError}</span>
                        <button
                          type="button"
                          onClick={() => void onRetrySync()}
                          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg bg-rose-400/15 px-2.5 font-medium text-rose-100 hover:bg-rose-400/25"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Повторить</span>
                        </button>
                      </div>
                    )}

                    {syncState === 'unconfigured' && (
                      <div className="bg-amber-500/[0.06] px-5 py-3.5 text-xs leading-relaxed text-amber-200">
                        Облачная синхронизация пока не настроена на сервере. Используйте вкладку{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setTab('offline');
                            setFeedback(null);
                          }}
                          className="underline hover:text-white"
                        >
                          «Офлайн-перенос»
                        </button>
                        .
                      </div>
                    )}

                    {syncId ? (
                      <>
                        {/* Active ID & status */}
                        <div className="px-5 py-5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-2 text-[#D4D4D8]">
                              <span
                                className={`h-2 w-2 rounded-full ${statusDotClass}`}
                                aria-hidden="true"
                              />
                              <span>{statusLabel}</span>
                            </span>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-white/[0.045] px-4 py-3">
                            <span className="font-mono text-xl font-semibold tracking-wider text-[#FAFAFA] sm:text-2xl">
                              {syncId}
                            </span>
                            <button
                              type="button"
                              onClick={() => void copyText('id', syncId)}
                              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-white/[0.08] px-3 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.14]"
                            >
                              {copiedKey === 'id' ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                                  <span>Скопировано</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                                  <span>Копировать</span>
                                </>
                              )}
                            </button>
                          </div>

                          <div className="mt-3 flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void copyText('cloudLink', cloudLink)}
                              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg bg-white/[0.05] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA]"
                            >
                              {copiedKey === 'cloudLink' ? (
                                <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                              ) : (
                                <Link2 className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                              )}
                              <span>
                                {copiedKey === 'cloudLink' ? 'Скопирована' : 'Скопировать ссылку'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={onDisconnectCloudSync}
                              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/[0.03] px-3 text-xs text-[#A1A1AA] transition-colors hover:bg-white/[0.07] hover:text-amber-200"
                            >
                              <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Отключить</span>
                            </button>
                          </div>
                        </div>

                        {/* Auto-apply iOS toggle */}
                        <div className="flex items-center justify-between gap-4 px-5 py-4">
                          <div className="min-w-0">
                            <p className="text-xs font-medium text-[#FAFAFA]">
                              Обновлять автоматически с других устройств
                            </p>
                            <p className="mt-0.5 text-[11px] text-[#71717A]">
                              Если выключено - загорится жёлтый значок и появится плашка «Синхронизировать».
                            </p>
                          </div>
                          <IosSwitch
                            checked={autoApplyRemote}
                            onChange={onToggleAutoApplyRemote}
                            label="Обновлять автоматически с других устройств"
                          />
                        </div>

                        {/* QR / Mobile Scanner */}
                        <div className="px-5 py-5">
                          {renderQrOrScanner(
                            qrDataUrlCloud,
                            'QR-код для подключения облачного кода',
                            'Наведите камеру телефона на QR-код, чтобы подключить этот прогресс за секунду.',
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="px-5 py-5">
                        <p className="text-sm font-medium text-[#FAFAFA]">
                          Создать облачный ID
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                          Создаётся случайный код вида{' '}
                          <span className="font-mono text-[#D4D4D8]">TO-XXXX-XXXX</span>. На сервере
                          хранится только хеш.
                        </p>

                        {/* Hidden honeypot for bots */}
                        <input
                          type="text"
                          name="website"
                          value={honeypot}
                          onChange={(e) => setHoneypot(e.target.value)}
                          tabIndex={-1}
                          autoComplete="off"
                          aria-hidden="true"
                          className="sr-only"
                        />

                        {TURNSTILE_SITE_KEY && (
                          <div className="mt-4 flex justify-center">
                            <div ref={turnstileRef} />
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={syncState === 'saving'}
                          onClick={() => void handleCreate()}
                          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] disabled:opacity-50"
                        >
                          <Cloud className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {syncState === 'saving' ? 'Создаём ID...' : 'Создать облачный ID'}
                          </span>
                        </button>

                        {isMobileDevice && (
                          <button
                            type="button"
                            onClick={() => setScannerOpen(true)}
                            className="mt-2.5 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/[0.06] px-4 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.11]"
                          >
                            <ScanLine className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
                            <span>Отсканировать QR-код с ПК</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Connect existing ID */}
                    <div className="px-5 py-4">
                      <label htmlFor="sync-id-input" className="block text-xs font-medium text-[#FAFAFA]">
                        Подключить существующий код
                      </label>
                      <div className="mt-2 flex gap-2">
                        <input
                          id="sync-id-input"
                          type="text"
                          value={inputId}
                          onChange={(e) => setInputId(e.target.value.toUpperCase())}
                          placeholder="TO-7K4M-9P2X"
                          className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 font-mono text-xs tracking-wider text-[#FAFAFA] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none sm:text-sm"
                        />
                        <button
                          type="button"
                          disabled={!inputId.trim() || syncState === 'loading'}
                          onClick={() => void handleConnect(inputId, 'merge')}
                          className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.09] px-4 text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.15] disabled:opacity-40"
                        >
                          {syncState === 'loading' ? '...' : 'Подключить'}
                        </button>
                      </div>
                    </div>
                  </div>
            )}

            {tab === 'offline' && (
              <div className="divide-y divide-white/[0.07]">
                <div className="px-5 py-5">
                  {renderQrOrScanner(
                    qrDataUrlOffline,
                    'QR-код офлайн-переноса прогресса',
                    'Наведите камеру телефона - прогресс текущей дисциплины перенесётся мгновенно, без сервера.',
                  )}

                  <div className="mt-4 flex items-center justify-between gap-2 rounded-xl bg-white/[0.045] px-3.5 py-2.5">
                    <span className="truncate font-mono text-xs text-[#D4D4D8]">{offlineCode}</span>
                    <button
                      type="button"
                      onClick={() => void copyText('code', offlineCode)}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
                    >
                      {copiedKey === 'code' ? (
                        <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedKey === 'code' ? 'OK' : 'Код'}</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void copyText('offlineLink', offlineLink)}
                    className="mt-2.5 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-white/[0.05] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA]"
                  >
                    {copiedKey === 'offlineLink' ? (
                      <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
                    )}
                    <span>
                      {copiedKey === 'offlineLink' ? 'Ссылка скопирована' : 'Скопировать ссылку переноса'}
                    </span>
                  </button>
                </div>

                <div className="px-5 py-4">
                  <label
                    htmlFor="offline-code-input"
                    className="block text-xs font-medium text-[#FAFAFA]"
                  >
                    Импортировать код или ссылку
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      id="offline-code-input"
                      type="text"
                      value={inputCode}
                      onChange={(e) => setInputCode(e.target.value)}
                      placeholder="Вставьте код или ссылку..."
                      className="h-10 min-w-0 flex-1 rounded-xl border border-white/[0.10] bg-white/[0.03] px-3 font-mono text-xs text-[#FAFAFA] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={!inputCode.trim()}
                      onClick={() => handleApplyOffline(inputCode, 'merge')}
                      className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] disabled:opacity-40"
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

      <QrScannerView
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onDetected={handleQrDetected}
      />
    </>
  );
};
