import { Card, CardPanel } from '@/components/ui/card';
import { Tabs, TabsList, TabsTab } from '@/components/ui/tabs';
import type { RetentionStats, RetentionWindowDays } from '@/core/analytics/metrics';

interface RetentionChartProps {
  stats: RetentionStats;
  onChangeWindow: (days: RetentionWindowDays) => void;
}

const WINDOWS: readonly RetentionWindowDays[] = [7, 30, 90];

export function RetentionChart({ stats, onChangeWindow }: RetentionChartProps) {
  const width = 320;
  const height = 116;
  const padX = 12;
  const padTop = 14;
  const padBottom = 20;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;

  const targetY = padTop + plotH * (1 - 0.9);
  const definedPoints = stats.dailySeries
    .map((point, idx) => ({ point, idx }))
    .filter((entry): entry is { point: typeof entry.point & { retentionPct: number }; idx: number } =>
      entry.point.retentionPct !== null
    );

  const xFor = (idx: number) =>
    stats.dailySeries.length <= 1
      ? padX + plotW / 2
      : padX + (idx / (stats.dailySeries.length - 1)) * plotW;

  const yFor = (pct: number) => padTop + plotH * (1 - Math.max(0, Math.min(100, pct)) / 100);

  const linePoints = definedPoints
    .map(({ point, idx }) => `${xFor(idx).toFixed(1)},${yFor(point.retentionPct).toFixed(1)}`)
    .join(' ');

  return (
    <Card className="rounded-2xl">
      <CardPanel className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-foreground">Удержание (True Retention)</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Без первичного знакомства • цель 90%
            </p>
          </div>
          <Tabs
            value={String(stats.windowDays)}
            onValueChange={(value) => {
              const parsed = Number(value) as RetentionWindowDays;
              if (WINDOWS.includes(parsed)) onChangeWindow(parsed);
            }}
          >
            <TabsList className="rounded-xl p-0.5">
              {WINDOWS.map((w) => (
                <TabsTab
                  key={w}
                  value={String(w)}
                  className="tabular-nums min-h-11 min-w-11 rounded-lg px-2 text-xs font-semibold"
                >
                  {w}д
                </TabsTab>
              ))}
            </TabsList>
          </Tabs>
        </div>

        <div className="mt-3 flex items-baseline gap-2">
          <span className="tabular-nums text-[28px] font-bold leading-none text-foreground">
            {stats.retentionPct !== null ? `${stats.retentionPct}%` : '—'}
          </span>
          <span className="tabular-nums text-xs text-muted-foreground">
            {stats.passedReviews} / {stats.totalReviews} повторов
          </span>
        </div>

        {stats.totalReviews < 5 ? (
          <div className="mt-3 rounded-xl bg-muted px-4 py-5 text-center text-xs leading-relaxed text-muted-foreground">
            Накопи минимум 5 повторных ревью, чтобы увидеть динамику удержания.
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`График True Retention за ${stats.windowDays} дней: ${stats.retentionPct ?? 0}%`}
            className="mt-2 h-32 w-full overflow-visible"
          >
            <line
              x1={padX}
              y1={padTop + plotH}
              x2={padX + plotW}
              y2={padTop + plotH}
              stroke="var(--border)"
              strokeWidth={1}
            />
            <line
              x1={padX}
              y1={targetY}
              x2={padX + plotW}
              y2={targetY}
              stroke="var(--success)"
              strokeOpacity={0.75}
              strokeDasharray="4 4"
              strokeWidth={1.5}
            />
            <text
              x={padX + plotW}
              y={targetY - 4}
              textAnchor="end"
              fill="var(--success-foreground)"
              className="text-[10px] font-semibold"
            >
              90%
            </text>

            {definedPoints.length >= 2 && (
              <polyline
                fill="none"
                points={linePoints}
                stroke="var(--primary)"
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}

            {definedPoints.map(({ point, idx }) => (
              <circle
                key={point.date}
                cx={xFor(idx)}
                cy={yFor(point.retentionPct)}
                r={3.5}
                fill="var(--primary)"
                stroke="var(--card)"
                strokeWidth={1.5}
              />
            ))}

            <text x={padX} y={height - 3} fill="var(--muted-foreground)" className="text-[10px]">
              {stats.dailySeries[0]?.date.slice(5) ?? ''}
            </text>
            <text
              x={padX + plotW}
              y={height - 3}
              textAnchor="end"
              fill="var(--muted-foreground)"
              className="text-[10px]"
            >
              {stats.dailySeries[stats.dailySeries.length - 1]?.date.slice(5) ?? ''}
            </text>
          </svg>
        )}
      </CardPanel>
    </Card>
  );
}
