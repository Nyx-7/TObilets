import type { ExamData, ExamQuestion, ExamTopic, Flashcard, LibraryConfig } from '../types/exam';

export interface StudioLanInterface {
  name: string;
  address: string;
  isVirtual: boolean;
  url: string;
  qrUrl: string;
}

export interface StudioSession {
  authorized: boolean;
  isLocalhost: boolean;
  gitAvailable: boolean;
  lanUrls: string[];
  lanInterfaces?: StudioLanInterface[];
  qrUrl: string | null;
}

export interface StudioDisciplineSummary {
  id: string;
  format: 'folder' | 'single';
  code: string;
  title: string;
  shortTitle: string;
  direction: string;
  description: string;
  teacher: string;
  semester: string;
  defaultTab: 'topics' | 'questions';
  categories: string[];
  sections: string[];
  stats: {
    topics: number;
    lectures: number;
    practices: number;
    labs: number;
    questions: number;
    flashcards: number;
    archived: number;
  };
}

export interface StudioArchivedItem {
  id: string;
  title: string;
  kind: string;
  section?: string;
  fileName: string;
}

export interface StudioDisciplineFull {
  format: 'folder' | 'single';
  data: ExamData;
  archived: StudioArchivedItem[];
}

export interface StudioGitChangedFile {
  status: string;
  path: string;
  area: 'disciplines' | 'images' | 'audio';
}

export interface StudioAudioStatus {
  disciplineId: string;
  pythonAvailable: boolean;
  pythonBin: string | null;
  edgeTtsInstalled: boolean;
  voicedCount: number;
  totalQuestions: number;
  voicedIds: string[];
  voice: string | null;
  updatedAt: string | null;
}

export interface StudioAudioGenerateResult {
  ok: boolean;
  output: string;
  status: StudioAudioStatus;
  error?: string;
  installHint?: string;
}

export interface StudioGitStatus {
  gitAvailable: boolean;
  branch: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  changedFiles: StudioGitChangedFile[];
  hasOtherCodeChanges: boolean;
}

export interface StudioGitCommitResponse {
  ok: boolean;
  conflict?: boolean;
  commitSummary: string;
  pulled: boolean;
  pushed: boolean;
  status: StudioGitStatus;
  error?: string;
}

