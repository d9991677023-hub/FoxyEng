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
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardPanel, CardTitle } from '@/components/ui/card';
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { checkWritingWithLlm } from '@/core/writing/llmClient';
import {
  analyzeWritingLocally,
  buildExternalCheckPrompt,
} from '@/core/writing/localAnalyzer';
import { WRITING_PROMPTS } from '@/core/writing/prompts';
import type { WritingFeedback } from '@/core/writing/schemas';
import { useAppStore } from '@/store/useAppStore';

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
      <Button
        variant="ghost"
        onClick={closeWriting}
        className="pressable -ml-2 min-h-11 rounded-xl px-2.5 text-sm font-medium text-muted-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Назад
      </Button>

      <header>
        <Badge variant="info" className="gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
          <PenLine className="h-3.5 w-3.5" />
          Свободное письмо
        </Badge>
        <h1 className="mt-2 text-[26px] font-bold leading-tight tracking-tight text-foreground">
          Письменная практика
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          3–5 предложений с живой офлайн-проверкой маркеров. LLM-проверка (BYOK) — опционально.
        </p>
      </header>

      {/* Prompt selector (coss/ui Select on Base UI) */}
      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-muted-foreground">Тема</span>
        <Select
          value={selectedPromptId}
          onValueChange={(value) => {
            if (!value) return;
            setSelectedPromptId(value);
            setAiFeedback(null);
            setLlmError(null);
            setCheckedRubric([false, false, false]);
          }}
        >
          <SelectTrigger size="lg" className="min-h-12 w-full rounded-2xl bg-card text-sm font-medium">
            <SelectValue>
              {`[${prompt.level}] ${prompt.titleRu}`}
            </SelectValue>
          </SelectTrigger>
          <SelectPopup>
            {WRITING_PROMPTS.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                [{p.level}] {p.titleRu}
              </SelectItem>
            ))}
          </SelectPopup>
        </Select>
      </div>

      {/* Task card */}
      <Card className="rounded-2xl">
        <CardPanel className="space-y-3 p-4">
          <p className="text-sm leading-relaxed text-foreground">{prompt.taskRu}</p>
          {grammarNode && (
            <Badge variant="secondary" className="h-auto whitespace-normal px-2.5 py-1 text-xs font-medium">
              {grammarNode.title} • {grammarNode.formula}
            </Badge>
          )}

          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {prompt.targetMarkers.map((marker) => {
              const found = analysis.foundMarkers.includes(marker);
              return (
                <Badge
                  key={marker}
                  variant={found ? 'success' : 'secondary'}
                  className="gap-1 px-2 py-1 text-xs font-medium"
                >
                  {found && <Check className="h-3 w-3" />}
                  {marker}
                </Badge>
              );
            })}
          </div>
        </CardPanel>
      </Card>

      {/* Editor */}
      <section className="space-y-2">
        <Textarea
          rows={5}
          value={userText}
          onChange={(e) => setUserText(e.target.value)}
          placeholder="Write 3–5 sentences in English…"
          className="rounded-2xl bg-card text-[15px] [&_textarea]:min-h-32 [&_textarea]:p-4 [&_textarea]:leading-relaxed"
        />
        <div className="tabular-nums flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span
              className={cn(
                'whitespace-nowrap',
                analysis.meetsMinWords && 'font-semibold text-success-foreground'
              )}
            >
              Слов: {analysis.wordCount} / {prompt.minWords}+
            </span>
            <span className="whitespace-nowrap">• Предл.: {analysis.sentenceCount}</span>
          </div>
          <span className="whitespace-nowrap">
            Маркеры: {analysis.foundMarkers.length} / {prompt.targetMarkers.length}
          </span>
        </div>
      </section>

      {/* Self-check rubric */}
      <Card className="rounded-2xl">
        <CardPanel className="p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Самопроверка (3 пункта)
          </h2>
          <div className="mt-2 divide-y divide-border">
            {prompt.rubricRu.map((item, idx) => (
              <label
                key={item}
                className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-xs leading-relaxed text-foreground first:pt-1 last:pb-0"
              >
                <input
                  type="checkbox"
                  checked={checkedRubric[idx]}
                  onChange={(e) => {
                    const next: [boolean, boolean, boolean] = [...checkedRubric];
                    next[idx] = e.target.checked;
                    setCheckedRubric(next);
                  }}
                  className="h-5 w-5 shrink-0 accent-[var(--primary)]"
                />
                <span>{item}</span>
              </label>
            ))}
          </div>
        </CardPanel>
      </Card>

      {/* Actions */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Button
          size="lg"
          disabled={!userText.trim() || !hasApiKey || isCheckingLlm}
          onClick={() => void handleCheckLlm()}
          className="pressable min-h-12 rounded-2xl text-sm font-semibold"
        >
          {isCheckingLlm ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {hasApiKey ? 'Проверить через LLM' : 'LLM (ключ в Настройках)'}
        </Button>

        <Button
          variant="outline"
          size="lg"
          onClick={() => void handleCopyPrompt()}
          className="pressable min-h-12 rounded-2xl text-sm font-semibold"
        >
          {copiedNotice ? (
            <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
          ) : (
            <Copy className="h-4 w-4" />
          )}
          {copiedNotice ? 'Промпт скопирован' : 'Скопировать промпт'}
        </Button>
      </div>

      <Button
        variant="secondary"
        size="lg"
        disabled={!userText.trim()}
        onClick={() => void handleSave()}
        className="pressable min-h-12 w-full rounded-2xl bg-[var(--success-soft)] text-sm font-semibold text-success-foreground hover:bg-[var(--success-soft)]/80"
      >
        <Save className="h-4 w-4" />
        {savedNotice ? 'Сохранено в историю' : 'Сохранить запись'}
      </Button>

      {llmError && (
        <Alert variant="error" className="animate-panel-in rounded-2xl">
          <AlertDescription className="text-xs font-medium text-destructive-foreground">
            {llmError}
          </AlertDescription>
        </Alert>
      )}

      {/* AI Feedback */}
      {aiFeedback && (
        <section className="animate-panel-in space-y-3 rounded-2xl border border-[var(--info-border)] bg-[var(--info-soft)] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-info-foreground">Разбор текста</span>
            <Badge className="tabular-nums bg-[var(--info)] text-white font-bold">
              {aiFeedback.grammarScore}/100
            </Badge>
          </div>
          <p className="text-xs leading-relaxed text-foreground">{aiFeedback.summaryRu}</p>

          <Card className="rounded-xl p-3.5 text-xs">
            <div>
              <div className="font-semibold text-success-foreground">Исправлено</div>
              <div className="mt-0.5 text-sm leading-relaxed text-foreground">
                {aiFeedback.correctedText}
              </div>
            </div>
            <Separator className="my-2.5" />
            <div>
              <div className="font-semibold text-info-foreground">Естественный вариант</div>
              <div className="mt-0.5 text-sm leading-relaxed text-foreground">
                {aiFeedback.naturalAlternative}
              </div>
            </div>
          </Card>

          {aiFeedback.errors.length > 0 && (
            <Card className="divide-y divide-border overflow-hidden rounded-xl px-3.5">
              {aiFeedback.errors.map((err, idx) => (
                <div key={`${err.original}-${idx}`} className="py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="error" className="font-semibold line-through">
                      {err.original}
                    </Badge>
                    <span className="text-muted-foreground">→</span>
                    <Badge variant="success" className="font-semibold">
                      {err.correction}
                    </Badge>
                    <Badge variant="secondary" size="sm">
                      {err.category}
                    </Badge>
                  </div>
                  <p className="mt-1.5 leading-relaxed text-muted-foreground">
                    {err.explanationRu}
                  </p>
                </div>
              ))}
            </Card>
          )}
        </section>
      )}

      {/* Saved history */}
      {writingEntries.length > 0 && (
        <Card className="overflow-hidden rounded-2xl">
          <CardHeader className="px-4 py-3">
            <CardTitle className="tabular-nums text-sm font-bold">
              История записей ({writingEntries.length})
            </CardTitle>
          </CardHeader>
          <Separator />
          <div className="divide-y divide-border">
            {writingEntries.slice(0, 6).map((entry) => {
              const p = WRITING_PROMPTS.find((item) => item.id === entry.promptId);
              return (
                <div key={entry.id} className="px-4 py-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 font-semibold text-foreground">
                      {p?.titleRu ?? entry.promptId}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon-xl"
                      aria-label="Удалить запись"
                      onClick={() => void removeWritingEntry(entry.id)}
                      className="pressable -mr-2 -mt-2 shrink-0 rounded-xl text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="line-clamp-3 leading-relaxed text-muted-foreground">
                    {entry.userText}
                  </p>
                  <div className="tabular-nums mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                    <span>{new Date(entry.createdAt).toLocaleDateString('ru-RU')}</span>
                    {entry.selfCheckPassed && (
                      <span className="font-medium text-success-foreground">✓ самопроверка</span>
                    )}
                    {entry.aiFeedback && (
                      <span className="font-medium text-info-foreground">
                        AI: {entry.aiFeedback.grammarScore}/100
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
