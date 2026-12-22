import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ActiveTab, FontSizeOption } from '../types/exam';

const KEYS = {
  learnedQuestions: 'mdk0101_learned_questions',
  masteredFlashcards: 'mdk0101_mastered_flashcards',
  fontSize: 'mdk0101_font_size',
  activeTab: 'mdk0101_active_tab',
} as const;

const VALID_FONT_SIZES: FontSizeOption[] = ['sm', 'md', 'lg'];
const VALID_TABS: ActiveTab[] = ['questions', 'topics', 'priority'];

function readStringArray(key: string): string[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

function readEnum<T extends string>(key: string, validValues: readonly T[], fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw && (validValues as readonly string[]).includes(raw)) {
      return raw as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function writeString(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function useExamProgress() {
  const [learnedQuestionIds, setLearnedQuestionIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readStringArray(KEYS.learnedQuestions) : [],
  );
  const [masteredFlashcardIds, setMasteredFlashcardIds] = useState<string[]>(() =>
    typeof window !== 'undefined' ? readStringArray(KEYS.masteredFlashcards) : [],
  );
  const [fontSize, setFontSize] = useState<FontSizeOption>(() =>
    typeof window !== 'undefined' ? readEnum(KEYS.fontSize, VALID_FONT_SIZES, 'md') : 'md',
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>(() =>
    typeof window !== 'undefined' ? readEnum(KEYS.activeTab, VALID_TABS, 'questions') : 'questions',
  );

  useEffect(() => {
    writeJson(KEYS.learnedQuestions, learnedQuestionIds);
  }, [learnedQuestionIds]);

  useEffect(() => {
    writeJson(KEYS.masteredFlashcards, masteredFlashcardIds);
  }, [masteredFlashcardIds]);

  useEffect(() => {
    writeString(KEYS.fontSize, fontSize);
  }, [fontSize]);

  useEffect(() => {
    writeString(KEYS.activeTab, activeTab);
  }, [activeTab]);

  const learnedSet = useMemo(() => new Set(learnedQuestionIds), [learnedQuestionIds]);
  const masteredSet = useMemo(() => new Set(masteredFlashcardIds), [masteredFlashcardIds]);

  const toggleQuestionLearned = useCallback((id: string) => {
    setLearnedQuestionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }, []);

  const markQuestionLearned = useCallback((id: string) => {
    setLearnedQuestionIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const setFlashcardMastered = useCallback((id: string, mastered: boolean) => {
    setMasteredFlashcardIds((prev) => {
      const exists = prev.includes(id);
      if (mastered && !exists) {
        return [...prev, id];
      }
      if (!mastered && exists) {
        return prev.filter((item) => item !== id);
      }
      return prev;
    });
  }, []);

  const decreaseFontSize = useCallback(() => {
    setFontSize((current) => {
      const idx = VALID_FONT_SIZES.indexOf(current);
      return VALID_FONT_SIZES[Math.max(0, idx - 1)];
    });
  }, []);

  const increaseFontSize = useCallback(() => {
    setFontSize((current) => {
      const idx = VALID_FONT_SIZES.indexOf(current);
      return VALID_FONT_SIZES[Math.min(VALID_FONT_SIZES.length - 1, idx + 1)];
    });
  }, []);

  return {
    learnedQuestionIds,
    learnedSet,
    masteredFlashcardIds,
    masteredSet,
    fontSize,
    activeTab,
    setActiveTab,
    toggleQuestionLearned,
    markQuestionLearned,
    setFlashcardMastered,
    decreaseFontSize,
    increaseFontSize,
  };
}
