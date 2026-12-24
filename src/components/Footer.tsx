import React from 'react';
import { Download } from 'lucide-react';
import { APP_AUTHOR, APP_NAME, APP_YEAR } from '../config/brand';
import type { SyncState } from '../types/exam';
import { usePwaInstall } from '../hooks/usePwaInstall';

interface FooterProps {
  syncId: string | null;
  syncState: SyncState;
  bgAnimationEnabled?: boolean;
  onOpenAbout: () => void;
  onOpenSync: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  bgAnimationEnabled = true,
}) => {
  const { isInstalled, triggerInstall } = usePwaInstall();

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

      {/* Ultra-minimal single line: copyright + author + optional install icon */}
      <div className="mx-auto flex w-full items-center justify-center gap-2.5 px-4 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] text-[11px] sm:px-6 sm:py-4 sm:text-xs lg:px-8 xl:px-10">
        <p className="tracking-[0.01em] text-[#71717A]">
          © {APP_YEAR} <span className="font-medium text-[#A1A1AA] sm:text-[#D4D4D8]">{APP_NAME}</span>{' '}
          · <span className="text-[#A1A1AA]">{APP_AUTHOR}</span>
        </p>

        {!isInstalled && (
          <button
            type="button"
            onClick={() => void triggerInstall(true)}
            aria-label="Установить приложение"
            title="Установить приложение"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/[0.10] bg-white/[0.04] text-[#A1A1AA] transition-colors hover:border-white/[0.20] hover:bg-white/[0.08] hover:text-[#FAFAFA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 active:scale-[0.95]"
          >
            <Download className="h-[13px] w-[13px]" aria-hidden="true" />
          </button>
        )}
      </div>
    </footer>
  );
};
