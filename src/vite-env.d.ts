/// <reference types="vite/client" />

declare module 'virtual:disciplines-manifest' {
  import type { DisciplineMeta } from './types/exam';
  export const DISCIPLINES_MANIFEST: DisciplineMeta[];
}
