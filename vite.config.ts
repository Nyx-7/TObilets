import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';
import {createStudioPlugin} from './vite/studioPlugin';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const VIRTUAL_DISCIPLINES_ID = 'virtual:disciplines-manifest';
const RESOLVED_VIRTUAL_DISCIPLINES_ID = '\0' + VIRTUAL_DISCIPLINES_ID;
const VIRTUAL_DISCIPLINE_DATA_PREFIX = 'virtual:discipline-data/';
const RESOLVED_VIRTUAL_DISCIPLINE_DATA_PREFIX = '\0' + VIRTUAL_DISCIPLINE_DATA_PREFIX;
const VIRTUAL_STUDIO_APP_ID = 'virtual:studio-app';
const RESOLVED_VIRTUAL_STUDIO_APP_ID = '\0' + VIRTUAL_STUDIO_APP_ID;
const DISCIPLINE_ID_RE = /^[a-z0-9-]{2,40}$/;
const LIBRARY_FOLDER_ID_RE = /^[a-z0-9-]{2,48}$/;
const VALID_LIBRARY_ICONS = new Set([
  'folder',
  'graduation',
  'zap',
  'atom',
  'music',
  'book',
  'wrench',
  'shield',
  'code',
  'sparkles',
]);
const PREFERRED_TOPIC_DIRS = ['themes', 'lectures', 'practicum', 'cheatsheets'] as const;
const SUBDIR_DEFAULT_KIND: Record<string, string> = {
  themes: 'theme',
  lectures: 'lecture',
  cheatsheets: 'cheatsheet',
};
const KIND_SORT_RANK: Record<string, number> = {
  theme: 0,
  lecture: 1,
  practice: 2,
  lab: 3,
  cheatsheet: 4,
};

interface RawTopicLike {
  id?: unknown;
  order?: unknown;
  title?: unknown;
  subtitle?: unknown;
  tags?: unknown;
  kind?: unknown;
  section?: unknown;
}

interface RawDisciplineJson {
  schemaVersion?: unknown;
  discipline?: {
    id?: unknown;
    code?: unknown;
    title?: unknown;
    shortTitle?: unknown;
    direction?: unknown;
    description?: unknown;
    teacher?: unknown;
    semester?: unknown;
    order?: unknown;
    defaultTab?: unknown;
    stats?: {
      topics?: unknown;
      lectures?: unknown;
      practices?: unknown;
      labs?: unknown;
      independent?: unknown;
      questions?: unknown;
    };
  };
  meta?: {
    title?: unknown;
    subtitle?: unknown;
    teacher?: unknown;
    totalQuestions?: unknown;
    totalTopics?: unknown;
  };
  categories?: unknown;
  sections?: unknown;
  questions?: unknown;
  topics?: unknown;
  flashcards?: unknown;
}

function asCleanString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function asCount(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0
    ? Math.floor(val)
    : undefined;
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/ё/g, 'е');
}

function countTopicKinds(topics: RawTopicLike[]) {
  let themes = 0;
  let lectures = 0;
  let practices = 0;
  let labs = 0;
  let independent = 0;
  let hasExplicitKinds = false;

  for (const topic of topics) {
    if (typeof topic.kind === 'string' && topic.kind.trim().length > 0) {
      hasExplicitKinds = true;
      const k = topic.kind.trim().toLowerCase();
      if (k === 'theme') {
        themes += 1;
      } else if (k === 'lecture') {
        lectures += 1;
      } else if (k === 'practice') {
        practices += 1;
      } else if (k === 'lab') {
        labs += 1;
      } else if (k === 'cheatsheet') {
        // Cheatsheets live inside Tickets -> Extra Questions, not in lecture/theme counters
      }
      continue;
    }

    const tags = Array.isArray(topic.tags)
      ? topic.tags.filter((t): t is string => typeof t === 'string')
      : [];
    const combined = normalizeText(
      `${asCleanString(topic.title)} ${asCleanString(topic.subtitle)} ${tags.join(' ')}`,
    );
    if (/(?:^|[^а-яa-z0-9])лр(?:$|[^а-яa-z0-9])|лабораторн/.test(combined)) {
      labs += 1;
    } else if (/(?:^|[^а-яa-z0-9])пр(?:$|[^а-яa-z0-9])|практич|такелаж/.test(combined)) {
      practices += 1;
    } else if (/(?:^|[^а-яa-z0-9])ср(?:$|[^а-яa-z0-9])|самостоятельн/.test(combined)) {
      independent += 1;
    } else {
      lectures += 1;
    }
  }

  return {themes, lectures, practices, labs, independent, hasExplicitKinds};
}

