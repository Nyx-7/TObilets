import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rawExamData from './data/examData.json';
import { FLASHCARDS } from './data/flashcards';
import type { ActiveTab, ExamData } from './types/exam';
import { countQuestionStatuses } from './utils/examHelpers';
import { useExamProgress } from './hooks/useExamProgress';
import { SpaceBackground } from './components/SpaceBackground';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { QuestionsView } from './components/QuestionsView';
import { TopicsView } from './components/TopicsView';
import { PriorityView } from './components/PriorityView';
import { SearchOverlay } from './components/SearchOverlay';
import { RandomQuizModal } from './components/RandomQuizModal';
import { SyncModal } from './components/SyncModal';
import { CookieConsentBanner } from './components/CookieConsentBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { BackToTop } from './components/BackToTop';

const examData = rawExamData as ExamData;
const QUESTION_IDS = examData.questions.map((q) => q.id);
const FLASHCARD_IDS = FLASHCARDS.map((f) => f.id);

export default function App() {
  const {
    questionStatuses,
    masteredFlashcardIds,
    masteredFlashcardSet,
    fontSize,
    activeTab,
    consent,
    syncId,
    syncState,
    syncError,
    lastSyncedAt,
    importedNotice,
    focusMode,
    setActiveTab,
    setQuestionStatus,
    cycleQuestionStatus,
    setFlashcardMastered,
    decreaseFontSize,
    increaseFontSize,
    acceptConsent,
    declineToSession,
    dismissImportedNotice,
    createCloudSync,
    connectCloudSync,
    retrySync,
    disconnectCloudSync,
    applyOfflineCode,
    toggleFocusMode,
  } = useExamProgress({
    questionIds: QUESTION_IDS,
    flashcardIds: FLASHCARD_IDS,
  });

  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(
    examData.questions[0]?.id ?? null,
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [highlightQuery, setHighlightQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [quizOpen, setQuizOpen] = useState<boolean>(false);
  const [syncOpen, setSyncOpen] = useState<boolean>(false);

  const searchTriggerRef = useRef<HTMLElement | null>(null);
  const quizTriggerRef = useRef<HTMLElement | null>(null);
  const syncTriggerRef = useRef<HTMLElement | null>(null);
  const readerScrollRef = useRef<HTMLElement | null>(null);

  const counts = useMemo(
    () => countQuestionStatuses(examData.questions, questionStatuses),
    [questionStatuses],
  );

  const anyModalOpen = searchOpen || quizOpen || syncOpen;

  // Global keyboard shortcuts: Ctrl/Cmd+K, '/', and 'F' (Focus Mode)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isEditable = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setQuizOpen(false);
        setSyncOpen(false);
        setSearchOpen(true);
        return;
      }

      if (event.key === '/' && !isEditable && !anyModalOpen) {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }

      if (
        (event.key === 'f' || event.key === 'F' || event.key === 'а' || event.key === 'А') &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditable &&
        !anyModalOpen &&
        activeTab === 'questions'
      ) {
        event.preventDefault();
        toggleFocusMode();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [anyModalOpen, activeTab, toggleFocusMode]);

  const handleTabChange = useCallback(
    (tab: ActiveTab) => {
      setActiveTab(tab);
      setHighlightQuery('');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setActiveTab],
  );

  const handleOpenQuestion = useCallback(
    (questionId: string, query?: string) => {
      setSelectedQuestionId(questionId);
      setHighlightQuery(query ?? '');
      setActiveTab('questions');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setActiveTab],
  );

  const handleOpenTopic = useCallback(
    (topicId: string, query?: string) => {
      setSelectedTopicId(topicId);
      setHighlightQuery(query ?? '');
      setActiveTab('topics');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setActiveTab],
  );

  const handleRegisterScrollRef = useCallback((ref: React.RefObject<HTMLElement | null>) => {
    readerScrollRef.current = ref.current;
  }, []);

  const clearHighlight = useCallback(() => {
    setHighlightQuery('');
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col">
      <SpaceBackground />

      <Header
        activeTab={activeTab}
        onSelectTab={handleTabChange}
        masteredCount={counts.mastered}
        learningCount={counts.learning}
        totalQuestions={counts.total}
        fontSize={fontSize}
        onDecreaseFont={decreaseFontSize}
        onIncreaseFont={increaseFontSize}
        focusMode={focusMode}
        onToggleFocusMode={toggleFocusMode}
        syncId={syncId}
        syncState={syncState}
        onOpenSearch={(el) => {
          searchTriggerRef.current = el;
          setQuizOpen(false);
          setSyncOpen(false);
          setSearchOpen(true);
        }}
        onOpenQuiz={(el) => {
          quizTriggerRef.current = el;
          setSearchOpen(false);
          setSyncOpen(false);
          setQuizOpen(true);
        }}
        onOpenSync={(el) => {
          syncTriggerRef.current = el;
          setSearchOpen(false);
          setQuizOpen(false);
          setSyncOpen(true);
        }}
      />

      <main className="flex flex-1 flex-col">
        {activeTab === 'questions' && (
          <QuestionsView
            data={examData}
            selectedQuestionId={selectedQuestionId}
            onSelectQuestion={setSelectedQuestionId}
            questionStatuses={questionStatuses}
            onSetStatus={setQuestionStatus}
            onCycleStatus={cycleQuestionStatus}
            onOpenTopic={handleOpenTopic}
            fontSize={fontSize}
            onDecreaseFont={decreaseFontSize}
            onIncreaseFont={increaseFontSize}
            focusMode={focusMode}
            onToggleFocusMode={toggleFocusMode}
            highlightQuery={highlightQuery}
            onClearHighlight={clearHighlight}
            isModalOpen={anyModalOpen}
            onRegisterScrollRef={handleRegisterScrollRef}
          />
        )}

        {activeTab === 'topics' && (
          <TopicsView
            data={examData}
            selectedTopicId={selectedTopicId}
            onSelectTopic={setSelectedTopicId}
            onOpenQuestion={handleOpenQuestion}
            fontSize={fontSize}
            onDecreaseFont={decreaseFontSize}
            onIncreaseFont={increaseFontSize}
            highlightQuery={highlightQuery}
            onClearHighlight={clearHighlight}
          />
        )}

        {activeTab === 'priority' && (
          <PriorityView
            data={examData}
            masteredSet={masteredFlashcardSet}
            onSetFlashcardMastered={setFlashcardMastered}
            onOpenTopic={(topicId) => handleOpenTopic(topicId)}
            fontSize={fontSize}
          />
        )}
      </main>

      <Navigation
        activeTab={activeTab}
        onSelectTab={handleTabChange}
        onOpenSearch={() => {
          setQuizOpen(false);
          setSyncOpen(false);
          setSearchOpen(true);
        }}
      />

      <BackToTop scrollContainerRef={activeTab === 'questions' ? readerScrollRef : undefined} />
      <OfflineIndicator />

      <CookieConsentBanner
        consent={consent}
        importedNotice={importedNotice}
        onAccept={acceptConsent}
        onSessionOnly={declineToSession}
        onDismissNotice={dismissImportedNotice}
      />

      <SearchOverlay
        isOpen={searchOpen}
        data={examData}
        onClose={() => setSearchOpen(false)}
        onSelectQuestion={handleOpenQuestion}
        onSelectTopic={handleOpenTopic}
        triggerRef={searchTriggerRef}
      />

      <RandomQuizModal
        isOpen={quizOpen}
        data={examData}
        questionStatuses={questionStatuses}
        fontSize={fontSize}
        onClose={() => setQuizOpen(false)}
        onSetStatus={setQuestionStatus}
        onOpenQuestionFull={(qId) => handleOpenQuestion(qId)}
        triggerRef={quizTriggerRef}
      />

      <SyncModal
        isOpen={syncOpen}
        onClose={() => setSyncOpen(false)}
        triggerRef={syncTriggerRef}
        consent={consent}
        onAcceptConsent={acceptConsent}
        syncId={syncId}
        syncState={syncState}
        syncError={syncError}
        lastSyncedAt={lastSyncedAt}
        onCreateCloudSync={createCloudSync}
        onConnectCloudSync={connectCloudSync}
        onRetrySync={retrySync}
        onDisconnectCloudSync={disconnectCloudSync}
        questionIds={QUESTION_IDS}
        questionStatuses={questionStatuses}
        flashcardIds={FLASHCARD_IDS}
        masteredFlashcardIds={masteredFlashcardIds}
        onApplyOfflineCode={applyOfflineCode}
      />
    </div>
  );
}
