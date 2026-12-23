export interface PowChallenge {
  nonce: string;
  difficulty: number;
  exp: number;
  sig: string;
}

export interface PowSolution extends PowChallenge {
  counter: number;
}

function countLeadingZeroBits(bytes: Uint8Array): number {
  let bits = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes[i];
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

/**
 * Fetches an HMAC-signed Proof-of-Work challenge from /api/sync?challenge=1.
 */
export async function fetchPowChallenge(): Promise<
  { ok: true; challenge: PowChallenge } | { ok: false; unconfigured?: boolean; error: string }
> {
  try {
    const res = await fetch('/api/sync?challenge=1', { cache: 'no-store' });
    if (res.status === 503 || res.status === 404) {
      return {
        ok: false,
        unconfigured: true,
        error:
          res.status === 404
            ? 'Облачный сервер недоступен в этом режиме. Используйте вкладку «Офлайн-перенос».'
            : 'Облачный Redis пока не подключён в Vercel. Используйте вкладку «Офлайн-перенос».',
      };
    }
    if (res.status === 429) {
      return {
        ok: false,
        error: 'Слишком много попыток. Повторите через минуту.',
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: 'Не удалось подготовить проверку безопасности.',
      };
    }
    const json = (await res.json()) as Partial<PowChallenge>;
    if (
      typeof json.nonce !== 'string' ||
      typeof json.difficulty !== 'number' ||
      typeof json.exp !== 'number' ||
      typeof json.sig !== 'string'
    ) {
      return { ok: false, error: 'Некорректный ответ проверки безопасности.' };
    }
    return {
      ok: true,
      challenge: {
        nonce: json.nonce,
        difficulty: json.difficulty,
        exp: json.exp,
        sig: json.sig,
      },
    };
  } catch {
    return {
      ok: false,
      error: 'Нет соединения с сервером синхронизации.',
    };
  }
}

/**
 * Solves a SHA-256 Proof-of-Work challenge asynchronously using Web Crypto,
 * yielding to the main thread every 500 iterations so the UI never freezes.
 */
export async function solvePowChallenge(challenge: PowChallenge): Promise<PowSolution> {
  const encoder = new TextEncoder();
  let counter = 0;

  while (counter < 10_000_000) {
    const input = encoder.encode(`${challenge.nonce}:${counter}`);
    const hashBuffer = await crypto.subtle.digest('SHA-256', input);
    const bytes = new Uint8Array(hashBuffer);
    if (countLeadingZeroBits(bytes) >= challenge.difficulty) {
      return { ...challenge, counter };
    }
    counter += 1;
    if (counter % 500 === 0) {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    }
  }

  throw new Error('PoW search exceeded iteration bound');
}
