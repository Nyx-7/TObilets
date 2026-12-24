import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Download, MoreVertical, PlusSquare, Share, X } from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';
import { useSwipeSheet } from '../hooks/useSwipeSheet';

interface InstallPwaButtonProps {
  compactOnly?: boolean;
  variant?: 'header' | 'link' | 'button';
  className?: string;
}

const IOSInstallIllustration: React.FC = () => (
  <svg
    viewBox="0 0 280 128"
    className="h-auto w-full rounded-xl border border-white/[0.08] bg-white/[0.025]"
    fill="none"
    aria-hidden="true"
  >
    {/* Safari bottom toolbar mockup */}
    <rect x="18" y="18" width="244" height="36" rx="10" fill="#111116" stroke="rgba(255,255,255,0.12)" />
    <path d="M40 36h10M43 32l-4 4 4 4" stroke="#71717A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M74 36h10M81 32l4 4-4 4" stroke="#71717A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />

    {/* Highlighted pulsing Share button */}
    <circle cx="140" cy="36" r="16" fill="rgba(250,250,250,0.08)" className="install-pulse-ring" />
    <rect x="126" y="22" width="28" height="28" rx="8" fill="#FAFAFA" />
    <path
      d="M140 39V29M140 29l-4 4M140 29l4 4M134 36v6a1.5 1.5 0 001.5 1.5h9A1.5 1.5 0 00146 42v-6"
      stroke="#09090B"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />

    <rect x="192" y="30" width="12" height="12" rx="2" stroke="#71717A" strokeWidth="1.6" />
    <rect x="228" y="30" width="12" height="12" rx="2" stroke="#71717A" strokeWidth="1.6" />

    {/* Step connector */}
    <path d="M140 58v12m0 0l-4-4m4 4l4-4" stroke="#A1A1AA" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />

    {/* Action sheet row: Add to Home Screen */}
    <rect x="28" y="76" width="224" height="36" rx="10" fill="#16161C" stroke="rgba(255,255,255,0.16)" />
    <rect x="40" y="84" width="20" height="20" rx="5" fill="rgba(250,250,250,0.12)" stroke="rgba(250,250,250,0.3)" strokeWidth="1.2" />
    <path d="M50 89v10M45 94h10" stroke="#FAFAFA" strokeWidth="1.7" strokeLinecap="round" />
    <text
      x="72"
      y="98"
      fill="#FAFAFA"
      fontSize="12"
      fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
      fontWeight="500"
    >
      На экран «Домой»
    </text>
    <circle cx="234" cy="94" r="3.5" fill="#34D399" />
  </svg>
);

const AndroidInstallIllustration: React.FC = () => (
  <svg
    viewBox="0 0 280 128"
    className="h-auto w-full rounded-xl border border-white/[0.08] bg-white/[0.025]"
    fill="none"
    aria-hidden="true"
  >
    {/* Mobile browser top bar */}
    <rect x="18" y="18" width="244" height="36" rx="10" fill="#111116" stroke="rgba(255,255,255,0.12)" />
    <rect x="30" y="27" width="166" height="18" rx="9" fill="rgba(255,255,255,0.06)" />
    <text
      x="42"
      y="40"
      fill="#A1A1AA"
      fontSize="10.5"
      fontFamily="JetBrains Mono, ui-monospace, monospace"
    >
      studium
    </text>
    <rect x="206" y="29" width="14" height="14" rx="3" stroke="#71717A" strokeWidth="1.5" />

    {/* Pulsing 3-dot menu icon */}
    <circle cx="242" cy="36" r="14" fill="rgba(250,250,250,0.08)" className="install-pulse-ring" />
    <rect x="230" y="23" width="24" height="26" rx="7" fill="#FAFAFA" />
    <circle cx="242" cy="30" r="1.9" fill="#09090B" />
    <circle cx="242" cy="36" r="1.9" fill="#09090B" />
    <circle cx="242" cy="42" r="1.9" fill="#09090B" />

    {/* Connector */}
    <path d="M242 56v12m0 0l-4-4m4 4l4-4" stroke="#A1A1AA" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />

    {/* Dropdown menu item */}
    <rect x="28" y="74" width="224" height="38" rx="10" fill="#16161C" stroke="rgba(255,255,255,0.16)" />
    <rect x="40" y="83" width="20" height="20" rx="5" fill="rgba(250,250,250,0.12)" />
    <path d="M50 88v8m0 0l-3.5-3.5M50 96l3.5-3.5M45 99h10" stroke="#FAFAFA" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <text
      x="72"
      y="97"
      fill="#FAFAFA"
      fontSize="12"
      fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
      fontWeight="500"
    >
      Установить приложение
    </text>
    <circle cx="234" cy="93" r="3.5" fill="#34D399" />
  </svg>
);

