import React, { useEffect } from 'react';
import { Cloud, Download, X } from 'lucide-react';
import { APP_NAME } from '../config/brand';
import { OpenBookIcon } from './AnimatedIcons';

interface WelcomeModalProps {
  isOpen: boolean;
  onStartWorking: () => void;
  onSessionOnly: () => void;
}

export const WelcomeModal: React.FC<WelcomeModalProps> = ({
  isOpen,
  onStartWorking,
  onSessionOnly,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onSessionOnly();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onSessionOnly]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="animate-backdrop-in fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md"
      onClick={onSessionOnly}
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
    >
      <div
        className="obs-glass-strong animate-surface-in relative w-full max-w-lg rounded-2xl border border-white/[0.12] p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onSessionOnly}
          aria-label="Закрыть приветственное окно"
          className="absolute top-4 right-4 inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.06] hover:text-[#FAFAFA]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        {/* Header: logo + greeting */}
        <div className="pr-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.10] bg-white/[0.04]">
              <svg viewBox="0 0 128 128" className="h-7 w-7" fill="none" aria-hidden="true">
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
            </span>
            <h2
              id="welcome-modal-title"
              className="font-display text-xl font-semibold tracking-[-0.02em] text-[#FAFAFA] sm:text-2xl"
            >
              Добро пожаловать в {APP_NAME}
            </h2>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-[#A1A1AA]">
            Учебная база для системного изучения дисциплин и подготовки к экзаменам.
          </p>
        </div>

        {/* 3 concise feature bullets */}
        <ul className="mt-6 space-y-3.5 border-y border-white/[0.08] py-5">
          <li className="group flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.03] text-[#FAFAFA]">
              <OpenBookIcon className="h-4 w-4 shrink-0" aria-hidden={true} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#FAFAFA]">Лекции, практики и билеты</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                Читайте конспекты с оглавлением, таблицами и быстрым поиском (Ctrl+K).
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.03] text-[#FAFAFA]">
              <Cloud className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#FAFAFA]">Синхронизация без регистрации</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                Переносите прогресс между телефоном и ПК по короткому ID или QR-коду.
              </p>
            </div>
          </li>

          <li className="flex items-start gap-3">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.03] text-[#FAFAFA]">
              <Download className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-[#FAFAFA]">Работает без интернета</p>
              <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                Установите как приложение прямо из браузера на телефон или компьютер.
              </p>
            </div>
          </li>
        </ul>

        <p className="mt-4 text-[11px] leading-relaxed text-[#71717A]">
          Нажимая «Начать работу», вы разрешаете сохранять прогресс и настройки чтения в браузере
          (cookie / localStorage).
        </p>

        {/* Actions */}
        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onSessionOnly}
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-white/[0.11] bg-white/[0.03] px-4 text-xs font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.20] hover:bg-white/[0.07] hover:text-[#FAFAFA] sm:text-sm"
          >
            Только на эту сессию
          </button>
          <button
            type="button"
            onClick={onStartWorking}
            className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#FAFAFA] px-5 text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] active:scale-[0.98] sm:text-sm"
          >
            Начать работу
          </button>
        </div>
      </div>
    </div>
  );
};
