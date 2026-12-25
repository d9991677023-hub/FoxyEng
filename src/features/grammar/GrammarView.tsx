import { AlertTriangle, ArrowLeft, ChevronRight, Sparkles } from 'lucide-react';
import type { GrammarNode } from '../../content/schemas';
import { useAppStore } from '../../store/useAppStore';

interface GrammarRuleCardProps {
  node: GrammarNode;
}

export function GrammarRuleCard({ node }: GrammarRuleCardProps) {
  return (
    <div className="space-y-4">
      <div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-700 dark:bg-orange-950/70 dark:text-orange-300">
          {node.cefr} • Микро-правило
        </div>
        <h2 className="mt-2 text-xl font-bold tracking-tight">{node.title}</h2>
        <div className="mt-2 inline-block rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {node.formula}
        </div>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {node.summaryRu}
        </p>
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-200">
          <span className="font-semibold">Ловушка для русскоязычных: </span>
          {node.ruTrap}
        </div>
      </div>

      {/* Contrast comparison */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {[
          { side: node.contrast.left, signals: node.signalWords.left, accent: 'sky' as const },
          { side: node.contrast.right, signals: node.signalWords.right, accent: 'orange' as const },
        ].map(({ side, signals, accent }) => (
          <div
            key={side.label}
            className={`rounded-2xl border p-4 ${
              accent === 'sky'
                ? 'border-sky-200 bg-sky-50/70 dark:border-sky-900/60 dark:bg-sky-950/30'
                : 'border-orange-200 bg-orange-50/70 dark:border-orange-900/60 dark:bg-orange-950/30'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold">{side.label}</span>
              <code className="rounded-lg bg-white/80 px-2 py-0.5 text-xs font-semibold text-slate-800 dark:bg-slate-900 dark:text-slate-200">
                {side.formula}
              </code>
            </div>
            <p className="mt-2 text-xs text-slate-700 dark:text-slate-300">{side.usageRu}</p>
            <div className="mt-2.5 rounded-xl bg-white/80 p-2.5 text-xs dark:bg-slate-900/70">
              <div className="font-semibold text-slate-900 dark:text-slate-100">{side.exampleEn}</div>
              <div className="mt-0.5 text-slate-500 dark:text-slate-400">{side.exampleRu}</div>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {signals.map((word) => (
                <span
                  key={word}
                  className="rounded-md bg-white/80 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-900/70 dark:text-slate-300"
                >
                  {word}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Rule steps */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          <Sparkles className="h-3.5 w-3.5 text-orange-500" />
          Как выбирать за 3 секунды
        </div>
        <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
          {node.ruleStepsRu.map((step, i) => (
            <li key={step} className="flex gap-2.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {i + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Pitfalls */}
      {node.pitfalls.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/20">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5" />
            Частые ошибки
          </div>
          <div className="space-y-2.5 text-xs">
            {node.pitfalls.map((pitfall) => (
              <div key={pitfall.wrong} className="rounded-xl bg-white/80 p-2.5 dark:bg-slate-900/70">
                <div className="text-rose-600 line-through dark:text-rose-400">{pitfall.wrong}</div>
                <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                  {pitfall.right}
                </div>
                <div className="mt-1 text-slate-600 dark:text-slate-300">{pitfall.noteRu}</div>
              </div>
            ))}
          </div>
        </div>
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
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedGrammarId(null)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-medium text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          К списку тем
        </button>
        <GrammarRuleCard node={selectedNode} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Грамматика</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Контрастные пары времён и короткие микро-правила.
        </p>
      </div>

      <div className="space-y-3">
        {grammarNodes.map((node) => {
          const card = cards.find((c) => c.entityType === 'grammar' && c.entityId === node.id);
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => setSelectedGrammarId(node.id)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-orange-300 active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900 dark:hover:border-orange-700"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-orange-100 px-2 py-0.5 text-[11px] font-bold text-orange-700 dark:bg-orange-950/70 dark:text-orange-300">
                    {node.cefr}
                  </span>
                  {card && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Повторений: {card.reps}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 font-bold">{node.title}</div>
                <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                  {node.summaryRu}
                </p>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