function loadDisciplineFromDirectory(dirPath: string, folderName: string): RawDisciplineJson | null {
  const metaPath = path.join(dirPath, 'meta.json');
  if (!fs.existsSync(metaPath)) {
    return null;
  }

  let metaJson: RawDisciplineJson;
  try {
    metaJson = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as RawDisciplineJson;
  } catch (err) {
    console.warn(`[studium-disciplines-manifest] Failed to parse ${folderName}/meta.json:`, err);
    return null;
  }
  if (!metaJson || typeof metaJson !== 'object' || Array.isArray(metaJson)) {
    return null;
  }

  let questions: unknown[] = Array.isArray(metaJson.questions) ? [...metaJson.questions] : [];
  let flashcards: unknown[] | undefined = Array.isArray(metaJson.flashcards)
    ? [...metaJson.flashcards]
    : undefined;

  const ticketsPath = path.join(dirPath, 'tickets.json');
  if (fs.existsSync(ticketsPath)) {
    try {
      const ticketsRaw = JSON.parse(fs.readFileSync(ticketsPath, 'utf8')) as Record<string, unknown>;
      if (ticketsRaw && typeof ticketsRaw === 'object' && !Array.isArray(ticketsRaw)) {
        if (Array.isArray(ticketsRaw.questions)) {
          questions = ticketsRaw.questions;
        }
        if (Array.isArray(ticketsRaw.flashcards)) {
          flashcards = ticketsRaw.flashcards;
        }
      }
    } catch (err) {
      console.warn(`[studium-disciplines-manifest] Failed to parse ${folderName}/tickets.json:`, err);
    }
  }

  const allSubdirs = fs
    .readdirSync(dirPath, {withFileTypes: true})
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.'))
    .map((entry) => entry.name);

  const orderedSubdirs = [
    ...PREFERRED_TOPIC_DIRS.filter((name) => allSubdirs.includes(name)),
    ...allSubdirs
      .filter((name) => !(PREFERRED_TOPIC_DIRS as readonly string[]).includes(name))
      .sort(),
  ];

  const topics: RawTopicLike[] = [];
  for (const subdir of orderedSubdirs) {
    const subdirPath = path.join(dirPath, subdir);
    const jsonFiles = fs
      .readdirSync(subdirPath, {withFileTypes: true})
      .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && !entry.name.startsWith('_'))
      .map((entry) => entry.name)
      .sort();

    const defaultKind = SUBDIR_DEFAULT_KIND[subdir];
    for (const fileName of jsonFiles) {
      const filePath = path.join(subdirPath, fileName);
      let parsedTopic: unknown;
      try {
        parsedTopic = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      } catch (err) {
        console.warn(`[studium-disciplines-manifest] Failed to parse ${folderName}/${subdir}/${fileName}:`, err);
        continue;
      }
      const list = Array.isArray(parsedTopic) ? parsedTopic : [parsedTopic];
      for (const item of list) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const topicObj = {...(item as RawTopicLike)};
        if (defaultKind && (typeof topicObj.kind !== 'string' || !topicObj.kind.trim())) {
          topicObj.kind = defaultKind;
        }
        topics.push(topicObj);
      }
    }
  }

  topics.sort((a, b) => {
    const kindA = typeof a.kind === 'string' ? a.kind.trim().toLowerCase() : '';
    const kindB = typeof b.kind === 'string' ? b.kind.trim().toLowerCase() : '';
    const rankA = kindA in KIND_SORT_RANK ? KIND_SORT_RANK[kindA] : 5;
    const rankB = kindB in KIND_SORT_RANK ? KIND_SORT_RANK[kindB] : 5;
    if (rankA !== rankB) return rankA - rankB;
    const orderA = typeof a.order === 'number' && Number.isFinite(a.order) ? a.order : Number.MAX_SAFE_INTEGER;
    const orderB = typeof b.order === 'number' && Number.isFinite(b.order) ? b.order : Number.MAX_SAFE_INTEGER;
    if (orderA !== orderB) return orderA - orderB;
    const idA = typeof a.id === 'string' ? a.id : '';
    const idB = typeof b.id === 'string' ? b.id : '';
    return idA.localeCompare(idB);
  });

  const assembled: RawDisciplineJson = {
    ...(metaJson.schemaVersion !== undefined ? {schemaVersion: metaJson.schemaVersion} : {}),
    ...(metaJson.discipline !== undefined ? {discipline: metaJson.discipline} : {}),
    ...(metaJson.meta !== undefined ? {meta: metaJson.meta} : {}),
    ...(metaJson.categories !== undefined ? {categories: metaJson.categories} : {}),
    ...(metaJson.sections !== undefined ? {sections: metaJson.sections} : {}),
    questions,
    topics,
    ...(flashcards !== undefined ? {flashcards} : {}),
  };

  return assembled;
}

