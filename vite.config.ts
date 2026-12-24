import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const VIRTUAL_DISCIPLINES_ID = 'virtual:disciplines-manifest';
const RESOLVED_VIRTUAL_DISCIPLINES_ID = '\0' + VIRTUAL_DISCIPLINES_ID;
const DISCIPLINE_ID_RE = /^[a-z0-9-]{2,40}$/;

interface RawTopicLike {
  title?: unknown;
  subtitle?: unknown;
  tags?: unknown;
  kind?: unknown;
}

interface RawDisciplineJson {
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
  questions?: unknown;
  topics?: unknown;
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

function buildDisciplinesManifestCode(disciplinesDir: string): string {
  if (!fs.existsSync(disciplinesDir)) {
    return 'export const DISCIPLINES_MANIFEST = [];\n';
  }

  const files = fs
    .readdirSync(disciplinesDir, {withFileTypes: true})
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json') && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort();

  const records: Array<{order: number; code: string; title: string; json: Record<string, unknown>; fileName: string}> = [];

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
    const rawDisc = parsed.discipline && typeof parsed.discipline === 'object' ? parsed.discipline : {};
    const rawMeta = parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {};

    const rawId = asCleanString(rawDisc.id) || baseName;
    const id = DISCIPLINE_ID_RE.test(rawId) ? rawId : baseName;
    if (!DISCIPLINE_ID_RE.test(id)) {
      continue;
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

    records.push({order, code, title, json: metaObj, fileName});
  }

  records.sort((a, b) => {
    if (a.order !== b.order) return a.order - b.order;
    const byCode = a.code.localeCompare(b.code, 'ru');
    if (byCode !== 0) return byCode;
    return a.title.localeCompare(b.title, 'ru');
  });

  const entries = records.map(({json, fileName}) => {
    const safeImportPath = `/src/data/disciplines/${fileName}`;
    return `  { ...${JSON.stringify(json)}, loader: () => import(${JSON.stringify(safeImportPath)}) }`;
  });

  return `export const DISCIPLINES_MANIFEST = [\n${entries.join(',\n')}\n];\n`;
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
        rel.startsWith('/images/')
      ) {
        continue;
      }
      results.push(rel);
    }
  }
  return results;
}

export default defineConfig(() => {
  const disciplinesDir = path.resolve(__dirname, 'src/data/disciplines');
  return {
    plugins: [
      {
        name: 'studium-disciplines-manifest',
        resolveId(id: string) {
          if (id === VIRTUAL_DISCIPLINES_ID) {
            return RESOLVED_VIRTUAL_DISCIPLINES_ID;
          }
          return null;
        },
        load(id: string) {
          if (id === RESOLVED_VIRTUAL_DISCIPLINES_ID) {
            return buildDisciplinesManifestCode(disciplinesDir);
          }
          return null;
        },
        configureServer(server) {
          if (!server.watcher) {
            return;
          }
          const isDisciplineJson = (filePath: string) => {
            const rel = path.relative(disciplinesDir, filePath);
            return !rel.startsWith('..') && !path.isAbsolute(rel) && rel.endsWith('.json') && !path.basename(rel).startsWith('_');
          };
          const reloadManifest = (filePath: string) => {
            if (!isDisciplineJson(filePath)) return;
            const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_DISCIPLINES_ID);
            if (mod) {
              server.moduleGraph.invalidateModule(mod);
              server.ws.send({type: 'full-reload'});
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
