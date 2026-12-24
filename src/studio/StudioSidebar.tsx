import React, { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  FileText,
  FlaskConical,
  FolderPlus,
  HelpCircle,
  Plus,
  RotateCcw,
  Search,
  Settings,
  X,
} from 'lucide-react';
import type { ExamQuestion, ExamTopic } from '../types/exam';
import type { StudioArchivedItem, StudioDisciplineSummary } from './studioApi';

export type StudioSectionTab = 'themes' | 'lectures' | 'practicum' | 'tickets' | 'settings';

interface StudioSidebarProps {
  disciplines: StudioDisciplineSummary[];
  activeDisciplineId: string | null;
  onSelectDiscipline: (id: string) => void;
  onCreateDiscipline: (payload: {
    id: string;
    code: string;
    title: string;
    direction: string;
    description: string;
  }) => Promise<void>;
  activeTab: StudioSectionTab;
  onTabChange: (tab: StudioSectionTab) => void;
  topics: ExamTopic[];
  questions: ExamQuestion[];
  archived: StudioArchivedItem[];
  selectedTopicId: string | null;
  selectedQuestionId: string | null;
  onSelectTopic: (topicId: string) => void;
  onSelectQuestion: (questionId: string) => void;
  onAddTopic: () => void;
  onAddQuestion: () => void;
  onRestoreArchived: (topicId: string) => void;
}

