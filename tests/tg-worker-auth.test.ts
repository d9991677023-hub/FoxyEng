import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyTelegramInitData, verifyWebhookSecret } from '../tg-bot-worker/src/auth';
import {
  QUIZ_BANK,
  checkQuizAnswer,
  pickRandomQuizQuestion,
} from '../tg-bot-worker/src/quiz';

const TEST_BOT_TOKEN = '123456789:AAH_test_bot_token_for_foxyeng_signing';

function signTelegramInitData(
  fields: Record<string, string>,
  botToken: string = TEST_BOT_TOKEN
): string {
  const entries = Object.entries(fields).sort((a, b) =>
    a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0
  );
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const params = new URLSearchParams();
  for (const [k, v] of entries) {
    params.set(k, v);
  }
  params.set('hash', hash);
  return params.toString();
}

describe('tg-bot-worker HMAC-SHA256 initData verification & webhook auth', () => {
  it('accepts a validly signed initData payload and returns user.id', async () => {
    const nowMs = Date.UTC(2026, 11, 26, 12, 0, 0);
    const authDateSec = Math.floor(nowMs / 1000) - 60;
    const initData = signTelegramInitData({
      auth_date: String(authDateSec),
      query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
      user: JSON.stringify({ id: 987654321, first_name: 'Foxy', username: 'foxy_tester' }),
    });

    const result = await verifyTelegramInitData(initData, TEST_BOT_TOKEN, { nowMs });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.user.id).toBe(987654321);
      expect(result.user.username).toBe('foxy_tester');
      expect(result.authDate).toBe(authDateSec);
    }
  });

  it('rejects initData if any field is tampered with after signing', async () => {
    const nowMs = Date.UTC(2026, 11, 26, 12, 0, 0);
    const authDateSec = Math.floor(nowMs / 1000) - 30;
    const initData = signTelegramInitData({
      auth_date: String(authDateSec),
      query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
      user: JSON.stringify({ id: 111222333, first_name: 'Alice' }),
    });

    const tampered = new URLSearchParams(initData);
    tampered.set('user', JSON.stringify({ id: 999999999, first_name: 'Mallory' }));

    const result = await verifyTelegramInitData(tampered.toString(), TEST_BOT_TOKEN, { nowMs });
    expect(result.ok).toBe(false);
  });

  it('rejects expired initData older than 24 hours', async () => {
    const nowMs = Date.UTC(2026, 11, 26, 12, 0, 0);
    const expiredAuthDate = Math.floor(nowMs / 1000) - (24 * 60 * 60 + 10);
    const initData = signTelegramInitData({
      auth_date: String(expiredAuthDate),
      user: JSON.stringify({ id: 42 }),
    });

    const result = await verifyTelegramInitData(initData, TEST_BOT_TOKEN, { nowMs });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toMatch(/expired/i);
    }
  });

  it('validates webhook secret header securely', async () => {
    expect(await verifyWebhookSecret('my-secret-123', 'my-secret-123')).toBe(true);
    expect(await verifyWebhookSecret('wrong-secret', 'my-secret-123')).toBe(false);
    expect(await verifyWebhookSecret(null, 'my-secret-123')).toBe(false);
    expect(await verifyWebhookSecret('my-secret-123', '')).toBe(false);
  });
});

describe('tg-bot-worker built-in mini-quiz bank', () => {
  it('contains 15 well-formed A2-B2 questions with 3 options and Russian explanations', () => {
    expect(QUIZ_BANK).toHaveLength(15);
    const ids = new Set<string>();

    for (const q of QUIZ_BANK) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);
      expect(q.options).toHaveLength(3);
      expect([0, 1, 2]).toContain(q.correctIndex);
      expect(q.promptEn).toContain('___');
      expect(q.explanationRu.trim().length).toBeGreaterThan(10);
      // Telegram callback_data limit is 64 bytes
      expect(Buffer.byteLength(`quiz:ans:${q.id}:2`, 'utf8')).toBeLessThanOrEqual(64);
    }
  });

  it('picks a random question avoiding excludeId and verifies answers accurately', () => {
    const picked = pickRandomQuizQuestion('q01', () => 0);
    expect(picked.id).not.toBe('q01');

    const first = QUIZ_BANK[0]!;
    const correctRes = checkQuizAnswer(first.id, first.correctIndex);
    expect(correctRes?.isCorrect).toBe(true);
    expect(correctRes?.correctOption).toBe(first.options[first.correctIndex]);

    const wrongIdx = (first.correctIndex + 1) % 3;
    const wrongRes = checkQuizAnswer(first.id, wrongIdx);
    expect(wrongRes?.isCorrect).toBe(false);

    expect(checkQuizAnswer('nonexistent', 0)).toBeNull();
  });
});
