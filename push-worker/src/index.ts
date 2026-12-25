import {
  buildPushPayload,
  type PushSubscription as WebPushSubscription,
} from '@block65/webcrypto-web-push';

export interface Env {
  FOXY_PUSH_KV: KVNamespace;
  ALLOWED_ORIGIN: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
}

type NagLevel = 'gentle' | 'duolingo' | 'drama';
type EscalationStage = 'noon' | 'evening' | 'nudge' | 'final';

interface StoredSubscriber {
  clientId: string;
  subscription: WebPushSubscription;
  tzOffsetMinutes: number;
  completedDate: string | null;
  streak: number;
  dueCount: number;
  weakTopic: string | null;
  nagLevel: NagLevel;
  reminderTime: string;
  quietHoursStart: string;
  quietHoursEnd: string;
  lastSentDate: string | null;
  lastSentStage: EscalationStage | null;
  updatedAt: string;
}

interface OutgoingPushPayload {
  title: string;
  body: string;
  tag: string;
  badgeCount: number;
  url: string;
  stage: string;
  [key: string]: string | number;
}

interface ScheduledStageSlot {
  stage: EscalationStage;
  minutes: number;
  timeLabel: string;
}

interface EscalationDecision {
  shouldSend: boolean;
  stage: EscalationStage | null;
  title: string | null;
  body: string | null;
  tag: string | null;
  badgeCount: number;
}

const KV_PREFIX = 'sub:';
const NOON_MINUTES = 13 * 60 + 30;
const DEFAULT_REMINDER_MINUTES = 19 * 60 + 30;
const NUDGE_OFFSET_MINUTES = 90;
const FINAL_MINUTES = 22 * 60 + 15;
const DEFAULT_QUIET_START = 23 * 60;
const DEFAULT_QUIET_END = 8 * 60 + 30;

const STAGE_ORDER: Record<EscalationStage, number> = {
  noon: 0,
  evening: 1,
  nudge: 2,
  final: 3,
};

function parseTimeToMinutes(value: string, fallbackMinutes: number): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return fallbackMinutes;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return fallbackMinutes;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return fallbackMinutes;
  return hours * 60 + minutes;
}

