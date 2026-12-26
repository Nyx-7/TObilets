import React from 'react';
import {
  Atom,
  BookOpen,
  Code2,
  Folder,
  GraduationCap,
  Music2,
  ShieldCheck,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import type { LibraryFolderIcon as LibraryFolderIconName } from '../types/exam';

export interface LibraryIconOption {
  id: LibraryFolderIconName;
  label: string;
}

export const LIBRARY_FOLDER_ICONS: LibraryIconOption[] = [
  { id: 'folder', label: 'Папка' },
  { id: 'graduation', label: 'Учёба' },
  { id: 'zap', label: 'Электро' },
  { id: 'atom', label: 'Наука' },
  { id: 'music', label: 'Музыка' },
  { id: 'book', label: 'Книги' },
  { id: 'wrench', label: 'Практика' },
  { id: 'shield', label: 'Охрана' },
  { id: 'code', label: 'Код' },
  { id: 'sparkles', label: 'Избранное' },
];

export const LibraryFolderIcon: React.FC<{
  icon?: LibraryFolderIconName | string | null;
  className?: string;
}> = ({ icon, className = 'h-4 w-4' }) => {
  switch (icon) {
    case 'graduation':
      return <GraduationCap className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'atom':
      return <Atom className={className} />;
    case 'music':
      return <Music2 className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    case 'wrench':
      return <Wrench className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'folder':
    default:
      return <Folder className={className} />;
  }
};
