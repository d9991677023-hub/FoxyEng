import { Badge } from '@/components/ui/badge';
import { Card, CardPanel } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import type { MaturityDistribution, WorkloadForecast } from '@/core/analytics/metrics';

interface WorkloadForecastChartProps {
  forecast: WorkloadForecast;
  maturity: MaturityDistribution;
}

export function WorkloadForecastChart({ forecast, maturity }: WorkloadForecastChartProps) {
  const maxCount = Math.max(1, ...forecast.days.map((d) => d.count));
  const width = 320;
  const height = 108;
  const padX = 6;
  const padTop = 14;
  const padBottom = 20;
  const plotW = width - padX * 2;
  const plotH = height - padTop - padBottom;
  const barGap = 4;
  const barW = Math.max(6, (plotW - barGap * (forecast.days.length - 1)) / forecast.days.length);

  const segments = [
    { key: 'mature', label: 'Mature (21д+)', count: maturity.mature, color: 'var(--success)' },
    { key: 'young', label: 'Young (<21д)', count: maturity.young, color: 'var(--info)' },
    { key: 'learning', label: 'Learning', count: maturity.learning, color: 'var(--warning)' },
    { key: 'new', label: 'New', count: maturity.new, color: 'var(--border-strong)' },
  ];

  const totalSafe = Math.max(1, maturity.total);

  return (
    <Card className="rounded-2xl">
      <CardPanel className="space-y-4 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-foreground">Прогноз нагрузки (14 дней)</h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Карточки к повторению по расписанию FSRS
            </p>
          </div>
          {forecast.averageRetrievabilityPct !== null && (
            <Badge variant="success" className="tabular-nums shrink-0 font-bold">
              R̄ {forecast.averageRetrievabilityPct}%
            </Badge>
          )}
        </div>

        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Столбчатый прогноз повторений на 14 дней"
          className="h-28 w-full"
        >
          {forecast.days.map((day, idx) => {
            const h = day.count > 0 ? Math.max(6, (day.count / maxCount) * plotH) : 2;
            const x = padX + idx * (barW + barGap);
            const y = padTop + plotH - h;
            const showLabel = idx === 0 || idx === 6 || idx === 13;

            return (
              <g key={day.date}>
                <rect
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={3}
                  fill={
                    day.count > 0
                      ? idx === 0
                        ? 'var(--primary)'
                        : 'var(--info)'
                      : 'var(--muted)'
                  }
                  fillOpacity={day.count > 0 && idx !== 0 ? 0.8 : 1}
                />
                {day.count > 0 && (
                  <text
                    x={x + barW / 2}
                    y={y - 3}
                    textAnchor="middle"
                    fill="var(--muted-foreground)"
                    className="text-[9.5px] font-semibold"
                  >
                    {day.count}
                  </text>
                )}
                {showLabel && (
                  <text
                    x={x + barW / 2}
                    y={height - 3}
                    textAnchor="middle"
                    fill="var(--muted-foreground)"
                    className="text-[10px]"
                  >
                    {day.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <Separator />

        <div>
          <div className="mb-2 flex items-center justify-between text-xs font-semibold">
            <span className="text-foreground">Зрелость карточек</span>
            <span className="tabular-nums text-muted-foreground">всего {maturity.total}</span>
          </div>
          <div className="flex h-2.5 overflow-hidden rounded-full bg-muted">
            {segments.map((seg) =>
              seg.count > 0 ? (
                <div
                  key={seg.key}
                  style={{
                    width: `${(seg.count / totalSafe) * 100}%`,
                    backgroundColor: seg.color,
                  }}
                  title={`${seg.label}: ${seg.count}`}
                />
              ) : null
            )}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
            {segments.map((seg) => (
              <div key={seg.key} className="flex items-center justify-between gap-1">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: seg.color }}
                  />
                  {seg.label}
                </span>
                <span className="tabular-nums font-bold text-foreground">{seg.count}</span>
              </div>
            ))}
          </div>
        </div>
      </CardPanel>
    </Card>
  );
}
