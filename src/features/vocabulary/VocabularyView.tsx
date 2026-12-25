import { useState } from 'react';
import { Search } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';

export function VocabularyView() {
  const lexemes = useAppStore((s) => s.catalog.lexemes);
  const cards = useAppStore((s) => s.cards);
  const [query, setQuery] = useState('');

  const trimmed = query.trim().toLowerCase();
  const filtered = trimmed
    ? lexemes.filter(
        (l) =>
          l.lemma.toLowerCase().includes(trimmed) ||
          l.translationRu.toLowerCase().includes(trimmed) ||
          l.forms?.past?.toLowerCase().includes(trimmed) ||
          l.forms?.pastParticiple?.toLowerCase().includes(trimmed)
      )
    : lexemes;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Словарь</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Базовые глаголы с формами V1 / V2 / V3 и прогрессом FSRS.
        </p>
      </div>

      <label className="relative block">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск глагола или перевода..."
          className="min-h-11 w-full rounded-2xl border border-slate-200 bg-white pl-10 pr-4 text-sm outline-none focus:border-orange-500 dark:border-slate-800 dark:bg-slate-900"
        />
      </label>

      <div className="space-y-3">
        {filtered.map((lexeme) => {
          const card = cards.find((c) => c.entityType === 'lexeme' && c.entityId === lexeme.id);
          return (
            <article
              key={lexeme.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-baseline gap-2">
                    <h2 className="text-lg font-bold">{lexeme.lemma}</h2>
                    {lexeme.transcription && (
                      <span className="text-xs text-slate-400">{lexeme.transcription}</span>
                    )}
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {lexeme.translationRu}
                  </p>
                </div>
                <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {lexeme.cefr} • {card ? `reps: ${card.reps}` : 'новое'}
                </span>
              </div>

              {lexeme.forms && (
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  {lexeme.forms.past && (
                    <span className="rounded-lg bg-sky-50 px-2.5 py-1 font-medium text-sky-700 dark:bg-sky-950/50 dark:text-sky-300">
                      V2: {lexeme.forms.past}
                    </span>
                  )}
                  {lexeme.forms.pastParticiple && (
                    <span className="rounded-lg bg-orange-50 px-2.5 py-1 font-medium text-orange-700 dark:bg-orange-950/50 dark:text-orange-300">
                      V3: {lexeme.forms.pastParticiple}
                    </span>
                  )}
                  {lexeme.forms.presentParticiple && (
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      -ing: {lexeme.forms.presentParticiple}
                    </span>
                  )}
                </div>
              )}

              <div className="mt-3 rounded-xl bg-slate-50 p-2.5 text-xs dark:bg-slate-800/60">
                <div className="font-medium text-slate-800 dark:text-slate-100">
                  {lexeme.exampleEn}
                </div>
                <div className="mt-0.5 text-slate-500 dark:text-slate-400">{lexeme.exampleRu}</div>
              </div>
            </article>
          );
        })}

        {filtered.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            Ничего не найдено по запросу «{query}».
          </div>
        )}
      </div>
    </div>
  );
}
