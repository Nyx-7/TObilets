import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface InstallPwaButtonProps {
  compactOnly?: boolean;
}

export const InstallPwaButton: React.FC<InstallPwaButtonProps> = ({ compactOnly = false }) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [showIOSGuide, setShowIOSGuide] = useState<boolean>(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    setIsIOS(iosDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIOSGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIOSGuide]);

  if (isInstalled) {
    return null;
  }

  const handleInstall = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (!deferredPrompt && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstall}
        aria-label="Установить приложение"
        title="Установить как приложение (PWA)"
        className="inline-flex h-9 min-w-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-[#E6ECF5] transition-colors hover:border-white/25 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/60 active:scale-[0.97]"
      >
        <Download className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
        {!compactOnly && <span className="hidden xl:inline">Установить</span>}
      </button>

      {showIOSGuide && (
        <div
          className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-[#03050A]/75 p-4 backdrop-blur-md sm:items-center"
          onClick={() => setShowIOSGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Установка приложения на iPhone или iPad"
        >
          <div
            className="obs-glass-strong animate-surface-in w-full max-w-sm rounded-2xl border border-white/[0.12] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#F8FAFC]">
                  Установить на iPhone / iPad
                </h2>
                <p className="mt-1 text-xs text-[#94A3B8]">
                  Приложение будет работать на весь экран и без интернета.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Закрыть инструкцию"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#F8FAFC]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <ol className="mt-4 space-y-3 text-sm text-[#E6ECF5]">
              <li className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-400/15 font-mono text-xs text-sky-300">
                  1
                </span>
                <span>
                  Нажмите кнопку <Share className="mx-0.5 inline h-4 w-4 text-sky-300" aria-hidden="true" />{' '}
                  <strong className="font-medium text-[#F8FAFC]">«Поделиться»</strong> в панели Safari.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sky-400/15 font-mono text-xs text-sky-300">
                  2
                </span>
                <span>
                  Прокрутите меню и выберите{' '}
                  <strong className="font-medium text-[#F8FAFC]">«На экран «Домой»»</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/[0.12] bg-white/[0.06] px-4 py-2 text-sm font-medium text-[#F8FAFC] hover:bg-white/[0.1]"
            >
              Понятно
            </button>
          </div>
        </div>
      )}
    </>
  );
};