export interface StudioGitActionResponse {
  ok: boolean;
  conflict?: boolean;
  output?: string;
  error?: string;
  status: StudioGitStatus;
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  if (method !== 'GET' && method !== 'HEAD') {
    headers.set('X-Studio-Request', '1');
  }
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Ошибка сервера (${res.status})`;
    const err = new Error(msg) as Error & { status?: number; payload?: unknown };
    err.status = res.status;
    err.payload = data;
    throw err;
  }

  return data as T;
}

export const studioApi = {
  getSession(): Promise<StudioSession> {
    return requestJson<StudioSession>('/__studio_api/session');
  },

  authenticate(token: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>('/__studio_api/auth', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  getLibrary(): Promise<LibraryConfig> {
    return requestJson<LibraryConfig>('/__studio_api/library');
  },

  saveLibrary(config: LibraryConfig): Promise<{ ok: boolean; library: LibraryConfig }> {
    return requestJson<{ ok: boolean; library: LibraryConfig }>('/__studio_api/library', {
      method: 'PUT',
      body: JSON.stringify(config),
    });
  },

  async listDisciplines(): Promise<StudioDisciplineSummary[]> {
    const res = await requestJson<{ disciplines: StudioDisciplineSummary[] }>('/__studio_api/disciplines');
    return res.disciplines;
  },

  createDiscipline(payload: {
    id: string;
    code: string;
    title: string;
    shortTitle?: string;
    direction?: string;
    description?: string;
    teacher?: string;
    defaultTab?: 'topics' | 'questions';
    categories?: string[];
    sections?: string[];
    folderId?: string | null;
  }): Promise<{ ok: boolean; id: string }> {
    return requestJson<{ ok: boolean; id: string }>('/__studio_api/disciplines', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getDiscipline(id: string): Promise<StudioDisciplineFull> {
    return requestJson<StudioDisciplineFull>(`/__studio_api/disciplines/${encodeURIComponent(id)}`);
  },

  deleteDiscipline(
    id: string,
    removeImages = true,
  ): Promise<{ ok: boolean; backupDir: string | null }> {
    return requestJson<{ ok: boolean; backupDir: string | null }>(
      `/__studio_api/disciplines/${encodeURIComponent(id)}?removeImages=${removeImages ? '1' : '0'}`,
      { method: 'DELETE' },
    );
  },

  updateMeta(
    id: string,
    payload: {
      code?: string;
      title?: string;
      shortTitle?: string;
      direction?: string;
      description?: string;
      teacher?: string;
      semester?: string;
      defaultTab?: 'topics' | 'questions';
      categories?: string[];
      sections?: string[];
    },
  ): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(`/__studio_api/disciplines/${encodeURIComponent(id)}/meta`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  saveTopic(disciplineId: string, topic: ExamTopic): Promise<{ ok: boolean; topic: ExamTopic }> {
    return requestJson<{ ok: boolean; topic: ExamTopic }>(
      `/__studio_api/disciplines/${encodeURIComponent(disciplineId)}/topics/${encodeURIComponent(topic.id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(topic),
      },
    );
  },

  archiveTopic(disciplineId: string, topicId: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      `/__studio_api/disciplines/${encodeURIComponent(disciplineId)}/topics/${encodeURIComponent(topicId)}/archive`,
      { method: 'POST', body: JSON.stringify({}) },
    );
  },

  restoreTopic(disciplineId: string, topicId: string): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      `/__studio_api/disciplines/${encodeURIComponent(disciplineId)}/topics/${encodeURIComponent(topicId)}/restore`,
      { method: 'POST', body: JSON.stringify({}) },
    );
  },

  deleteTopic(
    disciplineId: string,
    topicId: string,
    source: 'active' | 'archived' | 'any' = 'any',
  ): Promise<{ ok: boolean; deletedActive: boolean; deletedArchived: boolean }> {
    return requestJson<{ ok: boolean; deletedActive: boolean; deletedArchived: boolean }>(
      `/__studio_api/disciplines/${encodeURIComponent(disciplineId)}/topics/${encodeURIComponent(topicId)}?source=${source}`,
      { method: 'DELETE' },
    );
  },

  clearArchive(disciplineId: string): Promise<{ ok: boolean; deletedCount: number }> {
    return requestJson<{ ok: boolean; deletedCount: number }>(
      `/__studio_api/disciplines/${encodeURIComponent(disciplineId)}/archive`,
      { method: 'DELETE' },
    );
  },

  saveTickets(
    disciplineId: string,
    questions: ExamQuestion[],
    flashcards?: Flashcard[],
  ): Promise<{ ok: boolean }> {
    return requestJson<{ ok: boolean }>(
      `/__studio_api/disciplines/${encodeURIComponent(disciplineId)}/tickets`,
      {
        method: 'PUT',
        body: JSON.stringify({ questions, ...(flashcards ? { flashcards } : {}) }),
      },
    );
  },

  uploadImage(
    disciplineId: string,
    payload: { filename: string; mimeType: string; base64: string },
  ): Promise<{ ok: boolean; src: string; sizeBytes: number }> {
    return requestJson<{ ok: boolean; src: string; sizeBytes: number }>(
      `/__studio_api/images/${encodeURIComponent(disciplineId)}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  getGitStatus(): Promise<StudioGitStatus> {
    return requestJson<StudioGitStatus>('/__studio_api/git/status');
  },

  async gitFetch(): Promise<StudioGitActionResponse> {
    try {
      return await requestJson<StudioGitActionResponse>('/__studio_api/git/fetch', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } catch (err) {
      const payload = (err as { payload?: StudioGitActionResponse }).payload;
      if (payload && payload.status) return payload;
      throw err;
    }
  },

  async gitPull(): Promise<StudioGitActionResponse> {
    try {
      return await requestJson<StudioGitActionResponse>('/__studio_api/git/pull', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } catch (err) {
      const payload = (err as { payload?: StudioGitActionResponse }).payload;
      if (payload && payload.status) return payload;
      throw err;
    }
  },

  gitRestore(filePath: string): Promise<{ ok: boolean; status: StudioGitStatus }> {
    return requestJson<{ ok: boolean; status: StudioGitStatus }>('/__studio_api/git/restore', {
      method: 'POST',
      body: JSON.stringify({ filePath }),
    });
  },

  async gitCommit(message: string, push: boolean): Promise<StudioGitCommitResponse> {
    try {
      return await requestJson<StudioGitCommitResponse>('/__studio_api/git/commit', {
        method: 'POST',
        body: JSON.stringify({ message, push }),
      });
    } catch (err) {
      const payload = (err as { payload?: StudioGitCommitResponse }).payload;
      if (payload && payload.status) return payload;
      throw err;
    }
  },

  getAudioStatus(disciplineId: string): Promise<StudioAudioStatus> {
    return requestJson<StudioAudioStatus>(
      `/__studio_api/audio/status/${encodeURIComponent(disciplineId)}`,
    );
  },

  async generateAudio(
    disciplineId: string,
    questionId?: string,
  ): Promise<StudioAudioGenerateResult> {
    try {
      return await requestJson<StudioAudioGenerateResult>(
        `/__studio_api/audio/generate/${encodeURIComponent(disciplineId)}`,
        {
          method: 'POST',
          body: JSON.stringify(questionId ? { questionId } : {}),
        },
      );
    } catch (err) {
      const payload = (err as { payload?: StudioAudioGenerateResult }).payload;
      if (payload && payload.status) return payload;
      throw err;
    }
  },
};