function formatMinutesToTime(totalMinutes: number): string {
  const clamped = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function isInQuietHours(
  localMinutes: number,
  quietHoursStart: string,
  quietHoursEnd: string
): boolean {
  const start = parseTimeToMinutes(quietHoursStart, DEFAULT_QUIET_START);
  const end = parseTimeToMinutes(quietHoursEnd, DEFAULT_QUIET_END);
  const current = ((Math.round(localMinutes) % 1440) + 1440) % 1440;

  if (start === end) return false;
  if (start < end) return current >= start && current < end;
  return current >= start || current < end;
}

function getEscalationSchedule(nagLevel: NagLevel, reminderTime: string): ScheduledStageSlot[] {
  const reminderMinutes = parseTimeToMinutes(reminderTime, DEFAULT_REMINDER_MINUTES);

  if (nagLevel === 'gentle') {
    return [
      {
        stage: 'evening',
        minutes: reminderMinutes,
        timeLabel: formatMinutesToTime(reminderMinutes),
      },
    ];
  }

  const slots: ScheduledStageSlot[] = [];
  if (nagLevel === 'drama') {
    slots.push({
      stage: 'noon',
      minutes: NOON_MINUTES,
      timeLabel: formatMinutesToTime(NOON_MINUTES),
    });
  }

  slots.push({
    stage: 'evening',
    minutes: reminderMinutes,
    timeLabel: formatMinutesToTime(reminderMinutes),
  });

  const nudgeMinutes = Math.min(23 * 60 + 59, reminderMinutes + NUDGE_OFFSET_MINUTES);
  slots.push({
    stage: 'nudge',
    minutes: nudgeMinutes,
    timeLabel: formatMinutesToTime(nudgeMinutes),
  });

  const finalMinutes =
    FINAL_MINUTES > nudgeMinutes
      ? FINAL_MINUTES
      : Math.min(23 * 60 + 59, Math.max(FINAL_MINUTES, nudgeMinutes + 15));
  slots.push({
    stage: 'final',
    minutes: finalMinutes,
    timeLabel: formatMinutesToTime(finalMinutes),
  });

  slots.sort((a, b) => a.minutes - b.minutes || STAGE_ORDER[a.stage] - STAGE_ORDER[b.stage]);
  return slots;
}

function renderTemplate(
  template: string,
  vars: { streak: number; dueCount: number; weakTopic: string | null }
): string {
  const safeStreak = Math.max(0, Math.round(vars.streak));
  const safeDue = Math.max(0, Math.round(vars.dueCount));
  const safeTopic = vars.weakTopic?.trim() || 'грамматику';
  return template
    .replaceAll('{streak}', String(safeStreak))
    .replaceAll('{dueCount}', String(safeDue))
    .replaceAll('{weakTopic}', safeTopic);
}

function buildMessageCopy(
  nagLevel: NagLevel,
  stage: EscalationStage,
  vars: { streak: number; dueCount: number; weakTopic: string | null }
): { title: string; body: string } {
  const hasWeakTopic = Boolean(vars.weakTopic && vars.weakTopic.trim().length > 0);
  const hasStreak = vars.streak > 0;
  const hasDue = vars.dueCount > 0;

  if (stage === 'noon') {
    const title = 'Дневная разминка с Foxy 🦊';
    const template = hasWeakTopic
      ? 'Всего 3 минуты днём: освежим «{weakTopic}» ({dueCount} к повтору).'
      : hasDue
        ? 'У тебя уже {dueCount} карточек к повтору — самое время сделать короткую паузу на английский!'
        : 'Короткая 3-минутная сессия сейчас спасёт вечерний стрик ({streak} дн.).';
    return { title, body: renderTemplate(template, vars) };
  }

  if (stage === 'evening') {
    if (nagLevel === 'gentle') {
      const title = 'Время для английского 🦊';
      const template = hasWeakTopic
        ? 'Мягкое напоминание: повторим «{weakTopic}» и сохраним ритм ({streak} дн.).'
        : hasDue
          ? 'К повтору готово {dueCount} карточек. Хватит 5 минут в спокойном темпе.'
          : 'Загляни в FoxyEng на 5 минут — спокойная практика без спешки.';
      return { title, body: renderTemplate(template, vars) };
    }

    const title = hasStreak ? 'Пора поддержать стрик {streak} дн. 🔥' : 'Лисичка ждёт на тренировку 🦊';
    const template = hasWeakTopic
      ? 'Короткая сессия по теме «{weakTopic}» займёт 5 минут (к повтору: {dueCount}).'
      : hasDue
        ? 'Накопилось {dueCount} карточек FSRS. Сделаем быструю разминку?'
        : '5 минут активного дрилла сегодня — и английский станет заметно увереннее.';
    return {
      title: renderTemplate(title, vars),
      body: renderTemplate(template, vars),
    };
  }

  if (stage === 'nudge') {
    const title =
      nagLevel === 'drama'
        ? 'Лисичка уже смотрит на часы ⏰'
        : 'Не забудь про FoxyEng сегодня 🦊';
    const template = hasWeakTopic
      ? 'Тема «{weakTopic}» всё ещё ждёт повтора ({dueCount} шт.). Стрик {streak} дн. под угрозой!'
      : hasStreak
        ? 'Стрик {streak} дн. сам себя не спасёт — осталось сделать быструю сессию ({dueCount} к повтору).'
        : 'Успей пройти быструю сессию до вечера — к повтору {dueCount} карточек.';
    return {
      title: renderTemplate(title, vars),
      body: renderTemplate(template, vars),
    };
  }

  if (nagLevel === 'drama') {
    const title = hasStreak
      ? 'Последний шанс спасти стрик {streak} дн.! 🚨🦊'
      : 'Лисичка грустит без тебя… 🥺🦊';
    const template = hasWeakTopic
      ? 'До полуночи совсем немного! Закрой «{weakTopic}» за 3 минуты — иначе стрик {streak} дн. сгорит.'
      : hasStreak
        ? 'До конца дня меньше двух часов! Быстрая сессия на 3 минуты спасёт стрик {streak} дн. ({dueCount} к повтору).'
        : 'Успей на быструю 3-минутную тренировку до сна — лисичка верит в тебя!';
    return {
      title: renderTemplate(title, vars),
      body: renderTemplate(template, vars),
    };
  }

  const title = hasStreak ? 'Стрик {streak} дн. скоро обнулится 🔥' : 'Последнее напоминание на сегодня 🦊';
  const template = hasWeakTopic
    ? 'Быстрый заход на «{weakTopic}» перед сном закроет цель дня ({dueCount} к повтору).'
    : 'Осталось немного до полуночи — пройди быструю сессию за 3 минуты.';
  return {
    title: renderTemplate(title, vars),
    body: renderTemplate(template, vars),
  };
}

function computeNextEscalation(
  subscriber: StoredSubscriber,
  userLocalToday: string,
  localMinutes: number
): EscalationDecision {
  if (subscriber.completedDate === userLocalToday) {
    return { shouldSend: false, stage: null, title: null, body: null, tag: null, badgeCount: 0 };
  }

  if (isInQuietHours(localMinutes, subscriber.quietHoursStart, subscriber.quietHoursEnd)) {
    return { shouldSend: false, stage: null, title: null, body: null, tag: null, badgeCount: 0 };
  }

  const schedule = getEscalationSchedule(subscriber.nagLevel, subscriber.reminderTime);
  let activeSlot: ScheduledStageSlot | null = null;
  for (const slot of schedule) {
    if (localMinutes >= slot.minutes) {
      activeSlot = slot;
    }
  }

  if (!activeSlot) {
    return { shouldSend: false, stage: null, title: null, body: null, tag: null, badgeCount: 0 };
  }

  if (
    subscriber.lastSentDate === userLocalToday &&
    subscriber.lastSentStage &&
    STAGE_ORDER[subscriber.lastSentStage] >= STAGE_ORDER[activeSlot.stage]
  ) {
    return {
      shouldSend: false,
      stage: activeSlot.stage,
      title: null,
      body: null,
      tag: null,
      badgeCount: 0,
    };
  }

  const copy = buildMessageCopy(subscriber.nagLevel, activeSlot.stage, {
    streak: subscriber.streak,
    dueCount: subscriber.dueCount,
    weakTopic: subscriber.weakTopic,
  });

  return {
    shouldSend: true,
    stage: activeSlot.stage,
    title: copy.title,
    body: copy.body,
    tag: 'foxyeng-reminder',
    badgeCount: Math.max(1, Math.round(subscriber.dueCount) || 1),
  };
}

/**
 * Вычисляет локальную дату YYYY-MM-DD и локальные минуты с полуночи по JS-смещению tzOffsetMinutes
 * (UTC minus local, например UTC+3 = -180).
 */
function getUserLocalClock(now: Date, tzOffsetMinutes: number): {
  localDate: string;
  localMinutes: number;
} {
  const safeOffset = Number.isFinite(tzOffsetMinutes)
    ? Math.max(-840, Math.min(840, Math.round(tzOffsetMinutes)))
    : 0;
  const shifted = new Date(now.getTime() - safeOffset * 60_000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  const localMinutes = shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
  return {
    localDate: `${year}-${month}-${day}`,
    localMinutes,
  };
}

function corsHeaders(request: Request, env: Env): Record<string, string> {
  const configured = (env.ALLOWED_ORIGIN || '').trim().replace(/\/+$/, '');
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
    'Access-Control-Allow-Headers': 'Content-Type',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  request: Request,
  env: Env
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(request, env),
    },
  });
}

