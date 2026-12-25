import { useState } from 'react';
import { Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsPanel, TabsTab } from '@/components/ui/tabs';
import { SpeakButton } from '@/features/audio/SpeakButton';
import { VerbsView } from '@/features/verbs/VerbsView';
import { useAppStore } from '@/store/useAppStore';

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
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-foreground">
          Словарь
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Лексика из активных паков и тренажёр глаголов.
        </p>
      </header>

      <Tabs
        value={vocabSubTab}
        onValueChange={(value) => {
          if (value === 'lexemes' || value === 'verbs') setVocabSubTab(value);
        }}
        className="gap-4"
      >
        <TabsList size="lg" className="grid w-full grid-cols-2 rounded-2xl p-1">
          <TabsTab value="lexemes" className="min-h-11 rounded-xl text-xs font-semibold">
            Словарь ({lexemes.length})
          </TabsTab>
          <TabsTab value="verbs" className="min-h-11 rounded-xl text-xs font-semibold">
            Глаголы V1–V3
          </TabsTab>
        </TabsList>

        <TabsPanel value="verbs" className="animate-item-in">
          <VerbsView />
        </TabsPanel>

        <TabsPanel value="lexemes" className="animate-item-in space-y-3">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              size="lg"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Поиск слова или перевода…"
              className="rounded-2xl bg-card [&_input]:min-h-11 [&_input]:pl-9"
            />
          </label>

          <Card className="divide-y divide-border overflow-hidden rounded-2xl">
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
                        <h2 className="text-lg font-bold leading-tight text-foreground">
                          {lexeme.lemma}
                        </h2>
                        {ipa && (
                          <span className="text-xs font-medium text-muted-foreground">{ipa}</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-sm text-muted-foreground">{lexeme.translationRu}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <Badge variant="secondary" className="tabular-nums font-medium">
                        {lexeme.cefr} • {card ? `${card.reps}×` : 'нов.'}
                      </Badge>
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
                        <Badge variant="info" className="font-medium">
                          V2: {lexeme.forms.past}
                        </Badge>
                      )}
                      {lexeme.forms.pastParticiple && (
                        <Badge className="bg-[var(--primary-soft)] font-medium text-[var(--primary-soft-foreground)]">
                          V3: {lexeme.forms.pastParticiple}
                        </Badge>
                      )}
                      {lexeme.forms.presentParticiple && (
                        <Badge variant="secondary" className="font-medium">
                          -ing: {lexeme.forms.presentParticiple}
                        </Badge>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-foreground">{lexeme.exampleEn}</div>
                      <div className="mt-0.5 text-muted-foreground">{lexeme.exampleRu}</div>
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
              <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                Ничего не найдено по запросу «{query}».
              </div>
            )}
          </Card>
        </TabsPanel>
      </Tabs>
    </div>
  );
}
