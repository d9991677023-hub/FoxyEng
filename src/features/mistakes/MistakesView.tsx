import { AlertCircle, Play, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Mascot } from '@/components/Mascot';
import { useAppStore } from '@/store/useAppStore';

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
          <h1 className="text-[26px] font-bold leading-tight tracking-tight text-foreground">
            Ошибки
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Точечная отработка проблемных заданий из последних тренировок.
          </p>
        </header>

        <section className="flex flex-col items-center rounded-3xl border border-[var(--success-border)] bg-[var(--success-soft)] px-6 py-8 text-center">
          <Mascot mood="celebrate" size="lg" alt="Foxy празднует: все ошибки разобраны" />
          <h2 className="mt-4 text-lg font-bold text-success-foreground">Все ошибки закрыты</h2>
          <p className="mx-auto mt-1.5 max-w-xs text-xs leading-relaxed text-muted-foreground">
            Сейчас нет ни одного проблемного задания. Пройди ежедневную сессию — сюда попадут только дриллы, требующие повтора.
          </p>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight text-foreground">
          Ошибки
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Проблемных заданий:{' '}
          <strong className="tabular-nums text-foreground">{visibleMistakes.length}</strong>. После
          чистого верного ответа задание исчезнет из списка.
        </p>
      </header>

      <Button
        variant="destructive"
        size="xl"
        onClick={() => startMistakesSession()}
        className="pressable min-h-13 w-full rounded-2xl text-[15px] font-semibold"
      >
        <Play className="h-4 w-4 fill-current" />
        Отработать все ({Math.min(visibleMistakes.length, 12)})
      </Button>

      <Card className="divide-y divide-border overflow-hidden rounded-2xl">
        {groups.map((group) => (
          <section key={group.grammarId} className="space-y-3 p-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="error" className="font-bold">
                  {group.cefr}
                </Badge>
                <span className="tabular-nums inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                  <AlertCircle className="h-3.5 w-3.5 text-destructive" />
                  {group.drillIds.length} зад. • {group.totalMistakes} ош.
                </span>
              </div>
              <h2 className="mt-1.5 text-[15px] font-semibold leading-snug text-foreground">
                {group.title}
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Последняя: {new Date(group.lastMistakeAt).toLocaleString('ru-RU')}
              </p>
            </div>

            <Button
              variant="destructive-outline"
              onClick={() => startMistakesSession(group.grammarId)}
              className="pressable min-h-11 w-full rounded-xl text-xs font-semibold"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Отработать тему ({group.drillIds.length})
            </Button>
          </section>
        ))}
      </Card>
    </div>
  );
}
