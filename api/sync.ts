// Minimal structural types so `npx tsc --noEmit` works without `@vercel/node`.
interface ApiRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface ApiResponse {
  status(code: number): ApiResponse;
  setHeader(name: string, value: string): ApiResponse;
  json(payload: unknown): void;
}

const SYNC_ID_RE = /^[A-Z]{2}-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4,6}$/;
const MAX_BODY_BYTES = 16 * 1024;
const TTL_SECONDS = 15552000; // 180 days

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

function normalizeId(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

async function redisCommand(
  config: { url: string; token: string },
  command: string[],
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

function sanitizePayload(raw: unknown): {
  questionStatuses: Record<string, 'learning' | 'mastered'>;
  masteredFlashcardIds: string[];
  updatedAt: string;
} | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const rawStatuses = obj.questionStatuses;
  const questionStatuses: Record<string, 'learning' | 'mastered'> = {};
  if (rawStatuses && typeof rawStatuses === 'object' && !Array.isArray(rawStatuses)) {
    for (const [k, v] of Object.entries(rawStatuses as Record<string, unknown>)) {
      if (typeof k === 'string' && k.length <= 24 && (v === 'learning' || v === 'mastered')) {
        questionStatuses[k] = v;
      }
    }
  }
  const masteredFlashcardIds = Array.isArray(obj.masteredFlashcardIds)
    ? obj.masteredFlashcardIds
        .filter((x): x is string => typeof x === 'string' && x.length <= 24)
        .slice(0, 100)
    : [];
  const updatedAt =
    typeof obj.updatedAt === 'string' && obj.updatedAt.length <= 40
      ? obj.updatedAt
      : new Date().toISOString();

  return { questionStatuses, masteredFlashcardIds, updatedAt };
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  const config = getRedisConfig();
  if (!config) {
    res.status(503).json({
      configured: false,
      error: 'Upstash Redis не настроен. Задайте UPSTASH_REDIS_REST_URL и UPSTASH_REDIS_REST_TOKEN в Vercel.',
    });
    return;
  }

  if (req.method === 'GET') {
    const rawId = Array.isArray(req.query?.id) ? req.query?.id[0] : req.query?.id;
    const id = normalizeId(rawId);
    if (!SYNC_ID_RE.test(id)) {
      res.status(400).json({ error: 'Некорректный формат ID (ожидается, например, TO-7K4M).' });
      return;
    }

    try {
      const response = await redisCommand(config, ['GET', `tobilets:${id}`]);
      if (!response.ok) {
        res.status(502).json({ error: 'Ошибка обращения к хранилищу.' });
        return;
      }
      if (typeof response.result !== 'string') {
        res.status(404).json({ error: 'Прогресс с таким ID не найден.' });
        return;
      }
      const parsed = JSON.parse(response.result);
      const data = sanitizePayload(parsed);
      if (!data) {
        res.status(404).json({ error: 'Данные повреждены или отсутствуют.' });
        return;
      }
      res.status(200).json({ id, data });
    } catch {
      res.status(502).json({ error: 'Сбой соединения с облачным хранилищем.' });
    }
    return;
  }

  if (req.method === 'POST') {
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

    const serializedCheck = JSON.stringify(parsedBody);
    if (new TextEncoder().encode(serializedCheck).length > MAX_BODY_BYTES) {
      res.status(413).json({ error: 'Размер данных превышает 16 КБ.' });
      return;
    }

    const payloadObj = parsedBody as Record<string, unknown>;
    const id = normalizeId(payloadObj.id);
    if (!SYNC_ID_RE.test(id)) {
      res.status(400).json({ error: 'Некорректный формат ID.' });
      return;
    }

    const cleanData = sanitizePayload(payloadObj.data);
    if (!cleanData) {
      res.status(400).json({ error: 'Некорректная структура прогресса.' });
      return;
    }

    try {
      const encoded = JSON.stringify(cleanData);
      const response = await redisCommand(config, [
        'SET',
        `tobilets:${id}`,
        encoded,
        'EX',
        String(TTL_SECONDS),
      ]);
      if (!response.ok) {
        res.status(502).json({ error: 'Не удалось сохранить прогресс в облаке.' });
        return;
      }
      res.status(200).json({ ok: true, id, updatedAt: cleanData.updatedAt });
    } catch {
      res.status(502).json({ error: 'Сбой соединения с облачным хранилищем.' });
    }
    return;
  }

  res.status(405).json({ error: 'Метод не поддерживается.' });
}