function extractDisciplineManifestRecord(
  parsed: RawDisciplineJson,
  fallbackId: string,
  loaderSpecifier: string,
): {order: number; code: string; title: string; id: string; json: Record<string, unknown>; loaderSpecifier: string} | null {
  const rawDisc = parsed.discipline && typeof parsed.discipline === 'object' ? parsed.discipline : {};
  const rawMeta = parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {};

  const rawId = asCleanString(rawDisc.id) || fallbackId;
  const id = DISCIPLINE_ID_RE.test(rawId) ? rawId : fallbackId;
  if (!DISCIPLINE_ID_RE.test(id)) {
    return null;
  }

  const metaTitle = asCleanString(rawMeta.title);
  const splitTitle = metaTitle.split(/\s+[-–—]\s+/);
  const code = asCleanString(rawDisc.code) || (splitTitle.length > 1 ? splitTitle[0].trim() : id.toUpperCase());
  const title =
    asCleanString(rawDisc.title) ||
    (splitTitle.length > 1 ? splitTitle.slice(1).join(' - ').trim() : metaTitle || code);
  const shortTitle = asCleanString(rawDisc.shortTitle) || title;
  const direction = asCleanString(rawDisc.direction) || 'Общие';
  const description = asCleanString(rawDisc.description) || asCleanString(rawMeta.subtitle);
  const teacher = asCleanString(rawDisc.teacher) || asCleanString(rawMeta.teacher);
  const semester = asCleanString(rawDisc.semester);
  const order = typeof rawDisc.order === 'number' && Number.isFinite(rawDisc.order) ? rawDisc.order : 100;

  const topicsArr = Array.isArray(parsed.topics) ? (parsed.topics as RawTopicLike[]) : [];
  const questionsArr = Array.isArray(parsed.questions) ? parsed.questions : [];
  const computedKinds = countTopicKinds(topicsArr);
  const rawStats = rawDisc.stats && typeof rawDisc.stats === 'object' ? rawDisc.stats : {};

  const stats = {
    topics:
      asCount(rawStats.topics) ??
      (computedKinds.hasExplicitKinds && computedKinds.themes > 0
        ? computedKinds.themes
        : asCount(rawMeta.totalTopics) ?? topicsArr.length),
    lectures: asCount(rawStats.lectures) ?? computedKinds.lectures,
    practices: asCount(rawStats.practices) ?? computedKinds.practices,
    labs: asCount(rawStats.labs) ?? computedKinds.labs,
    independent: asCount(rawStats.independent) ?? computedKinds.independent,
    questions: asCount(rawStats.questions) ?? asCount(rawMeta.totalQuestions) ?? questionsArr.length,
  };

  const defaultTab: 'topics' | 'questions' =
    rawDisc.defaultTab === 'questions' || rawDisc.defaultTab === 'topics'
      ? rawDisc.defaultTab
      : topicsArr.length > 0
        ? 'topics'
        : 'questions';

  const metaObj: Record<string, unknown> = {
    id,
    code,
    title,
    shortTitle,
    direction,
    description,
    order,
    defaultTab,
    status: 'active',
    stats,
  };
  if (teacher) metaObj.teacher = teacher;
  if (semester) metaObj.semester = semester;

  return {order, code, title, id, json: metaObj, loaderSpecifier};
}

