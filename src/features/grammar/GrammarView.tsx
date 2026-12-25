import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitCompareArrows,
  Lightbulb,
  Lock,
  Play,
  Sparkles,
} from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardPanel } from '@/components/ui/card';
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Progress, ProgressIndicator, ProgressTrack } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import type { GrammarFormRow, GrammarNode } from '@/content/schemas';
import {
  createNewStoredCard,
  formatIntervalRu,
  makeCardId,
  previewNextIntervals,
  RATING_LABELS_RU,
  REVIEW_RATINGS,
  type ReviewRating,
} from '@/core/fsrs/scheduler';
import {
  FORMULA_GLOSSARY,
  getTheoryExampleAudioKey,
  getTheoryFormAudioKey,
  getTheoryPairAudioKey,
  splitHighlightedSentence,
} from '@/core/grammar/theory';
import { SpeakButton } from '@/features/audio/SpeakButton';
import { useAppStore } from '@/store/useAppStore';

interface GrammarRuleCardProps {
  node: GrammarNode;
  showSelfReview?: boolean;
  defaultMode?: 'auto' | 'full' | 'compact';
}

const SELF_REVIEW_CLASSES: Readonly<Record<ReviewRating, string>> = {
  again:
    'border-[var(--destructive-border)] bg-[var(--destructive-soft)] text-destructive-foreground hover:bg-[var(--destructive-soft)]/80 dark:bg-[var(--destructive-soft)] dark:hover:bg-[var(--destructive-soft)]/80',
  hard:
    'border-[var(--warning-border)] bg-[var(--warning-soft)] text-warning-foreground hover:bg-[var(--warning-soft)]/80 dark:bg-[var(--warning-soft)] dark:hover:bg-[var(--warning-soft)]/80',
  good:
    'border-[var(--success-border)] bg-[var(--success-soft)] text-success-foreground hover:bg-[var(--success-soft)]/80 dark:bg-[var(--success-soft)] dark:hover:bg-[var(--success-soft)]/80',
  easy:
    'border-[var(--info-border)] bg-[var(--info-soft)] text-info-foreground hover:bg-[var(--info-soft)]/80 dark:bg-[var(--info-soft)] dark:hover:bg-[var(--info-soft)]/80',
};

const FORM_KIND_META: Readonly<
  Record<GrammarFormRow['kind'], { badge: string; toneClass: string }>
> = {
  '+': {
    badge: '+',
    toneClass: 'bg-[var(--success-soft)] text-success-foreground border-[var(--success-border)]',
  },
  '-': {
    badge: '−',
    toneClass:
      'bg-[var(--destructive-soft)] text-destructive-foreground border-[var(--destructive-border)]',
  },
  '?': {
    badge: '?',
    toneClass: 'bg-[var(--info-soft)] text-info-foreground border-[var(--info-border)]',
  },
  short: {
    badge: 'Сокр.',
    toneClass: 'bg-[var(--warning-soft)] text-warning-foreground border-[var(--warning-border)]',
  },
};

function HighlightedSentence({ sentence, highlight }: { sentence: string; highlight: string }) {
  const parts = splitHighlightedSentence(sentence, highlight);
  if (!parts) {
    return <span>{sentence}</span>;
  }
  return (
    <span>
      {parts.before}
      <mark className="rounded-md bg-[var(--primary-soft)] px-1 py-0.5 font-bold text-[var(--primary-soft-foreground)]">
        {parts.match}
      </mark>
      {parts.after}
    </span>
  );
}

