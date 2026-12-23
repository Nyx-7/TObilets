import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, Maximize2, Sparkles, Wifi, WifiOff, X } from 'lucide-react';
import type { FontSizeOption } from '../types/exam';

interface SettingsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLElement | null>;
  fontSize: FontSizeOption;
  onSetFontSize: (size: FontSizeOption) => void;
  bgAnimationEnabled: boolean;
  onToggleBgAnimation: (enabled: boolean) => void;
  showFocusMode: boolean;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onOpenWelcome: () => void;
}

const FONT_OPTIONS: Array<{ id: FontSizeOption; label: string }> = [
  { id: 'sm', label: 'Мелкий' },
  { id: 'md', label: 'Обычный' },
  { id: 'lg', label: 'Крупный' },
];

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ checked, onChange, label }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-[22px] w-10 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
      checked
        ? 'border-[#FAFAFA]/80 bg-[#FAFAFA]'
        : 'border-white/[0.16] bg-white/[0.08]'
    }`}
  >
    <span
      aria-hidden="true"
      className={`pointer-events-none block h-4 w-4 rounded-full shadow-sm transition-transform duration-200 ${
        checked
          ? 'translate-x-[20px] bg-[#09090B]'
          : 'translate-x-[2px] bg-[#A1A1AA]'
      }`}
    />
  </button>
);

export const SettingsPopover: React.FC<SettingsPopoverProps> = ({
  isOpen,
  onClose,
  anchorRef,
  fontSize,
  onSetFontSize,
  bgAnimationEnabled,
  onToggleBgAnimation,
  showFocusMode,
  focusMode,
  onToggleFocusMode,
  onOpenWelcome,
}) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const mobileSheetRef = useRef<HTMLDivElement>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [cacheReady, setCacheReady] = useState<boolean>(false);

  useEffect(() => {
    if (!isOpen) return;
    setIsOnline(navigator.onLine);
    if ('serviceWorker' in navigator) {
      setCacheReady(Boolean(navigator.serviceWorker.controller));
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (anchorRef?.current && anchorRef.current.contains(target)) return;
      if (panelRef.current && panelRef.current.contains(target)) return;
      if (mobileSheetRef.current && mobileSheetRef.current.contains(target)) return;
      onClose();
    };
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [isOpen, onClose, anchorRef]);

  if (!isOpen) {
    return null;
  }

  const activeFontIndex = Math.max(
    0,
    FONT_OPTIONS.findIndex((opt) => opt.id === fontSize),
  );

  const bodyContent = (
    <div className="divide-y divide-white/[0.07]">
      {/* 1. Font size 3-segment control */}
      <div className="px-4 py-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <span className="text-xs font-medium text-[#E4E4E7]">Размер текста конспектов</span>
        </div>
        <div
          role="group"
          aria-label="Размер текста конспектов"
          className="relative grid grid-cols-3 rounded-lg bg-white/[0.05] p-0.5"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-md bg-[#FAFAFA] transition-transform duration-200"
            style={{ transform: `translateX(${activeFontIndex * 100}%)` }}
          />
          {FONT_OPTIONS.map((opt) => {
            const active = fontSize === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSetFontSize(opt.id)}
                aria-pressed={active}
                className={`relative z-10 h-8 rounded-md text-xs font-medium transition-colors ${
                  active ? 'text-[#09090B]' : 'text-[#A1A1AA] hover:text-[#FAFAFA]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Starfield background animation toggle */}
      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#E4E4E7]">
            <Sparkles className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
            <span>Анимация звёздного фона</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#71717A]">
            Работает независимо от настроек Windows
          </p>
        </div>
        <ToggleSwitch
          checked={bgAnimationEnabled}
          onChange={onToggleBgAnimation}
          label="Анимация звёздного фона"
        />
      </div>

      {/* 3. Focus mode toggle (only inside discipline) */}
      {showFocusMode && (
        <div className="flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#E4E4E7]">
            <Maximize2 className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
            <span>Режим фокуса</span>
            <kbd className="rounded border border-white/[0.12] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA]">
              F
            </kbd>
          </div>
          <ToggleSwitch
            checked={focusMode}
            onChange={() => onToggleFocusMode()}
            label="Режим фокуса"
          />
        </div>
      )}

      {/* 4. Quick actions footer */}
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenWelcome();
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:text-[#FAFAFA]"
        >
          <Info className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
          <span>О платформе</span>
        </button>

        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#71717A]">
          {isOnline ? (
            <Wifi className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
          ) : (
            <WifiOff className="h-3 w-3 text-[#EAB308]" aria-hidden="true" />
          )}
          <span>
            {!isOnline ? 'Офлайн' : cacheReady ? 'Кэш готов' : 'Онлайн'}
          </span>
        </span>
      </div>
    </div>
  );

  const mobileSheet = (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Настройки чтения и фона"
    >
      <div
        ref={mobileSheetRef}
        className="animate-surface-in w-full overflow-hidden rounded-t-2xl border-t border-white/[0.14] bg-[#0B0B0F]/96 shadow-2xl backdrop-blur-2xl"
      >
        <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
          <span className="h-1 w-9 rounded-full bg-white/20" />
        </div>
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
          <span className="font-display text-sm font-semibold text-[#FAFAFA]">Настройки</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть настройки"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {bodyContent}
        <div className="h-[env(safe-area-inset-bottom,0px)]" />
      </div>
    </div>
  );

  return (
    <>
      <div
        ref={panelRef}
        role="dialog"
        aria-label="Настройки чтения и фона"
        className="animate-surface-in hidden origin-top-right overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0B0B0F]/94 shadow-[0_20px_60px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl md:absolute md:top-[calc(100%+10px)] md:right-0 md:z-50 md:block md:w-[300px]"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-4 py-2.5">
          <span className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
            Настройки
          </span>
        </div>
        {bodyContent}
      </div>

      {typeof document !== 'undefined' ? createPortal(mobileSheet, document.body) : null}
    </>
  );
};