interface LibraryFolderRaw {
  id?: unknown;
  title?: unknown;
  parentId?: unknown;
  icon?: unknown;
  badge?: unknown;
  description?: unknown;
  order?: unknown;
  defaultExpanded?: unknown;
}

interface LibraryConfigSafe {
  schemaVersion: 1;
  folders: Array<{
    id: string;
    title: string;
    parentId: string | null;
    icon?: string;
    badge?: string;
    description?: string;
    order: number;
    defaultExpanded?: boolean;
  }>;
  itemFolders: Record<string, string | null>;
}

function loadLibraryConfigSafe(libraryFilePath: string): LibraryConfigSafe {
  const empty: LibraryConfigSafe = {
    schemaVersion: 1,
    folders: [],
    itemFolders: {},
  };
  if (!fs.existsSync(libraryFilePath)) {
    return empty;
  }

  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(fs.readFileSync(libraryFilePath, 'utf8')) as Record<string, unknown>;
  } catch (err) {
    console.warn('[studium-disciplines-manifest] Failed to parse library.json:', err);
    return empty;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return empty;
  }

  const rawFolders = Array.isArray(raw.folders) ? (raw.folders as LibraryFolderRaw[]) : [];
  const folders: LibraryConfigSafe['folders'] = [];
  const seenIds = new Set<string>();

  for (const item of rawFolders) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const id = asCleanString(item.id);
    const title = asCleanString(item.title);
    if (!LIBRARY_FOLDER_ID_RE.test(id) || !title || seenIds.has(id)) continue;
    seenIds.add(id);

    const rawParent = asCleanString(item.parentId);
    const iconRaw = asCleanString(item.icon);
    const badge = asCleanString(item.badge);
    const description = asCleanString(item.description);
    const order =
      typeof item.order === 'number' && Number.isFinite(item.order)
        ? Math.floor(item.order)
        : folders.length + 1;

    const folderObj: LibraryConfigSafe['folders'][number] = {
      id,
      title,
      parentId: rawParent || null,
      order,
    };
    if (iconRaw && VALID_LIBRARY_ICONS.has(iconRaw)) {
      folderObj.icon = iconRaw;
    }
    if (badge) {
      folderObj.badge = badge;
    }
    if (description) {
      folderObj.description = description;
    }
    if (typeof item.defaultExpanded === 'boolean') {
      folderObj.defaultExpanded = item.defaultExpanded;
    }
    folders.push(folderObj);
  }

  // Drop dangling parentId references and break any accidental cycles
  const byId = new Map(folders.map((folder) => [folder.id, folder]));
  for (const folder of folders) {
    if (!folder.parentId) continue;
    if (folder.parentId === folder.id || !byId.has(folder.parentId)) {
      folder.parentId = null;
      continue;
    }
    const visited = new Set<string>([folder.id]);
    let cursor: string | null = folder.parentId;
    while (cursor) {
      if (visited.has(cursor)) {
        folder.parentId = null;
        break;
      }
      visited.add(cursor);
      cursor = byId.get(cursor)?.parentId ?? null;
    }
  }

  folders.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    return a.title.localeCompare(b.title, 'ru');
  });

  const itemFolders: Record<string, string | null> = {};
  if (raw.itemFolders && typeof raw.itemFolders === 'object' && !Array.isArray(raw.itemFolders)) {
    for (const [discId, value] of Object.entries(raw.itemFolders as Record<string, unknown>)) {
      if (!DISCIPLINE_ID_RE.test(discId)) continue;
      if (typeof value === 'string' && byId.has(value.trim())) {
        itemFolders[discId] = value.trim();
      } else {
        itemFolders[discId] = null;
      }
    }
  }

  return {
    schemaVersion: 1,
    folders,
    itemFolders,
  };
}

