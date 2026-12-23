import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// Minimal structural types so TypeScript 7 compiles cleanly without `@vercel/node` or `vite/client`.
interface ApiRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  setHeader(name: string, value: string): ApiResponse;
  json(payload: unknown): void;
  end(): void;
}

interface DisciplineProgressV2 {
  questionStatuses: Record<string, 'learning' | 'mastered'>;
  masteredFlashcardIds: string[];
}

export interface StoredProgressV2 {
  schemaVersion: 2;
  rev: number;
  updatedAt: number;
  disciplines: Record<string, DisciplineProgressV2>;
}

const SYNC_ID_NEW_RE = /^[A-Z]{2}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/;
const SYNC_ID_LEGACY_RE = /^[A-Z]{2}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4,6}$/;
const DISCIPLINE_ID_RE = /^[a-z0-9-]{2,40}$/;
const QUESTION_KEY_RE = /^q\d{1,3}$/;
const FLASHCARD_ID_RE = /^[a-zA-Z0-9_-]{1,40}$/;
const NONCE_HEX_RE = /^[a-f0-9]{32}$/i;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const MAX_BODY_BYTES = 16 * 1024;
const TTL_SECONDS = 15552000; // 180 days
const RATE_WINDOW_SECONDS = 60;
const RATE_LIMIT_DEFAULT = 30;
const RATE_LIMIT_CHALLENGE = 15;
const CREATE_LIMIT_10M = 3;
const CREATE_WINDOW_10M = 10 * 60;
const CREATE_LIMIT_24H = 10;
const CREATE_WINDOW_24H = 24 * 60 * 60;
const CREATE_LIMIT_GLOBAL_1H = 300;
const CREATE_WINDOW_GLOBAL_1H = 60 * 60;
const POW_DIFFICULTY = 16;
const POW_TTL_SECONDS = 180;
const MAX_REV = 1_000_000;
const DEFAULT_DISCIPLINE = 'mdk-01-01';

function getHeader(req: ApiRequest, name: string): string {
  const value = req.headers?.[name.toLowerCase()] ?? req.headers?.[name];
  if (Array.isArray(value)) return value[0] ?? '';
  return typeof value === 'string' ? value : '';
}

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL ??
    process.env.KV_REST_API_URL ??
    '';
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ??
    process.env.KV_REST_API_TOKEN ??
    '';
  if (!url || !token) {
    return null;
  }
  return {
    url: url.replace(/\/+$/, ''),
    token,
  };
}

function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

function sha256Bytes(input: string): Buffer {
  return createHash('sha256').update(input).digest();
}

function getPowSecret(config: { token: string }): string {
  const pepper = process.env.SYNC_PEPPER?.trim();
  if (pepper) return sha256Hex(`studium-pow:${pepper}`);
  return sha256Hex(`studium-pow:${config.token}`);
}

function signPowChallenge(secret: string, nonce: string, difficulty: number, exp: number): string {
  return createHmac('sha256', secret)
    .update(`${nonce}:${difficulty}:${exp}`)
    .digest('hex');
}

function countLeadingZeroBits(buf: Buffer): number {
  let bits = 0;
  for (let i = 0; i < buf.length; i += 1) {
    const byte = buf[i];
    if (byte === 0) {
      bits += 8;
      continue;
    }
    for (let bit = 7; bit >= 0; bit -= 1) {
      if ((byte & (1 << bit)) === 0) bits += 1;
      else return bits;
    }
  }
  return bits;
}

export function verifyPowSolution(
  nonce: string,
  counter: number,
  difficulty: number,
): boolean {
  if (!NONCE_HEX_RE.test(nonce)) return false;
  if (!Number.isInteger(counter) || counter < 0 || counter > 50_000_000) return false;
  if (!Number.isInteger(difficulty) || difficulty < 1 || difficulty > 28) return false;
  const digest = sha256Bytes(`${nonce}:${counter}`);
  return countLeadingZeroBits(digest) >= difficulty;
}

function hashSyncIdKey(normalizedId: string): string {
  const pepper = process.env.SYNC_PEPPER ?? '';
  return `sync:v2:${sha256Hex(`${pepper}:${normalizedId}`)}`;
}

