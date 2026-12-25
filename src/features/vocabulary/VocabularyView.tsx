import { useState } from 'react';
import { Search } from 'lucide-react';
import { SpeakButton } from '../audio/SpeakButton';
import { VerbsView } from '../verbs/VerbsView';
import { useAppStore } from '../../store/useAppStore';

export function VocabularyView() {
  const lexemes = useAppStore((s) => s.catalog.lexemes);
  const cards = useAppStore((s) => s.cards);
  const vocabSubTab = useAppStore((s) => s.vocabSubTab);
  const setVocabSubTab = useAppStore((s) => s.setVocabSubTab);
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
      <header>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
          Словарь
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Лексика из активных паков и тренажёр глаголов.
        </p>
      </header>

      {/* Sub-tab switcher keeps mobile bottom bar at 5 icons */}
      <div className="surface-subtle grid grid-cols-2 gap-1 rounded-2xl p-1">
        {([
          { id: 'lexemes', label: `Словарь (${lexemes.length})` },
          { id: 'verbs', label: 'Глаголы V1–V3' },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setVocabSubTab(tab.id)}
            className={`pressable min-h-11 rounded-xl px-2 text-xs font-semibold ${
              vocabSubTab === tab.id
                ? 'bg-[var(--surface-card)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {vocabSubTab === 'verbs' ? (
        <div key="verbs" className="animate-item-in">
          <VerbsView />
        </div>
      ) : (
        <div key="lexemes" className="animate-item-in space-y-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск слова или перевода…"
              className="min-h-11 w-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] pl-10 pr-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none transition-colors duration-150 focus:border-[var(--accent)]"
            />
          </label>

          <div className="surface-card divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl">
            {filtered.map((lexeme) => {
              const card = cards.find(
                (c) => c.entityType === 'lexeme' && c.entityId === lexeme.id
              );
              const ipa = lexeme.ipa ?? lexeme.transcription;
              return (
                <article key={lexeme.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h2 className="text-lg font-bold leading-tight text-[var(--text-primary)]">
                          {lexeme.lemma}
                        </h2>
                        {ipa && (
                          <span className="text-xs font-medium text-[var(--text-muted)]">{ipa}</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm text-[var(--text-secondary)]">
                        {lexeme.translationRu}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="tabular-nums surface-subtle rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)]">
                        {lexeme.cefr} • {card ? `${card.reps}×` : 'нов.'}
                      </span>
                      <SpeakButton
                        text={
                          lexeme.pos === 'verb' &&
                          lexeme.forms?.past &&
                          lexeme.forms?.pastParticiple
                            ? `${lexeme.lemma}. ${lexeme.forms.past}. ${lexeme.forms.pastParticiple}.`
                            : lexeme.lemma
                        }
                        audioKey={
                          lexeme.pos === 'verb' &&
                          lexeme.forms?.past &&
                          lexeme.forms?.pastParticiple
                            ? `verb-${lexeme.id}-forms`
                            : lexeme.audioKey
                        }
                        label={`Озвучить ${lexeme.lemma}`}
                        compact
                      />
                    </div>
                  </div>

                  {lexeme.forms && (
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {lexeme.forms.past && (
                        <span className="rounded-lg bg-[var(--info-soft)] px-2.5 py-1 font-medium text-[var(--info-text)]">
                          V2: {lexeme.forms.past}
                        </span>
                      )}
                      {lexeme.forms.pastParticiple && (
                        <span className="rounded-lg bg-[var(--accent-soft)] px-2.5 py-1 font-medium text-[var(--accent-soft-text)]">
                          V3: {lexeme.forms.pastParticiple}
                        </span>
                      )}
                      {lexeme.forms.presentParticiple && (
                        <span className="surface-subtle rounded-lg px-2.5 py-1 font-medium text-[var(--text-secondary)]">
                          -ing: {lexeme.forms.presentParticiple}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="surface-subtle flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--text-primary)]">
                        {lexeme.exampleEn}
                      </div>
                      <div className="mt-0.5 text-[var(--text-secondary)]">{lexeme.exampleRu}</div>
                    </div>
                    <SpeakButton
                      text={lexeme.exampleEn}
                      audioKey={lexeme.audioKey ?? `lex-${lexeme.id}`}
                      label={`Озвучить пример: ${lexeme.exampleEn}`}
                      compact
                    />
                  </div>
                </article>
              );
            })}

            {filtered.length === 0 && (
              <div className="px-4 py-8 text-center text-sm text-[var(--text-muted)]">
                Ничего не найдено по запросу «{query}».
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
