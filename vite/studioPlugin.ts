import {execFile, execFileSync} from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import type {IncomingMessage, ServerResponse} from 'http';
import os from 'os';
import path from 'path';
import type {Plugin, ViteDevServer} from 'vite';

export const STUDIO_DISCIPLINE_ID_RE = /^[a-z0-9-]{2,40}$/;
export const STUDIO_ITEM_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
export const STUDIO_IMAGE_NAME_RE = /^[a-z0-9][a-z0-9._-]{0,80}\.(webp|png|jpg|jpeg|svg)$/;
export const STUDIO_LIBRARY_FOLDER_ID_RE = /^[a-z0-9-]{2,48}$/;
const STUDIO_LIBRARY_ICONS = new Set([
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
const SESSION_COOKIE_NAME = 'studium_studio_session';
const JSON_BODY_LIMIT = 2 * 1024 * 1024; // 2 MB
const IMAGE_DECODED_LIMIT = 5 * 1024 * 1024; // 5 MB
const IMAGE_REQUEST_LIMIT = 8 * 1024 * 1024; // base64 envelope for 5 MB binary
const MAX_BACKUPS = 40;
const ALLOWED_TOP_SUBDIRS = ['themes', 'lectures', 'practicum', 'cheatsheets'] as const;

type TopicKind = 'theme' | 'lecture' | 'practice' | 'lab' | 'cheatsheet';

interface StudioPluginOptions {
  rootDir: string;
  disciplinesDir: string;
  libraryFilePath: string;
  imagesDir: string;
  backupsDir: string;
  virtualManifestId: string;
  virtualDataPrefix: string;
  loadDisciplineFromDirectory: (dirPath: string, folderName: string) => Record<string, unknown> | null;
  kindSortRank: Record<string, number>;
}

interface StudioLibraryFolder {
  id: string;
  title: string;
  parentId: string | null;
  icon?: string;
  badge?: string;
  description?: string;
  order: number;
  defaultExpanded?: boolean;
}

interface StudioLibraryConfig {
  schemaVersion: 1;
  folders: StudioLibraryFolder[];
  itemFolders: Record<string, string | null>;
}

interface DisciplineListItem {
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

interface GitChangedFile {
  status: string;
  path: string;
  area: 'disciplines' | 'images' | 'audio';
}

interface GitStatusInfo {
  gitAvailable: boolean;
  branch: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  changedFiles: GitChangedFile[];
  hasOtherCodeChanges: boolean;
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function asCleanString(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function isSafeResolvedPath(allowedRoot: string, targetPath: string): boolean {
  const root = path.resolve(allowedRoot);
  const resolved = path.resolve(targetPath);
  return resolved.startsWith(root + path.sep);
}

function resolveSafeChild(allowedRoot: string, ...segments: string[]): string {
  const resolved = path.resolve(allowedRoot, ...segments);
  if (!isSafeResolvedPath(allowedRoot, resolved)) {
    throw new HttpError(403, 'Недопустимый путь файла.');
  }
  return resolved;
}

function writeFileAtomic(filePath: string, content: string | Buffer): void {
  fs.mkdirSync(path.dirname(filePath), {recursive: true});
  const tmpPath = `${filePath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, content);
  fs.renameSync(tmpPath, filePath);
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function safeTokenEqual(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  const hashA = crypto.createHash('sha256').update(provided).digest();
  const hashB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function extractHostWithoutPort(hostHeader: string | undefined): string {
  if (!hostHeader) return '';
  const trimmed = hostHeader.trim().toLowerCase();
  if (trimmed.startsWith('[')) {
    const endBracket = trimmed.indexOf(']');
    return endBracket > 0 ? trimmed.slice(1, endBracket) : trimmed;
  }
  const colonIdx = trimmed.lastIndexOf(':');
  return colonIdx > 0 ? trimmed.slice(0, colonIdx) : trimmed;
}

function isLocalhostRequest(req: IncomingMessage): boolean {
  const addr = req.socket?.remoteAddress ?? '';
  const isLoopbackAddr = addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1';
  if (!isLoopbackAddr) return false;
  const hostName = extractHostWithoutPort(req.headers.host);
  return hostName === 'localhost' || hostName === '127.0.0.1' || hostName === '::1';
}

interface LanInterfaceInfo {
  name: string;
  address: string;
  isVirtual: boolean;
}

const VIRTUAL_IFACE_RE =
  /vgate|vethernet|virtual|vmware|vbox|docker|wsl|hyper-v|tun|tap|wg|utun|hamachi|radmin|zerotier|loopback|tailscale/i;
const PHYSICAL_PREFERRED_RE = /^(ethernet|wi-?fi|wlan|en0|eth0|enp)/i;

function getLanInterfaces(): LanInterfaceInfo[] {
  const nets = os.networkInterfaces();
  const collected: LanInterfaceInfo[] = [];
  const seenAddr = new Set<string>();

  for (const [name, entries] of Object.entries(nets)) {
    if (!entries) continue;
    const isVirtual = VIRTUAL_IFACE_RE.test(name);
    for (const net of entries) {
      if (net.internal || net.family !== 'IPv4') continue;
      if (net.address.startsWith('169.254.')) continue;
      if (seenAddr.has(net.address)) continue;
      seenAddr.add(net.address);
      collected.push({ name, address: net.address, isVirtual });
    }
  }

  const rank = (info: LanInterfaceInfo): number => {
    if (info.isVirtual) return 4;
    if (info.address.startsWith('192.168.')) {
      return PHYSICAL_PREFERRED_RE.test(info.name) ? 0 : 1;
    }
    if (info.address.startsWith('10.') || /^172\.(1[6-9]|2\d|3[0-1])\./.test(info.address)) {
      return 2;
    }
    return 3;
  };

  return collected.sort((a, b) => {
    const rDiff = rank(a) - rank(b);
    if (rDiff !== 0) return rDiff;
    return a.name.localeCompare(b.name);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(body);
}

function readJsonBody<T = Record<string, unknown>>(
  req: IncomingMessage,
  maxBytes: number,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBytes) {
        req.destroy();
        fail(new HttpError(413, `Превышен лимит размера запроса (${Math.round(maxBytes / (1024 * 1024))} МБ).`));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (settled) return;
      settled = true;
      if (totalBytes === 0) {
        resolve({} as T);
        return;
      }
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        const parsed = JSON.parse(text) as T;
        resolve(parsed);
      } catch {
        reject(new HttpError(400, 'Некорректный формат JSON.'));
      }
    });

    req.on('error', (err) => {
      fail(err);
    });
  });
}

function pruneBackups(backupsDir: string): void {
  if (!fs.existsSync(backupsDir)) return;
  try {
    const files = fs
      .readdirSync(backupsDir, {withFileTypes: true})
      .filter((e) => e.isFile() && e.name.endsWith('.json'))
      .map((e) => e.name)
      .sort();
    if (files.length <= MAX_BACKUPS) return;
    const toRemove = files.slice(0, files.length - MAX_BACKUPS);
    for (const name of toRemove) {
      try {
        fs.unlinkSync(path.join(backupsDir, name));
      } catch {
        // ignore cleanup error
      }
    }
  } catch {
    // ignore cleanup error
  }
}

function createBackup(backupsDir: string, rootDir: string, filePath: string, tag?: string): string | null {
  if (!fs.existsSync(filePath)) return null;
  fs.mkdirSync(backupsDir, {recursive: true});
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
  const safeName = rel.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '');
  const suffix = tag ? `_${tag.replace(/[^a-zA-Z0-9_-]+/g, '')}` : '';
  const backupName = `${stamp}${suffix}_${safeName}`.replace(/\.json$/i, '') + '.json';
  const backupPath = resolveSafeChild(backupsDir, backupName);
  fs.copyFileSync(filePath, backupPath);
  pruneBackups(backupsDir);
  return backupName;
}

function writeSingleFileBackupTopic(
  backupsDir: string,
  disciplineId: string,
  topic: Record<string, unknown>,
): string {
  fs.mkdirSync(backupsDir, {recursive: true});
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const topicId = asCleanString(topic.id).replace(/[^a-zA-Z0-9_-]+/g, '');
  const backupName = `${stamp}_archived_${disciplineId}_${topicId}.json`;
  const backupPath = resolveSafeChild(backupsDir, backupName);
  writeFileAtomic(backupPath, JSON.stringify(topic, null, 2) + '\n');
  pruneBackups(backupsDir);
  return backupName;
}

function subdirForKind(kind: string): (typeof ALLOWED_TOP_SUBDIRS)[number] {
  switch (kind) {
    case 'theme':
      return 'themes';
    case 'lecture':
      return 'lectures';
    case 'practice':
    case 'lab':
      return 'practicum';
    case 'cheatsheet':
      return 'cheatsheets';
    default:
      return 'themes';
  }
}

function countTopicsSummary(topics: Array<Record<string, unknown>>) {
  let themes = 0;
  let lectures = 0;
  let practices = 0;
  let labs = 0;
  for (const t of topics) {
    const k = asCleanString(t.kind).toLowerCase();
    if (k === 'theme') themes += 1;
    else if (k === 'lecture') lectures += 1;
    else if (k === 'practice') practices += 1;
    else if (k === 'lab') labs += 1;
  }
  return {themes, lectures, practices, labs};
}

function isValidImageSignature(ext: string, buf: Buffer): boolean {
  if (ext === 'png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (ext === 'jpg' || ext === 'jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === 'webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (ext === 'svg') {
    const text = buf.toString('utf8').trim();
    if (!/^(?:<\?xml[\s\S]*?\?>\s*)?<svg[\s>]/i.test(text)) return false;
    if (/<!doctype|<!entity/i.test(text)) return false;
    if (/<script\b|<foreignobject\b|<iframe\b|<object\b|<embed\b/i.test(text)) return false;
    if (/\bon[a-z]+\s*=/i.test(text)) return false;
    if (/javascript\s*:|vbscript\s*:|data\s*:\s*text\/html/i.test(text)) return false;
    return true;
  }
  return false;
}

function isAllowedBlock(val: unknown): boolean {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const type = (val as Record<string, unknown>).type;
  return (
    type === 'h1' ||
    type === 'h2' ||
    type === 'p' ||
    type === 'ul' ||
    type === 'table' ||
    type === 'formula' ||
    type === 'image'
  );
}

function normalizeTopicPayload(topicId: string, raw: Record<string, unknown>): Record<string, unknown> {
  const title = asCleanString(raw.title);
  if (!title) {
    throw new HttpError(400, 'Укажите заголовок материала.');
  }
  const allowedKinds: TopicKind[] = ['theme', 'lecture', 'practice', 'lab', 'cheatsheet'];
  const rawKind = asCleanString(raw.kind) as TopicKind;
  const kind: TopicKind = allowedKinds.includes(rawKind) ? rawKind : 'theme';

  const blocksRaw = Array.isArray(raw.blocks) ? raw.blocks : [];
  const blocks = blocksRaw.filter(isAllowedBlock);
  const order =
    typeof raw.order === 'number' && Number.isFinite(raw.order) && raw.order >= 0
      ? Math.floor(raw.order)
      : 1;
  const section = asCleanString(raw.section);

  const normalized: Record<string, unknown> = {
    id: topicId,
    order,
    title,
    subtitle: asCleanString(raw.subtitle),
    category: asCleanString(raw.category) || 'Общее',
    tags: asStringArray(raw.tags),
    isPriority: Boolean(raw.isPriority),
    kind,
    blocks,
  };
  if (section) {
    normalized.section = section;
  }
  return normalized;
}

export function createStudioPlugin(options: StudioPluginOptions): Plugin {
  const {
    rootDir,
    disciplinesDir,
    imagesDir,
    backupsDir,
    virtualManifestId,
    virtualDataPrefix,
    loadDisciplineFromDirectory,
  } = options;

  const studioToken = crypto.randomBytes(32).toString('base64url');
  let activePort = 3000;

  function hasGitRepo(): boolean {
    return fs.existsSync(path.join(rootDir, '.git'));
  }

  function runGit(args: string[], timeoutMs = 15000): string {
    return execFileSync('git', args, {
      cwd: rootDir,
      encoding: 'utf8',
      timeout: timeoutMs,
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 4 * 1024 * 1024,
    });
  }

  function getGitErrorMessage(err: unknown): string {
    if (err && typeof err === 'object') {
      const e = err as {stderr?: Buffer | string; stdout?: Buffer | string; message?: string};
      const stderr = e.stderr ? String(e.stderr).trim() : '';
      const stdout = e.stdout ? String(e.stdout).trim() : '';
      if (stderr) return stderr;
      if (stdout) return stdout;
      if (e.message) return e.message;
    }
    return 'Неизвестная ошибка Git.';
  }

  function safeAbortRebase(): void {
    try {
      runGit(['rebase', '--abort'], 8000);
    } catch {
      // No rebase in progress or already aborted
    }
  }

  function parsePorcelainLines(output: string): Array<{status: string; filePath: string}> {
    const out: Array<{status: string; filePath: string}> = [];
    for (const line of output.split(/\r?\n/)) {
      if (line.length < 4) continue;
      const status = line.slice(0, 2).trim() || '?';
      let filePath = line.slice(3).trim();
      const arrowIdx = filePath.indexOf(' -> ');
      if (arrowIdx >= 0) {
        filePath = filePath.slice(arrowIdx + 4).trim();
      }
      if (filePath.startsWith('"') && filePath.endsWith('"')) {
        filePath = filePath.slice(1, -1);
      }
      out.push({status, filePath: filePath.replace(/\\/g, '/')});
    }
    return out;
  }

  function getGitStatus(): GitStatusInfo {
    if (!hasGitRepo()) {
      return {
        gitAvailable: false,
        branch: null,
        upstream: null,
        ahead: 0,
        behind: 0,
        changedFiles: [],
        hasOtherCodeChanges: false,
      };
    }

    let branch: string | null = null;
    let upstream: string | null = null;
    let ahead = 0;
    let behind = 0;

    try {
      branch = runGit(['rev-parse', '--abbrev-ref', 'HEAD']).trim() || null;
    } catch {
      branch = null;
    }

    try {
      upstream =
        runGit(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']).trim() || null;
    } catch {
      upstream = null;
    }

    if (upstream) {
      try {
        const countsRaw = runGit(['rev-list', '--left-right', '--count', 'HEAD...@{u}']).trim();
        const [aStr, bStr] = countsRaw.split(/\s+/);
        ahead = Number.parseInt(aStr ?? '0', 10) || 0;
        behind = Number.parseInt(bStr ?? '0', 10) || 0;
      } catch {
        ahead = 0;
        behind = 0;
      }
    }

    const changedFiles: GitChangedFile[] = [];
    let hasOtherCodeChanges = false;
    try {
      const rawStatus = runGit(['status', '--porcelain', '-uall']);
      for (const entry of parsePorcelainLines(rawStatus)) {
        if (entry.filePath.startsWith('src/data/disciplines/') || entry.filePath === 'src/data/library.json') {
          changedFiles.push({
            status: entry.status,
            path: entry.filePath,
            area: 'disciplines',
          });
        } else if (entry.filePath.startsWith('public/images/')) {
          changedFiles.push({
            status: entry.status,
            path: entry.filePath,
            area: 'images',
          });
        } else if (entry.filePath.startsWith('public/audio/')) {
          changedFiles.push({
            status: entry.status,
            path: entry.filePath,
            area: 'audio',
          });
        } else {
          hasOtherCodeChanges = true;
        }
      }
    } catch {
      // keep empty list on status failure
    }

    return {
      gitAvailable: true,
      branch,
      upstream,
      ahead,
      behind,
      changedFiles,
      hasOtherCodeChanges,
    };
  }

  function invalidateDisciplineModules(
    server: ViteDevServer,
    disciplineId?: string,
    invalidateAllData = false,
  ): void {
    let invalidated = false;
    const manifestMod = server.moduleGraph.getModuleById(virtualManifestId);
    if (manifestMod) {
      server.moduleGraph.invalidateModule(manifestMod);
      invalidated = true;
    }

    if (invalidateAllData) {
      for (const [id, mod] of server.moduleGraph.idToModuleMap.entries()) {
        if (id.startsWith(virtualDataPrefix)) {
          server.moduleGraph.invalidateModule(mod);
          invalidated = true;
        }
      }
    } else if (disciplineId && STUDIO_DISCIPLINE_ID_RE.test(disciplineId)) {
      const dataMod = server.moduleGraph.getModuleById(virtualDataPrefix + disciplineId);
      if (dataMod) {
        server.moduleGraph.invalidateModule(dataMod);
        invalidated = true;
      }
      const singlePath = path.join(disciplinesDir, `${disciplineId}.json`);
      const singleMods = server.moduleGraph.getModulesByFile(singlePath);
      if (singleMods) {
        for (const m of singleMods) {
          server.moduleGraph.invalidateModule(m);
          invalidated = true;
        }
      }
    }

    if (invalidated && process.env.DISABLE_HMR !== 'true') {
      server.ws.send({
        type: 'custom',
        event: 'studium:content-updated',
        data: {disciplineId: invalidateAllData ? null : (disciplineId ?? null)},
      });
    }
  }

  function getDisciplineLocation(disciplineId: string): {format: 'folder' | 'single'; targetPath: string} {
    if (!STUDIO_DISCIPLINE_ID_RE.test(disciplineId)) {
      throw new HttpError(400, 'Некорректный ID дисциплины (допустимы a-z, 0-9, дефис, 2-40 символов).');
    }
    const folderPath = resolveSafeChild(disciplinesDir, disciplineId);
    if (fs.existsSync(folderPath) && fs.statSync(folderPath).isDirectory() && fs.existsSync(path.join(folderPath, 'meta.json'))) {
      return {format: 'folder', targetPath: folderPath};
    }
    const filePath = resolveSafeChild(disciplinesDir, `${disciplineId}.json`);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      return {format: 'single', targetPath: filePath};
    }
    throw new HttpError(404, `Дисциплина "${disciplineId}" не найдена.`);
  }

  function readArchivedTopicsFolder(folderPath: string): Array<Record<string, unknown>> {
    const archiveDir = path.join(folderPath, '_archive');
    if (!fs.existsSync(archiveDir)) return [];
    const items: Array<Record<string, unknown>> = [];
    for (const entry of fs.readdirSync(archiveDir, {withFileTypes: true})) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(archiveDir, entry.name), 'utf8')) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          items.push({
            id: asCleanString(parsed.id) || entry.name.slice(0, -5),
            title: asCleanString(parsed.title) || entry.name,
            kind: asCleanString(parsed.kind) || 'theme',
            section: asCleanString(parsed.section) || undefined,
            fileName: entry.name,
          });
        }
      } catch {
        // skip unreadable archive file
      }
    }
    return items.sort((a, b) => String(a.title).localeCompare(String(b.title), 'ru'));
  }

  function readArchivedTopicsSingle(disciplineId: string): Array<Record<string, unknown>> {
    if (!fs.existsSync(backupsDir)) return [];
    const marker = `_archived_${disciplineId}_`;
    const seen = new Map<string, Record<string, unknown>>();
    const files = fs
      .readdirSync(backupsDir, {withFileTypes: true})
      .filter((e) => e.isFile() && e.name.endsWith('.json') && e.name.includes(marker))
      .map((e) => e.name)
      .sort()
      .reverse();

    for (const name of files) {
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(backupsDir, name), 'utf8')) as Record<string, unknown>;
        const id = asCleanString(parsed.id);
        if (!id || seen.has(id)) continue;
        seen.set(id, {
          id,
          title: asCleanString(parsed.title) || id,
          kind: asCleanString(parsed.kind) || 'theme',
          section: asCleanString(parsed.section) || undefined,
          fileName: name,
        });
      } catch {
        // ignore invalid backup
      }
    }
    return Array.from(seen.values());
  }

  function readDisciplineFull(disciplineId: string): {
    format: 'folder' | 'single';
    data: Record<string, unknown>;
    archived: Array<Record<string, unknown>>;
  } {
    const loc = getDisciplineLocation(disciplineId);
    if (loc.format === 'folder') {
      const assembled = loadDisciplineFromDirectory(loc.targetPath, disciplineId);
      if (!assembled) {
        throw new HttpError(500, `Не удалось прочитать папку дисциплины "${disciplineId}".`);
      }
      return {
        format: 'folder',
        data: assembled,
        archived: readArchivedTopicsFolder(loc.targetPath),
      };
    }

    const parsed = JSON.parse(fs.readFileSync(loc.targetPath, 'utf8')) as Record<string, unknown>;
    const archivedAll = readArchivedTopicsSingle(disciplineId);
    const activeIds = new Set(
      Array.isArray(parsed.topics)
        ? (parsed.topics as Array<Record<string, unknown>>).map((t) => asCleanString(t.id))
        : [],
    );
    return {
      format: 'single',
      data: parsed,
      archived: archivedAll.filter((item) => !activeIds.has(String(item.id))),
    };
  }

  function findTopicFileInFolder(folderPath: string, topicId: string): {subdir: string; filePath: string} | null {
    const subdirs = fs
      .readdirSync(folderPath, {withFileTypes: true})
      .filter((e) => e.isDirectory() && !e.name.startsWith('_') && !e.name.startsWith('.'))
      .map((e) => e.name);

    for (const subdir of subdirs) {
      const subdirPath = path.join(folderPath, subdir);
      const files = fs
        .readdirSync(subdirPath, {withFileTypes: true})
        .filter((e) => e.isFile() && e.name.endsWith('.json') && !e.name.startsWith('_'))
        .map((e) => e.name);

      for (const fileName of files) {
        const candidatePath = path.join(subdirPath, fileName);
        try {
          const parsed = JSON.parse(fs.readFileSync(candidatePath, 'utf8')) as Record<string, unknown>;
          if (parsed && !Array.isArray(parsed) && asCleanString(parsed.id) === topicId) {
            return {subdir, filePath: candidatePath};
          }
        } catch {
          // skip unreadable file
        }
      }
    }
    return null;
  }

  function syncFolderMetaStats(folderPath: string, disciplineId: string): void {
    const metaPath = resolveSafeChild(folderPath, 'meta.json');
    if (!fs.existsSync(metaPath)) return;
    const assembled = loadDisciplineFromDirectory(folderPath, disciplineId);
    if (!assembled) return;
    const metaJson = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as Record<string, unknown>;
    const topicsArr = Array.isArray(assembled.topics) ? (assembled.topics as Array<Record<string, unknown>>) : [];
    const questionsArr = Array.isArray(assembled.questions) ? assembled.questions : [];
    const counts = countTopicsSummary(topicsArr);

    if (metaJson.meta && typeof metaJson.meta === 'object' && !Array.isArray(metaJson.meta)) {
      const meta = metaJson.meta as Record<string, unknown>;
      meta.totalQuestions = questionsArr.length;
      meta.totalTopics = counts.themes > 0 ? counts.themes : topicsArr.filter((t) => asCleanString(t.kind) !== 'cheatsheet').length;
    }

    if (metaJson.discipline && typeof metaJson.discipline === 'object' && !Array.isArray(metaJson.discipline)) {
      const disc = metaJson.discipline as Record<string, unknown>;
      if (disc.stats && typeof disc.stats === 'object' && !Array.isArray(disc.stats)) {
        const stats = disc.stats as Record<string, unknown>;
        stats.topics = counts.themes > 0 ? counts.themes : topicsArr.filter((t) => asCleanString(t.kind) !== 'cheatsheet').length;
        stats.lectures = counts.lectures;
        stats.practices = counts.practices;
        stats.labs = counts.labs;
        stats.questions = questionsArr.length;
      }
    }

    writeFileAtomic(metaPath, JSON.stringify(metaJson, null, 2) + '\n');
  }

  function listDisciplines(): DisciplineListItem[] {
    if (!fs.existsSync(disciplinesDir)) return [];
    const entries = fs.readdirSync(disciplinesDir, {withFileTypes: true});
    const list: DisciplineListItem[] = [];
    const seen = new Set<string>();

    const toListItem = (
      id: string,
      format: 'folder' | 'single',
      data: Record<string, unknown>,
      archivedCount: number,
    ): DisciplineListItem => {
      const rawDisc = (data.discipline && typeof data.discipline === 'object' ? data.discipline : {}) as Record<string, unknown>;
      const rawMeta = (data.meta && typeof data.meta === 'object' ? data.meta : {}) as Record<string, unknown>;
      const topics = Array.isArray(data.topics) ? (data.topics as Array<Record<string, unknown>>) : [];
      const questions = Array.isArray(data.questions) ? data.questions : [];
      const flashcards = Array.isArray(data.flashcards) ? data.flashcards : [];
      const counts = countTopicsSummary(topics);

      const metaTitle = asCleanString(rawMeta.title);
      const splitTitle = metaTitle.split(/\s+[-–—]\s+/);
      const code = asCleanString(rawDisc.code) || (splitTitle.length > 1 ? splitTitle[0].trim() : id.toUpperCase());
      const title =
        asCleanString(rawDisc.title) ||
        (splitTitle.length > 1 ? splitTitle.slice(1).join(' - ').trim() : metaTitle || code);

      return {
        id,
        format,
        code,
        title,
        shortTitle: asCleanString(rawDisc.shortTitle) || title,
        direction: asCleanString(rawDisc.direction) || 'Общие',
        description: asCleanString(rawDisc.description) || asCleanString(rawMeta.subtitle),
        teacher: asCleanString(rawDisc.teacher) || asCleanString(rawMeta.teacher),
        semester: asCleanString(rawDisc.semester),
        defaultTab: rawDisc.defaultTab === 'questions' ? 'questions' : 'topics',
        categories: asStringArray(data.categories),
        sections: asStringArray(data.sections),
        stats: {
          topics: counts.themes,
          lectures: counts.lectures,
          practices: counts.practices,
          labs: counts.labs,
          questions: questions.length,
          flashcards: flashcards.length,
          archived: archivedCount,
        },
      };
    };

    const folders = entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('_') && !e.name.startsWith('.') && STUDIO_DISCIPLINE_ID_RE.test(e.name))
      .map((e) => e.name)
      .sort();

    for (const folderName of folders) {
      const folderPath = path.join(disciplinesDir, folderName);
      const assembled = loadDisciplineFromDirectory(folderPath, folderName);
      if (!assembled) continue;
      seen.add(folderName);
      list.push(toListItem(folderName, 'folder', assembled, readArchivedTopicsFolder(folderPath).length));
    }

    const files = entries
      .filter((e) => e.isFile() && e.name.endsWith('.json') && !e.name.startsWith('_'))
      .map((e) => e.name)
      .sort();

    for (const fileName of files) {
      const baseId = fileName.slice(0, -5);
      if (!STUDIO_DISCIPLINE_ID_RE.test(baseId) || seen.has(baseId)) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(path.join(disciplinesDir, fileName), 'utf8')) as Record<string, unknown>;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) continue;
        const activeIds = new Set(
          Array.isArray(parsed.topics)
            ? (parsed.topics as Array<Record<string, unknown>>).map((t) => asCleanString(t.id))
            : [],
        );
        const archived = readArchivedTopicsSingle(baseId).filter((i) => !activeIds.has(String(i.id)));
        seen.add(baseId);
        list.push(toListItem(baseId, 'single', parsed, archived.length));
      } catch {
        // skip invalid file
      }
    }

    return list.sort((a, b) => a.code.localeCompare(b.code, 'ru'));
  }

  function isAuthorized(req: IncomingMessage): {authorized: boolean; isLocalhost: boolean} {
    const local = isLocalhostRequest(req);
    if (local) {
      return {authorized: true, isLocalhost: true};
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME] ?? '';
    const headerTokenRaw = req.headers['x-studio-token'];
    const headerToken = Array.isArray(headerTokenRaw) ? headerTokenRaw[0] ?? '' : headerTokenRaw ?? '';
    const ok = safeTokenEqual(cookieToken, studioToken) || safeTokenEqual(headerToken, studioToken);
    return {authorized: ok, isLocalhost: false};
  }

  return {
    name: 'studium-local-studio',
    apply: 'serve',
    configureServer(server) {
      server.httpServer?.once('listening', () => {
        const addr = server.httpServer?.address();
        if (addr && typeof addr === 'object' && addr.port) {
          activePort = addr.port;
        }
        const lanIfaces = getLanInterfaces();
        console.log(`\n  [Studium Studio] PC: http://localhost:${activePort}/studio`);
        if (lanIfaces.length > 0) {
          const primary = lanIfaces[0];
          const label = primary.isVirtual ? `${primary.name} (virtual)` : primary.name;
          console.log(
            `  [Studium Studio] Phone (${label}): http://${primary.address}:${activePort}/studio?token=${studioToken}\n`,
          );
        } else {
          console.log(`  [Studium Studio] Token: ${studioToken}\n`);
        }
      });

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url ?? '';
        if (!rawUrl.startsWith('/__studio_api/')) {
          return next();
        }

        const method = (req.method ?? 'GET').toUpperCase();
        const urlObj = new URL(rawUrl, 'http://localhost');
        const pathname = urlObj.pathname;

        try {
          // CSRF guard for all mutating endpoints
          if (method === 'POST' || method === 'PUT' || method === 'DELETE' || method === 'PATCH') {
            const csrfHeader = req.headers['x-studio-request'];
            if (csrfHeader !== '1') {
              throw new HttpError(403, 'Отсутствует защитный заголовок X-Studio-Request.');
            }
          }

          // 1. GET /__studio_api/session
          if (method === 'GET' && pathname === '/__studio_api/session') {
            const auth = isAuthorized(req);
            const rawIfaces = auth.authorized ? getLanInterfaces() : [];
            const lanInterfaces = rawIfaces.map((iface) => ({
              name: iface.name,
              address: iface.address,
              isVirtual: iface.isVirtual,
              url: `http://${iface.address}:${activePort}/studio`,
              qrUrl: `http://${iface.address}:${activePort}/studio?token=${encodeURIComponent(studioToken)}`,
            }));
            const lanUrls = lanInterfaces.map((i) => i.url);
            const qrUrl =
              auth.authorized && lanInterfaces.length > 0
                ? lanInterfaces[0].qrUrl
                : auth.authorized
                  ? `http://localhost:${activePort}/studio?token=${encodeURIComponent(studioToken)}`
                  : null;
            return sendJson(res, 200, {
              authorized: auth.authorized,
              isLocalhost: auth.isLocalhost,
              gitAvailable: hasGitRepo(),
              lanUrls,
              lanInterfaces,
              qrUrl,
            });
          }

          // 2. POST /__studio_api/auth
          if (method === 'POST' && pathname === '/__studio_api/auth') {
            const body = await readJsonBody<{token?: unknown}>(req, 4096);
            const candidate = asCleanString(body.token);
            if (!safeTokenEqual(candidate, studioToken)) {
              throw new HttpError(403, 'Неверный токен доступа.');
            }
            res.setHeader(
              'Set-Cookie',
              `${SESSION_COOKIE_NAME}=${encodeURIComponent(studioToken)}; HttpOnly; SameSite=Strict; Path=/`,
            );
            return sendJson(res, 200, {ok: true});
          }

          // All remaining endpoints require active authorization
          const auth = isAuthorized(req);
          if (!auth.authorized) {
            throw new HttpError(403, 'Требуется авторизация по QR-коду или токену.');
          }

          const readLibraryConfig = (): StudioLibraryConfig => {
            const empty: StudioLibraryConfig = {schemaVersion: 1, folders: [], itemFolders: {}};
            if (!fs.existsSync(options.libraryFilePath)) return empty;
            try {
              const raw = JSON.parse(fs.readFileSync(options.libraryFilePath, 'utf8')) as Record<string, unknown>;
              if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
              const rawFolders = Array.isArray(raw.folders) ? (raw.folders as Array<Record<string, unknown>>) : [];
              const folders: StudioLibraryFolder[] = [];
              const seen = new Set<string>();
              for (const f of rawFolders) {
                if (!f || typeof f !== 'object' || Array.isArray(f)) continue;
                const id = asCleanString(f.id);
                const title = asCleanString(f.title);
                if (!STUDIO_LIBRARY_FOLDER_ID_RE.test(id) || !title || seen.has(id)) continue;
                seen.add(id);
                const item: StudioLibraryFolder = {
                  id,
                  title,
                  parentId: asCleanString(f.parentId) || null,
                  order: typeof f.order === 'number' && Number.isFinite(f.order) ? Math.floor(f.order) : folders.length + 1,
                };
                const icon = asCleanString(f.icon);
                if (icon && STUDIO_LIBRARY_ICONS.has(icon)) item.icon = icon;
                const badge = asCleanString(f.badge);
                if (badge) item.badge = badge.slice(0, 32);
                const description = asCleanString(f.description);
                if (description) item.description = description.slice(0, 300);
                if (typeof f.defaultExpanded === 'boolean') item.defaultExpanded = f.defaultExpanded;
                folders.push(item);
              }
              const itemFolders: Record<string, string | null> = {};
              if (raw.itemFolders && typeof raw.itemFolders === 'object' && !Array.isArray(raw.itemFolders)) {
                for (const [discId, val] of Object.entries(raw.itemFolders as Record<string, unknown>)) {
                  if (!STUDIO_DISCIPLINE_ID_RE.test(discId)) continue;
                  itemFolders[discId] = typeof val === 'string' && seen.has(val.trim()) ? val.trim() : null;
                }
              }
              return {schemaVersion: 1, folders, itemFolders};
            } catch {
              return empty;
            }
          };

          const validateLibraryConfig = (raw: Record<string, unknown>): StudioLibraryConfig => {
            if (!Array.isArray(raw.folders)) {
              throw new HttpError(400, 'Поле folders должно быть массивом.');
            }
            const folders: StudioLibraryFolder[] = [];
            const seenIds = new Set<string>();
            for (const entry of raw.folders) {
              if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
                throw new HttpError(400, 'Некорректная запись папки.');
              }
              const f = entry as Record<string, unknown>;
              const id = asCleanString(f.id);
              const title = asCleanString(f.title);
              if (!STUDIO_LIBRARY_FOLDER_ID_RE.test(id)) {
                throw new HttpError(400, `Некорректный ID папки "${id}". Используйте 2-48 символов: a-z, 0-9, дефис.`);
              }
              if (seenIds.has(id)) {
                throw new HttpError(400, `Дубликат ID папки: "${id}".`);
              }
              if (!title || title.length > 80) {
                throw new HttpError(400, `Название папки "${id}" должно содержать от 1 до 80 символов.`);
              }
              const parentIdRaw = asCleanString(f.parentId);
              const icon = asCleanString(f.icon);
              if (icon && !STUDIO_LIBRARY_ICONS.has(icon)) {
                throw new HttpError(400, `Неподдерживаемая иконка "${icon}" у папки "${id}".`);
              }
              const badge = asCleanString(f.badge);
              const description = asCleanString(f.description);
              const order =
                typeof f.order === 'number' && Number.isFinite(f.order)
                  ? Math.floor(f.order)
                  : folders.length + 1;
              const folderObj: StudioLibraryFolder = {
                id,
                title,
                parentId: parentIdRaw || null,
                order,
              };
              if (icon) folderObj.icon = icon;
              if (badge) folderObj.badge = badge.slice(0, 32);
              if (description) folderObj.description = description.slice(0, 300);
              if (typeof f.defaultExpanded === 'boolean') folderObj.defaultExpanded = f.defaultExpanded;
              seenIds.add(id);
              folders.push(folderObj);
            }

            const byId = new Map(folders.map((folder) => [folder.id, folder]));
            for (const folder of folders) {
              if (!folder.parentId) continue;
              if (!byId.has(folder.parentId)) {
                throw new HttpError(400, `Родительская папка "${folder.parentId}" не найдена (для "${folder.id}").`);
              }
              if (folder.parentId === folder.id) {
                throw new HttpError(400, `Папка "${folder.id}" не может быть вложена сама в себя.`);
              }
              const visited = new Set<string>([folder.id]);
              let cursor: string | null = folder.parentId;
              while (cursor) {
                if (visited.has(cursor)) {
                  throw new HttpError(400, `Обнаружен цикл вложенности папок с участием "${folder.id}".`);
                }
                visited.add(cursor);
                cursor = byId.get(cursor)?.parentId ?? null;
              }
            }

            const itemFolders: Record<string, string | null> = {};
            if (raw.itemFolders !== undefined) {
              if (!raw.itemFolders || typeof raw.itemFolders !== 'object' || Array.isArray(raw.itemFolders)) {
                throw new HttpError(400, 'Поле itemFolders должно быть объектом.');
              }
              for (const [discId, val] of Object.entries(raw.itemFolders as Record<string, unknown>)) {
                if (!STUDIO_DISCIPLINE_ID_RE.test(discId)) {
                  throw new HttpError(400, `Некорректный ID курса в itemFolders: "${discId}".`);
                }
                if (val === null || val === '') {
                  itemFolders[discId] = null;
                } else if (typeof val === 'string' && byId.has(val.trim())) {
                  itemFolders[discId] = val.trim();
                } else {
                  throw new HttpError(400, `Папка "${String(val)}" не найдена (для курса "${discId}").`);
                }
              }
            }

            return {schemaVersion: 1, folders, itemFolders};
          };

          const writeLibraryConfig = (config: StudioLibraryConfig): void => {
            if (fs.existsSync(options.libraryFilePath)) {
              createBackup(backupsDir, rootDir, options.libraryFilePath, 'library');
            }
            writeFileAtomic(options.libraryFilePath, JSON.stringify(config, null, 2) + '\n');
          };

          // 2b. GET /__studio_api/library
          if (method === 'GET' && pathname === '/__studio_api/library') {
            return sendJson(res, 200, readLibraryConfig());
          }

          // 2c. PUT /__studio_api/library
          if (method === 'PUT' && pathname === '/__studio_api/library') {
            const body = await readJsonBody<Record<string, unknown>>(req, JSON_BODY_LIMIT);
            const validated = validateLibraryConfig(body);
            writeLibraryConfig(validated);
            invalidateDisciplineModules(server, undefined, true);
            return sendJson(res, 200, {ok: true, library: validated});
          }

          // 3. GET /__studio_api/disciplines
          if (method === 'GET' && pathname === '/__studio_api/disciplines') {
            return sendJson(res, 200, {disciplines: listDisciplines()});
          }

          // 4. POST /__studio_api/disciplines
          if (method === 'POST' && pathname === '/__studio_api/disciplines') {
            const body = await readJsonBody<Record<string, unknown>>(req, JSON_BODY_LIMIT);
            const id = asCleanString(body.id).toLowerCase();
            if (!STUDIO_DISCIPLINE_ID_RE.test(id)) {
              throw new HttpError(400, 'ID дисциплины должен содержать 2-40 символов: строчные латинские буквы, цифры или дефис.');
            }
            const code = asCleanString(body.code);
            const title = asCleanString(body.title);
            if (!code || !title) {
              throw new HttpError(400, 'Заполните шифр (code) и название дисциплины.');
            }
            const targetDir = resolveSafeChild(disciplinesDir, id);
            const singlePath = resolveSafeChild(disciplinesDir, `${id}.json`);
            if (fs.existsSync(targetDir) || fs.existsSync(singlePath)) {
              throw new HttpError(409, `Дисциплина "${id}" уже существует.`);
            }

            fs.mkdirSync(path.join(targetDir, 'themes'), {recursive: true});
            fs.mkdirSync(path.join(targetDir, 'lectures'), {recursive: true});
            fs.mkdirSync(path.join(targetDir, 'practicum'), {recursive: true});

            const metaPayload = {
              schemaVersion: 1,
              discipline: {
                id,
                code,
                title,
                shortTitle: asCleanString(body.shortTitle) || title,
                direction: asCleanString(body.direction) || 'Общие',
                description: asCleanString(body.description),
                teacher: asCleanString(body.teacher),
                semester: asCleanString(body.semester),
                order: 100,
                defaultTab: body.defaultTab === 'questions' ? 'questions' : 'topics',
                stats: {
                  topics: 0,
                  lectures: 0,
                  practices: 0,
                  labs: 0,
                  independent: 0,
                  questions: 0,
                },
              },
              meta: {
                title: `${code} - ${title}`,
                subtitle: asCleanString(body.description),
                teacher: asCleanString(body.teacher),
                totalQuestions: 0,
                totalTopics: 0,
                priorityTopicIds: [],
              },
              categories: asStringArray(body.categories),
              sections: asStringArray(body.sections),
            };

            writeFileAtomic(path.join(targetDir, 'meta.json'), JSON.stringify(metaPayload, null, 2) + '\n');
            writeFileAtomic(path.join(targetDir, 'tickets.json'), JSON.stringify({questions: [], flashcards: []}, null, 2) + '\n');

            const requestedFolderId = asCleanString(body.folderId);
            if (requestedFolderId) {
              const lib = readLibraryConfig();
              if (lib.folders.some((f) => f.id === requestedFolderId)) {
                lib.itemFolders[id] = requestedFolderId;
                writeLibraryConfig(lib);
              }
            }

            invalidateDisciplineModules(server, id);
            return sendJson(res, 201, {ok: true, id});
          }

          // 5. GET /__studio_api/disciplines/:id
          const discMatch = /^\/__studio_api\/disciplines\/([^/]+)$/.exec(pathname);
          if (method === 'GET' && discMatch) {
            const disciplineId = decodeURIComponent(discMatch[1]);
            const result = readDisciplineFull(disciplineId);
            return sendJson(res, 200, result);
          }

          // 5b. DELETE /__studio_api/disciplines/:id
          if (method === 'DELETE' && discMatch) {
            const disciplineId = decodeURIComponent(discMatch[1]);
            const loc = getDisciplineLocation(disciplineId);
            const removeImages = urlObj.searchParams.get('removeImages') !== '0';

            // Refuse to follow symlinks outside allowed roots
            if (fs.lstatSync(loc.targetPath).isSymbolicLink()) {
              throw new HttpError(403, 'Удаление символических ссылок запрещено.');
            }

            const stamp = new Date().toISOString().replace(/[:.]/g, '-');
            const backupFolderName = `${stamp}_${disciplineId}`;
            const backupTargetDir = resolveSafeChild(backupsDir, 'deleted-disciplines', backupFolderName);
            fs.mkdirSync(backupTargetDir, {recursive: true});

            if (loc.format === 'folder') {
              fs.cpSync(loc.targetPath, path.join(backupTargetDir, 'data'), {recursive: true});
              fs.rmSync(loc.targetPath, {recursive: true, force: true});
            } else {
              fs.copyFileSync(loc.targetPath, path.join(backupTargetDir, `${disciplineId}.json`));
              fs.unlinkSync(loc.targetPath);
            }

            if (removeImages) {
              const discImagesDir = resolveSafeChild(imagesDir, disciplineId);
              if (fs.existsSync(discImagesDir) && !fs.lstatSync(discImagesDir).isSymbolicLink()) {
                fs.cpSync(discImagesDir, path.join(backupTargetDir, 'images'), {recursive: true});
                fs.rmSync(discImagesDir, {recursive: true, force: true});
              }
            }

            const lib = readLibraryConfig();
            if (disciplineId in lib.itemFolders) {
              delete lib.itemFolders[disciplineId];
              writeLibraryConfig(lib);
            }

            const relBackupDir = path.relative(rootDir, backupTargetDir).replace(/\\/g, '/');
            invalidateDisciplineModules(server, disciplineId, true);
            return sendJson(res, 200, {ok: true, backupDir: relBackupDir});
          }

          // 6. PUT /__studio_api/disciplines/:id/meta
          const metaMatch = /^\/__studio_api\/disciplines\/([^/]+)\/meta$/.exec(pathname);
          if (method === 'PUT' && metaMatch) {
            const disciplineId = decodeURIComponent(metaMatch[1]);
            const loc = getDisciplineLocation(disciplineId);
            const body = await readJsonBody<Record<string, unknown>>(req, JSON_BODY_LIMIT);

            const targetFile = loc.format === 'folder' ? path.join(loc.targetPath, 'meta.json') : loc.targetPath;
            createBackup(backupsDir, rootDir, targetFile, 'meta');
            const current = JSON.parse(fs.readFileSync(targetFile, 'utf8')) as Record<string, unknown>;

            const prevDisc = (current.discipline && typeof current.discipline === 'object' ? current.discipline : {}) as Record<string, unknown>;
            const prevMeta = (current.meta && typeof current.meta === 'object' ? current.meta : {}) as Record<string, unknown>;

            const code = asCleanString(body.code) || asCleanString(prevDisc.code) || disciplineId.toUpperCase();
            const title = asCleanString(body.title) || asCleanString(prevDisc.title) || code;
            const description = body.description !== undefined ? asCleanString(body.description) : asCleanString(prevDisc.description);
            const teacher = body.teacher !== undefined ? asCleanString(body.teacher) : asCleanString(prevDisc.teacher);
            const direction = body.direction !== undefined ? asCleanString(body.direction) || 'Общие' : asCleanString(prevDisc.direction) || 'Общие';
            const shortTitle = body.shortTitle !== undefined ? asCleanString(body.shortTitle) || title : asCleanString(prevDisc.shortTitle) || title;
            const semester = body.semester !== undefined ? asCleanString(body.semester) : asCleanString(prevDisc.semester);
            const defaultTab = body.defaultTab === 'questions' ? 'questions' : body.defaultTab === 'topics' ? 'topics' : prevDisc.defaultTab === 'questions' ? 'questions' : 'topics';

            current.discipline = {
              ...prevDisc,
              id: asCleanString(prevDisc.id) || disciplineId,
              code,
              title,
              shortTitle,
              direction,
              description,
              teacher,
              ...(semester ? {semester} : {}),
              defaultTab,
            };
            current.meta = {
              ...prevMeta,
              title: `${code} - ${title}`,
              subtitle: description,
              teacher,
            };
            if (body.categories !== undefined) {
              current.categories = asStringArray(body.categories);
            }
            if (body.sections !== undefined) {
              const secs = asStringArray(body.sections);
              if (secs.length > 0) current.sections = secs;
              else delete current.sections;
            }

            writeFileAtomic(targetFile, JSON.stringify(current, null, 2) + '\n');
            invalidateDisciplineModules(server, disciplineId);
            return sendJson(res, 200, {ok: true, meta: current.discipline});
          }

          // 7. PUT /__studio_api/disciplines/:id/topics/:topicId
          const topicMatch = /^\/__studio_api\/disciplines\/([^/]+)\/topics\/([^/]+)$/.exec(pathname);
          if (method === 'PUT' && topicMatch) {
            const disciplineId = decodeURIComponent(topicMatch[1]);
            const topicId = decodeURIComponent(topicMatch[2]);
            if (!STUDIO_ITEM_ID_RE.test(topicId)) {
              throw new HttpError(400, 'Некорректный ID материала.');
            }
            const loc = getDisciplineLocation(disciplineId);
            const body = await readJsonBody<Record<string, unknown>>(req, JSON_BODY_LIMIT);
            const topic = normalizeTopicPayload(topicId, body);

            if (loc.format === 'folder') {
              const targetSubdir = subdirForKind(String(topic.kind));
              const existing = findTopicFileInFolder(loc.targetPath, topicId);
              const targetDir = resolveSafeChild(loc.targetPath, targetSubdir);
              fs.mkdirSync(targetDir, {recursive: true});

              let destFile = resolveSafeChild(targetDir, `${topicId}.json`);
              if (existing) {
                createBackup(backupsDir, rootDir, existing.filePath, 'topic');
                if (existing.subdir === targetSubdir) {
                  destFile = existing.filePath;
                }
              }

              writeFileAtomic(destFile, JSON.stringify(topic, null, 2) + '\n');
              if (existing && path.resolve(existing.filePath) !== path.resolve(destFile)) {
                fs.unlinkSync(existing.filePath);
              }
              syncFolderMetaStats(loc.targetPath, disciplineId);
            } else {
              createBackup(backupsDir, rootDir, loc.targetPath, 'topic');
              const parsed = JSON.parse(fs.readFileSync(loc.targetPath, 'utf8')) as Record<string, unknown>;
              const topics = Array.isArray(parsed.topics) ? ([...parsed.topics] as Array<Record<string, unknown>>) : [];
              const idx = topics.findIndex((t) => asCleanString(t.id) === topicId);
              if (idx >= 0) topics[idx] = topic;
              else topics.push(topic);
              parsed.topics = topics;
              if (parsed.meta && typeof parsed.meta === 'object' && !Array.isArray(parsed.meta)) {
                const counts = countTopicsSummary(topics);
                (parsed.meta as Record<string, unknown>).totalTopics =
                  counts.themes > 0 ? counts.themes : topics.filter((t) => asCleanString(t.kind) !== 'cheatsheet').length;
              }
              writeFileAtomic(loc.targetPath, JSON.stringify(parsed, null, 2) + '\n');
            }

            invalidateDisciplineModules(server, disciplineId);
            return sendJson(res, 200, {ok: true, topic});
          }

          // 8a. POST /__studio_api/disciplines/:id/topics/:topicId/archive
          const archiveMatch = /^\/__studio_api\/disciplines\/([^/]+)\/topics\/([^/]+)\/archive$/.exec(pathname);
          if (method === 'POST' && archiveMatch) {
            const disciplineId = decodeURIComponent(archiveMatch[1]);
            const topicId = decodeURIComponent(archiveMatch[2]);
            if (!STUDIO_ITEM_ID_RE.test(topicId)) {
              throw new HttpError(400, 'Некорректный ID материала.');
            }
            const loc = getDisciplineLocation(disciplineId);

            if (loc.format === 'folder') {
              const existing = findTopicFileInFolder(loc.targetPath, topicId);
              if (!existing) {
                throw new HttpError(404, 'Материал не найден.');
              }
              createBackup(backupsDir, rootDir, existing.filePath, 'pre-archive');
              const archiveDir = resolveSafeChild(loc.targetPath, '_archive');
              fs.mkdirSync(archiveDir, {recursive: true});
              const destPath = resolveSafeChild(archiveDir, `${topicId}.json`);
              fs.copyFileSync(existing.filePath, destPath);
              fs.unlinkSync(existing.filePath);
              syncFolderMetaStats(loc.targetPath, disciplineId);
            } else {
              createBackup(backupsDir, rootDir, loc.targetPath, 'pre-archive');
              const parsed = JSON.parse(fs.readFileSync(loc.targetPath, 'utf8')) as Record<string, unknown>;
              const topics = Array.isArray(parsed.topics) ? ([...parsed.topics] as Array<Record<string, unknown>>) : [];
              const idx = topics.findIndex((t) => asCleanString(t.id) === topicId);
              if (idx < 0) {
                throw new HttpError(404, 'Материал не найден.');
              }
              const [removed] = topics.splice(idx, 1);
              writeSingleFileBackupTopic(backupsDir, disciplineId, removed);
              parsed.topics = topics;
              writeFileAtomic(loc.targetPath, JSON.stringify(parsed, null, 2) + '\n');
            }

            invalidateDisciplineModules(server, disciplineId);
            return sendJson(res, 200, {ok: true});
          }

          // 8b. POST /__studio_api/disciplines/:id/topics/:topicId/restore
          const restoreTopicMatch = /^\/__studio_api\/disciplines\/([^/]+)\/topics\/([^/]+)\/restore$/.exec(pathname);
          if (method === 'POST' && restoreTopicMatch) {
            const disciplineId = decodeURIComponent(restoreTopicMatch[1]);
            const topicId = decodeURIComponent(restoreTopicMatch[2]);
            if (!STUDIO_ITEM_ID_RE.test(topicId)) {
              throw new HttpError(400, 'Некорректный ID материала.');
            }
            const loc = getDisciplineLocation(disciplineId);

            if (loc.format === 'folder') {
              const archivePath = resolveSafeChild(loc.targetPath, '_archive', `${topicId}.json`);
              if (!fs.existsSync(archivePath)) {
                throw new HttpError(404, 'Архивная копия не найдена.');
              }
              const topic = JSON.parse(fs.readFileSync(archivePath, 'utf8')) as Record<string, unknown>;
              const targetSubdir = subdirForKind(asCleanString(topic.kind));
              const destDir = resolveSafeChild(loc.targetPath, targetSubdir);
              fs.mkdirSync(destDir, {recursive: true});
              const destPath = resolveSafeChild(destDir, `${topicId}.json`);
              writeFileAtomic(destPath, JSON.stringify(topic, null, 2) + '\n');
              fs.unlinkSync(archivePath);
              syncFolderMetaStats(loc.targetPath, disciplineId);
            } else {
              const archived = readArchivedTopicsSingle(disciplineId);
              const found = archived.find((a) => String(a.id) === topicId);
              if (!found || typeof found.fileName !== 'string') {
                throw new HttpError(404, 'Архивная копия в .studio-backups не найдена.');
              }
              const backupPath = resolveSafeChild(backupsDir, found.fileName);
              const topic = JSON.parse(fs.readFileSync(backupPath, 'utf8')) as Record<string, unknown>;
              createBackup(backupsDir, rootDir, loc.targetPath, 'pre-restore');
              const parsed = JSON.parse(fs.readFileSync(loc.targetPath, 'utf8')) as Record<string, unknown>;
              const topics = Array.isArray(parsed.topics) ? ([...parsed.topics] as Array<Record<string, unknown>>) : [];
              const existingIdx = topics.findIndex((t) => asCleanString(t.id) === topicId);
              if (existingIdx >= 0) topics[existingIdx] = topic;
              else topics.push(topic);
              parsed.topics = topics;
              writeFileAtomic(loc.targetPath, JSON.stringify(parsed, null, 2) + '\n');
            }

            invalidateDisciplineModules(server, disciplineId);
            return sendJson(res, 200, {ok: true});
          }

          // 8c. DELETE /__studio_api/disciplines/:id/topics/:topicId?source=active|archived|any
          if (method === 'DELETE' && topicMatch) {
            const disciplineId = decodeURIComponent(topicMatch[1]);
            const topicId = decodeURIComponent(topicMatch[2]);
            if (!STUDIO_ITEM_ID_RE.test(topicId)) {
              throw new HttpError(400, 'Некорректный ID материала.');
            }
            const sourceParam = urlObj.searchParams.get('source');
            const source = sourceParam === 'active' || sourceParam === 'archived' ? sourceParam : 'any';
            const loc = getDisciplineLocation(disciplineId);
            let deletedActive = false;
            let deletedArchived = false;

            if (loc.format === 'folder') {
              if (source !== 'archived') {
                const existing = findTopicFileInFolder(loc.targetPath, topicId);
                if (existing) {
                  if (fs.lstatSync(existing.filePath).isSymbolicLink()) {
                    throw new HttpError(403, 'Удаление символических ссылок запрещено.');
                  }
                  fs.unlinkSync(existing.filePath);
                  deletedActive = true;
                  syncFolderMetaStats(loc.targetPath, disciplineId);
                }
              }
              if (source !== 'active') {
                const archivePath = resolveSafeChild(loc.targetPath, '_archive', `${topicId}.json`);
                if (fs.existsSync(archivePath)) {
                  if (fs.lstatSync(archivePath).isSymbolicLink()) {
                    throw new HttpError(403, 'Удаление символических ссылок запрещено.');
                  }
                  fs.unlinkSync(archivePath);
                  deletedArchived = true;
                }
              }
            } else {
              if (source !== 'archived') {
                const parsed = JSON.parse(fs.readFileSync(loc.targetPath, 'utf8')) as Record<string, unknown>;
                const topics = Array.isArray(parsed.topics) ? ([...parsed.topics] as Array<Record<string, unknown>>) : [];
                const idx = topics.findIndex((t) => asCleanString(t.id) === topicId);
                if (idx >= 0) {
                  topics.splice(idx, 1);
                  parsed.topics = topics;
                  if (parsed.meta && typeof parsed.meta === 'object' && !Array.isArray(parsed.meta)) {
                    const counts = countTopicsSummary(topics);
                    (parsed.meta as Record<string, unknown>).totalTopics =
                      counts.themes > 0 ? counts.themes : topics.filter((t) => asCleanString(t.kind) !== 'cheatsheet').length;
                  }
                  writeFileAtomic(loc.targetPath, JSON.stringify(parsed, null, 2) + '\n');
                  deletedActive = true;
                }
              }
              if (source !== 'active' && fs.existsSync(backupsDir)) {
                const suffix = `_archived_${disciplineId}_${topicId}.json`;
                for (const entry of fs.readdirSync(backupsDir, {withFileTypes: true})) {
                  if (!entry.isFile() || !entry.name.endsWith(suffix)) continue;
                  const target = resolveSafeChild(backupsDir, entry.name);
                  if (!fs.lstatSync(target).isSymbolicLink()) {
                    fs.unlinkSync(target);
                    deletedArchived = true;
                  }
                }
              }
            }

            if (!deletedActive && !deletedArchived) {
              throw new HttpError(404, 'Материал не найден.');
            }

            invalidateDisciplineModules(server, disciplineId);
            return sendJson(res, 200, {ok: true, deletedActive, deletedArchived});
          }

          // 8d. DELETE /__studio_api/disciplines/:id/archive
          const clearArchiveMatch = /^\/__studio_api\/disciplines\/([^/]+)\/archive$/.exec(pathname);
          if (method === 'DELETE' && clearArchiveMatch) {
            const disciplineId = decodeURIComponent(clearArchiveMatch[1]);
            const loc = getDisciplineLocation(disciplineId);
            let deletedCount = 0;

            if (loc.format === 'folder') {
              const archiveDir = resolveSafeChild(loc.targetPath, '_archive');
              if (fs.existsSync(archiveDir) && !fs.lstatSync(archiveDir).isSymbolicLink()) {
                for (const entry of fs.readdirSync(archiveDir, {withFileTypes: true})) {
                  if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
                  const target = resolveSafeChild(archiveDir, entry.name);
                  if (!fs.lstatSync(target).isSymbolicLink()) {
                    fs.unlinkSync(target);
                    deletedCount += 1;
                  }
                }
              }
            } else if (fs.existsSync(backupsDir)) {
              const marker = `_archived_${disciplineId}_`;
              for (const entry of fs.readdirSync(backupsDir, {withFileTypes: true})) {
                if (!entry.isFile() || !entry.name.endsWith('.json') || !entry.name.includes(marker)) continue;
                const target = resolveSafeChild(backupsDir, entry.name);
                if (!fs.lstatSync(target).isSymbolicLink()) {
                  fs.unlinkSync(target);
                  deletedCount += 1;
                }
              }
            }

            invalidateDisciplineModules(server, disciplineId);
            return sendJson(res, 200, {ok: true, deletedCount});
          }

          // 9. PUT /__studio_api/disciplines/:id/tickets
          const ticketsMatch = /^\/__studio_api\/disciplines\/([^/]+)\/tickets$/.exec(pathname);
          if (method === 'PUT' && ticketsMatch) {
            const disciplineId = decodeURIComponent(ticketsMatch[1]);
            const loc = getDisciplineLocation(disciplineId);
            const body = await readJsonBody<{questions?: unknown; flashcards?: unknown}>(req, JSON_BODY_LIMIT);
            if (!Array.isArray(body.questions)) {
              throw new HttpError(400, 'Поле questions должно быть массивом.');
            }
            const flashcards = Array.isArray(body.flashcards) ? body.flashcards : undefined;

            if (loc.format === 'folder') {
              const ticketsPath = resolveSafeChild(loc.targetPath, 'tickets.json');
              createBackup(backupsDir, rootDir, ticketsPath, 'tickets');
              const existing = fs.existsSync(ticketsPath)
                ? (JSON.parse(fs.readFileSync(ticketsPath, 'utf8')) as Record<string, unknown>)
                : {};
              const nextPayload: Record<string, unknown> = {
                ...existing,
                questions: body.questions,
              };
              if (flashcards !== undefined) {
                nextPayload.flashcards = flashcards;
              }
              writeFileAtomic(ticketsPath, JSON.stringify(nextPayload, null, 2) + '\n');
              syncFolderMetaStats(loc.targetPath, disciplineId);
            } else {
              createBackup(backupsDir, rootDir, loc.targetPath, 'tickets');
              const parsed = JSON.parse(fs.readFileSync(loc.targetPath, 'utf8')) as Record<string, unknown>;
              parsed.questions = body.questions;
              if (flashcards !== undefined) {
                parsed.flashcards = flashcards;
              }
              if (parsed.meta && typeof parsed.meta === 'object' && !Array.isArray(parsed.meta)) {
                (parsed.meta as Record<string, unknown>).totalQuestions = body.questions.length;
              }
              writeFileAtomic(loc.targetPath, JSON.stringify(parsed, null, 2) + '\n');
            }

            invalidateDisciplineModules(server, disciplineId);
            return sendJson(res, 200, {ok: true});
          }

          // 10. POST /__studio_api/images/:disciplineId
          const imageMatch = /^\/__studio_api\/images\/([^/]+)$/.exec(pathname);
          if (method === 'POST' && imageMatch) {
            const disciplineId = decodeURIComponent(imageMatch[1]);
            if (!STUDIO_DISCIPLINE_ID_RE.test(disciplineId)) {
              throw new HttpError(400, 'Некорректный ID дисциплины.');
            }
            const body = await readJsonBody<{filename?: unknown; base64?: unknown; mimeType?: unknown}>(
              req,
              IMAGE_REQUEST_LIMIT,
            );
            const filename = asCleanString(body.filename).toLowerCase();
            if (!STUDIO_IMAGE_NAME_RE.test(filename)) {
              throw new HttpError(
                400,
                'Некорректное имя файла изображения. Используйте a-z, 0-9, дефис, подчёркивание и расширение webp/png/jpg/jpeg/svg.',
              );
            }
            const rawBase64 = asCleanString(body.base64).replace(/^data:[^;]+;base64,/, '');
            if (!rawBase64) {
              throw new HttpError(400, 'Пустое тело изображения.');
            }
            const buf = Buffer.from(rawBase64, 'base64');
            if (buf.length === 0 || buf.length > IMAGE_DECODED_LIMIT) {
              throw new HttpError(413, 'Размер изображения превышает 5 МБ.');
            }
            const ext = path.extname(filename).slice(1).toLowerCase();
            if (!isValidImageSignature(ext, buf)) {
              throw new HttpError(400, 'Содержимое файла не соответствует формату изображения или SVG содержит небезопасные элементы.');
            }

            const targetDir = resolveSafeChild(imagesDir, disciplineId);
            fs.mkdirSync(targetDir, {recursive: true});
            const destPath = resolveSafeChild(targetDir, filename);
            writeFileAtomic(destPath, buf);
            return sendJson(res, 201, {
              ok: true,
              src: `/images/${disciplineId}/${filename}`,
              sizeBytes: buf.length,
            });
          }

          // 10b. GET /__studio_api/audio/status/:disciplineId & POST /__studio_api/audio/generate/:disciplineId
          const execFileAsync = (
            bin: string,
            args: string[],
            timeoutMs: number,
          ): Promise<{stdout: string; stderr: string}> =>
            new Promise((resolve, reject) => {
              execFile(
                bin,
                args,
                {
                  cwd: rootDir,
                  shell: false,
                  timeout: timeoutMs,
                  maxBuffer: 4 * 1024 * 1024,
                  encoding: 'utf8',
                },
                (err, stdout, stderr) => {
                  if (err) {
                    const wrapped = err as Error & {stdout?: string; stderr?: string};
                    wrapped.stdout = String(stdout ?? '');
                    wrapped.stderr = String(stderr ?? '');
                    reject(wrapped);
                    return;
                  }
                  resolve({stdout: String(stdout ?? ''), stderr: String(stderr ?? '')});
                },
              );
            });

          const probePythonEnv = async (): Promise<{
            pythonAvailable: boolean;
            pythonBin: string | null;
            edgeTtsInstalled: boolean;
          }> => {
            for (const candidate of ['python3', 'python']) {
              try {
                await execFileAsync(candidate, ['--version'], 5000);
                let edgeTtsInstalled = false;
                try {
                  await execFileAsync(candidate, ['-c', 'import edge_tts'], 6000);
                  edgeTtsInstalled = true;
                } catch {
                  edgeTtsInstalled = false;
                }
                return {pythonAvailable: true, pythonBin: candidate, edgeTtsInstalled};
              } catch {
                // try next candidate
              }
            }
            return {pythonAvailable: false, pythonBin: null, edgeTtsInstalled: false};
          };

          const readAudioStatusForDiscipline = async (disciplineId: string) => {
            if (!STUDIO_DISCIPLINE_ID_RE.test(disciplineId)) {
              throw new HttpError(400, 'Некорректный ID дисциплины.');
            }
            const env = await probePythonEnv();
            let totalQuestions = 0;
            try {
              const loc = getDisciplineLocation(disciplineId);
              if (loc.format === 'folder') {
                const assembled = loadDisciplineFromDirectory(loc.targetPath, disciplineId);
                totalQuestions = Array.isArray(assembled?.questions)
                  ? (assembled.questions as unknown[]).length
                  : 0;
              } else {
                const parsed = JSON.parse(fs.readFileSync(loc.targetPath, 'utf8')) as {
                  questions?: unknown;
                };
                totalQuestions = Array.isArray(parsed.questions) ? parsed.questions.length : 0;
              }
            } catch {
              totalQuestions = 0;
            }

            let voicedIds: string[] = [];
            let voice: string | null = null;
            let updatedAt: string | null = null;
            try {
              const manifestPath = resolveSafeChild(
                rootDir,
                'public',
                'audio',
                disciplineId,
                'manifest.json',
              );
              if (fs.existsSync(manifestPath)) {
                const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
                  voice?: unknown;
                  updatedAt?: unknown;
                  items?: Record<string, unknown>;
                };
                if (manifest.items && typeof manifest.items === 'object') {
                  voicedIds = Object.keys(manifest.items);
                }
                voice = typeof manifest.voice === 'string' ? manifest.voice : null;
                updatedAt = typeof manifest.updatedAt === 'string' ? manifest.updatedAt : null;
              }
            } catch {
              voicedIds = [];
            }

            return {
              disciplineId,
              pythonAvailable: env.pythonAvailable,
              pythonBin: env.pythonBin,
              edgeTtsInstalled: env.edgeTtsInstalled,
              voicedCount: voicedIds.length,
              totalQuestions,
              voicedIds,
              voice,
              updatedAt,
            };
          };

          const audioStatusMatch = /^\/__studio_api\/audio\/status\/([^/]+)$/.exec(pathname);
          if (method === 'GET' && audioStatusMatch) {
            const disciplineId = decodeURIComponent(audioStatusMatch[1]);
            const status = await readAudioStatusForDiscipline(disciplineId);
            return sendJson(res, 200, status);
          }

          const audioGenMatch = /^\/__studio_api\/audio\/generate\/([^/]+)$/.exec(pathname);
          if (method === 'POST' && audioGenMatch) {
            const disciplineId = decodeURIComponent(audioGenMatch[1]);
            if (!STUDIO_DISCIPLINE_ID_RE.test(disciplineId)) {
              throw new HttpError(400, 'Некорректный ID дисциплины.');
            }
            const body = await readJsonBody<{questionId?: unknown}>(req, 4096);
            const rawQid = asCleanString(body.questionId);
            if (rawQid && !/^[a-zA-Z0-9_-]{1,64}$/.test(rawQid)) {
              throw new HttpError(400, 'Некорректный ID билета.');
            }

            const statusBefore = await readAudioStatusForDiscipline(disciplineId);
            if (!statusBefore.pythonAvailable || !statusBefore.pythonBin) {
              return sendJson(res, 400, {
                ok: false,
                error: 'Python не найден в системе.',
                installHint: 'Установите Python 3.9+ и выполните: pip install edge-tts',
                output: '',
                status: statusBefore,
              });
            }
            if (!statusBefore.edgeTtsInstalled) {
              return sendJson(res, 400, {
                ok: false,
                error: 'Пакет edge-tts не установлен.',
                installHint: 'Установите один раз: pip install edge-tts',
                output: '',
                status: statusBefore,
              });
            }

            const scriptPath = resolveSafeChild(rootDir, 'scripts', 'generate-audio.py');
            if (!fs.existsSync(scriptPath)) {
              throw new HttpError(500, 'Не найден scripts/generate-audio.py.');
            }
            const args = [scriptPath, disciplineId];
            if (rawQid) {
              args.push('--only', rawQid);
            }

            try {
              const result = await execFileAsync(statusBefore.pythonBin, args, 180000);
              const statusAfter = await readAudioStatusForDiscipline(disciplineId);
              return sendJson(res, 200, {
                ok: true,
                output: [result.stdout, result.stderr].filter(Boolean).join('\n').trim(),
                status: statusAfter,
              });
            } catch (err) {
              const statusAfter = await readAudioStatusForDiscipline(disciplineId);
              const e = err as {stdout?: string; stderr?: string; message?: string};
              const detail = [e.stderr, e.stdout, e.message].filter(Boolean).join('\n').trim();
              return sendJson(res, 500, {
                ok: false,
                error: detail || 'Ошибка генерации аудио.',
                installHint: detail.includes('edge_tts') || detail.includes('edge-tts')
                  ? 'Установите один раз: pip install edge-tts'
                  : undefined,
                output: detail,
                status: statusAfter,
              });
            }
          }

          // 11a. GET /__studio_api/git/status
          if (method === 'GET' && pathname === '/__studio_api/git/status') {
            return sendJson(res, 200, getGitStatus());
          }

          // 11b. POST /__studio_api/git/fetch
          if (method === 'POST' && pathname === '/__studio_api/git/fetch') {
            if (!hasGitRepo()) {
              return sendJson(res, 200, getGitStatus());
            }
            try {
              runGit(['fetch', '--prune'], 15000);
            } catch (err) {
              return sendJson(res, 502, {
                ok: false,
                error: `Не удалось свериться с GitHub: ${getGitErrorMessage(err)}`,
                status: getGitStatus(),
              });
            }
            return sendJson(res, 200, {ok: true, status: getGitStatus()});
          }

          // 11c. POST /__studio_api/git/pull
          if (method === 'POST' && pathname === '/__studio_api/git/pull') {
            if (!hasGitRepo()) {
              throw new HttpError(400, 'Репозиторий Git не найден.');
            }
            try {
              const output = runGit(['pull', '--rebase', '--autostash'], 30000).trim();
              invalidateDisciplineModules(server, undefined, true);
              return sendJson(res, 200, {ok: true, output, status: getGitStatus()});
            } catch (err) {
              safeAbortRebase();
              return sendJson(res, 409, {
                ok: false,
                conflict: true,
                error: `Не удалось автоматически подтянуть обновления (${getGitErrorMessage(err)}). Выполнен безопасный откат rebase.`,
                status: getGitStatus(),
              });
            }
          }

          // 11d. POST /__studio_api/git/restore
          if (method === 'POST' && pathname === '/__studio_api/git/restore') {
            if (!hasGitRepo()) {
              throw new HttpError(400, 'Репозиторий Git не найден.');
            }
            const body = await readJsonBody<{filePath?: unknown}>(req, 4096);
            const rel = asCleanString(body.filePath).replace(/\\/g, '/');
            if (
              !rel ||
              rel.startsWith('/') ||
              rel.startsWith('-') ||
              rel.includes('\0') ||
              rel.split('/').includes('..') ||
              !(
                rel === 'src/data/library.json' ||
                rel.startsWith('src/data/disciplines/') ||
                rel.startsWith('public/images/') ||
                rel.startsWith('public/audio/')
              )
            ) {
              throw new HttpError(400, 'Восстановление разрешено только для src/data/library.json, src/data/disciplines/, public/images/ и public/audio/.');
            }
            const absPath = resolveSafeChild(rootDir, rel);
            if (fs.existsSync(absPath) && fs.statSync(absPath).isFile()) {
              createBackup(backupsDir, rootDir, absPath, 'pre-git-restore');
            }
            try {
              runGit(['checkout', 'HEAD', '--', rel], 15000);
            } catch (err) {
              throw new HttpError(400, `Не удалось восстановить файл из Git: ${getGitErrorMessage(err)}`);
            }
            if (rel === 'src/data/library.json' || rel.startsWith('src/data/disciplines/')) {
              invalidateDisciplineModules(server, undefined, true);
            }
            return sendJson(res, 200, {ok: true, status: getGitStatus()});
          }

          // 11e. POST /__studio_api/git/commit
          if (method === 'POST' && pathname === '/__studio_api/git/commit') {
            if (!hasGitRepo()) {
              throw new HttpError(400, 'Репозиторий Git не найден.');
            }
            const body = await readJsonBody<{message?: unknown; push?: unknown}>(req, 8192);
            const rawMessage = asCleanString(body.message).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
            const shouldPush = Boolean(body.push);
            if (rawMessage.length < 1 || rawMessage.length > 120) {
              throw new HttpError(400, 'Комментарий к коммиту должен содержать от 1 до 120 символов.');
            }

            const stageTargets = ['src/data/disciplines', 'src/data/library.json', 'public/images', 'public/audio'].filter((p) =>
              fs.existsSync(path.join(rootDir, p)),
            );
            if (stageTargets.length > 0) {
              runGit(['add', '-A', '--', ...stageTargets], 15000);
            }

            const staged = runGit(['diff', '--cached', '--name-only'], 10000).trim();
            let commitSummary = '';
            if (staged.length > 0) {
              try {
                commitSummary = runGit(['commit', '-m', rawMessage], 15000).trim();
              } catch (err) {
                throw new HttpError(500, `Не удалось создать коммит: ${getGitErrorMessage(err)}`);
              }
            } else {
              const currentStatus = getGitStatus();
              if (!shouldPush || currentStatus.ahead === 0) {
                return sendJson(res, 200, {
                  ok: false,
                  commitSummary: '',
                  pulled: false,
                  pushed: false,
                  status: currentStatus,
                  error: 'Нет изменённых файлов материалов для коммита.',
                });
              }
            }

            let pulled = false;
            let pushed = false;

            if (shouldPush) {
              const midStatus = getGitStatus();
              if (midStatus.upstream) {
                try {
                  runGit(['pull', '--rebase', '--autostash'], 30000);
                  pulled = true;
                  invalidateDisciplineModules(server, undefined, true);
                } catch (err) {
                  safeAbortRebase();
                  return sendJson(res, 409, {
                    ok: false,
                    conflict: true,
                    commitSummary,
                    pulled: false,
                    pushed: false,
                    status: getGitStatus(),
                    error: `Конфликт при синхронизации с GitHub перед отправкой (${getGitErrorMessage(err)}). Выполнен безопасный откат rebase, локальный коммит сохранён.`,
                  });
                }
              }

              try {
                runGit(['push'], 30000);
                pushed = true;
              } catch (err) {
                return sendJson(res, 502, {
                  ok: false,
                  commitSummary,
                  pulled,
                  pushed: false,
                  status: getGitStatus(),
                  error: `Коммит сохранён локально, но отправка не удалась: ${getGitErrorMessage(err)}`,
                });
              }
            }

            return sendJson(res, 200, {
              ok: true,
              commitSummary,
              pulled,
              pushed,
              status: getGitStatus(),
            });
          }

          throw new HttpError(404, `Неизвестный endpoint: ${pathname}`);
        } catch (err) {
          if (err instanceof HttpError) {
            return sendJson(res, err.status, {ok: false, error: err.message});
          }
          const message = err instanceof Error ? err.message : 'Внутренняя ошибка Studio API.';
          return sendJson(res, 500, {ok: false, error: message});
        }
      });
    },
  };
}
