/// <reference types="vite/client" />

declare module 'virtual:disciplines-manifest' {
  import type { DisciplineMeta } from './types/exam';
  export const DISCIPLINES_MANIFEST: DisciplineMeta[];
}

declare module 'virtual:discipline-data/*' {
  import type { ExamData } from './types/exam';
  const data: ExamData;
  export default data;
}
