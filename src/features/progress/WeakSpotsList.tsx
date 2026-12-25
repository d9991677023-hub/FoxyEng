import { Play } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { WeakSpotItem, WeakSpotStatus } from '@/core/analytics/metrics';

interface WeakSpotsListProps {
  items: WeakSpotItem[];
  onPracticeTopic: (grammarNodeId: string) => void;
}

const STATUS_META: Readonly<
  Record<WeakSpotStatus, { label: string; variant: 'error' | 'warning' | 'success' }>
> = {
  critical: { label: 'Критично', variant: 'error' },
  needs_work: { label: 'Закрепить', variant: 'warning' },
  solid: { label: 'Уверенно', variant: 'success' },
};

export function WeakSpotsList({ items, onPracticeTopic }: WeakSpotsListProps) {
  return (
    <Card className="overflow-hidden rounded-2xl">
      <CardHeader className="px-4 py-3">
        <CardTitle className="text-sm font-bold">Карта слабых мест</CardTitle>
        <CardDescription className="text-xs">
          От самых проблемных тем к уверенным
        </CardDescription>
      </CardHeader>
      <Separator />
      <div className="divide-y divide-border">
        {items.map((item) => {
          const badge = STATUS_META[item.status];
          return (
            <div
              key={item.grammarNodeId}
              className="flex items-center justify-between gap-3 px-4 py-3.5"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="secondary" size="sm" className="font-semibold">
                    {item.cefr}
                  </Badge>
                  <Badge variant={badge.variant} size="sm" className="font-semibold">
                    {badge.label}
                  </Badge>
                </div>
                <div className="mt-1 text-sm font-semibold leading-snug text-foreground">
                  {item.title}
                </div>
                <div className="tabular-nums mt-0.5 flex flex-wrap gap-x-2.5 text-xs text-muted-foreground">
                  <span>{item.accuracyPct !== null ? `${item.accuracyPct}%` : '—'} точность</span>
                  <span>{item.lapses} срыв.</span>
                  <span>S: {item.stability} дн</span>
                </div>
              </div>
              <Button
                disabled={item.drillIds.length === 0}
                onClick={() => onPracticeTopic(item.grammarNodeId)}
                className="pressable min-h-11 shrink-0 rounded-xl px-3 text-xs font-semibold"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Отработать
              </Button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
