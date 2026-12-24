import React from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import type { PendingRemoteUpdate } from '../types/exam';

interface UpdateToastProps {
  appUpdateAvailable?: boolean;
  onConfirmAppUpdate?: () => void;
  onDismissAppUpdate?: () => void;
  pendingUpdate: PendingRemoteUpdate | null;
  toastMessage: string | null;
  onApplyUpdate: () => void;
  onDismissUpdate: () => void;
  onDismissToast: () => void;
}

export const UpdateToast: React.FC<UpdateToastProps> = ({
  appUpdateAvailable = false,
  onConfirmAppUpdate,
  onDismissAppUpdate,
  pendingUpdate,
  toastMessage,
  onApplyUpdate,
  onDismissUpdate,
  onDismissToast,
}) => {
  const showAppUpdate = Boolean(appUpdateAvailable && onConfirmAppUpdate && onDismissAppUpdate);
  if (!showAppUpdate && !pendingUpdate && !toastMessage) {
    return null;
  }

  return (
    <div className="flex w-full flex-col items-center gap-2">
      {showAppUpdate && (
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-label="Приложение обновилось"
          className="animate-surface-in pointer-events-auto w-full max-w-md"
        >
          <div className="obs-glass-strong flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.16] px-4 py-3 shadow-2xl">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.06] text-[#FAFAFA]">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="text-xs leading-snug font-medium text-[#FAFAFA] sm:text-sm">
                Приложение обновилось. Пожалуйста, перезагрузите страницу.
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onConfirmAppUpdate}
                className="inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[#FAFAFA] px-3.5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] active:scale-[0.98]"
              >
                Перезагрузить
              </button>
              <button
                type="button"
                onClick={onDismissAppUpdate}
                className="inline-flex min-h-[38px] min-w-[60px] items-center justify-center rounded-lg border border-white/[0.12] bg-white/[0.04] px-3.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA] active:scale-[0.98]"
              >
                Позже
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingUpdate && (
        <div
          role="status"
          aria-live="polite"
          className="animate-surface-in pointer-events-auto w-full max-w-xl"
        >
          <div className="obs-glass-strong flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAB308]/35 px-4 py-3 shadow-2xl">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#EAB308]/25 bg-[#EAB308]/15 text-[#FACC15]">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </span>
              <p className="text-xs leading-snug text-[#FAFAFA] sm:text-sm">
                {pendingUpdate.source === 'conflict'
                  ? 'Есть изменения и здесь, и на другом устройстве. Нужно синхронизировать.'
                  : 'На другом устройстве есть новые данные. Нужно синхронизировать.'}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onApplyUpdate}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#EAB308] px-3 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#FACC15] active:scale-[0.98]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Синхронизировать</span>
              </button>
              <button
                type="button"
                onClick={onDismissUpdate}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.09] hover:text-[#FAFAFA]"
              >
                Позже
              </button>
            </div>
          </div>
        </div>
      )}

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="animate-surface-in pointer-events-auto flex w-full max-w-sm justify-center"
        >
          <div className="obs-glass-strong flex items-center gap-2.5 rounded-full border border-emerald-400/30 px-4 py-2 text-xs font-medium text-emerald-200 shadow-lg">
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
      )}
    </div>
  );
};
