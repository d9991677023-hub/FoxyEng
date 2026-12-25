import type { GrammarNode } from '../../content/schemas';
import { buildExternalCheckPrompt } from './localAnalyzer';
import type { WritingPrompt } from './prompts';
import { WritingFeedbackSchema, type WritingFeedback } from './schemas';

export type LlmProviderType = 'openai' | 'gemini';

export interface LlmConfig {
  provider: LlmProviderType;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  provider: 'openai',
  baseUrl: 'https://api.openai.com/v1',
  model: 'gpt-4o-mini',
  apiKey: '',
};

const REQUEST_TIMEOUT_MS = 25_000;

/**
 * Снимает возможные markdown-ограждения ```json ... ``` и валидирует ответ через WritingFeedbackSchema.
 */
export function parseLlmFeedbackJson(rawText: string): WritingFeedback {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fencedMatch?.[1]?.trim() ?? trimmed;

  // Если модель добавила префикс/суффикс, аккуратно вырезаем внешний JSON-объект.
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(jsonSlice);
  } catch {
    throw new Error('Модель вернула некорректный JSON. Попробуй ещё раз или скопируй промпт.');
  }

  const result = WritingFeedbackSchema.safeParse(parsedJson);
  if (!result.success) {
    const details = result.error.issues
      .slice(0, 2)
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    throw new Error(`Ответ модели не соответствует схеме: ${details}`);
  }

  return result.data;
}

function mapHttpError(status: number, bodyText: string): Error {
  if (status === 401 || status === 403) {
    return new Error('Неверный API-ключ или нет доступа (HTTP 401/403). Проверь настройки.');
  }
  if (status === 429) {
    return new Error('Превышен лимит запросов к API (HTTP 429). Подожди минуту и повтори.');
  }
  const snippet = bodyText.trim().slice(0, 140);
  return new Error(
    `Ошибка API (HTTP ${status})${snippet ? `: ${snippet}` : ''}`
  );
}

function normalizeOpenAiBaseUrl(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  return cleaned || DEFAULT_LLM_CONFIG.baseUrl;
}

export function buildLlmRequest(
  config: LlmConfig,
  userPrompt: string
): { url: string; init: RequestInit } {
  const systemMessage =
    'You are an English tutor for Russian speakers. Respond ONLY with a valid JSON object matching the requested schema.';

  if (config.provider === 'gemini') {
    const model = encodeURIComponent(config.model.trim() || 'gemini-2.5-flash');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    return {
      url,
      init: {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': config.apiKey.trim(),
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemMessage }],
          },
          contents: [
            {
              role: 'user',
              parts: [{ text: userPrompt }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: 'application/json',
          },
        }),
      },
    };
  }

  const base = normalizeOpenAiBaseUrl(config.baseUrl);
  const url = `${base}/chat/completions`;
  return {
    url,
    init: {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: config.model.trim() || DEFAULT_LLM_CONFIG.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemMessage },
          { role: 'user', content: userPrompt },
        ],
      }),
    },
  };
}

function extractTextFromProviderResponse(provider: LlmProviderType, payload: unknown): string {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Пустой ответ от LLM-провайдера.');
  }
  const obj = payload as Record<string, unknown>;

  if (provider === 'gemini') {
    const candidates = obj.candidates;
    if (Array.isArray(candidates) && candidates[0] && typeof candidates[0] === 'object') {
      const content = (candidates[0] as Record<string, unknown>).content;
      if (content && typeof content === 'object') {
        const parts = (content as Record<string, unknown>).parts;
        if (Array.isArray(parts) && parts[0] && typeof parts[0] === 'object') {
          const text = (parts[0] as Record<string, unknown>).text;
          if (typeof text === 'string') return text;
        }
      }
    }
    throw new Error('Не удалось извлечь текст из ответа Gemini API.');
  }

  const choices = obj.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === 'object') {
    const message = (choices[0] as Record<string, unknown>).message;
    if (message && typeof message === 'object') {
      const content = (message as Record<string, unknown>).content;
      if (typeof content === 'string') return content;
    }
  }
  throw new Error('Не удалось извлечь текст из ответа OpenAI-compatible API.');
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Превышено время ожидания ответа (25 сек).');
    }
    throw new Error('Нет связи с API (проверь сеть, URL и настройки CORS).');
  } finally {
    clearTimeout(timer);
  }
}

export async function checkWritingWithLlm(params: {
  config: LlmConfig;
  prompt: WritingPrompt;
  userText: string;
  grammarNode?: GrammarNode | null;
  fetchImpl?: typeof fetch;
}): Promise<WritingFeedback> {
  if (!params.config.apiKey.trim()) {
    throw new Error('Сначала укажи API-ключ в разделе «Прогресс и настройки».');
  }

  const fetchImpl = params.fetchImpl ?? fetch;
  const fullPrompt = buildExternalCheckPrompt(params.prompt, params.userText, params.grammarNode);
  const { url, init } = buildLlmRequest(params.config, fullPrompt);
  const response = await fetchWithTimeout(url, init, fetchImpl);

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw mapHttpError(response.status, errBody);
  }

  const payload: unknown = await response.json();
  const rawText = extractTextFromProviderResponse(params.config.provider, payload);
  return parseLlmFeedbackJson(rawText);
}

/**
 * Короткая проверка соединения с выбранным BYOK-провайдером.
 */
export async function testLlmConnection(
  config: LlmConfig,
  fetchImpl: typeof fetch = fetch
): Promise<void> {
  if (!config.apiKey.trim()) {
    throw new Error('Укажи API-ключ перед проверкой соединения.');
  }

  const pingPrompt =
    'Return ONLY valid JSON: {"correctedText":"OK","naturalAlternative":"OK","grammarScore":100,"targetGrammarUsed":true,"errors":[],"summaryRu":"Соединение работает."}';
  const { url, init } = buildLlmRequest(config, pingPrompt);
  const response = await fetchWithTimeout(url, init, fetchImpl, 15_000);

  if (!response.ok) {
    const errBody = await response.text().catch(() => '');
    throw mapHttpError(response.status, errBody);
  }

  const payload: unknown = await response.json();
  const rawText = extractTextFromProviderResponse(config.provider, payload);
  parseLlmFeedbackJson(rawText);
}