export function GrammarRuleCard({
  node,
  showSelfReview = false,
  defaultMode = 'full',
}: GrammarRuleCardProps) {
  const cards = useAppStore((s) => s.cards);
  const reviewGrammarNode = useAppStore((s) => s.reviewGrammarNode);
  const startGrammarTopicSession = useAppStore((s) => s.startGrammarTopicSession);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const cardId = makeCardId('grammar', node.id);
  const grammarCard = cards.find((c) => c.id === cardId);

  const resolvedDefaultMode: 'full' | 'compact' =
    defaultMode === 'auto'
      ? (grammarCard?.reps ?? 0) === 0
        ? 'full'
        : 'compact'
      : defaultMode;

  const [viewMode, setViewMode] = useState<'full' | 'compact'>(resolvedDefaultMode);

  useEffect(() => {
    setViewMode(resolvedDefaultMode);
    setSavedNotice(null);
  }, [node.id, resolvedDefaultMode]);

  const now = useMemo(() => new Date(), [grammarCard?.reps, grammarCard?.due]);
  const preview = useMemo(() => {
    const base = grammarCard ?? createNewStoredCard('grammar', node.id, now);
    return previewNextIntervals(base, now);
  }, [grammarCard, node.id, now]);

  const handleSelfReview = async (rating: ReviewRating) => {
    const nextInterval = formatIntervalRu(preview[rating], now);
    await reviewGrammarNode(node.id, rating);
    setSavedNotice(`Оценка «${RATING_LABELS_RU[rating]}» сохранена. Повтор через ${nextInterval}.`);
  };

  const deepTheory = node.deepTheory;
  const showFull = viewMode === 'full' && Boolean(deepTheory);

  return (
    <div className="space-y-4">
      <header className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className="bg-[var(--primary-soft)] font-bold text-[var(--primary-soft-foreground)]">
            {node.cefr}
          </Badge>
          <span className="text-xs font-medium text-muted-foreground">
            {showFull ? 'Подробный урок' : 'Шпаргалка'}
          </span>
        </div>
        <h2 className="text-2xl font-bold leading-tight tracking-tight text-foreground">
          {node.title}
        </h2>
        <div className="inline-block rounded-xl bg-muted px-3 py-1.5 font-mono text-xs font-semibold text-foreground">
          {node.formula}
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">{node.summaryRu}</p>

        {deepTheory && (
          <Tabs
            value={viewMode}
            onValueChange={(value) => {
              if (value === 'full' || value === 'compact') setViewMode(value);
            }}
            className="pt-0.5"
          >
            <TabsList className="grid w-full grid-cols-2 rounded-2xl p-1">
              <TabsTab value="full" className="min-h-11 rounded-xl text-xs font-semibold">
                Подробно с примерами
              </TabsTab>
              <TabsTab value="compact" className="min-h-11 rounded-xl text-xs font-semibold">
                Кратко (шпаргалка)
              </TabsTab>
            </TabsList>
          </Tabs>
        )}
      </header>

      {/* Plain-language intuition (full mode) */}
      {showFull && deepTheory && (
        <section className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-primary">
            <Lightbulb className="h-3.5 w-3.5" />
            Идея на пальцах
          </div>
          <p className="text-sm leading-relaxed text-foreground">{deepTheory.intuitionRu}</p>
        </section>
      )}

      {/* Russian-speaker trap */}
      <Alert variant="error" className="rounded-2xl">
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription className="text-xs leading-relaxed text-foreground/90">
          <strong className="text-destructive-foreground">Ловушка для русскоязычных: </strong>
          {node.ruTrap}
        </AlertDescription>
      </Alert>

      {/* Contrast comparison */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          { side: node.contrast.left, signals: node.signalWords.left, tone: 'info' as const, sideKey: 'left' },
          { side: node.contrast.right, signals: node.signalWords.right, tone: 'primary' as const, sideKey: 'right' },
        ].map(({ side, signals, tone, sideKey }) => (
          <div
            key={side.label}
            className={cn(
              'flex flex-col gap-3 rounded-2xl p-4',
              tone === 'info' ? 'bg-[var(--info-soft)]' : 'bg-[var(--primary-soft)]'
            )}
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={cn(
                    'text-base font-bold',
                    tone === 'info' ? 'text-info-foreground' : 'text-[var(--primary-soft-foreground)]'
                  )}
                >
                  {side.label}
                </span>
                <code className="rounded-lg bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground">
                  {side.formula}
                </code>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{side.usageRu}</p>
            </div>

            <div className="flex items-start justify-between gap-2 border-t border-foreground/10 pt-3">
              <div className="min-w-0">
                <div className="text-[15px] font-semibold leading-snug text-foreground">
                  {side.exampleEn}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">{side.exampleRu}</div>
              </div>
              <SpeakButton
                text={side.exampleEn}
                audioKey={`gram-${node.id}-${sideKey}`}
                label={`Озвучить: ${side.exampleEn}`}
                compact
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {signals.map((word) => (
                <Badge key={word} variant="outline" className="bg-card font-medium text-muted-foreground">
                  {word}
                </Badge>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Forms builder table (+ / - / ? / short) */}
      {showFull && deepTheory && (
        <Card className="rounded-2xl">
          <CardPanel className="space-y-3 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <BookOpen className="h-3.5 w-3.5 text-primary" />
              Как строить: + / − / ?
            </div>
            <div className="divide-y divide-border">
              {deepTheory.formsTable.map((row, idx) => {
                const kindMeta = FORM_KIND_META[row.kind];
                return (
                  <div
                    key={`${row.kind}-${row.labelRu}`}
                    className="flex items-start justify-between gap-2.5 py-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className={cn(
                            'min-w-6 justify-center px-1.5 text-[11px] font-bold',
                            kindMeta.toneClass
                          )}
                        >
                          {kindMeta.badge}
                        </Badge>
                        <span className="text-xs font-semibold text-foreground">{row.labelRu}</span>
                        <code className="rounded-md bg-muted px-2 py-0.5 font-mono text-[11px] font-medium text-foreground">
                          {row.pattern}
                        </code>
                      </div>
                      <div className="text-[14px] font-semibold leading-snug text-foreground">
                        {row.exampleEn}
                      </div>
                      <div className="text-xs text-muted-foreground">{row.exampleRu}</div>
                    </div>
                    <SpeakButton
                      text={row.exampleEn}
                      audioKey={getTheoryFormAudioKey(node.id, idx)}
                      label={`Озвучить: ${row.exampleEn}`}
                      compact
                    />
                  </div>
                );
              })}
            </div>
          </CardPanel>
        </Card>
      )}

      {/* Minimal pairs ("Compare meaning") */}
      {showFull && deepTheory && (
        <Card className="rounded-2xl">
          <CardPanel className="space-y-3 p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <GitCompareArrows className="h-3.5 w-3.5 text-primary" />
              Сравни смысл (минимальные пары)
            </div>
            <div className="space-y-3">
              {deepTheory.minimalPairs.map((pair, idx) => (
                <div
                  key={`${pair.leftEn}-${pair.rightEn}`}
                  className="overflow-hidden rounded-xl border border-border bg-muted/35"
                >
                  <div className="grid grid-cols-1 divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                    <div className="flex items-start justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold leading-snug text-foreground">
                          {pair.leftEn}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">{pair.leftRu}</div>
                      </div>
                      <SpeakButton
                        text={pair.leftEn}
                        audioKey={getTheoryPairAudioKey(node.id, idx, 'left')}
                        label={`Озвучить: ${pair.leftEn}`}
                        compact
                      />
                    </div>
                    <div className="flex items-start justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <div className="text-[14px] font-semibold leading-snug text-foreground">
                          {pair.rightEn}
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">{pair.rightRu}</div>
                      </div>
                      <SpeakButton
                        text={pair.rightEn}
                        audioKey={getTheoryPairAudioKey(node.id, idx, 'right')}
                        label={`Озвучить: ${pair.rightEn}`}
                        compact
                      />
                    </div>
                  </div>
                  <div className="border-t border-border bg-card px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                    <strong className="font-semibold text-foreground">Разница: </strong>
                    {pair.diffRu}
                  </div>
                </div>
              ))}
            </div>
          </CardPanel>
        </Card>
      )}

      {/* Real-life annotated examples with visual highlight */}
      {showFull && deepTheory && (
        <Card className="rounded-2xl">
          <CardPanel className="space-y-3 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                Примеры из жизни с разбором
              </div>
              <Badge variant="outline" className="tabular-nums text-[11px]">
                {deepTheory.annotatedExamples.length} примеров
              </Badge>
            </div>
            <div className="divide-y divide-border">
              {deepTheory.annotatedExamples.map((ex, idx) => (
                <div
                  key={ex.sentenceEn}
                  className="flex items-start justify-between gap-2.5 py-3 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0 space-y-1">
                    {ex.contextTag && (
                      <span className="inline-block rounded-md bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {ex.contextTag}
                      </span>
                    )}
                    <div className="text-[15px] font-semibold leading-snug text-foreground">
                      <HighlightedSentence sentence={ex.sentenceEn} highlight={ex.highlight} />
                    </div>
                    <div className="text-xs text-muted-foreground">{ex.translationRu}</div>
                    <p className="text-xs leading-relaxed text-foreground/80">
                      <span className="font-semibold text-primary">Почему так: </span>
                      {ex.whyRu}
                    </p>
                  </div>
                  <SpeakButton
                    text={ex.sentenceEn}
                    audioKey={getTheoryExampleAudioKey(node.id, idx)}
                    label={`Озвучить: ${ex.sentenceEn}`}
                    compact
                  />
                </div>
              ))}
            </div>
          </CardPanel>
        </Card>
      )}

      {/* Rule steps */}
      <Card className="rounded-2xl">
        <CardPanel className="p-4">
          <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5 text-primary" />
            Как выбирать за 3 секунды
          </div>
          <ol className="space-y-2.5 text-sm leading-relaxed text-foreground">
            {node.ruleStepsRu.map((step, i) => (
              <li key={step} className="flex gap-3">
                <span className="tabular-nums mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground">
                  {i + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
        </CardPanel>
      </Card>

      {/* Pitfalls */}
      {node.pitfalls.length > 0 && (
        <section className="rounded-2xl bg-[var(--warning-soft)] p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-warning-foreground">
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" />
            Частые ошибки
          </div>
          <div className="divide-y divide-foreground/10 text-sm">
            {node.pitfalls.map((pitfall) => (
              <div key={pitfall.wrong} className="py-2.5 first:pt-1 last:pb-0">
                <div className="text-xs text-destructive-foreground line-through">
                  {pitfall.wrong}
                </div>
                <div className="mt-0.5 font-semibold text-success-foreground">{pitfall.right}</div>
                <div className="mt-1 text-xs text-muted-foreground">{pitfall.noteRu}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick self-review FSRS block + practice CTA */}
      {showSelfReview && (
        <Card className="rounded-2xl">
          <CardPanel className="p-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-foreground">Закрепить и запомнить тему</h3>
              {grammarCard && (
                <span className="tabular-nums text-xs text-muted-foreground">
                  Повторений: {grammarCard.reps}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              После теории лучше всего сразу сделать несколько заданий или оценить, насколько
              уверенно помнишь правило.
            </p>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                onClick={() => startGrammarTopicSession(node.id)}
                className="pressable min-h-11 w-full rounded-xl text-xs font-semibold"
              >
                <Play className="h-3.5 w-3.5" />
                Отработать тему в заданиях
              </Button>
              <Button
                variant="secondary"
                onClick={() => useAppStore.getState().openWriting(node.id)}
                className="pressable min-h-11 w-full rounded-xl bg-[var(--info-soft)] text-xs font-semibold text-info-foreground hover:bg-[var(--info-soft)]/80"
              >
                Практика письма по этой теме
              </Button>
            </div>

            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {REVIEW_RATINGS.map((rating) => (
                <Button
                  key={rating}
                  type="button"
                  variant="outline"
                  onClick={() => void handleSelfReview(rating)}
                  className={cn(
                    'pressable flex h-auto min-h-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1.5 text-center',
                    SELF_REVIEW_CLASSES[rating]
                  )}
                >
                  <span className="text-xs font-semibold leading-tight">
                    {RATING_LABELS_RU[rating]}
                  </span>
                  <span className="tabular-nums text-[11px] font-normal leading-tight opacity-85">
                    {formatIntervalRu(preview[rating], now)}
                  </span>
                </Button>
              ))}
            </div>

            {savedNotice && (
              <Alert variant="success" className="animate-panel-in mt-3 rounded-xl py-2.5">
                <CheckCircle2 className="h-4 w-4" />
                <AlertDescription className="text-xs font-medium text-success-foreground">
                  {savedNotice}
                </AlertDescription>
              </Alert>
            )}
          </CardPanel>
        </Card>
      )}
    </div>
  );
}

export function GrammarView() {
  const grammarNodes = useAppStore((s) => s.catalog.grammarNodes);
  const loadedPacks = useAppStore((s) => s.catalog.packs);
  const packRegistry = useAppStore((s) => s.packRegistry);
  const activePackIds = useAppStore((s) => s.activePackIds);
  const isSwitchingPacks = useAppStore((s) => s.isSwitchingPacks);
  const togglePack = useAppStore((s) => s.togglePack);
  const cards = useAppStore((s) => s.cards);
  const selectedGrammarId = useAppStore((s) => s.selectedGrammarId);
  const setSelectedGrammarId = useAppStore((s) => s.setSelectedGrammarId);
  const [subTab, setSubTab] = useState<'rules' | 'packs'>('rules');
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  const selectedNode = selectedGrammarId
    ? grammarNodes.find((g) => g.id === selectedGrammarId) ?? null
    : null;

  const packProgressById = useMemo(() => {
    const cardByEntity = new Map(
      cards.map((c) => [`${c.entityType}:${c.entityId}`, c])
    );
    const map = new Map<string, { mastered: number; total: number; pct: number }>();
    for (const pack of loadedPacks) {
      const usesGrammar = pack.grammarNodes.length > 0;
      const total = usesGrammar ? pack.grammarNodes.length : pack.lexemes.length;
      const mastered = usesGrammar
        ? pack.grammarNodes.filter((g) => (cardByEntity.get(`grammar:${g.id}`)?.reps ?? 0) > 0).length
        : pack.lexemes.filter((l) => (cardByEntity.get(`lexeme:${l.id}`)?.reps ?? 0) > 0).length;
      const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
      map.set(pack.id, { mastered, total, pct });
    }
    return map;
  }, [loadedPacks, cards]);

  if (selectedNode) {
    return (
      <div className="animate-item-in space-y-3">
        <Button
          variant="ghost"
          onClick={() => setSelectedGrammarId(null)}
          className="pressable -ml-2 min-h-11 rounded-xl px-2.5 text-sm font-medium text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          К списку тем
        </Button>
        <GrammarRuleCard node={selectedNode} showSelfReview defaultMode="full" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-foreground">
          Правила
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Подробные уроки с примерами, таблицы форм и карта учебных паков A2 → B2.
        </p>
      </header>

      <Tabs
        value={subTab}
        onValueChange={(value) => {
          if (value === 'rules' || value === 'packs') setSubTab(value);
        }}
        className="gap-4"
      >
        <TabsList size="lg" className="grid w-full grid-cols-2 rounded-2xl p-1">
          <TabsTab value="rules" className="min-h-11 rounded-xl text-xs font-semibold">
            Правила ({grammarNodes.length})
          </TabsTab>
          <TabsTab value="packs" className="min-h-11 rounded-xl text-xs font-semibold">
            Карта паков ({packRegistry.length})
          </TabsTab>
        </TabsList>

        <TabsPanel value="rules" className="animate-item-in space-y-3">
          {/* Beginner formula glossary */}
          <Card className="overflow-hidden rounded-2xl">
            <Collapsible open={glossaryOpen} onOpenChange={setGlossaryOpen}>
              <CollapsibleTrigger
                render={
                  <button
                    type="button"
                    className="pressable flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left text-xs font-semibold text-foreground outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                  />
                }
              >
                <span className="flex items-center gap-2">
                  <BookOpen className="h-4 w-4 text-primary" />
                  <span>Новичку: как читать формулы (S, V1, V2, V3, V-ing)</span>
                </span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                    glossaryOpen && 'rotate-180'
                  )}
                />
              </CollapsibleTrigger>
              <CollapsiblePanel>
                <div className="grid grid-cols-1 gap-2 border-t border-border px-4 py-3 sm:grid-cols-2">
                  {FORMULA_GLOSSARY.map((entry) => (
                    <div key={entry.symbol} className="rounded-xl bg-muted/45 p-2.5">
                      <div className="flex items-center gap-2">
                        <code className="rounded-md bg-card px-2 py-0.5 font-mono text-xs font-bold text-primary">
                          {entry.symbol}
                        </code>
                        <span className="text-xs font-semibold text-foreground">
                          {entry.titleRu}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {entry.explanationRu}
                      </p>
                      <div className="mt-1 font-mono text-[11px] font-medium text-foreground/85">
                        {entry.exampleEn}
                      </div>
                    </div>
                  ))}
                </div>
              </CollapsiblePanel>
            </Collapsible>
          </Card>

          <Card className="divide-y divide-border overflow-hidden rounded-2xl">
            {grammarNodes.map((node) => {
              const card = cards.find((c) => c.entityType === 'grammar' && c.entityId === node.id);
              const examplesCount =
                2 +
                (node.deepTheory?.annotatedExamples.length ?? 0) +
                (node.deepTheory?.minimalPairs.length ?? 0) * 2;
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => setSelectedGrammarId(node.id)}
                  className="pressable flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3.5 text-left outline-none hover:bg-muted/55 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge className="bg-[var(--primary-soft)] font-bold text-[var(--primary-soft-foreground)]">
                        {node.cefr}
                      </Badge>
                      {node.deepTheory && (
                        <span className="tabular-nums text-[11px] font-medium text-muted-foreground">
                          {examplesCount}+ примеров
                        </span>
                      )}
                      {card && (
                        <span className="tabular-nums text-xs text-muted-foreground">
                          · Повторений: {card.reps}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-[15px] font-semibold leading-snug text-foreground">
                      {node.title}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                      {node.summaryRu}
                    </p>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" />
                </button>
              );
            })}
          </Card>
        </TabsPanel>

        <TabsPanel value="packs" className="animate-item-in space-y-3">
          <Card className="rounded-2xl border-[var(--primary-border)] bg-[var(--primary-soft)]/45 p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-bold text-foreground">
                  Не уверен, какие паки включить?
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Короткий адаптивный тест (1–3 мин) проверит A2–B2 и подберёт план под твои пробелы.
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => useAppStore.getState().openPlacement('diagnostic')}
                className="pressable min-h-11 shrink-0 rounded-xl px-3.5 text-xs font-semibold"
              >
                Тест уровня
              </Button>
            </div>
          </Card>

          {packRegistry.map((pack) => {
            const active = activePackIds.includes(pack.packId);
            const isLastActive = active && activePackIds.length === 1;
            const progress = packProgressById.get(pack.packId);
            const unmetPrereqs = (pack.prerequisites ?? []).filter((prereqId) => {
              const p = packProgressById.get(prereqId);
              return !p || p.mastered === 0;
            });
            const prereqTitles = unmetPrereqs.map(
              (id) => packRegistry.find((p) => p.packId === id)?.title ?? id
            );

            return (
              <Card
                key={pack.packId}
                className={cn(
                  'rounded-2xl p-4 transition-colors',
                  active && 'border-[var(--primary-border)]'
                )}
              >
                <label
                  className={cn(
                    'flex min-h-11 items-start justify-between gap-3',
                    isSwitchingPacks || isLastActive ? 'cursor-default' : 'cursor-pointer'
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge
                        variant={active ? 'default' : 'secondary'}
                        size="sm"
                        className="font-bold"
                      >
                        {pack.level}
                      </Badge>
                      <h2 className="text-[15px] font-semibold leading-tight text-foreground">
                        {pack.title}
                      </h2>
                    </div>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {pack.description}
                    </p>
                  </div>
                  <div className="flex min-h-11 shrink-0 items-center justify-end pl-1">
                    <Switch
                      checked={active}
                      disabled={isSwitchingPacks || isLastActive}
                      aria-label={`Включить пак ${pack.title}`}
                      onCheckedChange={() => void togglePack(pack.packId)}
                    />
                  </div>
                </label>

                {progress && (
                  <Progress value={progress.pct} className="mt-3 gap-1.5">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>Начато тем / элементов</span>
                      <span className="tabular-nums font-semibold text-foreground">
                        {progress.mastered} / {progress.total}
                      </span>
                    </div>
                    <ProgressTrack className="h-1.5 bg-muted">
                      <ProgressIndicator className="rounded-full bg-primary" />
                    </ProgressTrack>
                  </Progress>
                )}

                {prereqTitles.length > 0 && (
                  <div className="mt-3 flex items-start gap-1.5 rounded-xl bg-muted px-3 py-2 text-[11px] text-muted-foreground">
                    <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
                    <span>
                      Рекомендуется сначала пройти:{' '}
                      <strong className="font-semibold text-foreground">
                        {prereqTitles.join(', ')}
                      </strong>
                    </span>
                  </div>
                )}
              </Card>
            );
          })}
        </TabsPanel>
      </Tabs>
    </div>
  );
}
