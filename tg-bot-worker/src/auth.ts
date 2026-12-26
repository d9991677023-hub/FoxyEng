export interface TelegramInitDataUser {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export type VerifyInitDataResult =
  | {
      ok: true;
      user: TelegramInitDataUser;
      authDate: number;
    }
  | {
      ok: false;
      error: string;
    };

const DEFAULT_MAX_AGE_SECONDS = 24 * 60 * 60;
const MAX_FUTURE_SKEW_SECONDS = 300;
const textEncoder = new TextEncoder();

function hexToBytes(hex: string): Uint8Array | null {
  const normalized = hex.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(normalized)) {
    return null;
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) {
    out[i] = parseInt(normalized.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

async function hmacSha256Raw(keyBytes: Uint8Array, dataBytes: Uint8Array): Promise<Uint8Array> {
  const keyBuf = keyBytes.buffer.slice(
    keyBytes.byteOffset,
    keyBytes.byteOffset + keyBytes.byteLength
  ) as ArrayBuffer;
  const dataBuf = dataBytes.buffer.slice(
    dataBytes.byteOffset,
    dataBytes.byteOffset + dataBytes.byteLength
  ) as ArrayBuffer;
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBuf,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, dataBuf);
  return new Uint8Array(signature);
}

/**
 * Криптографическая проверка Telegram WebApp initData по официальной спецификации:
 * 1. Разбор URLSearchParams, извлечение hash, сортировка пар key=value через \n.
 * 2. secretKey = HMAC_SHA256("WebAppData", BOT_TOKEN).
 * 3. Проверка HMAC_SHA256(secretKey, dataCheckString) и свежести auth_date (<= 24 часов).
 */
export async function verifyTelegramInitData(
  initData: string,
  botToken: string,
  options?: { maxAgeSeconds?: number; nowMs?: number }
): Promise<VerifyInitDataResult> {
  const trimmedData = initData.trim();
  const trimmedToken = botToken.trim();
  if (!trimmedData || !trimmedToken) {
    return { ok: false, error: 'Missing initData or bot token' };
  }

  const params = new URLSearchParams(trimmedData);
  const hashHex = params.get('hash');
  if (!hashHex) {
    return { ok: false, error: 'Missing hash' };
  }
  const expectedHashBytes = hexToBytes(hashHex);
  if (!expectedHashBytes) {
    return { ok: false, error: 'Malformed hash' };
  }

  const authDateRaw = params.get('auth_date');
  const authDate = authDateRaw ? Number(authDateRaw) : NaN;
  if (!Number.isFinite(authDate) || authDate <= 0) {
    return { ok: false, error: 'Invalid auth_date' };
  }

  const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  const maxAgeSeconds = options?.maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS;
  if (nowSec - authDate > maxAgeSeconds) {
    return { ok: false, error: 'initData expired' };
  }
  if (authDate - nowSec > MAX_FUTURE_SKEW_SECONDS) {
    return { ok: false, error: 'auth_date is in the future' };
  }

  const pairs: Array<[string, string]> = [];
  for (const [key, value] of params.entries()) {
    if (key !== 'hash') {
      pairs.push([key, value]);
    }
  }
  pairs.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const dataCheckString = pairs.map(([k, v]) => `${k}=${v}`).join('\n');

  const secretKey = await hmacSha256Raw(
    textEncoder.encode('WebAppData'),
    textEncoder.encode(trimmedToken)
  );
  const calculatedBytes = await hmacSha256Raw(
    secretKey,
    textEncoder.encode(dataCheckString)
  );

  if (!timingSafeEqualBytes(calculatedBytes, expectedHashBytes)) {
    return { ok: false, error: 'Invalid signature' };
  }

  const userRaw = params.get('user');
  if (!userRaw) {
    return { ok: false, error: 'Missing user payload' };
  }

  let parsedUser: unknown;
  try {
    parsedUser = JSON.parse(userRaw);
  } catch {
    return { ok: false, error: 'Malformed user JSON' };
  }

  if (!parsedUser || typeof parsedUser !== 'object') {
    return { ok: false, error: 'Invalid user object' };
  }

  const candidate = parsedUser as Partial<TelegramInitDataUser>;
  if (typeof candidate.id !== 'number' || !Number.isInteger(candidate.id) || candidate.id <= 0) {
    return { ok: false, error: 'Invalid user.id' };
  }

  return {
    ok: true,
    authDate,
    user: {
      id: candidate.id,
      first_name: typeof candidate.first_name === 'string' ? candidate.first_name : undefined,
      last_name: typeof candidate.last_name === 'string' ? candidate.last_name : undefined,
      username: typeof candidate.username === 'string' ? candidate.username : undefined,
      language_code:
        typeof candidate.language_code === 'string' ? candidate.language_code : undefined,
    },
  };
}

/**
 * Постоянное по времени сравнение заголовка X-Telegram-Bot-Api-Secret-Token с WEBHOOK_SECRET.
 */
export async function verifyWebhookSecret(
  headerValue: string | null,
  expectedSecret: string | undefined
): Promise<boolean> {
  if (!headerValue || !expectedSecret) {
    return false;
  }
  const [aHash, bHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', textEncoder.encode(headerValue)),
    crypto.subtle.digest('SHA-256', textEncoder.encode(expectedSecret)),
  ]);
  return timingSafeEqualBytes(new Uint8Array(aHash), new Uint8Array(bHash));
}

export function corsHeaders(request: Request, allowedOriginRaw: string | undefined): Record<string, string> {
  const configured = (allowedOriginRaw || '').trim().replace(/\/+$/, '');
  const reqOrigin = request.headers.get('Origin') || '';
  const allowOrigin =
    configured === '*'
      ? '*'
      : reqOrigin && reqOrigin === configured
        ? reqOrigin
        : configured || '*';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Telegram-Init-Data',
    Vary: 'Origin',
  };
}

export function jsonResponse(
  body: unknown,
  status: number,
  request: Request,
  allowedOriginRaw: string | undefined
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(request, allowedOriginRaw),
    },
  });
}
