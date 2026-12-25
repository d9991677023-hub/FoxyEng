import { AlertCircle, Play, RotateCcw } from 'lucide-react';
import { Mascot } from '../../components/Mascot';
import { useAppStore } from '../../store/useAppStore';

export function MistakesView() {
  const activeMistakes = useAppStore((s) => s.activeMistakes);
  const drillById = useAppStore((s) => s.catalog.drillById);
  const grammarById = useAppStore((s) => s.catalog.grammarById);
  const startMistakesSession = useAppStore((s) => s.startMistakesSession);

  // Оставляем только ошибки по заданиям из текущих активных паков
  const visibleMistakes = activeMistakes.filter((entry) => drillById.has(entry.drillId));

  const groupedByGrammar = new Map<
    string,
    {
      grammarId: string;
      title: string;
      cefr: string;
      drillIds: string[];
      totalMistakes: number;
      lastMistakeAt: string;
    }
  >();

  for (const entry of visibleMistakes) {
    const drill = drillById.get(entry.drillId);
    if (!drill) continue;
    const node = grammarById.get(drill.grammarNodeId);
    const existing = groupedByGrammar.get(drill.grammarNodeId);
    if (!existing) {
      groupedByGrammar.set(drill.grammarNodeId, {
        grammarId: drill.grammarNodeId,
        title: node?.title ?? drill.grammarNodeId,
        cefr: node?.cefr ?? 'A2',
        drillIds: [entry.drillId],
        totalMistakes: entry.totalMistakes,
        lastMistakeAt: entry.lastMistakeAt,
      });
    } else {
      existing.drillIds.push(entry.drillId);
      existing.totalMistakes += entry.totalMistakes;
      if (Date.parse(entry.lastMistakeAt) > Date.parse(existing.lastMistakeAt)) {
        existing.lastMistakeAt = entry.lastMistakeAt;
      }
    }
  }

  const groups = Array.from(groupedByGrammar.values()).sort(
    (a, b) => Date.parse(b.lastMistakeAt) - Date.parse(a.lastMistakeAt)
  );

  if (visibleMistakes.length === 0) {
    return (
      <div className="space-y-4">
        <header>
          <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
            Ошибки
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Точечная отработка проблемных заданий из последних тренировок.
          </p>
        </header>

        <section className="flex flex-col items-center rounded-3xl bg-[var(--success-soft)] px-6 py-8 text-center">
          <Mascot
            mood="celebrate"
            size="lg"
            alt="Foxy празднует: все ошибки разобраны"
          />
          <h2 className="mt-4 text-lg font-bold text-[var(--success-text)]">Все ошибки закрыты</h2>
          <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-[var(--text-secondary)]">
            Сейчас нет ни одного проблемного задания. Пройди ежедневную сессию — сюда попадут только дриллы, требующие повтора.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-[var(--text-primary)]">
          Ошибки
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Проблемных заданий:{' '}
          <strong className="tabular-nums text-[var(--text-primary)]">
            {visibleMistakes.length}
          </strong>
          . После чистого верного ответа задание исчезнет из списка.
        </p>
      </header>

      <button
        type="button"
        onClick={() => startMistakesSession()}
        className="pressable flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--danger)] px-5 text-[15px] font-semibold text-[var(--danger-fg)] hover:bg-[var(--danger-hover)]"
      >
        <Play className="h-4 w-4 fill-current" />
        Отработать все ({Math.min(visibleMistakes.length, 12)})
      </button>

      <div className="surface-card divide-y divide-[var(--border-subtle)] overflow-hidden rounded-2xl">
        {groups.map((group) => (
          <section key={group.grammarId} className="space-y-3 p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[var(--danger-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--danger-text)]">
                  {group.cefr}
                </span>
                <span className="tabular-nums inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]">
                  <AlertCircle className="h-3.5 w-3.5 text-[var(--danger)]" />
                  {group.drillIds.length} зад. • {group.totalMistakes} ош.
                </span>
              </div>
              <h2 className="mt-1.5 text-[15px] font-semibold leading-snug text-[var(--text-primary)]">
                {group.title}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                Последняя: {new Date(group.lastMistakeAt).toLocaleString('ru-RU')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => startMistakesSession(group.grammarId)}
              className="pressable flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--danger-soft)] px-3 text-xs font-semibold text-[var(--danger-text)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Отработать тему ({group.drillIds.length})
            </button>
          </section>
        ))}
      </div>
    </div>
  );
}