function normalizeId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  const compact = cleaned.match(/^([A-Z]{2})-?([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4})-?([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4})$/);
  if (compact) {
    return `${compact[1]}-${compact[2]}-${compact[3]}`;
  }
  return cleaned;
}

export function isValidSyncIdFormat(id: string): boolean {
  return SYNC_ID_NEW_RE.test(id) || SYNC_ID_LEGACY_RE.test(id);
}

function isOriginAllowed(req: ApiRequest): boolean {
  const origin = getHeader(req, 'origin');
  if (!origin) {
    return true;
  }
  let originHost = '';
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    return false;
  }

  const host = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host');
  if (host && originHost === host.split(',')[0].trim().toLowerCase()) {
    return true;
  }

  const vercelUrl = process.env.VERCEL_URL?.trim().toLowerCase();
  if (vercelUrl && originHost === vercelUrl) {
    return true;
  }

  if (
    process.env.NODE_ENV !== 'production' &&
    (originHost.startsWith('localhost:') || originHost.startsWith('127.0.0.1:'))
  ) {
    return true;
  }

  return false;
}

function getRawClientIp(req: ApiRequest): string {
  const forwarded = getHeader(req, 'x-forwarded-for');
  return (
    (forwarded ? forwarded.split(',')[0].trim() : '') ||
    getHeader(req, 'x-real-ip').trim() ||
    ''
  );
}

function getClientIpHash(req: ApiRequest): string {
  const rawIp = getRawClientIp(req) || 'unknown';
  const pepper = process.env.SYNC_PEPPER ?? 'baza-rl';
  return sha256Hex(`${pepper}:ip:${rawIp}`).slice(0, 24);
}