function buildDisciplinesManifestCode(disciplinesDir: string, libraryFilePath: string): string {
  const libraryConfig = loadLibraryConfigSafe(libraryFilePath);
  const validFolderIds = new Set(libraryConfig.folders.map((folder) => folder.id));

  if (!fs.existsSync(disciplinesDir)) {
    return `export const DISCIPLINES_MANIFEST = [];\nexport const LIBRARY_CONFIG = ${JSON.stringify(libraryConfig)};\n`;
  }

  const dirEntries = fs.readdirSync(disciplinesDir, {withFileTypes: true});
  const records: Array<{order: number; code: string; title: string; id: string; json: Record<string, unknown>; loaderSpecifier: string}> = [];
  const seenIds = new Set<string>();

  // 1. Folder-based disciplines (preferred when both folder and legacy file share an id)
  const folders = dirEntries
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_') && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();

  for (const folderName of folders) {
    if (!DISCIPLINE_ID_RE.test(folderName)) continue;
    const assembled = loadDisciplineFromDirectory(path.join(disciplinesDir, folderName), folderName);
    if (!assembled) continue;
    const rec = extractDisciplineManifestRecord(
      assembled,
      folderName,
      `${VIRTUAL_DISCIPLINE_DATA_PREFIX}${folderName}`,
    );
    if (!rec) continue;
    const assigned = libraryConfig.itemFolders[rec.id];
    rec.json.folderId = typeof assigned === 'string' && validFolderIds.has(assigned) ? assigned : null;
    seenIds.add(rec.id);
    records.push(rec);
  }

  // 2. Single-file JSON disciplines (backward compatibility)
  const files = dirEntries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort();

  for (const fileName of files) {
    const fullPath = path.join(disciplinesDir, fileName);
    let parsed: RawDisciplineJson;
    try {
      parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as RawDisciplineJson;
    } catch (err) {
      console.warn(`[studium-disciplines-manifest] Failed to parse ${fileName}:`, err);
      continue;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      continue;
    }

    const baseName = fileName.slice(0, -5);
    const rec = extractDisciplineManifestRecord(
      parsed,
      baseName,
      `/src/data/disciplines/${fileName}`,
    );
    if (!rec) continue;
    if (seenIds.has(rec.id)) {
      console.warn(
        `[studium-disciplines-manifest] Skipping duplicate file ${fileName}: folder discipline "${rec.id}" already loaded.`,
      );
      continue;
    }
    const assigned = libraryConfig.itemFolders[rec.id];
    rec.json.folderId = typeof assigned === 'string' && validFolderIds.has(assigned) ? assigned : null;
    seenIds.add(rec.id);
    records.push(rec);
  }

  records.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    const byCode = a.code.localeCompare(b.code, 'ru');
    if (byCode !== 0) return byCode;
    return a.title.localeCompare(b.title, 'ru');
  });

  const entries = records.map(
    ({json, loaderSpecifier}) =>
      `  { ...${JSON.stringify(json)}, loader: () => import(${JSON.stringify(loaderSpecifier)}) }`,
  );

  return `export const DISCIPLINES_MANIFEST = [\n${entries.join(',\n')}\n];\nexport const LIBRARY_CONFIG = ${JSON.stringify(libraryConfig)};\n`;
}

function collectDistAssets(distDir: string, currentDir = distDir): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(currentDir, {withFileTypes: true})) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectDistAssets(distDir, fullPath));
    } else {
      const rel = '/' + path.relative(distDir, fullPath).replace(/\\/g, '/');
      if (
        rel === '/sw.js' ||
        rel.endsWith('.map') ||
        rel.startsWith('/assets/aistudio/') ||
        rel.startsWith('/images/') ||
        rel.startsWith('/audio/')
      ) {
        continue;
      }
      results.push(rel);
    }
  }
  return results;
}

