import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import rawExamData from './data/examData.json';
import type { ActiveTab, ExamData } from './types/exam';
import { useExamProgress } from './hooks/useExamProgress';
import { SpaceBackground } from './components/SpaceBackground';
import { Header } from './components/Header';
import { Navigation } from './components/Navigation';
import { QuestionsView } from './components/QuestionsView';
import { TopicsView } from './components/TopicsView';
import { PriorityView } from './components/PriorityView';
import { SearchOverlay } from './components/SearchOverlay';
import { RandomQuizModal } from './components/RandomQuizModal';
import { BackToTop } from './components/BackToTop';

const examData = rawExamData as ExamData;

export default function App() {
  const {
    learnedSet,
    masteredSet,
    fontSize,
    activeTab,
    setActiveTab,
    toggleQuestionLearned,
    markQuestionLearned,
    setFlashcardMastered,
    decreaseFontSize,
    increaseFontSize,
  } = useExamProgress();

  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(
    examData.questions[0]?.id ?? null,
  );
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [highlightQuery, setHighlightQuery] = useState<string>('');
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [quizOpen, setQuizOpen] = useState<boolean>(false);

  const searchTriggerRef = useRef<HTMLElement | null>(null);
  const quizTriggerRef = useRef<HTMLElement | null>(null);
  const readerScrollRef = useRef<HTMLElement | null>(null);

  const priorityQuestionsCount = useMemo(
    () => examData.questions.filter((q) => q.isPriority).length,
    [],
  );

  // Global keyboard shortcuts: '/' and Ctrl+K / Cmd+K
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
        setSearchOpen(true);
        return;
      }

      if (event.key === '/' && !isEditable && !searchOpen && !quizOpen) {
        event.preventDefault();
        setSearchOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchOpen, quizOpen]);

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
        learnedCount={learnedSet.size}
        totalQuestions={examData.questions.length}
        fontSize={fontSize}
        onDecreaseFont={decreaseFontSize}
        onIncreaseFont={increaseFontSize}
        onOpenSearch={(el) => {
          searchTriggerRef.current = el;
          setQuizOpen(false);
          setSearchOpen(true);
        }}
        onOpenQuiz={(el) => {
          quizTriggerRef.current = el;
          setSearchOpen(false);
          setQuizOpen(true);
        }}
      />

      <Navigation
        activeTab={activeTab}
        onSelectTab={handleTabChange}
        questionsCount={examData.questions.length}
        topicsCount={examData.topics.length}
        priorityCount={priorityQuestionsCount}
      />

      <main className="flex-1">
        {activeTab === 'questions' && (
          <QuestionsView
            data={examData}
            selectedQuestionId={selectedQuestionId}
            onSelectQuestion={setSelectedQuestionId}
            learnedSet={learnedSet}
            onToggleLearned={toggleQuestionLearned}
            onOpenTopic={handleOpenTopic}
            fontSize={fontSize}
            onDecreaseFont={decreaseFontSize}
            onIncreaseFont={increaseFontSize}
            highlightQuery={highlightQuery}
            onClearHighlight={clearHighlight}
            isModalOpen={searchOpen || quizOpen}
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
            masteredSet={masteredSet}
            onSetFlashcardMastered={setFlashcardMastered}
            onOpenTopic={(topicId) => handleOpenTopic(topicId)}
            fontSize={fontSize}
          />
        )}
      </main>

      <BackToTop scrollContainerRef={activeTab === 'questions' ? readerScrollRef : undefined} />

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
        learnedSet={learnedSet}
        fontSize={fontSize}
        onClose={() => setQuizOpen(false)}
        onMarkLearned={markQuestionLearned}
        onOpenQuestionFull={(qId) => handleOpenQuestion(qId)}
        triggerRef={quizTriggerRef}
      />
    </div>
  );
}
