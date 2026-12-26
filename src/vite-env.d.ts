/// <reference types="vite/client" />

declare module 'virtual:disciplines-manifest' {
  import type { DisciplineMeta, LibraryConfig } from './types/exam';
  export const DISCIPLINES_MANIFEST: DisciplineMeta[];
  export const LIBRARY_CONFIG: LibraryConfig;
}

declare module 'virtual:discipline-data/*' {
  import type { ExamData } from './types/exam';
  const data: ExamData;
  export default data;
}

declare module 'virtual:studio-app' {
  import type { ComponentType } from 'react';
  const StudioApp: ComponentType | null;
  export default StudioApp;
}
