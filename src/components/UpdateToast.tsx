import React from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import type { PendingRemoteUpdate } from '../types/exam';

interface UpdateToastProps {
  pendingUpdate: PendingRemoteUpdate | null;
  toastMessage: string | null;
  onApplyUpdate: () => void;
  onDismissUpdate: () => void;
  onDismissToast: () => void;
}

export const UpdateToast: React.FC<UpdateToastProps> = ({
  pendingUpdate,
  toastMessage,
  onApplyUpdate,
  onDismissUpdate,
  onDismissToast,
}) => {
  if (pendingUpdate) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="animate-surface-in fixed inset-x-3 bottom-[74px] z-40 mx-auto max-w-xl lg:bottom-5"
      >
        <div className="obs-glass-strong flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.16] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.08] text-[#FAFAFA]">
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="text-xs leading-snug text-[#FAFAFA] sm:text-sm">
              {pendingUpdate.source === 'conflict'
                ? 'Обнаружены свежие данные с другого устройства. Объединить изменения?'
                : 'Есть обновлённые данные с другого устройства.'}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={onApplyUpdate}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#FAFAFA] px-3 text-xs font-semibold text-[#09090B] transition-colors hover:bg-white"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Обновить</span>
            </button>
            <button
              type="button"
              onClick={onDismissUpdate}
              className="inline-flex min-h-[38px] items-center rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA]"
            >
              Скрыть
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (toastMessage) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="animate-surface-in fixed inset-x-3 bottom-[74px] z-40 mx-auto flex max-w-sm justify-center lg:bottom-5"
      >
        <div className="obs-glass-strong flex items-center gap-2.5 rounded-full border border-emerald-400/30 px-4 py-2 text-xs font-medium text-emerald-200">
          <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
          <span className="truncate">{toastMessage}</span>
          <button
            type="button"
            onClick={onDismissToast}
            aria-label="Закрыть уведомление"
            className="ml-1 rounded-full p-0.5 text-[#A1A1AA] hover:text-[#FAFAFA]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
