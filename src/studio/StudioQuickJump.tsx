import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, FileText, FlaskConical, Folder, HelpCircle, Plus, Search, X } from 'lucide-react';
import type { ExamQuestion, ExamTopic } from '../types/exam';
import type { StudioDisciplineSummary } from './studioApi';
import type { StudioSectionTab } from './StudioSidebar';

interface QuickJumpItem {
  id: string;
  group: string;
  title: string;
  subtitle?: string;
  badge?: string;
  icon: React.ReactNode;
  action: () => void;
}

interface StudioQuickJumpProps {
  isOpen: boolean;
  onClose: () => void;
  disciplines: StudioDisciplineSummary[];
  activeDisciplineId: string | null;
  topics: ExamTopic[];
  questions: ExamQuestion[];
  onSelectTopic: (topicId: string, tab: StudioSectionTab) => void;
  onSelectQuestion: (questionId: string) => void;
  onSelectDiscipline: (disciplineId: string) => void;
  onAddTopic: () => void;
}

function topicKindToTab(kind?: ExamTopic['kind']): StudioSectionTab {
  if (kind === 'lecture') return 'lectures';
  if (kind === 'practice' || kind === 'lab') return 'practicum';
  return 'themes';
}

function topicKindLabel(kind?: ExamTopic['kind']): string {
  switch (kind) {
    case 'lecture':
      return 'Лекция';
    case 'practice':
      return 'Практика';
    case 'lab':
      return 'Лаб.';
    case 'cheatsheet':
      return 'Шпаргалка';
    default:
      return 'Тема';
  }
}

export const StudioQuickJump: React.FC<StudioQuickJumpProps> = ({
  isOpen,
  onClose,
  disciplines,
  activeDisciplineId,
  topics,
  questions,
  onSelectTopic,
  onSelectQuestion,
  onSelectDiscipline,
  onAddTopic,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    requestAnimationFrame(() => inputRef.current?.focus());
  }, [isOpen]);

  const items = useMemo<QuickJumpItem[]>(() => {
    const q = query.trim().toLowerCase().replace(/ё/g, 'е');
    const result: QuickJumpItem[] = [];

    const createAction: QuickJumpItem = {
      id: 'action:new-topic',
      group: 'Действия',
      title: 'Создать новый материал',
      subtitle: 'Добавить черновик в текущую вкладку',
      badge: 'New',
      icon: <Plus className="h-4 w-4 text-[#FAFAFA]" aria-hidden="true" />,
      action: () => {
        onAddTopic();
        onClose();
      },
    };
    if (!q || 'создать новый материал добавить черновик new'.includes(q)) {
      result.push(createAction);
    }

    for (const t of topics) {
      const hay = `${t.id} ${t.title} ${t.subtitle ?? ''} ${t.section ?? ''} ${t.category ?? ''} ${topicKindLabel(t.kind)}`
        .toLowerCase()
        .replace(/ё/g, 'е');
      if (q && !hay.includes(q)) continue;
      const tab = topicKindToTab(t.kind);
      result.push({
        id: `topic:${t.id}`,
        group: 'Материалы',
        title: t.title,
        subtitle: t.section || t.subtitle || t.id,
        badge: topicKindLabel(t.kind),
        icon:
          tab === 'lectures' ? (
            <FileText className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
          ) : tab === 'practicum' ? (
            <FlaskConical className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
          ) : (
            <BookOpen className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
          ),
        action: () => {
          onSelectTopic(t.id, tab);
          onClose();
        },
      });
    }

    for (const qu of questions) {
      const hay = `${qu.number} #${qu.number} ${qu.title} ${qu.category}`
        .toLowerCase()
        .replace(/ё/g, 'е');
      if (q && !hay.includes(q)) continue;
      result.push({
        id: `q:${qu.id}`,
        group: 'Билеты',
        title: qu.title,
        subtitle: qu.category,
        badge: `#${String(qu.number).padStart(2, '0')}`,
        icon: <HelpCircle className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />,
        action: () => {
          onSelectQuestion(qu.id);
          onClose();
        },
      });
    }

    for (const d of disciplines) {
      if (d.id === activeDisciplineId && !q) continue;
      const hay = `${d.id} ${d.code} ${d.title} ${d.shortTitle} ${d.direction}`
        .toLowerCase()
        .replace(/ё/g, 'е');
      if (q && !hay.includes(q)) continue;
      result.push({
        id: `disc:${d.id}`,
        group: 'Дисциплины',
        title: d.shortTitle || d.title,
        subtitle: d.id === activeDisciplineId ? 'Текущая дисциплина' : d.direction,
        badge: d.code,
        icon: <Folder className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />,
        action: () => {
          onSelectDiscipline(d.id);
          onClose();
        },
      });
    }

    return result.slice(0, 40);
  }, [
    query,
    topics,
    questions,
    disciplines,
    activeDisciplineId,
    onAddTopic,
    onSelectTopic,
    onSelectQuestion,
    onSelectDiscipline,
    onClose,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          items.length > 0 ? (prev - 1 + items.length) % items.length : 0,
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = items[activeIndex];
        if (chosen) chosen.action();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, items, activeIndex, onClose]);

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-idx="${activeIndex}"]`) as HTMLElement | null;
    el?.scrollIntoView({ block: 'nearest' });
  }, [isOpen, activeIndex]);

  if (!isOpen) return null;

  let lastGroup = '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Быстрый переход в Студии"
      onClick={onClose}
      className="animate-backdrop-in fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-3 pt-[10vh] backdrop-blur-md sm:px-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-palette-in flex max-h-[72dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-white/[0.14] bg-[#0B0B11]/90 shadow-[0_24px_80px_rgba(0,0,0,0.75),inset_0_1px_0_rgba(255,255,255,0.09)] backdrop-blur-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-white/[0.08] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Перейти к материалу, билету или дисциплине..."
            className="min-w-0 flex-1 bg-transparent text-sm text-[#FAFAFA] outline-none placeholder:text-[#71717A]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть быстрый переход"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#A1A1AA] transition-colors hover:bg-white/[0.08] hover:text-[#FAFAFA]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div ref={listRef} className="space-scroll min-h-0 flex-1 overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#71717A]">Ничего не найдено</p>
          ) : (
            items.map((item, idx) => {
              const showGroup = item.group !== lastGroup;
              lastGroup = item.group;
              const isActive = idx === activeIndex;
              return (
                <React.Fragment key={item.id}>
                  {showGroup && (
                    <div className="px-2.5 pt-2.5 pb-1 font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
                      {item.group}
                    </div>
                  )}
                  <button
                    type="button"
                    data-idx={idx}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={item.action}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                      isActive
                        ? 'bg-white/[0.11] text-[#FAFAFA]'
                        : 'text-[#D4D4D8] hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] bg-white/[0.04]">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-medium text-[#FAFAFA]">
                        {item.title}
                      </span>
                      {item.subtitle && (
                        <span className="block truncate text-[11px] text-[#71717A]">
                          {item.subtitle}
                        </span>
                      )}
                    </span>
                    {item.badge && (
                      <span className="shrink-0 rounded border border-white/[0.10] bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-[#D4D4D8]">
                        {item.badge}
                      </span>
                    )}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.08] px-4 py-2 font-mono text-[10px] text-[#71717A]">
          <div className="flex items-center gap-3">
            <span>↑↓ выбор</span>
            <span>Enter открыть</span>
            <span>Esc закрыть</span>
          </div>
          <span>{items.length}</span>
        </div>
      </div>
    </div>
  );
};
