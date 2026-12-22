import React from 'react';
import { Database, ShieldCheck } from 'lucide-react';
import type { ConsentState } from '../types/exam';

interface CookieConsentBannerProps {
  consent: ConsentState;
  importedNotice: string | null;
  onAccept: () => void;
  onSessionOnly: () => void;
  onDismissNotice: () => void;
}

/**
 * Glass consent / import prompt anchored safely above mobile bottom navigation.
 */
export const CookieConsentBanner: React.FC<CookieConsentBannerProps> = ({
  consent,
  importedNotice,
  onAccept,
  onSessionOnly,
  onDismissNotice,
}) => {
  // Priority notice when user opened ?sync= or ?code= link on a new device
  if (importedNotice && consent !== 'accepted') {
    return (
      <div
        role="region"
        aria-label="Сохранение импортированного прогресса"
        className="obs-glass-strong animate-surface-in fixed right-3 bottom-[72px] left-3 z-40 mx-auto max-w-xl rounded-2xl border border-emerald-400/25 p-4 shadow-2xl lg:bottom-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#E6ECF5]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span>{importedNotice}</span>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onDismissNotice}
              className="min-h-[38px] rounded-lg px-3 text-xs font-medium text-[#94A3B8] hover:bg-white/[0.06] hover:text-[#E6ECF5]"
            >
              Позже
            </button>
            <button
              type="button"
              onClick={onAccept}
              className="min-h-[38px] rounded-lg border border-emerald-400/40 bg-emerald-500/18 px-3.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 active:scale-[0.97]"
            >
              Сохранить в браузере
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (consent !== 'unknown') {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Согласие на сохранение прогресса"
      className="obs-glass-strong animate-surface-in fixed right-3 bottom-[72px] left-3 z-40 mx-auto max-w-2xl rounded-2xl border border-white/[0.12] p-4 shadow-2xl lg:bottom-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-400/25 bg-sky-400/10 text-sky-300">
            <Database className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="text-xs leading-relaxed text-[#E6ECF5]">
            Сохранять ваш прогресс по билетам в браузере (cookie / localStorage)? Это также позволит создать облачный ID для переноса прогресса между телефоном и ПК.
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <button
            type="button"
            onClick={onSessionOnly}
            className="min-h-[40px] flex-1 rounded-xl border border-white/[0.1] bg-white/[0.03] px-3 text-xs font-medium whitespace-nowrap text-[#94A3B8] transition-colors hover:bg-white/[0.07] hover:text-[#E6ECF5] sm:flex-none"
          >
            Только в этой сессии
          </button>
          <button
            type="button"
            onClick={onAccept}
            className="min-h-[40px] flex-1 rounded-xl border border-sky-400/35 bg-sky-400/14 px-3.5 text-xs font-medium whitespace-nowrap text-sky-200 transition-colors hover:bg-sky-400/22 active:scale-[0.97] sm:flex-none"
          >
            Принять и сохранять
          </button>
        </div>
      </div>
    </div>
  );
};
