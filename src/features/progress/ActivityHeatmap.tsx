import { Card, CardPanel } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { HeatmapDay } from '@/core/analytics/metrics';

interface ActivityHeatmapProps {
  days: HeatmapDay[];
}

const LEVEL_CLASSES: Readonly<Record<HeatmapDay['level'], string>> = {
  0: 'bg-muted',
  1: 'bg-[#f4d4c4] dark:bg-[#4a2618]',
  2: 'bg-[#eaa688] dark:bg-[#7d3b21]',
  3: 'bg-[#d96d3c] dark:bg-[#c85a2b]',
  4: 'bg-primary',
};

export function ActivityHeatmap({ days }: ActivityHeatmapProps) {
  const activeCount = days.filter((d) => d.completedDrills > 0).length;

  return (
    <Card className="rounded-2xl">
      <CardPanel className="p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-foreground">Активность (60 дней)</h3>
          <span className="tabular-nums text-xs font-medium text-muted-foreground">
            активных: {activeCount}
          </span>
        </div>

        <div
          role="img"
          aria-label={`Тепловая карта активности за 60 дней: ${activeCount} активных дней`}
          className="grid grid-cols-12 gap-1"
        >
          {days.map((day) => (
            <div
              key={day.date}
              title={`${day.date}: ${day.completedDrills} дриллов`}
              className={cn('aspect-square w-full rounded-[4px]', LEVEL_CLASSES[day.level])}
            />
          ))}
        </div>

        <div className="mt-2.5 flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground">
          <span>Меньше</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span key={lvl} className={cn('h-2.5 w-2.5 rounded-[3px]', LEVEL_CLASSES[lvl])} />
          ))}
          <span>Больше</span>
        </div>
      </CardPanel>
    </Card>
  );
}
