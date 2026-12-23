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
        {/* Left: mini logo + concise tagline */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#A1A1AA]">
          <span className="group inline-flex items-center gap-1.5 font-medium text-[#FAFAFA]">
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
          <span>Офлайн PWA</span>
        </div>

        {/* Right: concise action links + status */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <button
            type="button"
            onClick={onOpenWelcome}
            className="text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
          >
            О платформе
          </button>
          <button
            type="button"
            onClick={onOpenSync}
            className="text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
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
