import {
  corsHeaders,
  jsonResponse,
  verifyTelegramInitData,
  verifyWebhookSecret,
  type TelegramInitDataUser,
} from './auth';
import {
  checkQuizAnswer,
  pickRandomQuizQuestion,
  type QuizQuestion,
} from './quiz';

export interface Env {
  FOXY_TG_KV: KVNamespace;
  ALLOWED_ORIGIN: string;
  APP_URL: string;
  BOT_TOKEN: string;
  WEBHOOK_SECRET: string;
}

type NagLevel = 'gentle' | 'duolingo' | 'drama';
type EscalationStage = 'noon' | 'evening' | 'nudge' | 'final';

interface StoredTelegramUser {
  telegramUserId: number;
  chatId: number;
  firstName?: string;
  username?: string;
  botNotificationsEnabled: boolean;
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
}

interface TelegramInlineButton {
  text: string;
  callback_data?: string;
  web_app?: { url: string };
}

interface TelegramUpdate {
  message?: {
    message_id: number;
    from?: {
      id: number;
      first_name?: string;
      username?: string;
    };
    chat: {
      id: number;
      type: string;
    };
    text?: string;
  };
  callback_query?: {
    id: string;
    from: {
      id: number;
      first_name?: string;
      username?: string;
    };
    message?: {
      message_id: number;
      chat: {
        id: number;
      };
    };
    data?: string;
  };
}

const KV_PREFIX = 'user:';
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

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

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
  user: StoredTelegramUser,
  userLocalToday: string,
  localMinutes: number
): EscalationDecision {
  if (!user.botNotificationsEnabled) {
    return { shouldSend: false, stage: null, title: null, body: null };
  }
  if (user.completedDate === userLocalToday) {
    return { shouldSend: false, stage: null, title: null, body: null };
  }
  if (isInQuietHours(localMinutes, user.quietHoursStart, user.quietHoursEnd)) {
    return { shouldSend: false, stage: null, title: null, body: null };
  }

  const schedule = getEscalationSchedule(user.nagLevel, user.reminderTime);
  let activeSlot: ScheduledStageSlot | null = null;
  for (const slot of schedule) {
    if (localMinutes >= slot.minutes) {
      activeSlot = slot;
    }
  }
  if (!activeSlot) {
    return { shouldSend: false, stage: null, title: null, body: null };
  }

  if (
    user.lastSentDate === userLocalToday &&
    user.lastSentStage &&
    STAGE_ORDER[user.lastSentStage] >= STAGE_ORDER[activeSlot.stage]
  ) {
    return { shouldSend: false, stage: activeSlot.stage, title: null, body: null };
  }

  const copy = buildMessageCopy(user.nagLevel, activeSlot.stage, {
    streak: user.streak,
    dueCount: user.dueCount,
    weakTopic: user.weakTopic,
  });

  return {
    shouldSend: true,
    stage: activeSlot.stage,
    title: copy.title,
    body: copy.body,
  };
}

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

function createDefaultUserRecord(
  user: Pick<TelegramInitDataUser, 'id' | 'first_name' | 'username'>,
  chatId: number
): StoredTelegramUser {
  return {
    telegramUserId: user.id,
    chatId,
    firstName: user.first_name,
    username: user.username,
    botNotificationsEnabled: true,
    tzOffsetMinutes: 0,
    completedDate: null,
    streak: 0,
    dueCount: 0,
    weakTopic: null,
    nagLevel: 'duolingo',
    reminderTime: '19:30',
    quietHoursStart: '23:00',
    quietHoursEnd: '08:30',
    lastSentDate: null,
    lastSentStage: null,
    updatedAt: new Date().toISOString(),
  };
}

