import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Share, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface InstallPwaButtonProps {
  compactOnly?: boolean;
  variant?: 'header' | 'link';
  className?: string;
}

let capturedDeferredPrompt: BeforeInstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    capturedDeferredPrompt = e as BeforeInstallPromptEvent;
  });
}

export const InstallPwaButton: React.FC<InstallPwaButtonProps> = ({
  compactOnly = false,
  variant = 'header',
  className = '',
}) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => capturedDeferredPrompt,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [showInstallGuide, setShowInstallGuide] = useState<boolean>(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const iosDevice = /iphone|ipad|ipod/.test(ua);
    const mobileDevice = iosDevice || /android|mobile/.test(ua);
    setIsIOS(iosDevice);
    setIsMobile(mobileDevice);

    if (capturedDeferredPrompt) {
      setDeferredPrompt(capturedDeferredPrompt);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      capturedDeferredPrompt = promptEvent;
      setDeferredPrompt(promptEvent);
    };

    const handleAppInstalled = () => {
      capturedDeferredPrompt = null;
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowInstallGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!showInstallGuide) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowInstallGuide(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showInstallGuide]);

  if (isInstalled) {
    return null;
  }

  const handleInstall = async () => {
    const activePrompt = deferredPrompt ?? capturedDeferredPrompt;
    if (activePrompt) {
      try {
        await activePrompt.prompt();
        const { outcome } = await activePrompt.userChoice;
        if (outcome === 'accepted') {
          capturedDeferredPrompt = null;
          setIsInstalled(true);
          setDeferredPrompt(null);
        }
        return;
      } catch {
        // Fallback to manual browser install instructions
      }
    }
    setShowInstallGuide(true);
  };

  if (variant === 'header' && !deferredPrompt && !isIOS) {
    return null;
  }

  const guideTitle = isIOS
    ? 'Установить на iPhone / iPad'
    : isMobile
      ? 'Установить на телефон'
      : 'Установить на компьютер';

  return (
    <>
      {variant === 'link' ? (
        <button
          type="button"
          onClick={handleInstall}
          aria-label="Установить приложение"
          title="Установить как приложение (PWA)"
          className={`group inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.24] hover:bg-white/[0.09] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.97] ${className}`}
        >
          <Download
            className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-[1.5px] group-hover:text-[#FAFAFA]"
            aria-hidden="true"
          />
          <span>Установить</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleInstall}
          aria-label="Установить приложение"
          title="Установить как приложение (PWA)"
          className={`group inline-flex h-9 min-w-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] px-2.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:border-white/25 hover:bg-white/[0.08] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.97] ${className}`}
        >
          <Download
            className="h-3.5 w-3.5 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-[1.5px] group-hover:text-[#FAFAFA]"
            aria-hidden="true"
          />
          {!compactOnly && <span className="hidden xl:inline">Установить</span>}
        </button>
      )}

      {showInstallGuide &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-[#050507]/80 p-4 backdrop-blur-md sm:items-center"
            onClick={() => setShowInstallGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-label={guideTitle}
          >
            <div
              className="obs-glass-strong animate-surface-in w-full max-w-sm rounded-2xl border border-white/[0.12] p-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#FAFAFA]">
                    {guideTitle}
                  </h2>
                  <p className="mt-1 text-xs text-[#A1A1AA]">
                    Приложение будет открываться как отдельное окно и работать без интернета.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInstallGuide(false)}
                  aria-label="Закрыть инструкцию"
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#FAFAFA]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {isIOS ? (
                <ol className="mt-4 space-y-3 text-sm text-[#D4D4D8]">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.1] font-mono text-xs text-[#FAFAFA]">
                      1
                    </span>
                    <span>
                      Нажмите кнопку{' '}
                      <Share className="mx-0.5 inline h-4 w-4 text-[#FAFAFA]" aria-hidden="true" />{' '}
                      <strong className="font-medium text-[#FAFAFA]">«Поделиться»</strong> в панели Safari.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.1] font-mono text-xs text-[#FAFAFA]">
                      2
                    </span>
                    <span>
                      Прокрутите меню и выберите{' '}
                      <strong className="font-medium text-[#FAFAFA]">«На экран «Домой»»</strong>.
                    </span>
                  </li>
                </ol>
              ) : isMobile ? (
                <ol className="mt-4 space-y-3 text-sm text-[#D4D4D8]">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.1] font-mono text-xs text-[#FAFAFA]">
                      1
                    </span>
                    <span>
                      Откройте меню браузера (кнопка <strong className="font-medium text-[#FAFAFA]">⋮</strong> или{' '}
                      <strong className="font-medium text-[#FAFAFA]">≡</strong>).
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.1] font-mono text-xs text-[#FAFAFA]">
                      2
                    </span>
                    <span>
                      Выберите <strong className="font-medium text-[#FAFAFA]">«Установить приложение»</strong> или{' '}
                      <strong className="font-medium text-[#FAFAFA]">«Добавить на главный экран»</strong>.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="mt-4 space-y-3 text-sm text-[#D4D4D8]">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.1] font-mono text-xs text-[#FAFAFA]">
                      1
                    </span>
                    <span>
                      Нажмите значок установки в адресной строке браузера или откройте меню{' '}
                      <strong className="font-medium text-[#FAFAFA]">⋮ / ≡</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.1] font-mono text-xs text-[#FAFAFA]">
                      2
                    </span>
                    <span>
                      Выберите <strong className="font-medium text-[#FAFAFA]">«Установить приложение»</strong>.
                    </span>
                  </li>
                </ol>
              )}

              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#FAFAFA] px-4 py-2 text-sm font-semibold text-[#09090B] hover:bg-white"
              >
                Понятно
              </button>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
};
