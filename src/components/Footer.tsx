import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { APP_NAME } from '../config/brand';
import type { SyncState } from '../types/exam';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { InstallPwaButton } from './InstallPwaButton';

interface FooterProps {
  syncId: string | null;
  syncState: SyncState;
  bgAnimationEnabled?: boolean;
  onOpenAbout: () => void;
  onOpenSync: () => void;
}

const FolioMiniMark: React.FC<{ className?: string }> = ({ className = 'h-4 w-4' }) => (
  <svg
    viewBox="0 0 128 128"
    className={`${className} shrink-0 overflow-visible transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110`}
    fill="none"
    aria-hidden="true"
  >
    <g
      stroke="#09090B"
      strokeWidth="2.6"
      strokeLinejoin="round"
      strokeLinecap="square"
      className="origin-[52px_60px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-[5px] group-hover:translate-y-[3px] group-hover:-rotate-[6deg]"
    >
      <polygon points="28,28 74,10 74,84 28,102" fill="#A1A1AA" />
      <line x1="35" y1="25.2" x2="35" y2="99.2" />
      <line x1="67" y1="12.7" x2="67" y2="86.7" />
    </g>
    <g
      stroke="#09090B"
      strokeWidth="2.6"
      strokeLinejoin="round"
      strokeLinecap="square"
      className="origin-[72px_74px] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[5px] group-hover:-translate-y-[4px] group-hover:rotate-[5deg]"
    >
      <polygon points="46,44 80,30.7 98,40.2 98,100 46,120.4" fill="#FAFAFA" />
      <line x1="53.5" y1="41" x2="53.5" y2="117.4" />
      <line x1="46" y1="57.6" x2="98" y2="37.2" />
      <polygon points="80,30.7 80,47.2 98,40.2" fill="#D4D4D8" />
    </g>
  </svg>
);

function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export const Footer: React.FC<FooterProps> = ({
  syncId,
  syncState,
  bgAnimationEnabled = true,
  onOpenAbout,
  onOpenSync,
}) => {
  const isOnline = useOnlineStatus();
  const { isInstalled, triggerInstall } = usePwaInstall();
  const isSynced = Boolean(syncId && syncState !== 'error' && syncState !== 'unconfigured');

  const dotClass = !isOnline
    ? 'bg-[#EAB308]'
    : syncState === 'error'
      ? 'bg-[#F87171]'
      : 'bg-[#34D399]';

  const mobileStatusText = !isOnline
    ? 'Офлайн'
    : syncState === 'error'
      ? 'Ошибка'
      : 'Синхронизация';

  const desktopStatusText = !isOnline
    ? 'Офлайн'
    : syncState === 'error'
      ? 'Ошибка синхронизации'
      : isSynced
        ? 'Синхронизация активна'
        : 'Онлайн · готово к офлайну';

  return (
    <footer
      className={`relative mt-auto w-full bg-transparent sm:bg-[#07070B]/40 sm:backdrop-blur-sm ${
        bgAnimationEnabled ? 'animate-footer-in' : ''
      }`}
    >
      {/* Subtle architectural gradient hairline (desktop only) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 hidden h-px bg-gradient-to-r from-transparent via-white/[0.12] to-transparent sm:block"
      />

      {/* Mobile (< sm): centered floating glass capsule */}
      <div className="flex justify-center px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:hidden">
        <div className="inline-flex max-w-full items-center rounded-full border border-white/[0.10] bg-[#0A0A0E]/72 p-1 text-[11px] text-[#A1A1AA] shadow-[0_8px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-xl">
          <button
            type="button"
            onClick={onOpenSync}
            title={desktopStatusText}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 whitespace-nowrap text-[#D4D4D8] transition-colors hover:bg-white/[0.07] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.97] min-[390px]:px-3"
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
            <span>{mobileStatusText}</span>
          </button>

          <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-white/[0.10]" />

          <button
            type="button"
            onClick={onOpenAbout}
            className="inline-flex h-8 shrink-0 items-center rounded-full px-2.5 whitespace-nowrap transition-colors hover:bg-white/[0.07] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.97] min-[390px]:px-3"
          >
            О платформе
          </button>

          {!isInstalled && (
            <>
              <span aria-hidden="true" className="h-3.5 w-px shrink-0 bg-white/[0.10]" />
              <button
                type="button"
                onClick={() => void triggerInstall(true)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 whitespace-nowrap text-[#FAFAFA] transition-colors hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.97] min-[390px]:px-3"
              >
                <Download className="h-[13px] w-[13px] shrink-0" aria-hidden="true" />
                <span>Установить</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Desktop (sm+): preserved single-line composition with live network/sync status */}
      <div className="mx-auto hidden w-full items-center justify-between gap-3 px-6 py-4 sm:flex lg:px-8 xl:px-10">
        <div className="flex min-w-0 items-center gap-x-2 text-xs text-[#A1A1AA]">
          <span className="group inline-flex shrink-0 items-center gap-1.5 font-medium text-[#FAFAFA]">
            <FolioMiniMark className="h-4 w-4" />
            <span className="font-display tracking-[-0.015em]">{APP_NAME}</span>
          </span>
          <span aria-hidden="true" className="text-white/20">
            ·
          </span>
          <span className="truncate">Офлайн PWA</span>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2 text-xs">
          <button
            type="button"
            onClick={onOpenAbout}
            className="whitespace-nowrap text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
          >
            О платформе
          </button>
          <button
            type="button"
            onClick={onOpenSync}
            className="whitespace-nowrap text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
          >
            Синхронизация
          </button>
          <InstallPwaButton variant="link" />
          <span className="inline-flex items-center gap-1.5 text-[#71717A]">
            <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
            <span>{desktopStatusText}</span>
          </span>
        </div>
      </div>
    </footer>
  );
};