function isValidClientId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{8,128}$/.test(value.trim());
}

function parseNagLevel(value: unknown, fallback: NagLevel = 'duolingo'): NagLevel {
  return value === 'gentle' || value === 'duolingo' || value === 'drama' ? value : fallback;
}

function parseHhMm(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function parseCompletedDate(value: unknown): string | null {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    return value.trim();
  }
  return null;
}

function parseWeakTopic(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim().slice(0, 160);
  }
  return null;
}

function parseNonNegInt(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : fallback;
}

function parseTzOffset(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= -840 && num <= 840 ? Math.round(num) : fallback;
}

function parsePushSubscription(raw: unknown): WebPushSubscription | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as {
    endpoint?: unknown;
    expirationTime?: unknown;
    keys?: { auth?: unknown; p256dh?: unknown };
  };
  if (
    typeof candidate.endpoint !== 'string' ||
    !candidate.endpoint.startsWith('https://') ||
    !candidate.keys ||
    typeof candidate.keys.auth !== 'string' ||
    candidate.keys.auth.length === 0 ||
    typeof candidate.keys.p256dh !== 'string' ||
    candidate.keys.p256dh.length === 0
  ) {
    return null;
  }

  const expirationTime =
    typeof candidate.expirationTime === 'number' && Number.isFinite(candidate.expirationTime)
      ? candidate.expirationTime
      : null;

  return {
    endpoint: candidate.endpoint,
    expirationTime,
    keys: {
      auth: candidate.keys.auth,
      p256dh: candidate.keys.p256dh,
    },
  };
}