const DesktopInstallIllustration: React.FC = () => (
  <svg
    viewBox="0 0 280 128"
    className="h-auto w-full rounded-xl border border-white/[0.08] bg-white/[0.025]"
    fill="none"
    aria-hidden="true"
  >
    {/* Desktop address bar */}
    <rect x="16" y="18" width="248" height="36" rx="10" fill="#111116" stroke="rgba(255,255,255,0.12)" />
    <circle cx="32" cy="36" r="3" fill="#52525B" />
    <circle cx="43" cy="36" r="3" fill="#52525B" />
    <circle cx="54" cy="36" r="3" fill="#52525B" />
    <rect x="68" y="25" width="184" height="22" rx="11" fill="rgba(255,255,255,0.06)" />
    <text
      x="82"
      y="40"
      fill="#A1A1AA"
      fontSize="10.5"
      fontFamily="JetBrains Mono, ui-monospace, monospace"
    >
      studium
    </text>

    {/* Pulsing install icon inside address bar */}
    <circle cx="234" cy="36" r="13" fill="rgba(250,250,250,0.10)" className="install-pulse-ring" />
    <rect x="221" y="26" width="26" height="20" rx="6" fill="#FAFAFA" />
    <rect x="227" y="30" width="12" height="9" rx="1.6" stroke="#09090B" strokeWidth="1.4" />
    <path d="M233 32.5v4.5m0 0l-2-2m2 2l2-2" stroke="#09090B" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />

    {/* Connector */}
    <path d="M234 55v12m0 0l-4-4m4 4l4-4" stroke="#A1A1AA" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />

    {/* Install prompt bubble */}
    <rect x="44" y="74" width="208" height="38" rx="10" fill="#16161C" stroke="rgba(255,255,255,0.16)" />
    <text
      x="60"
      y="97"
      fill="#D4D4D8"
      fontSize="11.5"
      fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
    >
      Установить Studium?
    </text>
    <rect x="180" y="81" width="62" height="24" rx="7" fill="#FAFAFA" />
    <text
      x="211"
      y="97"
      textAnchor="middle"
      fill="#09090B"
      fontSize="10.5"
      fontFamily="Inter, ui-sans-serif, system-ui, sans-serif"
      fontWeight="600"
    >
      Да
    </text>
  </svg>
);

