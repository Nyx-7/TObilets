import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface StudioSelectOption {
  value: string;
  label: string;
  badge?: string;
  hint?: string;
}

interface StudioSelectProps {
  options: StudioSelectOption[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}

export const StudioSelect: React.FC<StudioSelectProps> = ({
  options,
  value,
  onChange,
  placeholder = 'Выберите...',
  ariaLabel,
  size = 'md',
  disabled = false,
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    if (!open) return;
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);

    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open, selectedIndex]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const item = listRef.current.children[activeIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const commit = (val: string) => {
    onChange(val);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, options.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + Math.max(1, options.length)) % Math.max(1, options.length));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const target = options[activeIndex];
      if (target) commit(target.value);
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const triggerSizeClass =
    size === 'sm' ? 'min-h-[34px] rounded-lg px-2.5 text-[11px]' : 'min-h-[40px] rounded-xl px-3 text-xs';

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => !disabled && setOpen((v) => !v)}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2 border border-white/[0.12] bg-[#07070B]/55 text-left font-medium text-[#FAFAFA] outline-none backdrop-blur-md transition-all duration-150 hover:border-white/[0.22] hover:bg-[#0B0B11]/70 focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)] active:scale-[0.99] disabled:opacity-45 ${triggerSizeClass}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {selected ? (
            <>
              {selected.badge && (
                <span className="shrink-0 rounded border border-white/[0.12] bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] font-medium text-[#E4E4E7]">
                  {selected.badge}
                </span>
              )}
              <span className="truncate">{selected.label}</span>
              {selected.hint && (
                <span className="ml-auto shrink-0 font-mono text-[10px] text-[#71717A]">
                  {selected.hint}
                </span>
              )}
            </>
          ) : (
            <span className="truncate text-[#71717A]">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[#A1A1AA] transition-transform duration-200 ${
            open ? 'rotate-180 text-[#FAFAFA]' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          role="listbox"
          aria-label={ariaLabel}
          className="animate-palette-in space-scroll absolute right-0 left-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-white/[0.14] bg-[#0B0B11]/92 p-1 shadow-[0_18px_48px_rgba(0,0,0,0.72),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl"
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-xs text-[#71717A]">Нет вариантов</li>
          ) : (
            options.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isActive = idx === activeIndex;
              return (
                <li
                  key={opt.value}
                  role="option"
                  aria-selected={isSelected}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commit(opt.value);
                  }}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                    isActive
                      ? 'bg-white/[0.10] text-[#FAFAFA]'
                      : isSelected
                        ? 'bg-white/[0.05] text-[#FAFAFA]'
                        : 'text-[#D4D4D8] hover:bg-white/[0.07]'
                  }`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    {opt.badge && (
                      <span className="shrink-0 rounded border border-white/[0.10] bg-white/[0.06] px-1.5 py-0.5 font-mono text-[9px] text-[#E4E4E7]">
                        {opt.badge}
                      </span>
                    )}
                    <span className="truncate font-medium">{opt.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    {opt.hint && (
                      <span className="font-mono text-[10px] text-[#71717A]">{opt.hint}</span>
                    )}
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-[#FAFAFA]" aria-hidden="true" />
                    )}
                  </span>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
};
