import React from 'react';
import { APP_NAME } from '../config/brand';
import type { SyncState } from '../types/exam';
import { InstallPwaButton } from './InstallPwaButton';

interface FooterProps {
  syncId: string | null;
  syncState: SyncState;
  bgAnimationEnabled?: boolean;
  onOpenAbout: () => void;
  onOpenSync: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  syncId,
  syncState,
  bgAnimationEnabled = true,
  onOpenAbout,
  onOpenSync,
}) => {
  const isSynced = Boolean(syncId && syncState !== 'error' && syncState !== 'unconfigured');
  const statusText =
    syncState === 'error'
      ? 'Ошибка синхронизации'
      : isSynced
        ? 'Синхронизация активна'
        : 'Готово к работе офлайн';
  const dotClass = syncState === 'error' ? 'bg-[#F87171]' : 'bg-[#34D399]';

  return (
    <footer
      className={`mt-auto w-full border-t border-white/[0.06] bg-transparent ${
        bgAnimationEnabled ? 'animate-footer-in' : ''
      }`}
    >
      {/* Mobile (< sm): ultra-clean single centered action row */}
      <div className="flex items-center justify-center gap-x-5 px-4 py-3 text-xs text-[#A1A1AA] sm:hidden">
        <button
          type="button"
          onClick={onOpenAbout}
          className="whitespace-nowrap transition-colors hover:text-[#FAFAFA]"
        >
          О платформе
        </button>
        <button
          type="button"
          onClick={onOpenSync}
          className="whitespace-nowrap transition-colors hover:text-[#FAFAFA]"
        >
          Синхронизация
        </button>
        <InstallPwaButton variant="link" />
      </div>

      {/* Desktop (sm+): preserved single-line composition */}
      <div className="mx-auto hidden w-full items-center justify-between gap-3 px-6 py-4 sm:flex lg:px-8 xl:px-10">
        <div className="flex min-w-0 items-center gap-x-2 text-xs text-[#A1A1AA]">
          <span className="group inline-flex shrink-0 items-center gap-1.5 font-medium text-[#FAFAFA]">
            <svg
              viewBox="0 0 128 128"
              className="h-4 w-4 shrink-0 overflow-visible transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110"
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
            <span>{statusText}</span>
          </span>
        </div>
      </div>
    </footer>
  );
};