export const InstallGuideModal: React.FC = () => {
  const { guideOpen, closeInstallGuide, isIOS, isMobile } = usePwaInstall();

  useModalHistoryBack(guideOpen, closeInstallGuide, 'install-guide');

  const isMobileViewport =
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false;
  const sheet = useSwipeSheet({
    isOpen: guideOpen,
    onClose: closeInstallGuide,
    enabled: guideOpen && isMobileViewport,
  });

  useEffect(() => {
    if (!guideOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        sheet.handleAnimatedClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guideOpen, sheet.handleAnimatedClose]);

  if (!guideOpen || typeof document === 'undefined') {
    return null;
  }

  const guideTitle = isIOS
    ? 'Установить на iPhone / iPad'
    : isMobile
      ? 'Установить на телефон'
      : 'Установить на компьютер';

  return createPortal(
    <div
      ref={sheet.backdropRef}
      className="animate-backdrop-in fixed inset-0 z-[70] flex items-end justify-center bg-[#020204]/80 p-0 backdrop-blur-md sm:items-center sm:p-4"
      onClick={sheet.handleAnimatedClose}
      role="dialog"
      aria-modal="true"
      aria-label={guideTitle}
    >
      <div
        ref={sheet.sheetRef}
        className="obs-glass-strong animate-sheet-up sm:animate-surface-in w-full max-w-sm rounded-t-2xl border-t border-white/[0.14] px-5 pt-2.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:border sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div {...sheet.dragHandleProps} className="group/handle">
          <div className="mb-3 flex justify-center sm:hidden" aria-hidden="true">
            <span className="h-1 w-10 rounded-full bg-white/20 transition-colors group-active/handle:bg-white/40" />
          </div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#FAFAFA]">{guideTitle}</h2>
              <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                Открывается как отдельное окно и работает даже без интернета.
              </p>
            </div>
            <button
              type="button"
              onClick={sheet.handleAnimatedClose}
              aria-label="Закрыть инструкцию"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="mt-4">
          {isIOS ? (
            <IOSInstallIllustration />
          ) : isMobile ? (
            <AndroidInstallIllustration />
          ) : (
            <DesktopInstallIllustration />
          )}
        </div>

        {isIOS ? (
          <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#D4D4D8] sm:text-sm">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.10] font-mono text-[11px] text-[#FAFAFA]">
                1
              </span>
              <span>
                Нажмите{' '}
                <Share className="mx-0.5 inline h-3.5 w-3.5 text-[#FAFAFA]" aria-hidden="true" />{' '}
                <strong className="font-medium text-[#FAFAFA]">«Поделиться»</strong> в панели Safari.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.10] font-mono text-[11px] text-[#FAFAFA]">
                2
              </span>
              <span>
                Выберите{' '}
                <PlusSquare className="mx-0.5 inline h-3.5 w-3.5 text-[#FAFAFA]" aria-hidden="true" />{' '}
                <strong className="font-medium text-[#FAFAFA]">«На экран «Домой»»</strong>.
              </span>
            </li>
          </ol>
        ) : isMobile ? (
          <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#D4D4D8] sm:text-sm">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.10] font-mono text-[11px] text-[#FAFAFA]">
                1
              </span>
              <span>
                Откройте меню браузера{' '}
                <MoreVertical className="mx-0.5 inline h-3.5 w-3.5 text-[#FAFAFA]" aria-hidden="true" />{' '}
                справа сверху.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.10] font-mono text-[11px] text-[#FAFAFA]">
                2
              </span>
              <span>
                Нажмите <strong className="font-medium text-[#FAFAFA]">«Установить приложение»</strong>{' '}
                или <strong className="font-medium text-[#FAFAFA]">«Добавить на главный экран»</strong>.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-2.5 text-xs leading-relaxed text-[#D4D4D8] sm:text-sm">
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.10] font-mono text-[11px] text-[#FAFAFA]">
                1
              </span>
              <span>
                Нажмите значок установки в адресной строке браузера или откройте меню{' '}
                <strong className="font-medium text-[#FAFAFA]">⋮ / ≡</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.10] font-mono text-[11px] text-[#FAFAFA]">
                2
              </span>
              <span>
                Подтвердите <strong className="font-medium text-[#FAFAFA]">«Установить приложение»</strong>.
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={sheet.handleAnimatedClose}
          className="mt-5 inline-flex min-h-[42px] w-full items-center justify-center rounded-xl bg-[#FAFAFA] px-4 text-sm font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7]"
        >
          Понятно
        </button>
      </div>
    </div>,
    document.body,
  );
};

export const InstallPwaButton: React.FC<InstallPwaButtonProps> = ({
  compactOnly = false,
  variant = 'header',
  className = '',
}) => {
  const { isInstalled, isIOS, canPrompt, triggerInstall } = usePwaInstall();

  if (isInstalled) {
    return null;
  }

  if (variant === 'header' && !canPrompt && !isIOS) {
    return null;
  }

  const handleInstall = () => {
    void triggerInstall(true);
  };

  if (variant === 'button') {
    return (
      <button
        type="button"
        onClick={handleInstall}
        aria-label="Установить приложение"
        title="Установить как приложение (PWA)"
        className={`group inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.05] px-4 text-xs font-medium text-[#FAFAFA] transition-colors hover:border-white/[0.24] hover:bg-white/[0.10] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.98] ${className}`}
      >
        <Download
          className="h-3.5 w-3.5 shrink-0 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-[1.5px] group-hover:text-[#FAFAFA]"
          aria-hidden="true"
        />
        <span>Установить приложение</span>
      </button>
    );
  }

  if (variant === 'link') {
    return (
      <button
        type="button"
        onClick={handleInstall}
        aria-label="Установить приложение"
        title="Установить как приложение (PWA)"
        className={`whitespace-nowrap text-[#A1A1AA] transition-colors hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${className}`}
      >
        Установить
      </button>
    );
  }

  return (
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
  );
};
