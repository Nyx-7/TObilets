import { useMemo } from 'react';
import type { ExamQuestion, ExamTopic } from '../types/exam';
import {
  useTicketAudioPlayer,
  type TicketAudioPlayerState,
} from './useTicketAudioPlayer';

export interface UseStudyAudioPlayerOptions {
  disciplineId: string;
  disciplineLabel: string;
  items: ExamTopic[];
  activeItem: ExamTopic | null;
  getItemNumber?: (item: ExamTopic, index: number) => number;
  onSelectItem: (itemId: string) => void;
  enabled: boolean;
}

function topicToAudioItem(topic: ExamTopic, number: number): ExamQuestion {
  return {
    id: topic.id,
    number,
    title: topic.title,
    category: topic.category,
    isPriority: topic.isPriority,
    priorityTag: null,
    relatedTopicIds: [],
    blocks: topic.blocks,
    ...(topic.audioScript ? { audioScript: topic.audioScript } : {}),
  };
}

/**
 * Universal audio player hook for Theory materials (themes, lectures, practicum).
 * Reuses useTicketAudioPlayer under the hood to keep a single audio engine,
 * Range-safe offline cache, Media Session API, and karaoke highlighter.
 */
export function useStudyAudioPlayer({
  disciplineId,
  disciplineLabel,
  items,
  activeItem,
  getItemNumber,
  onSelectItem,
  enabled,
}: UseStudyAudioPlayerOptions): TicketAudioPlayerState {
  const mappedItems = useMemo(
    () =>
      items.map((item, idx) =>
        topicToAudioItem(item, getItemNumber ? getItemNumber(item, idx) : item.order || idx + 1),
      ),
    [items, getItemNumber],
  );

  const mappedActive = useMemo(() => {
    if (!activeItem) return null;
    const found = mappedItems.find((q) => q.id === activeItem.id);
    if (found) return found;
    return topicToAudioItem(activeItem, activeItem.order || 1);
  }, [activeItem, mappedItems]);

  const emptyStatuses = useMemo(() => ({}), []);

  return useTicketAudioPlayer({
    disciplineId,
    disciplineLabel,
    questions: mappedItems,
    activeQuestion: mappedActive,
    questionStatuses: emptyStatuses,
    onSelectQuestion: onSelectItem,
    enabled,
  });
}
