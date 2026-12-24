import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Cloud, CloudOff, Download, Info, Maximize2, Monitor, Moon, Snowflake, Sparkles, Sun, Wifi, WifiOff, Wrench, X } from 'lucide-react';
import type { SyncState } from '../types/exam';
import type { ThemeMode, ThemePreference } from '../hooks/useTheme';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useModalHistoryBack } from '../hooks/useModalHistoryBack';
import { useSwipeSheet } from '../hooks/useSwipeSheet';

interface SettingsPopoverProps {
  isOpen: boolean;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLElement | null>;
  syncId: string | null;
  syncState: SyncState;
  hasPendingUpdate: boolean;
  onOpenSync: () => void;
  bgAnimationEnabled: boolean;
  onToggleBgAnimation: (enabled: boolean) => void;
  theme: ThemeMode;
  themePreference: ThemePreference;
  onChangeThemePreference: (next: ThemePreference) => void;
  winterAvailable: boolean;
  winterEnabled: boolean;
  onToggleWinter: (next: boolean) => void;
  showFocusMode: boolean;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onOpenAbout: () => void;
}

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
  syncId,
  syncState,
  hasPendingUpdate,
  onOpenSync,
  bgAnimationEnabled,
  onToggleBgAnimation,
  theme,
  themePreference,
  onChangeThemePreference,
  winterAvailable,
  winterEnabled,
  onToggleWinter,
  showFocusMode,
  focusMode,
  onToggleFocusMode,
  onOpenAbout,
}) => {
  const { isInstalled, isIOS, isMobile, triggerInstall } = usePwaInstall();
  const panelRef = useRef<HTMLDivElement>(null);
  const mobileSheetRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)').matches : true,
  );
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [cacheReady, setCacheReady] = useState<boolean>(false);
  const [coords, setCoords] = useState<{ top: number; right: number } | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const syncViewport = () => setIsDesktop(mq.matches);
    syncViewport();
    mq.addEventListener('change', syncViewport);
    return () => mq.removeEventListener('change', syncViewport);
  }, []);

  useModalHistoryBack(isOpen, onClose, 'settings');

  const mobileSheetSwipe = useSwipeSheet({
    isOpen: isOpen && !isDesktop,
    onClose,
    enabled: isOpen && !isDesktop,
  });

  useEffect(() => {
    if (!isOpen) return;
    setIsOnline(navigator.onLine);
    if ('serviceWorker' in navigator) {
      setCacheReady(Boolean(navigator.serviceWorker.controller));
    }

    const updatePosition = () => {
      if (!isDesktop || !anchorRef?.current) return;
      const rect = anchorRef.current.getBoundingClientRect();
      const nextTop = Math.round(rect.bottom + 10);
      const nextRight = Math.max(12, Math.round(window.innerWidth - rect.right));
      setCoords((prev) =>
        prev && prev.top === nextTop && prev.right === nextRight
          ? prev
          : { top: nextTop, right: nextRight },
      );
    };
    if (isDesktop) {
      updatePosition();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (anchorRef?.current && anchorRef.current.contains(target)) return;
      if (panelRef.current && panelRef.current.contains(target)) return;
      if (mobileSheetRef.current && mobileSheetRef.current.contains(target)) return;
      onCloseRef.current();
    };
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    if (isDesktop) {
      window.addEventListener('resize', updatePosition);
      window.addEventListener('scroll', updatePosition, true);
    }

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (isDesktop) {
        window.removeEventListener('resize', updatePosition);
        window.removeEventListener('scroll', updatePosition, true);
      }
    };
  }, [isOpen, isDesktop, anchorRef]);

  if (!isOpen) {
    return null;
  }

  const syncDotClass =
    syncState === 'error'
      ? 'bg-[#F87171]'
      : hasPendingUpdate || syncState === 'conflict'
        ? 'bg-[#EAB308]'
        : syncId && syncState !== 'unconfigured'
          ? 'bg-[#34D399]'
          : 'bg-[#71717A]';

  const shortSyncId = syncId
    ? syncId.length > 10
      ? `${syncId.slice(0, 7)}…`
      : syncId
    : '';

  const syncSubtitle =
    syncState === 'error'
      ? 'Ошибка - нажмите для повтора'
      : hasPendingUpdate || syncState === 'conflict'
        ? 'Нужно синхронизировать'
        : syncId && syncState !== 'unconfigured'
          ? `Подключена · ${shortSyncId}`
          : 'Перенос по ID или QR-коду';

  const bodyContent = (
    <div className="divide-y divide-white/[0.07]">
      {/* 1. Sync progress row (moved from navbar) */}
      <div className="p-2">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenSync();
          }}
          className="group flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04]">
              {syncState === 'error' ? (
                <CloudOff
                  className="h-4 w-4 text-[#F87171] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[1.5px] group-hover:scale-110"
                  aria-hidden="true"
                />
              ) : (
                <Cloud
                  className="h-4 w-4 text-[#D4D4D8] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-[1.5px] group-hover:scale-110"
                  aria-hidden="true"
                />
              )}
              <span
                className={`absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full ring-2 ring-[#0B0B0F] ${syncDotClass}`}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#FAFAFA]">Синхронизация</p>
              <p
                className={`mt-0.5 truncate text-[11px] ${
                  syncState === 'error'
                    ? 'text-[#F87171]'
                    : hasPendingUpdate || syncState === 'conflict'
                      ? 'text-[#EAB308]'
                      : syncId && syncState !== 'unconfigured'
                        ? 'text-[#34D399]'
                        : 'text-[#71717A]'
                }`}
              >
                {syncSubtitle}
              </p>
            </div>
          </div>
          <ChevronRight
            className="h-4 w-4 shrink-0 text-[#71717A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#FAFAFA]"
            aria-hidden="true"
          />
        </button>

        {!isInstalled && (
          <button
            type="button"
            onClick={() => {
              onClose();
              void triggerInstall(true);
            }}
            className="group mt-1 flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.10] bg-white/[0.04]">
                <Download
                  className="h-4 w-4 text-[#D4D4D8] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-[1.5px] group-hover:text-[#FAFAFA]"
                  aria-hidden="true"
                />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-[#FAFAFA]">Установить приложение</p>
                <p className="mt-0.5 truncate text-[11px] text-[#71717A]">
                  {isIOS
                    ? 'На главный экран iPhone / iPad'
                    : isMobile
                      ? 'Иконка на телефон и работа офлайн'
                      : 'Отдельное окно и работа офлайн'}
                </p>
              </div>
            </div>
            <ChevronRight
              className="h-4 w-4 shrink-0 text-[#71717A] transition-transform group-hover:translate-x-0.5 group-hover:text-[#FAFAFA]"
              aria-hidden="true"
            />
          </button>
        )}
      </div>

      {/* 2. Appearance (Theme & seasonal winter mode) */}
      <div className="space-y-3 px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
            Оформление
          </span>
        </div>
        <div
          role="radiogroup"
          aria-label="Тема оформления"
          className="grid grid-cols-3 gap-1 rounded-xl border border-white/[0.09] bg-white/[0.03] p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={themePreference === 'system'}
            onClick={() => onChangeThemePreference('system')}
            className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              themePreference === 'system'
                ? 'bg-[#FAFAFA] text-[#09090B] shadow-sm'
                : 'text-[#A1A1AA] hover:bg-white/[0.05] hover:text-[#FAFAFA]'
            }`}
          >
            <Monitor className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Авто</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={themePreference === 'dark'}
            onClick={() => onChangeThemePreference('dark')}
            className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              themePreference === 'dark'
                ? 'bg-[#FAFAFA] text-[#09090B] shadow-sm'
                : 'text-[#A1A1AA] hover:bg-white/[0.05] hover:text-[#FAFAFA]'
            }`}
          >
            <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Тёмная</span>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={themePreference === 'light'}
            onClick={() => onChangeThemePreference('light')}
            className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg px-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 ${
              themePreference === 'light'
                ? 'bg-[#FAFAFA] text-[#09090B] shadow-sm'
                : 'text-[#A1A1AA] hover:bg-white/[0.05] hover:text-[#FAFAFA]'
            }`}
          >
            <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Светлая</span>
          </button>
        </div>

        {themePreference === 'system' && (
          <p className="text-[11px] text-[#71717A]">
            {`По теме устройства (сейчас ${theme === 'dark' ? 'тёмная' : 'светлая'})`}
          </p>
        )}

        {winterAvailable && (
          <div className="group flex items-center justify-between gap-3 pt-0.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-[#E4E4E7]">
                <Snowflake
                  className="h-3.5 w-3.5 text-[#A1A1AA] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-45 group-hover:text-[#FAFAFA]"
                  aria-hidden="true"
                />
                <span>Зимний режим</span>
              </div>
              <p className="mt-0.5 text-[11px] text-[#71717A]">
                Снег и новогодние огоньки
              </p>
            </div>
            <ToggleSwitch
              checked={winterEnabled}
              onChange={onToggleWinter}
              label="Зимний режим"
            />
          </div>
        )}
      </div>

      {/* 3. Starfield background animation toggle */}
      <div className="group flex items-center justify-between gap-3 px-4 py-3.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#E4E4E7]">
            <Sparkles
              className="h-3.5 w-3.5 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-115 group-hover:rotate-[18deg] group-hover:text-[#FAFAFA]"
              aria-hidden="true"
            />
            <span>Анимация фона</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#71717A]">
            Движение звёзд, мерцание и зимние эффекты
          </p>
        </div>
        <ToggleSwitch
          checked={bgAnimationEnabled}
          onChange={onToggleBgAnimation}
          label="Анимация фона"
        />
      </div>

      {/* 3. Focus mode toggle (only inside discipline) */}
      {showFocusMode && (
        <div className="group flex items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex min-w-0 items-center gap-2 text-xs font-medium text-[#E4E4E7]">
            <Maximize2
              className="h-3.5 w-3.5 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-115 group-hover:text-[#FAFAFA]"
              aria-hidden="true"
            />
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
            onOpenAbout();
          }}
          className="group inline-flex items-center gap-1.5 text-xs font-medium text-[#D4D4D8] transition-colors hover:text-[#FAFAFA]"
        >
          <Info
            className="h-3.5 w-3.5 text-[#A1A1AA] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:-rotate-[10deg] group-hover:text-[#FAFAFA]"
            aria-hidden="true"
          />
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

      {import.meta.env.DEV && (
        <div className="p-2">
          <a
            href="/studio"
            onClick={onClose}
            className="group flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#D4D4D8] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
          >
            <span className="inline-flex items-center gap-2">
              <Wrench className="h-3.5 w-3.5 text-[#A1A1AA] group-hover:text-[#FAFAFA]" aria-hidden="true" />
              <span>Открыть Студию (/studio)</span>
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-[#71717A] group-hover:text-[#FAFAFA]" aria-hidden="true" />
          </a>
        </div>
      )}
    </div>
  );

  const mobileSheet = (
    <div
      ref={mobileSheetSwipe.backdropRef}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm md:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Настройки"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          mobileSheetSwipe.handleAnimatedClose();
        }
      }}
    >
      <div
        ref={(el) => {
          mobileSheetRef.current = el;
          mobileSheetSwipe.sheetRef.current = el;
        }}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up w-full overflow-hidden rounded-t-2xl border-t border-white/[0.14] bg-[#0B0B0F]/96 shadow-2xl backdrop-blur-2xl"
      >
        <div {...mobileSheetSwipe.dragHandleProps} className="group/handle">
          <div className="flex justify-center pt-2.5 pb-1" aria-hidden="true">
            <span className="h-1 w-9 rounded-full bg-white/20 transition-colors group-active/handle:bg-white/40" />
          </div>
          <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
            <span className="font-display text-sm font-semibold text-[#FAFAFA]">Настройки</span>
            <button
              type="button"
              onClick={mobileSheetSwipe.handleAnimatedClose}
              aria-label="Закрыть настройки"
              className="group inline-flex h-10 w-10 items-center justify-center rounded-lg text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#FAFAFA]"
            >
              <X
                className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
        {bodyContent}
        <div className="h-[env(safe-area-inset-bottom,0px)]" />
      </div>
    </div>
  );

  const desktopPanel = (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Настройки"
      style={coords ? { top: `${coords.top}px`, right: `${coords.right}px` } : undefined}
      className="animate-surface-in fixed z-50 hidden origin-top-right overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B0F]/82 shadow-[0_24px_64px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-2xl backdrop-saturate-150 md:block md:w-[304px]"
    >
      <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-2.5">
        <span className="font-mono text-[11px] font-medium tracking-wider text-[#A1A1AA] uppercase">
          Настройки
        </span>
      </div>
      {bodyContent}
    </div>
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(isDesktop ? desktopPanel : mobileSheet, document.body);
};
