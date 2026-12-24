import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { APP_AUTHOR, APP_NAME, APP_YEAR } from '../config/brand';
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

  const desktopStatusText = !isOnline
    ? 'Офлайн'
    : syncState === 'error'
      ? 'Ошибка синхронизации'
      : isSynced
        ? 'Синхронизация активна'
        : 'Онлайн · готово к офлайну';

  const mobileSyncText = !isOnline
    ? 'Офлайн'
    : syncState === 'error'
      ? 'Ошибка'
      : 'Синхронизация';

  return (
    <footer
      className={`relative mt-auto w-full bg-transparent ${
        bgAnimationEnabled ? 'animate-footer-in' : ''
      }`}
    >
      {/* Subtle architectural gradient hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.08] to-transparent"
      />

      {/* Mobile (< sm): evenly distributed two-tier minimal full-width footer */}
      <div className="flex flex-col items-center gap-2.5 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:hidden">
        <div
          className={`flex w-full max-w-[400px] items-center text-[11px] text-[#A1A1AA] min-[390px]:text-xs ${
            isInstalled ? 'justify-center gap-5' : 'justify-between gap-2'
          }`}
        >
          <button
            type="button"
            onClick={onOpenAbout}
            className="inline-flex min-h-[28px] shrink-0 items-center whitespace-nowrap transition-colors hover:text-[#FAFAFA] active:scale-[0.97]"
          >
            О платформе
          </button>

          <span aria-hidden="true" className="h-3 w-px shrink-0 bg-white/[0.12]" />

          <button
            type="button"
            onClick={onOpenSync}
            title={desktopStatusText}
            className="inline-flex min-h-[28px] shrink-0 items-center gap-1.5 whitespace-nowrap text-[#D4D4D8] transition-colors hover:text-[#FAFAFA] active:scale-[0.97]"
          >
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
            <span>{mobileSyncText}</span>
          </button>

          {!isInstalled && (
            <>
              <span aria-hidden="true" className="h-3 w-px shrink-0 bg-white/[0.12]" />
              <button
                type="button"
                onClick={() => void triggerInstall(true)}
                className="inline-flex min-h-[28px] shrink-0 items-center gap-1 whitespace-nowrap text-[#FAFAFA] transition-colors hover:text-white active:scale-[0.97]"
              >
                <Download className="h-[13px] w-[13px] shrink-0" aria-hidden="true" />
                <span>Установить</span>
              </button>
            </>
          )}
        </div>

        <p className="text-center text-[11px] tracking-[0.01em] text-[#71717A]">
          © {APP_YEAR} <span className="text-[#A1A1AA]">{APP_NAME}</span> · {APP_AUTHOR}
        </p>
      </div>

      {/* Desktop (sm+): clean single-line composition with even spacing */}
      <div className="mx-auto hidden w-full items-center justify-between gap-4 px-6 py-3.5 text-xs sm:flex lg:px-8 xl:px-10">
        <span className="min-w-0 truncate text-[#71717A]">
          © {APP_YEAR} <span className="font-medium text-[#D4D4D8]">{APP_NAME}</span> ·{' '}
          <span className="text-[#A1A1AA]">{APP_AUTHOR}</span>
        </span>

        <div className="flex shrink-0 items-center gap-x-4 text-xs lg:gap-x-6">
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
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[#71717A]">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
            <span>{desktopStatusText}</span>
          </span>
        </div>
      </div>
    </footer>
  );
};
