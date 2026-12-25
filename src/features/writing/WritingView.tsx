import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  PenLine,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { checkWritingWithLlm } from '../../core/writing/llmClient';
import {
  analyzeWritingLocally,
  buildExternalCheckPrompt,
} from '../../core/writing/localAnalyzer';
import { WRITING_PROMPTS } from '../../core/writing/prompts';
import type { WritingFeedback } from '../../core/writing/schemas';
import { useAppStore } from '../../store/useAppStore';

export function WritingView() {
  const writingInitialGrammarId = useAppStore((s) => s.writingInitialGrammarId);
  const grammarById = useAppStore((s) => s.catalog.grammarById);
  const llm = useAppStore((s) => s.settings.llm);
  const writingEntries = useAppStore((s) => s.writingEntries);
  const addWritingEntry = useAppStore((s) => s.addWritingEntry);
  const removeWritingEntry = useAppStore((s) => s.removeWritingEntry);
  const closeWriting = useAppStore((s) => s.closeWriting);

  const initialPrompt =
    WRITING_PROMPTS.find((p) => p.grammarNodeId === writingInitialGrammarId) ?? WRITING_PROMPTS[0]!;

  const [selectedPromptId, setSelectedPromptId] = useState(initialPrompt.id);
  const [userText, setUserText] = useState('');
  const [checkedRubric, setCheckedRubric] = useState<[boolean, boolean, boolean]>([
    false,
    false,
    false,
  ]);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [isCheckingLlm, setIsCheckingLlm] = useState(false);
  const [llmError, setLlmError] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<WritingFeedback | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const prompt = WRITING_PROMPTS.find((p) => p.id === selectedPromptId) ?? WRITING_PROMPTS[0]!;
  const grammarNode = grammarById.get(prompt.grammarNodeId) ?? null;

  const analysis = useMemo(() => analyzeWritingLocally(userText, prompt), [userText, prompt]);
  const selfCheckPassed = checkedRubric.every(Boolean);
  const hasApiKey = Boolean(llm.apiKey.trim());

  const handleCopyPrompt = async () => {
    const built = buildExternalCheckPrompt(prompt, userText || '(вставь свой текст)', grammarNode);
    try {
      await navigator.clipboard.writeText(built);
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 2000);
    } catch {
      setLlmError('Не удалось скопировать в буфер обмена.');
    }
  };

  const handleCheckLlm = async () => {
    if (!userText.trim() || !hasApiKey) return;
    setIsCheckingLlm(true);
    setLlmError(null);
    setAiFeedback(null);
    try {
      const feedback = await checkWritingWithLlm({
        config: llm,
        prompt,
        userText,
        grammarNode,
      });
      setAiFeedback(feedback);
    } catch (err) {
      setLlmError(err instanceof Error ? err.message : 'Ошибка при обращении к LLM-API.');
    } finally {
      setIsCheckingLlm(false);
    }
  };

  const handleSave = async () => {
    if (!userText.trim()) return;
    await addWritingEntry({
      id: `we-${Date.now()}`,
      createdAt: new Date().toISOString(),
      promptId: prompt.id,
      grammarNodeId: prompt.grammarNodeId,
      userText: userText.trim(),
      selfCheckPassed,
      aiFeedback: aiFeedback ?? undefined,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={closeWriting}
        className="pressable -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
      >
        <ArrowLeft className="h-4 w-4" />
        Назад
      </button>

      <header>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--info-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--info-text)]">
          <PenLine className="h-3.5 w-3.5" />
          Свободное письмо
        </div>
        <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
          Письменная практика
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          3–5 предложений с живой офлайн-проверкой маркеров. LLM-проверка (BYOK) — опционально.
        </p>
      </header>

      {/* Prompt selector */}
      <label className="block space-y-1.5">
        <span className="text-xs font-semibold text-[var(--text-secondary)]">Тема</span>
        <select
          value={selectedPromptId}
          onChange={(e) => {
            setSelectedPromptId(e.target.value);
            setAiFeedback(null);
            setLlmError(null);
            setCheckedRubric([false, false, false]);
          }}
          className="min-h-12 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-3.5 text-sm font-medium text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
        >
          {WRITING_PROMPTS.map((p) => (
            <option key={p.id} value={p.id}>
              [{p.level}] {p.titleRu}
            </option>
          ))}
        </select>
      </label>

      {/* Task card */}
      <section className="surface-card space-y-3 rounded-2xl p-4">
        <p className="text-sm leading-relaxed text-[var(--text-primary)]">{prompt.taskRu}</p>
        {grammarNode && (
          <div className="surface-subtle inline-block rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
            {grammarNode.title} • {grammarNode.formula}
          </div>
        )}

        {/* Target markers */}
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {prompt.targetMarkers.map((marker) => {
            const found = analysis.foundMarkers.includes(marker);
            return (
              <span
                key={marker}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors duration-150 ${
                  found
                    ? 'bg-[var(--success-soft)] text-[var(--success-text)]'
                    : 'surface-subtle text-[var(--text-muted)]'
                }`}
              >
                {found && <Check className="h-3 w-3" />}
                {marker}
              </span>
            );
          })}
        </div>
      </section>

      {/* Editor */}
      <section className="space-y-2">
        <textarea
          rows={5}
          value={userText}
          onChange={(e) => setUserText(e.target.value)}
          placeholder="Write 3–5 sentences in English…"
          className="w-full rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] p-4 text-[15px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
        />
        <div className="tabular-nums flex items-center justify-between px-1 text-xs text-[var(--text-muted)]">
          <span
            className={
              analysis.meetsMinWords ? 'font-semibold text-[var(--success-text)]' : ''
            }
          >
            Слов: {analysis.wordCount} / {prompt.minWords}+ • Предложений: {analysis.sentenceCount}
          </span>
          <span>
            Маркеры: {analysis.foundMarkers.length} / {prompt.targetMarkers.length}
          </span>
        </div>
      </section>

      {/* Self-check rubric */}
      <section className="surface-card rounded-2xl p-4">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          Самопроверка (3 пункта)
        </h2>
        <div className="mt-2 divide-y divide-[var(--border-subtle)]">
          {prompt.rubricRu.map((item, idx) => (
            <label
              key={item}
              className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] first:pt-1 last:pb-0"
            >
              <input
                type="checkbox"
                checked={checkedRubric[idx]}
                onChange={(e) => {
                  const next: [boolean, boolean, boolean] = [...checkedRubric];
                  next[idx] = e.target.checked;
                  setCheckedRubric(next);
                }}
                className="h-5 w-5 shrink-0 accent-[var(--accent)]"
              />
              <span>{item}</span>
            </label>
          ))}
        </div>
      </section>

      {/* Actions */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <button
          type="button"
          disabled={!userText.trim() || !hasApiKey || isCheckingLlm}
          onClick={() => void handleCheckLlm()}
          className="pressable btn-accent flex min-h-12 items-center justify-center gap-2 rounded-2xl px-3 text-sm font-semibold disabled:opacity-45"
        >
          {isCheckingLlm ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {hasApiKey ? 'Проверить через LLM' : 'LLM (ключ в Настройках)'}
        </button>

        <button
          type="button"
          onClick={() => void handleCopyPrompt()}
          className="pressable flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] px-3 text-sm font-semibold text-[var(--text-primary)]"
        >
          {copiedNotice ? (
            <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          {copiedNotice ? 'Промпт скопирован' : 'Скопировать промпт'}
        </button>
      </div>

      <button
        type="button"
        disabled={!userText.trim()}
        onClick={() => void handleSave()}
        className="pressable flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--success-soft)] px-3 text-sm font-semibold text-[var(--success-text)] disabled:opacity-40"
      >
        <Save className="h-4 w-4" />
        {savedNotice ? 'Сохранено в историю' : 'Сохранить запись'}
      </button>

      {llmError && (
        <div className="animate-panel-in rounded-2xl bg-[var(--danger-soft)] px-4 py-3 text-xs font-medium text-[var(--danger-text)]">
          {llmError}
        </div>
      )}

      {/* AI Feedback (flattened surface + hairline dividers) */}
      {aiFeedback && (
        <section className="animate-panel-in space-y-3 rounded-2xl bg-[var(--info-soft)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[var(--info-text)]">Разбор текста</span>
            <span className="tabular-nums rounded-lg bg-[var(--info)] px-2.5 py-1 text-xs font-bold text-white">
              {aiFeedback.grammarScore}/100
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[var(--text-primary)]">{aiFeedback.summaryRu}</p>

          <div className="space-y-2.5 rounded-xl bg-[var(--surface-card)] p-3.5 text-xs">
            <div>
              <div className="font-semibold text-[var(--success-text)]">Исправлено</div>
              <div className="mt-0.5 text-sm leading-relaxed text-[var(--text-primary)]">
                {aiFeedback.correctedText}
              </div>
            </div>
            <div className="border-t border-[var(--border-subtle)] pt-2.5">
              <div className="font-semibold text-[var(--info-text)]">Естественный вариант</div>
              <div className="mt-0.5 text-sm leading-relaxed text-[var(--text-primary)]">
                {aiFeedback.naturalAlternative}
              </div>
            </div>
          </div>

          {aiFeedback.errors.length > 0 && (
            <div className="divide-y divide-[var(--border-subtle)] rounded-xl bg-[var(--surface-card)] px-3.5">
              {aiFeedback.errors.map((err, idx) => (
                <div key={`${err.original}-${idx}`} className="py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded bg-[var(--danger-soft)] px-1.5 py-0.5 font-semibold text-[var(--danger-text)] line-through">
                      {err.original}
                    </span>
                    <span className="text-[var(--text-muted)]">→</span>
                    <span className="rounded bg-[var(--success-soft)] px-1.5 py-0.5 font-semibold text-[var(--success-text)]">
                      {err.correction}
                    </span>
                    <span className="surface-subtle rounded px-1.5 py-0.5 text-[11px] text-[var(--text-muted)]">
                      {err.category}
                    </span>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-[var(--text-secondary)]">
                    {err.explanationRu}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Saved history (flattened hairline list) */}
      {writingEntries.length > 0 && (
        <section className="surface-card overflow-hidden rounded-2xl">
          <div className="border-b border-[var(--border-subtle)] px-4 py-3">
            <h2 className="tabular-nums text-sm font-bold text-[var(--text-primary)]">
              История записей ({writingEntries.length})
            </h2>
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {writingEntries.slice(0, 6).map((entry) => {
              const p = WRITING_PROMPTS.find((item) => item.id === entry.promptId);
              return (
                <div key={entry.id} className="px-4 py-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 font-semibold text-[var(--text-primary)]">
                      {p?.titleRu ?? entry.promptId}
                    </div>
                    <button
                      type="button"
                      aria-label="Удалить запись"
                      onClick={() => void removeWritingEntry(entry.id)}
                      className="pressable -mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="line-clamp-3 leading-relaxed text-[var(--text-secondary)]">
                    {entry.userText}
                  </p>
                  <div className="tabular-nums mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>{new Date(entry.createdAt).toLocaleDateString('ru-RU')}</span>
                    {entry.selfCheckPassed && (
                      <span className="font-medium text-[var(--success-text)]">✓ самопроверка</span>
                    )}
                    {entry.aiFeedback && (
                      <span className="font-medium text-[var(--info-text)]">
                        AI: {entry.aiFeedback.grammarScore}/100
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
