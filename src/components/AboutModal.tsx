import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X } from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { InstallPwaButton } from './InstallPwaButton';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';
import { useSwipeSheet } from '../hooks/useSwipeSheet';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onReplayWelcome: () => void;
}

const FolioMark: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg viewBox="0 0 128 128" width={size} height={size} className="shrink-0" fill="none" aria-hidden="true">
    <g stroke="#09090B" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="square">
      <polygon points="28,28 74,10 74,84 28,102" fill="#A1A1AA" />
      <line x1="35" y1="25.2" x2="35" y2="99.2" />
      <line x1="67" y1="12.7" x2="67" y2="86.7" />
      <line x1="28" y1="40.5" x2="74" y2="22.5" />
      <line x1="28" y1="89.5" x2="74" y2="71.5" />
    </g>
    <polygon points="44,44 80,30 80,98 44,112" fill="#050507" fillOpacity="0.45" />
    <g stroke="#09090B" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="square">
      <polygon points="46,44 80,30.7 98,40.2 98,100 46,120.4" fill="#FAFAFA" />
      <line x1="53.5" y1="41" x2="53.5" y2="117.4" />
      <line x1="90.5" y1="36.2" x2="90.5" y2="102.9" />
      <line x1="46" y1="57.6" x2="98" y2="37.2" />
      <line x1="46" y1="107.2" x2="98" y2="86.8" />
      <polygon points="80,30.7 80,47.2 98,40.2" fill="#D4D4D8" />
    </g>
  </svg>
);

const SHORTCUTS = [
  { keys: ['Ctrl + K', '/'], label: 'Глобальный поиск по темам и билетам' },
  { keys: ['F'], label: 'Режим фокуса при чтении' },
  { keys: ['← / →'], label: 'Переход между темами и билетами' },
];

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose, onReplayWelcome }) => {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useModalHistoryBack(isOpen, onClose, 'about');

  const isMobileViewport =
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false;
  const sheet = useSwipeSheet({
    isOpen,
    onClose,
    enabled: isOpen && isMobileViewport,
  });

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        sheet.handleAnimatedClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, sheet.handleAnimatedClose]);

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <div
      ref={sheet.backdropRef}
      role="dialog"
      aria-modal="true"
      aria-label="О платформе"
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-[#020204]/78 p-0 backdrop-blur-xl sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) sheet.handleAnimatedClose();
      }}
    >
      <div
        ref={sheet.sheetRef}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up sm:animate-surface-in w-full max-w-md overflow-hidden rounded-t-2xl border-t border-white/[0.12] bg-[#0A0A0E]/88 pb-[env(safe-area-inset-bottom,0px)] shadow-[0_28px_80px_rgba(0,0,0,0.78),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl sm:rounded-3xl sm:border sm:pb-0"
      >
        {/* Header + mobile drag handle */}
        <div {...sheet.dragHandleProps} className="group/handle border-b border-white/[0.08]">
          <div className="flex justify-center pt-2.5 pb-1 sm:hidden" aria-hidden="true">
            <span className="h-1 w-10 rounded-full bg-white/20 transition-colors group-active/handle:bg-white/40" />
          </div>
          <div className="flex items-start justify-between gap-3 px-6 pt-3 pb-4 sm:py-5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-white/[0.12] bg-white/[0.05]">
                <FolioMark size={26} />
              </div>
              <div>
                <h2 className="font-display text-base font-semibold tracking-[0.16em] text-[#FAFAFA] uppercase">
                  {APP_NAME}
                </h2>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">Учебная база знаний</p>
              </div>
            </div>

            <button
              type="button"
              onClick={sheet.handleAnimatedClose}
              aria-label="Закрыть окно"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="space-y-5 px-6 py-5">
          <p className="text-sm leading-relaxed text-[#D4D4D8]">
            Конспекты, практические и лабораторные работы, экзаменационные билеты и карточки в
            одном месте - с быстрым поиском и работой без интернета.
          </p>

          {/* Desktop shortcuts cheat sheet (hidden on mobile) */}
          <div className="hidden rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 sm:block">
            <p className="font-mono text-[10px] font-medium tracking-[0.18em] text-[#71717A] uppercase">
              Горячие клавиши
            </p>
            <ul className="mt-3 space-y-2.5">
              {SHORTCUTS.map((item) => (
                <li key={item.label} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-[#D4D4D8]">{item.label}</span>
                  <span className="flex shrink-0 items-center gap-1">
                    {item.keys.map((k, idx) => (
                      <React.Fragment key={k}>
                        {idx > 0 && <span className="text-[#52525B]">/</span>}
                        <kbd className="rounded-md border border-white/[0.12] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-[#FAFAFA]">
                          {k}
                        </kbd>
                      </React.Fragment>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs leading-relaxed text-[#A1A1AA]">
            Прогресс автоматически сохраняется на этом устройстве. Для переноса между телефоном и
            компьютером используйте синхронизацию.
          </p>

          {/* Actions */}
          <div className="flex flex-col gap-2.5 pt-1">
            <InstallPwaButton variant="button" className="w-full" />

            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayWelcome();
              }}
              className="group inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.08] bg-transparent px-4 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.18] hover:bg-white/[0.05] hover:text-[#FAFAFA]"
            >
              <Sparkles
                className="h-3.5 w-3.5 text-[#71717A] transition-transform duration-300 group-hover:scale-110 group-hover:text-[#FAFAFA]"
                aria-hidden="true"
              />
              <span>Показать приветствие заново</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