async function getStoredUser(env: Env, userId: number): Promise<StoredTelegramUser | null> {
  const raw = await env.FOXY_TG_KV.get(`${KV_PREFIX}${userId}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StoredTelegramUser;
  } catch {
    return null;
  }
}

async function putStoredUser(env: Env, record: StoredTelegramUser): Promise<void> {
  await env.FOXY_TG_KV.put(`${KV_PREFIX}${record.telegramUserId}`, JSON.stringify(record));
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const parsed: unknown = await request.json();
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Invalid JSON
  }
  return null;
}

function getAppUrl(env: Env): string {
  const configured = (env.APP_URL || '').trim();
  if (configured.startsWith('https://')) {
    return configured;
  }
  return 'https://d9991677023-hub.github.io/FoxyEng/';
}

async function callTelegramApi(
  botToken: string,
  method: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; blocked: boolean; description?: string }> {
  const response = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (response.ok) {
    return { ok: true, status: response.status, blocked: false };
  }

  let description = `Telegram API HTTP ${response.status}`;
  try {
    const parsed = (await response.json()) as { description?: string };
    if (parsed && typeof parsed.description === 'string') {
      description = parsed.description;
    }
  } catch {
    // Ignore parse error
  }

  return {
    ok: false,
    status: response.status,
    blocked: response.status === 403,
    description,
  };
}

function buildQuizQuestionPayload(question: QuizQuestion): {
  text: string;
  reply_markup: { inline_keyboard: TelegramInlineButton[][] };
} {
  const text = [
    `🦊 <b>Быстрый вопрос (${escapeHtml(question.cefr)})</b>`,
    `<i>${escapeHtml(question.topic)}</i>`,
    '',
    escapeHtml(question.promptEn),
  ].join('\n');

  const inline_keyboard: TelegramInlineButton[][] = question.options.map((opt, idx) => [
    {
      text: opt,
      callback_data: `quiz:ans:${question.id}:${idx}`,
    },
  ]);

  return { text, reply_markup: { inline_keyboard } };
}

function buildQuizResultPayload(
  questionId: string,
  optionIdx: number,
  appUrl: string
): {
  text: string;
  reply_markup: { inline_keyboard: TelegramInlineButton[][] };
} {
  const result = checkQuizAnswer(questionId, optionIdx);
  if (!result) {
    return {
      text: '🦊 Этот вопрос уже устарел. Попробуем свежий!',
      reply_markup: {
        inline_keyboard: [
          [{ text: 'Ещё вопрос', callback_data: 'quiz:next' }],
          [{ text: 'Открыть FoxyEng 🦊', web_app: { url: appUrl } }],
        ],
      },
    };
  }

  const filled = result.question.promptEn.replace('___', `<b>${escapeHtml(result.correctOption)}</b>`);
  const verdict = result.isCorrect
    ? '✅ <b>Верно!</b>'
    : `❌ <b>Не совсем</b> (выбрано: <i>${escapeHtml(result.selectedOption ?? '—')}</i>)`;

  const text = [
    verdict,
    '',
    filled,
    '',
    `💡 ${escapeHtml(result.question.explanationRu)}`,
  ].join('\n');

  return {
    text,
    reply_markup: {
      inline_keyboard: [
        [
          { text: 'Ещё вопрос', callback_data: 'quiz:next' },
          { text: 'Открыть FoxyEng 🦊', web_app: { url: appUrl } },
        ],
      ],
    },
  };
}

async function handleTelegramWebhook(update: TelegramUpdate, env: Env): Promise<void> {
  const appUrl = getAppUrl(env);

  if (update.callback_query) {
    const cq = update.callback_query;
    const data = cq.data ?? '';

    // Мгновенно гасим индикатор загрузки на кнопке в Telegram
    await callTelegramApi(env.BOT_TOKEN, 'answerCallbackQuery', {
      callback_query_id: cq.id,
    });

    const chatId = cq.message?.chat.id ?? cq.from.id;
    const messageId = cq.message?.message_id;

    if (data === 'quiz:next') {
      const question = pickRandomQuizQuestion();
      const payload = buildQuizQuestionPayload(question);
      await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
        chat_id: chatId,
        text: payload.text,
        parse_mode: 'HTML',
        reply_markup: payload.reply_markup,
      });
      return;
    }

    const ansMatch = /^quiz:ans:([^:]+):(\d+)$/.exec(data);
    if (ansMatch && messageId !== undefined) {
      const qId = ansMatch[1] ?? '';
      const optIdx = Number(ansMatch[2]);
      const resultPayload = buildQuizResultPayload(qId, optIdx, appUrl);
      await callTelegramApi(env.BOT_TOKEN, 'editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text: resultPayload.text,
        parse_mode: 'HTML',
        reply_markup: resultPayload.reply_markup,
      });
    }
    return;
  }

  const msg = update.message;
  if (!msg || !msg.from) {
    return;
  }

  const rawText = (msg.text ?? '').trim();
  const command = rawText.split(/\s+/)[0]?.split('@')[0]?.toLowerCase() ?? '';
  const userId = msg.from.id;
  const chatId = msg.chat.id;

  if (command === '/start') {
    const existing = await getStoredUser(env, userId);
    const nextRecord: StoredTelegramUser = existing
      ? {
          ...existing,
          chatId,
          firstName: msg.from.first_name ?? existing.firstName,
          username: msg.from.username ?? existing.username,
          botNotificationsEnabled: true,
          updatedAt: new Date().toISOString(),
        }
      : createDefaultUserRecord(msg.from, chatId);

    await putStoredUser(env, nextRecord);

    const name = msg.from.first_name ? `, ${escapeHtml(msg.from.first_name)}` : '';
    const welcomeText = [
      `Привет${name}! Я лисичка Foxy 🦊`,
      '',
      'Помогу держать ежедневный стрик в <b>FoxyEng</b>: времена, контрасты, неправильные глаголы и мини-диалоги работают даже офлайн.',
      '',
      'Команды чата:',
      '• /quiz — быстрый вопрос прямо здесь',
      '• /pause — поставить напоминания на паузу',
      '• /resume — включить напоминания обратно',
    ].join('\n');

    await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
      chat_id: chatId,
      text: welcomeText,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [{ text: 'Открыть FoxyEng 🦊', web_app: { url: appUrl } }],
          [{ text: 'Быстрый вопрос', callback_data: 'quiz:next' }],
        ],
      },
    });
    return;
  }

  if (command === '/quiz') {
    const question = pickRandomQuizQuestion();
    const payload = buildQuizQuestionPayload(question);
    await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
      chat_id: chatId,
      text: payload.text,
      parse_mode: 'HTML',
      reply_markup: payload.reply_markup,
    });
    return;
  }

  if (command === '/pause') {
    const existing = await getStoredUser(env, userId);
    const record: StoredTelegramUser = existing
      ? {
          ...existing,
          chatId,
          botNotificationsEnabled: false,
          updatedAt: new Date().toISOString(),
        }
      : {
          ...createDefaultUserRecord(msg.from, chatId),
          botNotificationsEnabled: false,
        };
    await putStoredUser(env, record);

    await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
      chat_id: chatId,
      text: '⏸ Напоминания поставлены на паузу. Когда будешь готов вернуться к стрику — отправь /resume.',
    });
    return;
  }

  if (command === '/resume') {
    const existing = await getStoredUser(env, userId);
    const record: StoredTelegramUser = existing
      ? {
          ...existing,
          chatId,
          botNotificationsEnabled: true,
          updatedAt: new Date().toISOString(),
        }
      : createDefaultUserRecord(msg.from, chatId);
    await putStoredUser(env, record);

    await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
      chat_id: chatId,
      text: '▶️ Напоминания снова включены! Лисичка напомнит, если цель дня ещё не закрыта.',
      reply_markup: {
        inline_keyboard: [[{ text: 'Открыть FoxyEng 🦊', web_app: { url: appUrl } }]],
      },
    });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(request, env.ALLOWED_ORIGIN),
      });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'GET' && path === '/api/health') {
      return jsonResponse({ ok: true }, 200, request, env.ALLOWED_ORIGIN);
    }

    if (request.method === 'POST' && path === '/webhook') {
      const secretHeader = request.headers.get('X-Telegram-Bot-Api-Secret-Token');
      const isValidSecret = await verifyWebhookSecret(secretHeader, env.WEBHOOK_SECRET);
      if (!isValidSecret) {
        return jsonResponse({ ok: false, error: 'Unauthorized' }, 401, request, env.ALLOWED_ORIGIN);
      }

      const update = (await readJsonBody(request)) as TelegramUpdate | null;
      if (!update) {
        return jsonResponse({ ok: false, error: 'Invalid update' }, 400, request, env.ALLOWED_ORIGIN);
      }

      await handleTelegramWebhook(update, env);
      return jsonResponse({ ok: true }, 200, request, env.ALLOWED_ORIGIN);
    }

    if (request.method === 'POST' && path === '/api/tg/sync') {
      const initData = request.headers.get('X-Telegram-Init-Data') ?? '';
      const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN);
      if (!verified.ok) {
        return jsonResponse({ ok: false, error: verified.error }, 401, request, env.ALLOWED_ORIGIN);
      }

      const body = await readJsonBody(request);
      if (!body) {
        return jsonResponse({ ok: false, error: 'Invalid JSON body' }, 400, request, env.ALLOWED_ORIGIN);
      }

      const existing = await getStoredUser(env, verified.user.id);
      const base = existing ?? createDefaultUserRecord(verified.user, verified.user.id);

      const updated: StoredTelegramUser = {
        ...base,
        firstName: verified.user.first_name ?? base.firstName,
        username: verified.user.username ?? base.username,
        botNotificationsEnabled:
          typeof body.botNotificationsEnabled === 'boolean'
            ? body.botNotificationsEnabled
            : base.botNotificationsEnabled,
        tzOffsetMinutes: parseTzOffset(body.tzOffsetMinutes, base.tzOffsetMinutes),
        completedDate:
          body.completedDate === undefined
            ? base.completedDate
            : parseCompletedDate(body.completedDate),
        streak: parseNonNegInt(body.streak, base.streak),
        dueCount: parseNonNegInt(body.dueCount, base.dueCount),
        weakTopic:
          body.weakTopic === undefined ? base.weakTopic : parseWeakTopic(body.weakTopic),
        nagLevel: parseNagLevel(body.nagLevel, base.nagLevel),
        reminderTime: parseHhMm(body.reminderTime, base.reminderTime),
        quietHoursStart: parseHhMm(body.quietHoursStart, base.quietHoursStart),
        quietHoursEnd: parseHhMm(body.quietHoursEnd, base.quietHoursEnd),
        updatedAt: new Date().toISOString(),
      };

      await putStoredUser(env, updated);
      return jsonResponse({ ok: true }, 200, request, env.ALLOWED_ORIGIN);
    }

    if (request.method === 'POST' && path === '/api/tg/test') {
      const initData = request.headers.get('X-Telegram-Init-Data') ?? '';
      const verified = await verifyTelegramInitData(initData, env.BOT_TOKEN);
      if (!verified.ok) {
        return jsonResponse({ ok: false, error: verified.error }, 401, request, env.ALLOWED_ORIGIN);
      }

      const existing = await getStoredUser(env, verified.user.id);
      const chatId = existing?.chatId ?? verified.user.id;
      const appUrl = getAppUrl(env);

      const sendResult = await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
        chat_id: chatId,
        text: '🦊 <b>Лисичка на связи!</b>\nНапоминания из бота в чат работают — стрик под надёжной защитой.',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [[{ text: 'Открыть FoxyEng 🦊', web_app: { url: appUrl } }]],
        },
      });

      if (sendResult.blocked && existing) {
        await putStoredUser(env, {
          ...existing,
          botNotificationsEnabled: false,
          updatedAt: new Date().toISOString(),
        });
      }

      if (!sendResult.ok) {
        const message = sendResult.blocked
          ? 'Бот заблокирован в чате. Разблокируй бота и нажми /start.'
          : 'Сначала нажми /start в чате с ботом, чтобы он мог писать тебе.';
        return jsonResponse(
          { ok: false, error: message, detail: sendResult.description },
          sendResult.blocked ? 403 : 400,
          request,
          env.ALLOWED_ORIGIN
        );
      }

      return jsonResponse({ ok: true }, 200, request, env.ALLOWED_ORIGIN);
    }

    return jsonResponse({ ok: false, error: 'Not Found' }, 404, request, env.ALLOWED_ORIGIN);
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    const run = async () => {
      const now = new Date();
      const appUrl = getAppUrl(env);
      let cursor: string | undefined;

      do {
        const listed = await env.FOXY_TG_KV.list({ prefix: KV_PREFIX, cursor });
        for (const keyInfo of listed.keys) {
          const raw = await env.FOXY_TG_KV.get(keyInfo.name);
          if (!raw) continue;

          let user: StoredTelegramUser;
          try {
            user = JSON.parse(raw) as StoredTelegramUser;
          } catch {
            continue;
          }

          if (!user.botNotificationsEnabled || !user.chatId) {
            continue;
          }

          const { localDate, localMinutes } = getUserLocalClock(now, user.tzOffsetMinutes);
          const decision = computeNextEscalation(user, localDate, localMinutes);
          if (!decision.shouldSend || !decision.stage || !decision.title || !decision.body) {
            continue;
          }

          try {
            const text = `<b>${escapeHtml(decision.title)}</b>\n${escapeHtml(decision.body)}`;
            const sendResult = await callTelegramApi(env.BOT_TOKEN, 'sendMessage', {
              chat_id: user.chatId,
              text,
              parse_mode: 'HTML',
              reply_markup: {
                inline_keyboard: [
                  [{ text: 'Открыть FoxyEng 🦊', web_app: { url: appUrl } }],
                  [{ text: 'Спасти стрик (1 вопрос)', callback_data: 'quiz:next' }],
                ],
              },
            });

            if (sendResult.blocked) {
              // Пользователь заблокировал бота (403 Forbidden) — отключаем уведомления в KV
              await env.FOXY_TG_KV.put(
                keyInfo.name,
                JSON.stringify({
                  ...user,
                  botNotificationsEnabled: false,
                  updatedAt: now.toISOString(),
                } satisfies StoredTelegramUser)
              );
              continue;
            }

            if (sendResult.ok) {
              await env.FOXY_TG_KV.put(
                keyInfo.name,
                JSON.stringify({
                  ...user,
                  lastSentDate: localDate,
                  lastSentStage: decision.stage,
                  updatedAt: now.toISOString(),
                } satisfies StoredTelegramUser)
              );
            }
          } catch {
            // Ошибка отдельного пользователя не должна прерывать обход остальных
          }
        }

        cursor = listed.list_complete ? undefined : listed.cursor;
      } while (cursor);
    };

    ctx.waitUntil(run());
  },
} satisfies ExportedHandler<Env>;
