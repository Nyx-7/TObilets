import React from 'react';
import { APP_NAME } from '../config/brand';
import type { SyncState } from '../types/exam';
import { InstallPwaButton } from './InstallPwaButton';

interface FooterProps {
  syncId: string | null;
  syncState: SyncState;
  onOpenWelcome: () => void;
  onOpenSync: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  syncId,
  syncState,
  onOpenWelcome,
  onOpenSync,
}) => {
  const isSynced = Boolean(syncId && syncState !== 'error' && syncState !== 'unconfigured');
  const statusText =
    syncState === 'error'
      ? 'Ошибка синхронизации'
      : isSynced
        ? 'Синхронизация активна'
        : 'Готово к работе офлайн';
  const dotClass =
    syncState === 'error' ? 'bg-[#F87171]' : 'bg-[#34D399]';

  return (
    <footer className="mt-auto w-full border-t border-white/[0.06] bg-transparent">
      <div className="mx-auto flex w-full flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 xl:px-10">
        {/* Top row on mobile / Left block on desktop: brand + offline tag (+ status on mobile) */}
        <div className="flex w-full items-center justify-between gap-3 text-xs text-[#A1A1AA] sm:w-auto sm:justify-start">
          <div className="flex min-w-0 items-center gap-x-2">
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

          <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] text-[#A1A1AA] sm:hidden">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
            <span className="truncate">{statusText}</span>
          </span>
        </div>

        {/* Bottom row on mobile (evenly distributed 3 columns) / Right block on desktop */}
        <div className="grid w-full grid-cols-3 items-center gap-1.5 border-t border-white/[0.06] pt-3 text-[11px] sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:justify-end sm:gap-x-5 sm:gap-y-2 sm:border-t-0 sm:pt-0 sm:text-xs">
          <button
            type="button"
            onClick={onOpenWelcome}
            className="justify-self-start whitespace-nowrap text-[#A1A1AA] transition-colors hover:text-[#FAFAFA] sm:justify-self-auto"
          >
            О платформе
          </button>
          <button
            type="button"
            onClick={onOpenSync}
            className="justify-self-center whitespace-nowrap text-[#A1A1AA] transition-colors hover:text-[#FAFAFA] sm:justify-self-auto"
          >
            Синхронизация
          </button>
          <div className="justify-self-end sm:justify-self-auto">
            <InstallPwaButton variant="link" className="px-2 py-1 text-[11px] sm:px-2.5 sm:py-1.5 sm:text-xs" />
          </div>
          <span className="hidden items-center gap-1.5 text-[#71717A] sm:inline-flex">
            <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} aria-hidden="true" />
            <span>{statusText}</span>
          </span>
        </div>
      </div>
    </footer>
  );
};
