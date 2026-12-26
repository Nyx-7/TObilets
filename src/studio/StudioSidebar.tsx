import React, { useMemo, useState } from 'react';
import {
  Archive,
  BookOpen,
  CopyPlus,
  FileText,
  FlaskConical,
  FolderPlus,
  HelpCircle,
  Plus,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type { ExamQuestion, ExamTopic, LibraryConfig } from '../types/exam';
import { getFlattenedFolderOptions } from '../utils/libraryTree';
import { transliterateTitleToId } from '../utils/mathFormulaHelper';
import { LibraryTreePanel } from './LibraryTreePanel';
import type { StudioArchivedItem, StudioDisciplineSummary } from './studioApi';
import { StudioSelect } from './StudioSelect';

export type StudioSectionTab = 'themes' | 'lectures' | 'practicum' | 'tickets' | 'settings';

interface StudioSidebarProps {
  disciplines: StudioDisciplineSummary[];
  library: LibraryConfig;
  savingLibrary?: boolean;
  onSaveLibrary: (next: LibraryConfig, successMessage?: string) => Promise<void>;
  onOpenLibraryModal: () => void;
  activeDisciplineId: string | null;
  onSelectDiscipline: (id: string) => void;
  onCreateDiscipline: (payload: {
    id: string;
    code: string;
    title: string;
    direction: string;
    description: string;
    folderId?: string | null;
  }) => Promise<void>;
  pendingCreateFolderId?: string | null;
  createFormOpenSignal?: number;
  onRequestDeleteDiscipline: () => void;
  activeTab: StudioSectionTab;
  onTabChange: (tab: StudioSectionTab) => void;
  topics: ExamTopic[];
  unsavedTopic?: ExamTopic | null;
  questions: ExamQuestion[];
  archived: StudioArchivedItem[];
  selectedTopicId: string | null;
  selectedQuestionId: string | null;
  onSelectTopic: (topicId: string) => void;
  onDuplicateTopic?: (topic: ExamTopic) => void;
  onSelectQuestion: (questionId: string) => void;
  onAddTopic: () => void;
  onAddQuestion: () => void;
  onOpenArchive: () => void;
}

const SECTION_TABS: Array<{
  id: StudioSectionTab;
  shortLabel: string;
  fullLabel: string;
  icon: React.ReactNode;
}> = [
  { id: 'themes', shortLabel: 'Темы', fullLabel: 'Темы', icon: <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'lectures', shortLabel: 'Лекц.', fullLabel: 'Лекции', icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'practicum', shortLabel: 'Практ.', fullLabel: 'Практикум', icon: <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'tickets', shortLabel: 'Билеты', fullLabel: 'Билеты', icon: <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'settings', shortLabel: 'Опции', fullLabel: 'Настройки дисциплины', icon: <Settings className="h-3.5 w-3.5" aria-hidden="true" /> },
];

function topicMatchesTab(topic: ExamTopic, tab: StudioSectionTab): boolean {
  const k = topic.kind ?? 'theme';
  if (tab === 'themes') return k === 'theme' || k === 'cheatsheet';
  if (tab === 'lectures') return k === 'lecture';
  if (tab === 'practicum') return k === 'practice' || k === 'lab';
  return false;
}

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  disciplines,
  library,
  savingLibrary = false,
  onSaveLibrary,
  onOpenLibraryModal,
  activeDisciplineId,
  onSelectDiscipline,
  onCreateDiscipline,
  pendingCreateFolderId = null,
  createFormOpenSignal = 0,
  onRequestDeleteDiscipline,
  activeTab,
  onTabChange,
  topics,
  unsavedTopic = null,
  questions,
  archived,
  selectedTopicId,
  selectedQuestionId,
  onSelectTopic,
  onDuplicateTopic,
  onSelectQuestion,
  onAddTopic,
  onAddQuestion,
  onOpenArchive,
}) => {
  const [search, setSearch] = useState('');
  const [creatingDisc, setCreatingDisc] = useState(false);
  const [showTree, setShowTree] = useState(false);
  const [newId, setNewId] = useState('');
  const [idManuallyEdited, setIdManuallyEdited] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newDirection, setNewDirection] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newFolderId, setNewFolderId] = useState<string | null>(null);
  const [createErr, setCreateErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  React.useEffect(() => {
    if (createFormOpenSignal > 0) {
      setNewFolderId(pendingCreateFolderId ?? null);
      setCreatingDisc(true);
    }
  }, [createFormOpenSignal, pendingCreateFolderId]);

  const folderOptions = useMemo(() => {
    const flattened = getFlattenedFolderOptions(library.folders);
    return [
      { value: '__root__', label: 'Корень Библиотеки', hint: 'без папки' },
      ...flattened.map((opt) => ({
        value: opt.folder.id,
        label: `${'\u00A0'.repeat(opt.depth * 2)}${opt.depth > 0 ? '└ ' : ''}${opt.folder.title}`,
        badge: opt.folder.badge,
      })),
    ];
  }, [library.folders]);

  const query = search.trim().toLowerCase().replace(/ё/g, 'е');

  const filteredTopics = useMemo(() => {
    const merged: Array<{ topic: ExamTopic; isNew: boolean }> = topics
      .filter((t) => topicMatchesTab(t, activeTab))
      .map((t) => ({ topic: t, isNew: false }));

    if (
      unsavedTopic &&
      topicMatchesTab(unsavedTopic, activeTab) &&
      !topics.some((t) => t.id === unsavedTopic.id)
    ) {
      merged.unshift({ topic: unsavedTopic, isNew: true });
    }

    if (!query) return merged;
    return merged.filter(({ topic: t }) =>
      `${t.id} ${t.title} ${t.subtitle} ${t.section ?? ''}`
        .toLowerCase()
        .replace(/ё/g, 'е')
        .includes(query),
    );
  }, [topics, unsavedTopic, activeTab, query]);

  const filteredQuestions = useMemo(() => {
    if (!query) return questions;
    return questions.filter((q) =>
      `${q.number} ${q.title} ${q.category}`.toLowerCase().replace(/ё/g, 'е').includes(query),
    );
  }, [questions, query]);

  const handleTitleChange = (val: string) => {
    setNewTitle(val);
    if (!idManuallyEdited) {
      setNewId(transliterateTitleToId(val));
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateErr(null);
    setSubmitting(true);
    try {
      const resolvedId = (newId.trim() || transliterateTitleToId(newTitle)).toLowerCase();
      await onCreateDiscipline({
        id: resolvedId,
        code: newCode.trim(),
        title: newTitle.trim(),
        direction: newDirection.trim() || 'Общие',
        description: newDesc.trim(),
        folderId: newFolderId,
      });
      setNewId('');
      setIdManuallyEdited(false);
      setNewCode('');
      setNewTitle('');
      setNewDirection('');
      setNewDesc('');
      setNewFolderId(null);
      setCreatingDisc(false);
    } catch (err) {
      setCreateErr(err instanceof Error ? err.message : 'Ошибка создания дисциплины.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <aside className="flex h-full min-h-0 flex-col rounded-2xl border border-white/[0.09] bg-[#09090D]/46 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] backdrop-blur-md">
      {/* Discipline selector */}
      <div className="space-y-2 border-b border-white/[0.08] p-3">
        <div className="flex items-center justify-between gap-2">
          <label className="font-mono text-[10px] font-medium tracking-wider text-[#71717A] uppercase">
            Дисциплина
          </label>
          <div className="flex items-center gap-1.5">
            {activeDisciplineId && (
              <button
                type="button"
                onClick={onRequestDeleteDiscipline}
                title="Удалить выбранную дисциплину"
                aria-label="Удалить выбранную дисциплину"
                className="inline-flex h-[28px] w-[28px] items-center justify-center rounded-md border border-white/[0.10] bg-white/[0.03] text-[#A1A1AA] transition-all duration-150 hover:border-[#F87171]/40 hover:bg-[#F87171]/12 hover:text-[#FCA5A5] active:scale-[0.95]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setCreatingDisc((v) => !v)}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/[0.10] bg-white/[0.04] px-2 text-[11px] font-medium text-[#E4E4E7] transition-all duration-150 hover:border-white/[0.22] hover:bg-white/[0.09] active:scale-[0.96]"
            >
              {creatingDisc ? <X className="h-3 w-3" aria-hidden="true" /> : <FolderPlus className="h-3 w-3" aria-hidden="true" />}
              <span>{creatingDisc ? 'Закрыть' : 'Новая'}</span>
            </button>
          </div>
        </div>

        <StudioSelect
          ariaLabel="Выберите дисциплину"
          value={activeDisciplineId ?? ''}
          onChange={(val) => onSelectDiscipline(val)}
          placeholder="Выберите дисциплину"
          options={disciplines.map((d) => ({
            value: d.id,
            label: d.shortTitle || d.title,
            badge: d.code,
            hint: d.format === 'folder' ? 'папка' : 'json',
          }))}
        />

        <div className="flex items-center justify-between gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => setShowTree((v) => !v)}
            className={`inline-flex min-h-[26px] flex-1 items-center justify-center rounded-md border px-2 text-[10px] font-medium transition-colors ${
              showTree
                ? 'border-white/[0.22] bg-white/[0.10] text-[#FAFAFA]'
                : 'border-white/[0.08] bg-white/[0.025] text-[#A1A1AA] hover:border-white/[0.18] hover:text-[#FAFAFA]'
            }`}
          >
            {showTree ? 'Скрыть папки' : `Папки (${library.folders.length})`}
          </button>
          <button
            type="button"
            onClick={onOpenLibraryModal}
            className="inline-flex min-h-[26px] items-center justify-center rounded-md border border-white/[0.08] bg-white/[0.025] px-2 text-[10px] font-medium text-[#A1A1AA] transition-colors hover:border-white/[0.18] hover:text-[#FAFAFA]"
          >
            Дерево
          </button>
        </div>

        <div className="accordion-panel" data-open={showTree ? 'true' : 'false'}>
          <div className="accordion-panel-inner">
            <div className="mt-1 rounded-xl border border-white/[0.08] bg-[#07070B]/48 p-2">
              <LibraryTreePanel
                mode="sidebar"
                library={library}
                disciplines={disciplines}
                activeDisciplineId={activeDisciplineId}
                saving={savingLibrary}
                onSaveLibrary={onSaveLibrary}
                onSelectDiscipline={onSelectDiscipline}
                onCreateCourseInFolder={(folderId) => {
                  setNewFolderId(folderId);
                  setCreatingDisc(true);
                }}
                onOpenFullModal={onOpenLibraryModal}
              />
            </div>
          </div>
        </div>

        <div className="accordion-panel" data-open={creatingDisc ? 'true' : 'false'}>
          <div className="accordion-panel-inner">
            <form onSubmit={handleCreateSubmit} className="accordion-panel-list mt-1 space-y-2 rounded-xl border border-white/[0.10] bg-[#07070B]/55 p-3">
              <input
                type="text"
                required
                tabIndex={creatingDisc ? 0 : -1}
                value={newTitle}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="Название (напр. Физика)"
                className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
              />
              <input
                type="text"
                required
                tabIndex={creatingDisc ? 0 : -1}
                value={newCode}
                onChange={(e) => setNewCode(e.target.value)}
                placeholder="Шифр (напр. ОП.05)"
                className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
              />
              <input
                type="text"
                required
                tabIndex={creatingDisc ? 0 : -1}
                value={newId}
                onChange={(e) => {
                  setIdManuallyEdited(true);
                  setNewId(e.target.value);
                }}
                placeholder="id (авто из названия)"
                className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 font-mono text-xs text-[#FAFAFA] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
              />
              <StudioSelect
                ariaLabel="Папка в Библиотеке"
                value={newFolderId ?? '__root__'}
                onChange={(val) => setNewFolderId(val === '__root__' ? null : val)}
                options={folderOptions}
              />
              <input
                type="text"
                tabIndex={creatingDisc ? 0 : -1}
                value={newDirection}
                onChange={(e) => setNewDirection(e.target.value)}
                placeholder="Направление (Электрика)"
                className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-xs text-[#E4E4E7] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
              />
              <input
                type="text"
                tabIndex={creatingDisc ? 0 : -1}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Короткое описание"
                className="min-h-[36px] w-full rounded-lg border border-white/[0.10] bg-white/[0.03] px-2.5 text-xs text-[#E4E4E7] outline-none transition-all focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
              />
              {createErr && <p className="text-[11px] text-[#F87171]">{createErr}</p>}
              <button
                type="submit"
                disabled={submitting}
                tabIndex={creatingDisc ? 0 : -1}
                className="min-h-[38px] w-full rounded-lg bg-[#FAFAFA] text-xs font-semibold text-[#09090B] transition-all duration-150 hover:bg-[#E4E4E7] active:scale-[0.97] disabled:opacity-45"
              >
                {submitting ? 'Создание...' : 'Создать папку дисциплины'}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Section tabs */}
      <div className="grid grid-cols-5 gap-1 border-b border-white/[0.08] p-2">
        {SECTION_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              title={tab.fullLabel}
              onClick={() => onTabChange(tab.id)}
              className={`flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 text-[10px] font-medium transition-all duration-150 active:scale-[0.95] ${
                active
                  ? 'bg-[#FAFAFA] text-[#09090B]'
                  : 'text-[#A1A1AA] hover:bg-white/[0.06] hover:text-[#FAFAFA]'
              }`}
            >
              {tab.icon}
              <span className="leading-none">{tab.shortLabel}</span>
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
              className="min-h-[38px] w-full rounded-lg border border-white/[0.10] bg-[#07070B]/55 pr-3 pl-8 text-xs text-[#FAFAFA] outline-none transition-all placeholder:text-[#52525B] focus:border-white/[0.28] focus:bg-[#09090F]/75 focus:shadow-[0_0_0_3px_rgba(255,255,255,0.04)]"
            />
          </div>

          <button
            type="button"
            onClick={activeTab === 'tickets' ? onAddQuestion : onAddTopic}
            className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.14] bg-white/[0.05] text-xs font-medium text-[#FAFAFA] transition-all duration-150 hover:border-white/[0.22] hover:bg-white/[0.10] active:scale-[0.97]"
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
                  className={`relative flex min-h-[44px] w-full flex-col items-start rounded-xl border py-2 pr-3 pl-3.5 text-left transition-all duration-150 active:scale-[0.99] ${
                    active
                      ? 'border-white/[0.18] bg-white/[0.09] text-[#FAFAFA]'
                      : 'border-transparent text-[#D4D4D8] hover:translate-x-0.5 hover:border-white/[0.08] hover:bg-white/[0.04]'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2.5 bottom-2.5 left-1 w-[2px] rounded-full bg-[#FAFAFA] shadow-[0_0_8px_rgba(255,255,255,0.65)]"
                    />
                  )}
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
          filteredTopics.map(({ topic, isNew }, idx) => {
            const active = selectedTopicId === topic.id;
            return (
              <div
                key={topic.id}
                className={`group relative flex min-h-[44px] w-full items-start rounded-xl border transition-all duration-150 ${
                  active
                    ? 'border-white/[0.18] bg-white/[0.09] text-[#FAFAFA]'
                    : 'border-transparent text-[#D4D4D8] hover:translate-x-0.5 hover:border-white/[0.08] hover:bg-white/[0.04]'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 bottom-2.5 left-1 w-[2px] rounded-full bg-[#FAFAFA] shadow-[0_0_8px_rgba(255,255,255,0.65)]"
                  />
                )}
                <button
                  type="button"
                  onClick={() => onSelectTopic(topic.id)}
                  className="flex min-w-0 flex-1 flex-col items-start py-2 pr-1.5 pl-3.5 text-left active:scale-[0.99]"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#A1A1AA]">
                      <span>
                        {isNew ? '••' : String(idx + 1).padStart(2, '0')} · {topic.kind ?? 'theme'}
                      </span>
                      {isNew && (
                        <span className="rounded bg-[#34D399]/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#34D399] uppercase">
                          Новый
                        </span>
                      )}
                    </span>
                    {topic.section && (
                      <span className="max-w-[78px] truncate text-[10px] text-[#71717A]">
                        {topic.section}
                      </span>
                    )}
                  </div>
                  <span className="mt-0.5 line-clamp-2 text-xs font-medium leading-snug">
                    {topic.title}
                  </span>
                </button>
                {onDuplicateTopic && !isNew && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDuplicateTopic(topic);
                    }}
                    title="Дублировать материал"
                    aria-label={`Дублировать ${topic.title}`}
                    className="mt-2 mr-1.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#71717A] opacity-100 transition-colors hover:bg-white/[0.10] hover:text-[#FAFAFA] sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
                  >
                    <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Archive footer */}
      <div className="border-t border-white/[0.08] p-2.5">
        <button
          type="button"
          onClick={onOpenArchive}
          className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-xs font-medium text-[#D4D4D8] transition-all duration-150 hover:border-white/[0.18] hover:bg-white/[0.07] hover:text-[#FAFAFA] active:scale-[0.97]"
        >
          <span className="inline-flex items-center gap-2">
            <Archive className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
            <span>Архив</span>
          </span>
          <span
            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
              archived.length > 0
                ? 'bg-white/[0.10] text-[#FAFAFA]'
                : 'text-[#71717A]'
            }`}
          >
            {archived.length}
          </span>
        </button>
      </div>
    </aside>
  );
};