export default defineConfig(({command}) => {
  const disciplinesDir = path.resolve(__dirname, 'src/data/disciplines');
  const libraryFilePath = path.resolve(__dirname, 'src/data/library.json');
  const imagesDir = path.resolve(__dirname, 'public/images');
  const backupsDir = path.resolve(__dirname, '.studio-backups');
  return {
    plugins: [
      {
        name: 'studium-virtual-studio-entry',
        resolveId(id: string) {
          if (id === VIRTUAL_STUDIO_APP_ID) {
            return RESOLVED_VIRTUAL_STUDIO_APP_ID;
          }
          return null;
        },
        load(id: string) {
          if (id === RESOLVED_VIRTUAL_STUDIO_APP_ID) {
            if (command === 'serve') {
              return `export { default } from '/src/studio/StudioApp.tsx';\n`;
            }
            return `export default null;\n`;
          }
          return null;
        },
      },
      ...(command === 'serve'
        ? [
            createStudioPlugin({
              rootDir: __dirname,
              disciplinesDir,
              libraryFilePath,
              imagesDir,
              backupsDir,
              virtualManifestId: RESOLVED_VIRTUAL_DISCIPLINES_ID,
              virtualDataPrefix: RESOLVED_VIRTUAL_DISCIPLINE_DATA_PREFIX,
              loadDisciplineFromDirectory: (dirPath, folderName) =>
                loadDisciplineFromDirectory(dirPath, folderName) as Record<string, unknown> | null,
              kindSortRank: KIND_SORT_RANK,
            }),
          ]
        : []),
      {
        name: 'studium-disciplines-manifest',
        resolveId(id: string) {
          if (id === VIRTUAL_DISCIPLINES_ID) {
            return RESOLVED_VIRTUAL_DISCIPLINES_ID;
          }
          if (id.startsWith(VIRTUAL_DISCIPLINE_DATA_PREFIX)) {
            const disciplineId = id.slice(VIRTUAL_DISCIPLINE_DATA_PREFIX.length);
            if (DISCIPLINE_ID_RE.test(disciplineId)) {
              return RESOLVED_VIRTUAL_DISCIPLINE_DATA_PREFIX + disciplineId;
            }
          }
          return null;
        },
        load(id: string) {
          if (id === RESOLVED_VIRTUAL_DISCIPLINES_ID) {
            return buildDisciplinesManifestCode(disciplinesDir, libraryFilePath);
          }
          if (id.startsWith(RESOLVED_VIRTUAL_DISCIPLINE_DATA_PREFIX)) {
            const disciplineId = id.slice(RESOLVED_VIRTUAL_DISCIPLINE_DATA_PREFIX.length);
            if (!DISCIPLINE_ID_RE.test(disciplineId)) {
              return null;
            }
            const dirPath = path.join(disciplinesDir, disciplineId);
            const assembled = loadDisciplineFromDirectory(dirPath, disciplineId);
            if (!assembled) {
              throw new Error(`[studium-disciplines-manifest] Discipline folder not found or invalid: ${disciplineId}`);
            }
            return `export default ${JSON.stringify(assembled)};\n`;
          }
          return null;
        },
        configureServer(server) {
          if (!server.watcher) {
            return;
          }
          const getRelativeJsonPath = (filePath: string): string | null => {
            const rel = path.relative(disciplinesDir, filePath).replace(/\\/g, '/');
            if (rel.startsWith('..') || path.isAbsolute(rel) || !rel.endsWith('.json')) {
              return null;
            }
            const parts = rel.split('/');
            if (parts.some((part) => part.startsWith('_') || part.startsWith('.'))) {
              return null;
            }
            return rel;
          };
          const reloadManifest = (filePath: string) => {
            const isLibraryFile = path.resolve(filePath) === path.resolve(libraryFilePath);
            if (isLibraryFile) {
              const manifestMod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_DISCIPLINES_ID);
              if (manifestMod) {
                server.moduleGraph.invalidateModule(manifestMod);
              }
              server.ws.send({
                type: 'custom',
                event: 'studium:content-updated',
                data: {disciplineId: null, libraryUpdated: true},
              });
              return;
            }

            const rel = getRelativeJsonPath(filePath);
            if (!rel) return;
            let invalidated = false;
            const manifestMod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_DISCIPLINES_ID);
            if (manifestMod) {
              server.moduleGraph.invalidateModule(manifestMod);
              invalidated = true;
            }
            let updatedDisciplineId: string | null = null;
            const slashIdx = rel.indexOf('/');
            if (slashIdx > 0) {
              const folderId = rel.slice(0, slashIdx);
              if (DISCIPLINE_ID_RE.test(folderId)) {
                updatedDisciplineId = folderId;
                const dataMod = server.moduleGraph.getModuleById(
                  RESOLVED_VIRTUAL_DISCIPLINE_DATA_PREFIX + folderId,
                );
                if (dataMod) {
                  server.moduleGraph.invalidateModule(dataMod);
                  invalidated = true;
                }
              }
            }
            if (invalidated) {
              server.ws.send({
                type: 'custom',
                event: 'studium:content-updated',
                data: {disciplineId: updatedDisciplineId},
              });
            }
          };
          server.watcher.on('add', reloadManifest);
          server.watcher.on('unlink', reloadManifest);
          server.watcher.on('change', reloadManifest);
        },
      },
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs still resolve in production.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Collects all dist assets, hashes actual file contents, emits version.json,
      // and injects hash/precache list into dist/sw.js and dist/index.html.
      {
        name: 'inject-sw-precache',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const swPath = path.join(distDir, 'sw.js');
          const indexPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(distDir) || !fs.existsSync(swPath)) {
            return;
          }
          const collected = collectDistAssets(distDir)
            .filter((rel) => rel !== '/version.json')
            .sort();
          const assets = Array.from(new Set(['/', ...collected])).sort();

          // Hash actual file contents so any change (HTML, manifest, icons, JS, CSS) forces a new SW version.
          const hasher = crypto.createHash('sha256');
          for (const rel of collected) {
            const fullPath = path.join(distDir, rel.slice(1));
            hasher.update(rel);
            hasher.update('\0');
            hasher.update(fs.readFileSync(fullPath));
            hasher.update('\0');
          }
          const hash = hasher.digest('hex').slice(0, 12);

          if (fs.existsSync(indexPath)) {
            const htmlSource = fs
              .readFileSync(indexPath, 'utf8')
              .replaceAll('__APP_BUILD_HASH__', hash);
            fs.writeFileSync(indexPath, htmlSource, 'utf8');
          }

          const swSource = fs
            .readFileSync(swPath, 'utf8')
            .replaceAll('__BUILD_HASH__', hash)
            .replace('__PRECACHE_URLS__', JSON.stringify(assets));
          fs.writeFileSync(swPath, swSource, 'utf8');

          const versionPayload = JSON.stringify({
            hash,
            builtAt: new Date().toISOString(),
          });
          fs.writeFileSync(path.join(distDir, 'version.json'), versionPayload, 'utf8');
        },
      },
    ],
    build: {
      chunkSizeWarningLimit: 1000,
      sourcemap: false,
      rolldownOptions: {
        output: {
          minify: {
            compress: {
              dropConsole: true,
              dropDebugger: true,
            },
          },
          codeSplitting: {
            groups: [
              {
                name: 'react-vendor',
                test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              },
              {
                name: 'icons-vendor',
                test: /[\\/]node_modules[\\/]lucide-react[\\/]/,
              },
              {
                name: 'qrcode-vendor',
                test: /[\\/]node_modules[\\/](qrcode|dijkstrajs|pngjs)[\\/]/,
              },
              {
                name: 'katex-vendor',
                test: /[\\/]node_modules[\\/]katex[\\/]/,
              },
            ],
          },
        },
      },
    },
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