const SECTION_TABS: Array<{ id: StudioSectionTab; label: string; icon: React.ReactNode }> = [
  { id: 'themes', label: 'Темы', icon: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'lectures', label: 'Лекции', icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'practicum', label: 'Практикум', icon: <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'tickets', label: 'Билеты', icon: <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'settings', label: 'Настройки', icon: <Settings className="h-3.5 w-3.5" aria-hidden="true" /> },
];

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  disciplines,
  activeDisciplineId,
  onSelectDiscipline,
  onCreateDiscipline,
  activeTab,
  onTabChange,
  topics,
  questions,
  archived,
  selectedTopicId,
  selectedQuestionId,
  onSelectTopic,
  onSelectQuestion,
  onAddTopic,
  onAddQuestion,
  onRestoreArchived,
}) => {
  const [search, setSearch] = useState('');
  const [showArchive, setShowArchive] = useState(false);
  const [creatingDisc, setCreatingDisc] = useState(false);
  const [newId, setNewId] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDirection, setNewDirection] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [createErr, setCreateErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const query = search.trim().toLowerCase().replace(/ё/g, 'е');

  const filteredTopics = useMemo(() => {
    const byTab = topics.filter((t) => {
      const k = t.kind ?? 'theme';
      if (activeTab === 'themes') return k === 'theme' || k === 'cheatsheet';
      if (activeTab === 'lectures') return k === 'lecture';
      if (activeTab === 'practicum') return k === 'practice' || k === 'lab';
      return false;
    });
    if (!query) return byTab;
    return byTab.filter((t) =>
      `${t.id} ${t.title} ${t.subtitle} ${t.section ?? ''}`
        .toLowerCase()
        .replace(/ё/g, 'е')
        .includes(query),
    );
  }, [topics, activeTab, query]);

  const filteredQuestions = useMemo(() => {
    if (!query) return questions;
    return questions.filter((q) =>
      `${q.number} ${q.title} ${q.category}`.toLowerCase().replace(/ё/g, 'е').includes(query),
    );
  }, [questions, query]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateErr(null);
    setSubmitting(true);
    try {
      await onCreateDiscipline({
        id: newId.trim().toLowerCase(),
        code: newCode.trim(),
        title: newTitle.trim(),
        direction: newDirection.trim() || 'Общие',
        description: newDesc.trim(),
      });
      setNewId('');
      setNewCode('');
      setNewTitle('');
      setNewDirection('');
      setNewDesc('');
      setCreatingDisc(false);
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Ошибка создания дисциплины.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <aside className="flex h-full min-h-0 flex-col rounded-2xl border border-white/[0.09] bg-[#0A0A0E]/82 backdrop-blur-xl">
      {/* Discipline selector */}
      <div className="space-y-2 border-b border-white/[0.08] p-3">
        <div className="flex items-center justify-between gap-2">
          <label className="font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
            Дисциплина
          </label>
          <button
            type="button"
            onClick={() => setCreatingDisc((v) => !v)}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.04] px-2 text-[11px] font-medium text-[#E4E4E7] transition-colors hover:border-white/[0.22] hover:bg-white/[0.09]"
          >
            {creatingDisc ? <X className="h-3 w-3" aria-hidden="true" /> : <FolderPlus className="h-3 w-3" aria-hidden="true" />}
            <span>{creatingDisc ? 'Закрыть' : 'Новая'}</span>
          </button>
        </div>

        <select
          value={activeDisciplineId ?? ''}
          onChange={(e) => onSelectDiscipline(e.target.value)}
          aria-label="Выберите дисциплину"
          className="min-h-[40px] w-full rounded-xl border border-white/[0.12] bg-[#07070A] px-3 text-xs font-medium text-[#FAFAFA] outline-none focus:border-white/[0.30]"
        >
          {disciplines.map((d) => (
            <option key={d.id} value={d.id} className="bg-[#0B0B0F] text-[#FAFAFA]">
              {d.code} - {d.shortTitle} ({d.format === 'folder' ? 'папка' : 'json'})
            </option>
          ))}
        </select>

        {creatingDisc && (
          <form onSubmit={handleCreateSubmit} className="space-y-2 rounded-xl border border-white/[0.10] bg-[#07070A] p-3">
            <input
              type="text"
              required
              value={newId}
              onChange={(e) => setNewId(e.target.value)}
              placeholder="id (напр. op-05-energetika)"
              className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-[#0B0B0F] px-2.5 font-mono text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
            />
            <input
              type="text"
              required
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="Шифр (напр. ОП.05)"
              className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-[#0B0B0F] px-2.5 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
            />
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Название дисциплины"
              className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-[#0B0B0F] px-2.5 text-xs text-[#FAFAFA] outline-none focus:border-white/[0.28]"
            />
            <input
              type="text"
              value={newDirection}
              onChange={(e) => setNewDirection(e.target.value)}
              placeholder="Направление (Электрика)"
              className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-[#0B0B0F] px-2.5 text-xs text-[#E4E4E7] outline-none focus:border-white/[0.28]"
            />
            <input
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Короткое описание"
              className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-[#0B0B0F] px-2.5 text-xs text-[#E4E4E7] outline-none focus:border-white/[0.28]"
            />
            {createErr && <p className="text-[11px] text-[#F87171]">{createErr}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[38px] w-full rounded-lg bg-[#FAFAFA] text-xs font-semibold text-[#09090B] transition-colors hover:bg-[#E4E4E7] disabled:opacity-45"
            >
              {submitting ? 'Создание...' : 'Создать папку дисциплины'}
            </button>
          </form>
        )}
      </div>

      {/* Section tabs */}
      <div className="grid grid-cols-5 gap-1 border-b border-white/[0.08] p-2">
        {SECTION_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              title={tab.label}
              onClick={() => onTabChange(tab.id)}
              className={`flex min-h-[40px] flex-col items-center justify-center gap-0.5 rounded-lg text-[10px] font-medium transition-colors ${
                active
                  ? 'bg-[#FAFAFA] text-[#09090B]'
                  : 'text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
              }`}
            >
              {tab.icon}
              <span className="truncate">{tab.label.slice(0, 5)}</span>
            </button>
          );
        })}
      </div>

      {/* Search & Add */}
      {activeTab !== 'settings' && (
        <div className="space-y-2 border-b border-white/[0.08] p-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#71717A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск по списку..."
              className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070A] pr-3 pl-8 text-xs text-[#FAFAFA] outline-none placeholder:text-[#52525B] focus:border-white/[0.28]"
            />
          </div>

          <button
            type="button"
            onClick={activeTab === 'tickets' ? onAddQuestion : onAddTopic}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] text-xs font-medium text-[#FAFAFA] transition-colors hover:bg-white/[0.10]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{activeTab === 'tickets' ? 'Добавить билет' : 'Добавить материал'}</span>
          </button>
        </div>
      )}

      {/* Items list */}
      <div className="space-scroll min-h-0 flex-1 space-y-1 overflow-y-auto p-2.5">
        {activeTab === 'settings' ? (
          <p className="px-2 py-4 text-xs leading-relaxed text-[#A1A1AA]">
            В центральной области доступны метаданные дисциплины: название, шифр, направление,
            категории и разделы (sections).
          </p>
        ) : activeTab === 'tickets' ? (
          filteredQuestions.length === 0 ? (
            <p className="px-2 py-6 text-center text-xs text-[#71717A]">Билеты не найдены</p>
          ) : (
            filteredQuestions.map((q) => {
              const active = selectedQuestionId === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onSelectQuestion(q.id)}
                  className={`flex min-h-[44px] w-full flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                    active
                      ? 'border-white/[0.24] bg-white/[0.10] text-[#FAFAFA]'
                      : 'border-transparent text-[#D4D4D8] hover:border-white/[0.08] hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-mono text-[10px] text-[#A1A1AA]">
                      #{String(q.number).padStart(2, '0')}
                    </span>
                    {q.isPriority && (
                      <span className="font-mono text-[9px] tracking-wider text-[#FAFAFA] uppercase">
                        Доп.
                      </span>
                    )}
                  </div>
                  <span className="mt-0.5 line-clamp-2 text-xs font-medium leading-snug">
                    {q.title}
                  </span>
                </button>
              );
            })
          )
        ) : filteredTopics.length === 0 ? (
          <p className="px-2 py-6 text-center text-xs text-[#71717A]">Материалы не найдены</p>
        ) : (
          filteredTopics.map((topic, idx) => {
            const active = selectedTopicId === topic.id;
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => onSelectTopic(topic.id)}
                className={`flex min-h-[44px] w-full flex-col items-start rounded-xl border px-3 py-2 text-left transition-colors ${
                  active
                    ? 'border-white/[0.24] bg-white/[0.10] text-[#FAFAFA]'
                    : 'border-transparent text-[#D4D4D8] hover:border-white/[0.08] hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[#A1A1AA]">
                    {String(idx + 1).padStart(2, '0')} · {topic.kind ?? 'theme'}
                  </span>
                  {topic.section && (
                    <span className="max-w-[110px] truncate text-[10px] text-[#71717A]">
                      {topic.section}
                    </span>
                  )}
                </div>
                <span className="mt-0.5 line-clamp-2 text-xs font-medium leading-snug">
                  {topic.title}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Archive footer */}
      <div className="border-t border-white/[0.08] p-2.5">
        <button
          type="button"
          onClick={() => setShowArchive((v) => !v)}
          className="flex min-h-[38px] w-full items-center justify-between rounded-lg px-2.5 text-xs text-[#A1A1AA] transition-colors hover:bg-white/[0.05] hover:text-[#FAFAFA]"
        >
          <span className="inline-flex items-center gap-2">
            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Архив</span>
          </span>
          <span className="font-mono text-[11px] tabular-nums">{archived.length}</span>
        </button>

        {showArchive && archived.length > 0 && (
          <div className="space-scroll mt-2 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-white/[0.08] bg-[#07070A] p-2">
            {archived.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs text-[#D4D4D8]"
              >
                <span className="truncate">{item.title}</span>
                <button
                  type="button"
                  onClick={() => onRestoreArchived(item.id)}
                  title="Восстановить из архива"
                  className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded border border-white/[0.12] bg-white/[0.05] px-2 text-[10px] text-[#FAFAFA] hover:bg-white/[0.12]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  <span>Вернуть</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
