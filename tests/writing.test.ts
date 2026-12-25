import { describe, expect, it, vi } from 'vitest';
import {
  buildLlmRequest,
  checkWritingWithLlm,
  parseLlmFeedbackJson,
} from '../src/core/writing/llmClient';
import {
  analyzeWritingLocally,
  buildExternalCheckPrompt,
} from '../src/core/writing/localAnalyzer';
import { WRITING_PROMPTS } from '../src/core/writing/prompts';

describe('writing local analyzer and BYOK LLM client', () => {
  const prompt = WRITING_PROMPTS[0]!;

  it('counts words, sentences, and detects target markers locally', () => {
    const analysis = analyzeWritingLocally(
      'I have already finished two tasks. I have not sent the report yet. Yesterday I met Mark.',
      prompt
    );

    expect(analysis.wordCount).toBe(17);
    expect(analysis.sentenceCount).toBe(3);
    expect(analysis.meetsMinWords).toBe(false);
    expect(analysis.foundMarkers).toContain('already');
    expect(analysis.foundMarkers).toContain('yet');
    expect(analysis.foundMarkers).toContain('yesterday');
    expect(analysis.foundMarkers).toContain('have');
    expect(analysis.missingMarkers).toContain('last');
  });

  it('builds a structured external AI check prompt containing task and student text', () => {
    const built = buildExternalCheckPrompt(prompt, 'I already sent it yesterday.');
    expect(built).toContain(prompt.taskRu);
    expect(built).toContain('I already sent it yesterday.');
    expect(built).toContain('grammarScore');
  });

  it('parses fenced markdown JSON from LLM output and rejects invalid schemas', () => {
    const fenced = [
      '```json',
      JSON.stringify({
        correctedText: 'I saw him yesterday.',
        naturalAlternative: 'I ran into him yesterday.',
        grammarScore: 85,
        targetGrammarUsed: true,
        errors: [
          {
            original: 'have seen',
            correction: 'saw',
            explanationRu: 'Со словом yesterday нужен Past Simple.',
            category: 'tense',
          },
        ],
        summaryRu: 'Хороший текст, исправлена одна ошибка времени.',
      }),
      '```',
    ].join('\n');

    const parsed = parseLlmFeedbackJson(fenced);
    expect(parsed.grammarScore).toBe(85);
    expect(parsed.errors[0]?.correction).toBe('saw');

    expect(() => parseLlmFeedbackJson('{"broken": true}')).toThrow(/схеме/);
    expect(() => parseLlmFeedbackJson('not json at all')).toThrow(/JSON/);
  });

  it('builds valid payloads for OpenAI-compatible and Gemini providers', () => {
    const openaiReq = buildLlmRequest(
      {
        provider: 'openai',
        baseUrl: 'https://openrouter.ai/api/v1/',
        model: 'openai/gpt-4o-mini',
        apiKey: 'sk-test-123',
      },
      'Hello'
    );
    expect(openaiReq.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect((openaiReq.init.headers as Record<string, string>).Authorization).toBe(
      'Bearer sk-test-123'
    );

    const geminiReq = buildLlmRequest(
      {
        provider: 'gemini',
        baseUrl: '',
        model: 'gemini-2.5-flash',
        apiKey: 'AIzaTestKey',
      },
      'Hello'
    );
    expect(geminiReq.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent'
    );
    expect(geminiReq.url).not.toContain('AIzaTestKey');
    expect((geminiReq.init.headers as Record<string, string>)['x-goog-api-key']).toBe(
      'AIzaTestKey'
    );
  });

  it('handles HTTP 401 and parses successful mocked fetch response', async () => {
    const okFetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                correctedText: 'I went there yesterday.',
                naturalAlternative: 'I visited that place yesterday.',
                grammarScore: 95,
                targetGrammarUsed: true,
                errors: [],
                summaryRu: 'Отлично!',
              }),
            },
          },
        ],
      }),
    })) as unknown as typeof fetch;

    const feedback = await checkWritingWithLlm({
      config: {
        provider: 'openai',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        apiKey: 'sk-ok',
      },
      prompt,
      userText: 'I went there yesterday.',
      fetchImpl: okFetch,
    });
    expect(feedback.grammarScore).toBe(95);

    const unauthorizedFetch = vi.fn(async () => ({
      ok: false,
      status: 401,
      text: async () => 'Invalid key',
    })) as unknown as typeof fetch;

    await expect(
      checkWritingWithLlm({
        config: {
          provider: 'openai',
          baseUrl: 'https://api.openai.com/v1',
          model: 'gpt-4o-mini',
          apiKey: 'sk-bad',
        },
        prompt,
        userText: 'Test',
        fetchImpl: unauthorizedFetch,
      })
    ).rejects.toThrow(/401/);
  });
});