async function redisPipeline(
  config: { url: string; token: string },
  commands: Array<Array<string | number>>,
): Promise<{ ok: boolean; results?: Array<{ result?: unknown }>; status: number }> {
  const res = await fetch(`${config.url}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(commands),
  });
  if (!res.ok) {
    return { ok: false, status: res.status };
  }
  const data = (await res.json()) as Array<{ result?: unknown }>;
  return { ok: true, results: Array.isArray(data) ? data : [], status: res.status };
}

async function redisCommand(
  config: { url: string; token: string },
  command: Array<string | number>,
): Promise<{ ok: boolean; result?: unknown; status: number }> {
  const res = await fetch(config.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(command),
  });
  if (!res.ok) {
    return { ok: false, status: res.status };
  }
  const json = (await res.json()) as { result?: unknown };
  return { ok: true, result: json.result, status: res.status };
}

async function enforceSingleLimit(
  config: { url: string; token: string },
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const res = await redisPipeline(config, [
    ['INCR', key],
    ['EXPIRE', key, windowSeconds, 'NX'],
  ]);
  if (!res.ok) {
    return true;
  }
  const count = Number(res.results?.[0]?.result ?? 0);
  if (count === 1) {
    void redisCommand(config, ['EXPIRE', key, windowSeconds]);
  }
  return count <= limit;
}

async function enforceCreateLimits(
  config: { url: string; token: string },
  ipHash: string,
): Promise<{ allowed: boolean; retryAfter: number; message: string }> {
  const globalOk = await enforceSingleLimit(
    config,
    'rl:global:create1h',
    CREATE_LIMIT_GLOBAL_1H,
    CREATE_WINDOW_GLOBAL_1H,
  );
  if (!globalOk) {
    return {
      allowed: false,
      retryAfter: 600,
      message: 'Сервис временно ограничил создание новых ID. Попробуйте чуть позже.',
    };
  }

  const per10mOk = await enforceSingleLimit(
    config,
    `rl:create10m:${ipHash}`,
    CREATE_LIMIT_10M,
    CREATE_WINDOW_10M,
  );
  if (!per10mOk) {
    return {
      allowed: false,
      retryAfter: 600,
      message: 'Слишком много новых ID с вашего адреса. Подождите 10 минут.',
    };
  }

  const per24hOk = await enforceSingleLimit(
    config,
    `rl:create24h:${ipHash}`,
    CREATE_LIMIT_24H,
    CREATE_WINDOW_24H,
  );
  if (!per24hOk) {
    return {
      allowed: false,
      retryAfter: 3600,
      message: 'Достигнут суточный лимит создания новых ID. Повторите завтра.',
    };
  }

  return { allowed: true, retryAfter: 0, message: '' };
}

async function verifyTurnstileToken(
  token: unknown,
  remoteIp: string,
): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return true; // Optional layer until Cloudflare keys are configured in Vercel
  }
  if (typeof token !== 'string' || token.trim().length < 10 || token.length > 4096) {
    return false;
  }

  const body = new URLSearchParams({
    secret,
    response: token.trim(),
  });
  if (remoteIp) {
    body.set('remoteip', remoteIp);
  }

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  if (!res.ok) {
    return false;
  }
  const data = (await res.json()) as { success?: unknown };
  return data.success === true;
}

export function hasForbiddenKeys(value: unknown, depth = 0): boolean {
  if (depth > 8 || !value || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenKeys(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    if (hasForbiddenKeys((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

function sanitizeDisciplineProgress(raw: unknown): DisciplineProgressV2 | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const questionStatuses: Record<string, 'learning' | 'mastered'> = Object.create(null);

  if (obj.questionStatuses && typeof obj.questionStatuses === 'object' && !Array.isArray(obj.questionStatuses)) {
    let qCount = 0;
    for (const [k, v] of Object.entries(obj.questionStatuses as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k) || !QUESTION_KEY_RE.test(k)) continue;
      if (v === 'learning' || v === 'mastered') {
        questionStatuses[k] = v;
        qCount += 1;
        if (qCount >= 300) break;
      }
    }
  }

  const masteredFlashcardIds: string[] = [];
  if (Array.isArray(obj.masteredFlashcardIds)) {
    const seen = new Set<string>();
    for (const item of obj.masteredFlashcardIds) {
      if (typeof item === 'string' && FLASHCARD_ID_RE.test(item) && !seen.has(item)) {
        seen.add(item);
        masteredFlashcardIds.push(item);
        if (masteredFlashcardIds.length >= 200) break;
      }
    }
  }

  return {
    questionStatuses: { ...questionStatuses },
    masteredFlashcardIds,
  };
}

export function validateAndBuildV2Payload(
  raw: unknown,
  options: { allowLegacy?: boolean } = {},
): StoredProgressV2 | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  if (hasForbiddenKeys(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;

  if (obj.schemaVersion === 2 && obj.disciplines && typeof obj.disciplines === 'object' && !Array.isArray(obj.disciplines)) {
    const revRaw = obj.rev;
    const rev =
      typeof revRaw === 'number' && Number.isInteger(revRaw) && revRaw >= 0 && revRaw <= MAX_REV
        ? revRaw
        : 0;
    const updatedAt =
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
        ? obj.updatedAt
        : Date.now();

    const cleanDisciplines: Record<string, DisciplineProgressV2> = Object.create(null);
    let dCount = 0;
    for (const [discId, discVal] of Object.entries(obj.disciplines as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(discId) || !DISCIPLINE_ID_RE.test(discId)) {
        continue;
      }
      const cleanDisc = sanitizeDisciplineProgress(discVal);
      if (!cleanDisc) continue;
      cleanDisciplines[discId] = cleanDisc;
      dCount += 1;
      if (dCount >= 30) break;
    }

    return {
      schemaVersion: 2,
      rev,
      updatedAt,
      disciplines: { ...cleanDisciplines },
    };
  }

  if (options.allowLegacy && ('questionStatuses' in obj || 'masteredFlashcardIds' in obj)) {
    const migrated = sanitizeDisciplineProgress(obj);
    if (!migrated) return null;
    const ts =
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : typeof obj.updatedAt === 'string'
          ? Date.parse(obj.updatedAt) || Date.now()
          : Date.now();
    return {
      schemaVersion: 2,
      rev: 1,
      updatedAt: ts,
      disciplines: { [DEFAULT_DISCIPLINE]: migrated },
    };
  }

  return null;
}

async function readStoredProgress(
  config: { url: string; token: string },
  normalizedId: string,
): Promise<{ ok: boolean; data: StoredProgressV2 | null; migratedFromLegacy: boolean }> {
  const hashedKey = hashSyncIdKey(normalizedId);
  const v2Res = await redisCommand(config, ['GET', hashedKey]);
  if (!v2Res.ok) {
    return { ok: false, data: null, migratedFromLegacy: false };
  }
  if (typeof v2Res.result === 'string') {
    try {
      const parsed = JSON.parse(v2Res.result);
      const valid = validateAndBuildV2Payload(parsed, { allowLegacy: true });
      return { ok: true, data: valid, migratedFromLegacy: false };
    } catch {
      return { ok: true, data: null, migratedFromLegacy: false };
    }
  }

  const legacyKey = `tobilets:${normalizedId}`;
  const legacyRes = await redisCommand(config, ['GET', legacyKey]);
  if (!legacyRes.ok) {
    return { ok: false, data: null, migratedFromLegacy: false };
  }
  if (typeof legacyRes.result !== 'string') {
    return { ok: true, data: null, migratedFromLegacy: false };
  }

  try {
    const parsed = JSON.parse(legacyRes.result);
    const migrated = validateAndBuildV2Payload(parsed, { allowLegacy: true });
    if (migrated) {
      await redisPipeline(config, [
        ['SET', hashedKey, JSON.stringify(migrated), 'EX', TTL_SECONDS],
        ['DEL', legacyKey],
      ]);
      return { ok: true, data: migrated, migratedFromLegacy: true };
    }
  } catch {
    return { ok: true, data: null, migratedFromLegacy: false };
  }

  return { ok: true, data: null, migratedFromLegacy: false };
}

function setSecurityHeaders(res: ApiResponse): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setSecurityHeaders(res);

  if (req.method === 'OPTIONS') {
    if (!isOriginAllowed(req)) {
      res.status(403).json({ error: 'Запрещённый источник запроса.' });
      return;
    }
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST, OPTIONS');
    res.status(405).json({ error: 'Метод не поддерживается.' });
    return;
  }

  if (!isOriginAllowed(req)) {
    res.status(403).json({ error: 'Кросс-доменный запрос отклонён.' });
    return;
  }

  const config = getRedisConfig();
  if (!config) {
    res.status(503).json({
      configured: false,
      error: 'Облачное хранилище пока не подключено. Используйте офлайн-код или QR.',
    });
    return;
  }

  const ipHash = getClientIpHash(req);

  if (req.method === 'GET') {
    const rawChallenge = Array.isArray(req.query?.challenge)
      ? req.query?.challenge[0]
      : req.query?.challenge;

    // Layer B: issue HMAC-signed SHA-256 Proof-of-Work challenge for creating new IDs
    if (rawChallenge === '1') {
      const challengeOk = await enforceSingleLimit(
        config,
        `rl:challenge:${ipHash}`,
        RATE_LIMIT_CHALLENGE,
        RATE_WINDOW_SECONDS,
      );
      if (!challengeOk) {
        res.setHeader('Retry-After', String(RATE_WINDOW_SECONDS));
        res.status(429).json({ error: 'Слишком много запросов. Повторите через минуту.' });
        return;
      }
      const nonce = randomBytes(16).toString('hex');
      const exp = Date.now() + POW_TTL_SECONDS * 1000;
      const secret = getPowSecret(config);
      const sig = signPowChallenge(secret, nonce, POW_DIFFICULTY, exp);
      res.status(200).json({ nonce, difficulty: POW_DIFFICULTY, exp, sig });
      return;
    }

    const allowed = await enforceSingleLimit(
      config,
      `rl:default:${ipHash}`,
      RATE_LIMIT_DEFAULT,
      RATE_WINDOW_SECONDS,
    );
    if (!allowed) {
      res.setHeader('Retry-After', String(RATE_WINDOW_SECONDS));
      res.status(429).json({ error: 'Слишком много запросов. Повторите через минуту.' });
      return;
    }

    const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
    const id = normalizeId(rawId);
    if (!isValidSyncIdFormat(id)) {
      res.status(400).json({ error: 'Некорректный формат ID. Пример: TO-7K4M-9P2X.' });
      return;
    }

    const rawSinceRev = Array.isArray(req.query?.sinceRev) ? req.query?.sinceRev[0] : req.query?.sinceRev;
    const sinceRev =
      typeof rawSinceRev === 'string' && /^\d{1,7}$/.test(rawSinceRev.trim())
        ? Number.parseInt(rawSinceRev.trim(), 10)
        : null;

    try {
      const readRes = await readStoredProgress(config, id);
      if (!readRes.ok) {
        res.status(502).json({ error: 'Ошибка обращения к хранилищу.' });
        return;
      }
      if (!readRes.data) {
        res.status(404).json({ error: 'Прогресс с таким ID не найден.' });
        return;
      }
      if (sinceRev !== null && readRes.data.rev <= sinceRev) {
        res.status(200).json({ changed: false, rev: readRes.data.rev });
        return;
      }
      res.status(200).json({ changed: true, rev: readRes.data.rev, data: readRes.data });
    } catch {
      res.status(502).json({ error: 'Сбой соединения с облачным хранилищем.' });
    }
    return;
  }

  // POST
  const contentType = getHeader(req, 'content-type').toLowerCase();
  if (contentType && !contentType.includes('application/json')) {
    res.status(415).json({ error: 'Ожидается заголовок Content-Type: application/json.' });
    return;
  }

  let parsedBody: unknown = req.body;
  if (typeof parsedBody === 'string') {
    if (new TextEncoder().encode(parsedBody).length > MAX_BODY_BYTES) {
      res.status(413).json({ error: 'Размер данных превышает 16 КБ.' });
      return;
    }
    try {
      parsedBody = JSON.parse(parsedBody);
    } catch {
      res.status(400).json({ error: 'Некорректный JSON.' });
      return;
    }
  }

  if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
    res.status(400).json({ error: 'Ожидается JSON-объект { id, data }.' });
    return;
  }

  if (hasForbiddenKeys(parsedBody)) {
    res.status(400).json({ error: 'Обнаружены запрещённые ключи в запросе.' });
    return;
  }

  const serializedCheck = JSON.stringify(parsedBody);
  if (new TextEncoder().encode(serializedCheck).length > MAX_BODY_BYTES) {
    res.status(413).json({ error: 'Размер данных превышает 16 КБ.' });
    return;
  }

  const payloadObj = parsedBody as Record<string, unknown>;
  const action = payloadObj.action === 'create' ? 'create' : 'update';

  if (action === 'create') {
    // Honeypot check (real clients always leave this empty/omitted)
    if (typeof payloadObj.website === 'string' && payloadObj.website.trim().length > 0) {
      res.status(400).json({ error: 'Запрос отклонён.' });
      return;
    }

    // Strict per-IP and global create rate limits
    const createLimit = await enforceCreateLimits(config, ipHash);
    if (!createLimit.allowed) {
      res.setHeader('Retry-After', String(createLimit.retryAfter));
      res.status(429).json({ error: createLimit.message });
      return;
    }

    // Layer A: Cloudflare Turnstile verification (active whenever TURNSTILE_SECRET_KEY is configured)
    const turnstileOk = await verifyTurnstileToken(
      payloadObj.turnstileToken,
      getRawClientIp(req),
    );
    if (!turnstileOk) {
      res.status(403).json({ error: 'Подтвердите, что вы не робот, и попробуйте снова.' });
      return;
    }

    // Layer B: HMAC-signed SHA-256 Proof-of-Work + one-time nonce replay guard
    const pow = payloadObj.pow as Record<string, unknown> | undefined;
    if (!pow || typeof pow !== 'object') {
      res.status(403).json({ error: 'Не пройдена антибот-проверка. Попробуйте снова.' });
      return;
    }
    const nonce = typeof pow.nonce === 'string' ? pow.nonce : '';
    const exp = typeof pow.exp === 'number' ? pow.exp : 0;
    const difficulty = typeof pow.difficulty === 'number' ? pow.difficulty : 0;
    const sig = typeof pow.sig === 'string' ? pow.sig : '';
    const counter = typeof pow.counter === 'number' ? pow.counter : -1;

    if (
      !NONCE_HEX_RE.test(nonce) ||
      !Number.isFinite(exp) ||
      exp < Date.now() ||
      difficulty < POW_DIFFICULTY ||
      !/^[a-f0-9]{64}$/i.test(sig)
    ) {
      res.status(403).json({ error: 'Срок антибот-проверки истёк. Повторите создание ID.' });
      return;
    }

    const expectedSig = signPowChallenge(getPowSecret(config), nonce, difficulty, exp);
    const sigBuf = Buffer.from(sig.toLowerCase(), 'hex');
    const expBuf = Buffer.from(expectedSig.toLowerCase(), 'hex');
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      res.status(403).json({ error: 'Недействительная подпись проверки.' });
      return;
    }

    if (!verifyPowSolution(nonce, counter, difficulty)) {
      res.status(403).json({ error: 'Некорректное решение антибот-проверки.' });
      return;
    }

    const usedRes = await redisCommand(config, [
      'SET',
      `pow:used:${nonce.toLowerCase()}`,
      '1',
      'NX',
      'EX',
      POW_TTL_SECONDS,
    ]);
    if (usedRes.ok && usedRes.result !== 'OK') {
      res.status(403).json({ error: 'Эта проверка уже использована. Повторите попытку.' });
      return;
    }
  } else {
    const allowed = await enforceSingleLimit(
      config,
      `rl:default:${ipHash}`,
      RATE_LIMIT_DEFAULT,
      RATE_WINDOW_SECONDS,
    );
    if (!allowed) {
      res.setHeader('Retry-After', String(RATE_WINDOW_SECONDS));
      res.status(429).json({ error: 'Слишком много запросов. Повторите через минуту.' });
      return;
    }
  }

  const id = normalizeId(payloadObj.id);
  if (!isValidSyncIdFormat(id)) {
    res.status(400).json({ error: 'Некорректный формат ID.' });
    return;
  }
  if (action === 'create' && !SYNC_ID_NEW_RE.test(id)) {
    res.status(400).json({ error: 'Новый ID должен иметь формат TO-XXXX-XXXX.' });
    return;
  }

  const cleanData = validateAndBuildV2Payload(payloadObj.data, { allowLegacy: false });
  if (!cleanData) {
    res.status(400).json({ error: 'Некорректная структура прогресса (ожидается schemaVersion: 2).' });
    return;
  }

  const rawBaseRev = payloadObj.baseRev;
  const baseRev =
    typeof rawBaseRev === 'number' && Number.isInteger(rawBaseRev) && rawBaseRev >= 0 && rawBaseRev <= MAX_REV
      ? rawBaseRev
      : null;

  try {
    const existingRes = await readStoredProgress(config, id);
    if (!existingRes.ok) {
      res.status(502).json({ error: 'Ошибка обращения к хранилищу.' });
      return;
    }

    const stored = existingRes.data;
    if (action === 'create' && stored) {
      res.status(409).json({ conflict: true, error: 'Этот ID уже занят. Попробуйте создать новый.' });
      return;
    }

    if (stored && baseRev !== null && stored.rev > baseRev) {
      res.status(409).json({
        conflict: true,
        rev: stored.rev,
        data: stored,
      });
      return;
    }

    const nextRev = Math.min(MAX_REV, (stored?.rev ?? 0) + 1);
    const nextRecord: StoredProgressV2 = {
      schemaVersion: 2,
      rev: nextRev,
      updatedAt: Date.now(),
      disciplines: cleanData.disciplines,
    };

    const hashedKey = hashSyncIdKey(id);
    const saveRes = await redisCommand(config, [
      'SET',
      hashedKey,
      JSON.stringify(nextRecord),
      'EX',
      TTL_SECONDS,
    ]);
    if (!saveRes.ok) {
      res.status(502).json({ error: 'Не удалось сохранить прогресс в облаке.' });
      return;
    }

    res.status(200).json({
      ok: true,
      rev: nextRecord.rev,
      updatedAt: nextRecord.updatedAt,
    });
  } catch {
    res.status(502).json({ error: 'Сбой соединения с облачным хранилищем.' });
  }
}
