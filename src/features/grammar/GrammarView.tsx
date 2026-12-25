import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronRight, Sparkles } from 'lucide-react';
import type { GrammarNode } from '../../content/schemas';
import {
  createNewStoredCard,
  formatIntervalRu,
  makeCardId,
  previewNextIntervals,
  RATING_LABELS_RU,
  REVIEW_RATINGS,
  type ReviewRating,
} from '../../core/fsrs/scheduler';
import { SpeakButton } from '../audio/SpeakButton';
import { useAppStore } from '../../store/useAppStore';

interface GrammarRuleCardProps {
  node: GrammarNode;
  showSelfReview?: boolean;
}

const SELF_REVIEW_CLASSES: Readonly<Record<ReviewRating, string>> = {
  again:
    'border-[var(--danger-border)] bg-[var(--danger-soft)] text-[var(--danger-text)]',
  hard:
    'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning-text)]',
  good:
    'border-[var(--success-border)] bg-[var(--success-soft)] text-[var(--success-text)]',
  easy:
    'border-[var(--info-border)] bg-[var(--info-soft)] text-[var(--info-text)]',
};

export function GrammarRuleCard({ node, showSelfReview = false }: GrammarRuleCardProps) {
  const cards = useAppStore((s) => s.cards);
  const reviewGrammarNode = useAppStore((s) => s.reviewGrammarNode);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const cardId = makeCardId('grammar', node.id);
  const grammarCard = cards.find((c) => c.id === cardId);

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

  return (
    <div className="space-y-4">
      {/* Header block */}
      <header className="space-y-2">
        <div className="flex items-center gap-2">
          <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-soft-text)]">
            {node.cefr}
          </span>
          <span className="text-xs font-medium text-[var(--text-muted)]">Микро-правило</span>
        </div>
        <h2 className="text-2xl font-bold leading-tight tracking-tight text-[var(--text-primary)]">
          {node.title}
        </h2>
        <div className="surface-subtle inline-block rounded-xl px-3 py-1.5 font-mono text-xs font-semibold text-[var(--text-primary)]">
          {node.formula}
        </div>
        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{node.summaryRu}</p>
        <div className="rounded-2xl bg-[var(--danger-soft)] px-4 py-3 text-xs leading-relaxed text-[var(--danger-text)]">
          <span className="font-semibold">Ловушка для русскоязычных: </span>
          <span className="text-[var(--text-primary)]/90">{node.ruTrap}</span>
        </div>
      </header>

      {/* Contrast comparison (flat tinted panels, no nested bordered boxes) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          { side: node.contrast.left, signals: node.signalWords.left, tone: 'info' as const, sideKey: 'left' },
          { side: node.contrast.right, signals: node.signalWords.right, tone: 'accent' as const, sideKey: 'right' },
        ].map(({ side, signals, tone, sideKey }) => (
          <div
            key={side.label}
            className={`flex flex-col gap-3 rounded-2xl p-4 ${
              tone === 'info' ? 'bg-[var(--info-soft)]' : 'bg-[var(--accent-soft)]'
            }`}
          >
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`text-base font-bold ${
                    tone === 'info' ? 'text-[var(--info-text)]' : 'text-[var(--accent-soft-text)]'
                  }`}
                >
                  {side.label}
                </span>
                <code className="rounded-lg bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                  {side.formula}
                </code>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{side.usageRu}</p>
            </div>

            <div className="flex items-start justify-between gap-2 border-t border-black/10 pt-3 dark:border-white/10">
              <div className="min-w-0">
                <div className="text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                  {side.exampleEn}
                </div>
                <div className="mt-0.5 text-xs text-[var(--text-secondary)]">{side.exampleRu}</div>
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
                <span
                  key={word}
                  className="rounded-md bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]"
                >
                  {word}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Rule steps */}
      <section className="surface-card rounded-2xl p-4">
        <div className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
          Как выбирать за 3 секунды
        </div>
        <ol className="space-y-2.5 text-sm leading-relaxed text-[var(--text-primary)]">
          {node.ruleStepsRu.map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="tabular-nums surface-subtle mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-[var(--text-secondary)]">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Pitfalls (hairline dividers instead of nested cards) */}
      {node.pitfalls.length > 0 && (
        <section className="rounded-2xl bg-[var(--warning-soft)] p-4">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--warning-text)]">
            <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" />
            Частые ошибки
          </div>
          <div className="divide-y divide-black/10 text-sm dark:divide-white/10">
            {node.pitfalls.map((pitfall) => (
              <div key={pitfall.wrong} className="py-2.5 first:pt-1 last:pb-0">
                <div className="text-xs text-[var(--danger-text)] line-through">{pitfall.wrong}</div>
                <div className="mt-0.5 font-semibold text-[var(--success-text)]">{pitfall.right}</div>
                <div className="mt-1 text-xs text-[var(--text-secondary)]">{pitfall.noteRu}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick self-review FSRS block */}
      {showSelfReview && (
        <section className="surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[var(--text-primary)]">Запомнить тему</h3>
            {grammarCard && (
              <span className="tabular-nums text-xs text-[var(--text-muted)]">
                Повторений: {grammarCard.reps}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            Оцени, насколько уверенно помнишь правило — FSRS запланирует следующее повторение.
          </p>

          <div className="mt-3 grid grid-cols-4 gap-1.5">
            {REVIEW_RATINGS.map((rating) => (
              <button
                key={rating}
                type="button"
                onClick={() => void handleSelfReview(rating)}
                className={`pressable flex min-h-12 flex-col items-center justify-center rounded-xl border px-1 py-1.5 text-center ${SELF_REVIEW_CLASSES[rating]}`}
              >
                <span className="text-xs font-semibold leading-tight">{RATING_LABELS_RU[rating]}</span>
                <span className="tabular-nums mt-0.5 text-[11px] leading-tight opacity-85">
                  {formatIntervalRu(preview[rating], now)}
                </span>
              </button>
            ))}
          </div>

          {savedNotice && (
            <div className="animate-panel-in mt-3 flex items-center gap-2 rounded-xl bg-[var(--success-soft)] px-3 py-2 text-xs font-medium text-[var(--success-text)]">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--success)]" />
              <span>{savedNotice}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => useAppStore.getState().openWriting(node.id)}
            className="pressable mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--info-soft)] px-3 text-xs font-semibold text-[var(--info-text)]"
          >
            Практика письма по этой теме
          </button>
        </section>
      )}
    </div>
  );
}

export function GrammarView() {
  const grammarNodes = useAppStore((s) => s.catalog.grammarNodes);
  const cards = useAppStore((s) => s.cards);
  const selectedGrammarId = useAppStore((s) => s.selectedGrammarId);
  const setSelectedGrammarId = useAppStore((s) => s.setSelectedGrammarId);

  const selectedNode = selectedGrammarId
    ? grammarNodes.find((g) => g.id === selectedGrammarId) ?? null
    : null;

  if (selectedNode) {
    return (
      <div className="animate-item-in space-y-3">
        <button
          type="button"
          onClick={() => setSelectedGrammarId(null)}
          className="pressable -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
        >
          <ArrowLeft className="h-4 w-4" />
          К списку тем
        </button>
        <GrammarRuleCard node={selectedNode} showSelfReview />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
          Правила
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Контрастные пары времён и короткие микро-правила.
        </p>
      </header>

      <div className="surface-card divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl">
        {grammarNodes.map((node) => {
          const card = cards.find((c) => c.entityType === 'grammar' && c.entityId === node.id);
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => setSelectedGrammarId(node.id)}
              className="pressable flex min-h-16 w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[var(--surface-subtle)]/55"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent-soft-text)]">
                    {node.cefr}
                  </span>
                  {card && (
                    <span className="tabular-nums text-xs text-[var(--text-muted)]">
                      Повторений: {card.reps}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                  {node.title}
                </div>
                <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                  {node.summaryRu}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[var(--text-muted)]" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