async function sendEncryptedPush(
  subscription: WebPushSubscription,
  payload: OutgoingPushPayload,
  env: Env
): Promise<{ ok: boolean; status: number; gone: boolean; detail?: string }> {
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY || !env.VAPID_SUBJECT) {
    return {
      ok: false,
      status: 500,
      gone: false,
      detail: 'VAPID secrets are not configured in Worker environment.',
    };
  }

  const built = await buildPushPayload(
    {
      data: payload,
      options: {
        ttl: 3600,
        urgency: 'normal',
        topic: payload.tag,
      },
    },
    subscription,
    {
      subject: env.VAPID_SUBJECT,
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
    }
  );

  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(built.headers)) {
    if (typeof v === 'string') {
      headers[k] = v;
    }
  }

  const response = await fetch(subscription.endpoint, {
    method: built.method,
    headers,
    body: built.body,
  });

  if (response.ok) {
    return { ok: true, status: response.status, gone: false };
  }

  const detail = await response.text().catch(() => '');
  return {
    ok: false,
    status: response.status,
    gone: response.status === 404 || response.status === 410,
    detail,
  };
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // invalid JSON
  }
  return null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(request, env),
      });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'GET' && path === '/api/health') {
      return jsonResponse({ ok: true }, 200, request, env);
    }

    if (request.method === 'POST' && path === '/api/subscribe') {
      const body = await readJsonBody(request);
      if (!body) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, env);
      }

      if (!isValidClientId(body.clientId)) {
        return jsonResponse({ ok: false, error: 'Invalid clientId' }, 400, request, env);
      }

      const subscription = parsePushSubscription(body.subscription);
      if (!subscription) {
        return jsonResponse({ ok: false, error: 'Invalid PushSubscription' }, 400, request, env);
      }

      const clientId = body.clientId.trim();
      const kvKey = `${KV_PREFIX}${clientId}`;
      const existingRaw = await env.FOXY_PUSH_KV.get(kvKey);
      let existing: Partial<StoredSubscriber> = {};
      if (existingRaw) {
        try {
          existing = JSON.parse(existingRaw) as Partial<StoredSubscriber>;
        } catch {
          existing = {};
        }
      }

      const record: StoredSubscriber = {
        clientId,
        subscription,
        tzOffsetMinutes: parseTzOffset(body.tzOffsetMinutes, existing.tzOffsetMinutes ?? 0),
        completedDate:
          body.completedDate === undefined
            ? (existing.completedDate ?? null)
            : parseCompletedDate(body.completedDate),
        streak: parseNonNegInt(body.streak, existing.streak ?? 0),
        dueCount: parseNonNegInt(body.dueCount, existing.dueCount ?? 0),
        weakTopic:
          body.weakTopic === undefined
            ? (existing.weakTopic ?? null)
            : parseWeakTopic(body.weakTopic),
        nagLevel: parseNagLevel(body.nagLevel, existing.nagLevel ?? 'duolingo'),
        reminderTime: parseHhMm(body.reminderTime, existing.reminderTime ?? '19:30'),
        quietHoursStart: parseHhMm(body.quietHoursStart, existing.quietHoursStart ?? '23:00'),
        quietHoursEnd: parseHhMm(body.quietHoursEnd, existing.quietHoursEnd ?? '08:30'),
        lastSentDate: existing.lastSentDate ?? null,
        lastSentStage: existing.lastSentStage ?? null,
        updatedAt: new Date().toISOString(),
      };

      await env.FOXY_PUSH_KV.put(kvKey, JSON.stringify(record));
      return jsonResponse({ ok: true }, 200, request, env);
    }

    if (request.method === 'POST' && path === '/api/sync') {
      const body = await readJsonBody(request);
      if (!body || !isValidClientId(body.clientId)) {
        return jsonResponse({ ok: false, error: 'Invalid clientId' }, 400, request, env);
      }

      const clientId = body.clientId.trim();
      const kvKey = `${KV_PREFIX}${clientId}`;
      const existingRaw = await env.FOXY_PUSH_KV.get(kvKey);
      if (!existingRaw) {
        return jsonResponse({ ok: false, error: 'Subscription not found' }, 404, request, env);
      }

      const existing = JSON.parse(existingRaw) as StoredSubscriber;
      const updated: StoredSubscriber = {
        ...existing,
        tzOffsetMinutes: parseTzOffset(body.tzOffsetMinutes, existing.tzOffsetMinutes),
        completedDate:
          body.completedDate === undefined
            ? existing.completedDate
            : parseCompletedDate(body.completedDate),
        streak: parseNonNegInt(body.streak, existing.streak),
        dueCount: parseNonNegInt(body.dueCount, existing.dueCount),
        weakTopic:
          body.weakTopic === undefined ? existing.weakTopic : parseWeakTopic(body.weakTopic),
        nagLevel: parseNagLevel(body.nagLevel, existing.nagLevel),
        reminderTime: parseHhMm(body.reminderTime, existing.reminderTime),
        quietHoursStart: parseHhMm(body.quietHoursStart, existing.quietHoursStart),
        quietHoursEnd: parseHhMm(body.quietHoursEnd, existing.quietHoursEnd),
        updatedAt: new Date().toISOString(),
      };

      await env.FOXY_PUSH_KV.put(kvKey, JSON.stringify(updated));
      return jsonResponse({ ok: true }, 200, request, env);
    }

    if (request.method === 'POST' && path === '/api/unsubscribe') {
      const body = await readJsonBody(request);
      if (!body || !isValidClientId(body.clientId)) {
        return jsonResponse({ ok: false, error: 'Invalid clientId' }, 400, request, env);
      }

      await env.FOXY_PUSH_KV.delete(`${KV_PREFIX}${body.clientId.trim()}`);
      return jsonResponse({ ok: true }, 200, request, env);
    }

    if (request.method === 'POST' && path === '/api/test') {
      const body = await readJsonBody(request);
      if (!body || !isValidClientId(body.clientId)) {
        return jsonResponse({ ok: false, error: 'Invalid clientId' }, 400, request, env);
      }

      const kvKey = `${KV_PREFIX}${body.clientId.trim()}`;
      const raw = await env.FOXY_PUSH_KV.get(kvKey);
      if (!raw) {
        return jsonResponse({ ok: false, error: 'Подписка не найдена. Переподключи пуши.' }, 404, request, env);
      }

      const subscriber = JSON.parse(raw) as StoredSubscriber;
      const pushResult = await sendEncryptedPush(
        subscriber.subscription,
        {
          title: 'FoxyEng 🦊',
          body: 'Лисичка на связи! Уведомления работают 🦊',
          tag: 'foxyeng-test',
          badgeCount: 1,
          url: './',
          stage: 'test',
        },
        env
      );

      if (pushResult.gone) {
        await env.FOXY_PUSH_KV.delete(kvKey);
        return jsonResponse(
          { ok: false, error: 'Подписка устарела и была удалена. Включи уведомления заново.' },
          410,
          request,
          env
        );
      }

      if (!pushResult.ok) {
        return jsonResponse(
          {
            ok: false,
            error: pushResult.detail || `Push gateway error (${pushResult.status})`,
          },
          502,
          request,
          env
        );
      }

      return jsonResponse({ ok: true }, 200, request, env);
    }

    return jsonResponse({ ok: false, error: 'Not Found' }, 404, request, env);
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const run = async () => {
      const now = new Date();
      let cursor: string | undefined;

      do {
        const listed = await env.FOXY_PUSH_KV.list({ prefix: KV_PREFIX, cursor });
        for (const keyInfo of listed.keys) {
          const raw = await env.FOXY_PUSH_KV.get(keyInfo.name);
          if (!raw) continue;

          let subscriber: StoredSubscriber;
          try {
            subscriber = JSON.parse(raw) as StoredSubscriber;
          } catch {
            continue;
          }

          const { localDate, localMinutes } = getUserLocalClock(now, subscriber.tzOffsetMinutes);
          const decision = computeNextEscalation(subscriber, localDate, localMinutes);
          if (!decision.shouldSend || !decision.stage || !decision.title || !decision.body) {
            continue;
          }

          try {
            const result = await sendEncryptedPush(
              subscriber.subscription,
              {
                title: decision.title,
                body: decision.body,
                tag: decision.tag ?? 'foxyeng-reminder',
                badgeCount: decision.badgeCount,
                url: './',
                stage: decision.stage,
              },
              env
            );

            if (result.gone) {
              // APNs / FCM вернул 404 или 410 Gone — удаляем устаревшую подписку из KV
              await env.FOXY_PUSH_KV.delete(keyInfo.name);
              continue;
            }

            if (result.ok) {
              const updated: StoredSubscriber = {
                ...subscriber,
                lastSentDate: localDate,
                lastSentStage: decision.stage,
                updatedAt: now.toISOString(),
              };
              await env.FOXY_PUSH_KV.put(keyInfo.name, JSON.stringify(updated));
            }
          } catch {
            // Ошибка отдельной подписки не должна прерывать обход остальных пользователей
          }
        }

        cursor = listed.list_complete ? undefined : listed.cursor;
      } while (cursor);
    };

    ctx.waitUntil(run());
  },
} satisfies ExportedHandler<Env>;
