import type { GrammarNode } from '../../content/schemas';
import { normalizeTypography } from '../evaluator/normalizer';
import type { WritingPrompt } from './prompts';

export interface LocalWritingAnalysis {
  wordCount: number;
  sentenceCount: number;
  meetsMinWords: boolean;
  foundMarkers: string[];
  missingMarkers: string[];
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasMarker(text: string, marker: string): boolean {
  const escaped = escapeRegExp(marker.toLowerCase());
  const pattern = new RegExp(`(^|[^a-z])${escaped}([^a-z]|$)`, 'i');
  return pattern.test(text);
}

/**
 * Мгновенный офлайн-анализ текста без API-ключа:
 * подсчёт слов/предложений и детекция целевых грамматических маркеров.
 */
export function analyzeWritingLocally(
  userText: string,
  prompt: WritingPrompt
): LocalWritingAnalysis {
  const normalized = normalizeTypography(userText).trim();
  const words = normalized ? normalized.split(/\s+/).filter((w) => /[a-z0-9]/i.test(w)) : [];
  const sentences = normalized
    ? normalized
        .split(/[.!?]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    : [];

  const lower = normalized.toLowerCase();
  const foundMarkers: string[] = [];
  const missingMarkers: string[] = [];

  for (const marker of prompt.targetMarkers) {
    if (hasMarker(lower, marker)) {
      foundMarkers.push(marker);
    } else {
      missingMarkers.push(marker);
    }
  }

  return {
    wordCount: words.length,
    sentenceCount: sentences.length,
    meetsMinWords: words.length >= prompt.minWords,
    foundMarkers,
    missingMarkers,
  };
}

/**
 * Генерирует готовый системный + пользовательский промпт для проверки текста в любом внешнем ИИ-чате.
 */
export function buildExternalCheckPrompt(
  prompt: WritingPrompt,
  userText: string,
  grammarNode?: GrammarNode | null
): string {
  const grammarBlock = grammarNode
    ? `Target grammar topic: ${grammarNode.title} (${grammarNode.formula})\nCommon Russian-speaker trap to check: ${grammarNode.ruTrap}`
    : `Target grammar node ID: ${prompt.grammarNodeId}`;

  return [
    `You are a concise, supportive English tutor helping a Russian-speaking learner (${prompt.level}).`,
    'Review the student text below and respond strictly in valid JSON (no markdown commentary) with this schema:',
    '{ "correctedText": string, "naturalAlternative": string, "grammarScore": number (0-100), "targetGrammarUsed": boolean, "errors": [{ "original": string, "correction": string, "explanationRu": string, "category": "tense"|"grammar"|"article"|"preposition"|"word_choice"|"spelling" }], "summaryRu": string }',
    '',
    `Task: ${prompt.taskRu}`,
    grammarBlock,
    `Target markers: ${prompt.targetMarkers.join(', ')}`,
    '',
    'Student text:',
    userText.trim(),
  ].join('\n');
}
