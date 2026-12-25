import type { MaturityDistribution, WorkloadForecast } from '../../core/analytics/metrics';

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
    <section className="surface-card space-y-4 rounded-2xl p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--text-primary)]">
            Прогноз нагрузки (14 дней)
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            Карточки к повторению по расписанию FSRS
          </p>
        </div>
        {forecast.averageRetrievabilityPct !== null && (
          <span className="tabular-nums shrink-0 rounded-lg bg-[var(--success-soft)] px-2.5 py-1 text-xs font-bold text-[var(--success-text)]">
            R̄ {forecast.averageRetrievabilityPct}%
          </span>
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
                      ? 'var(--accent)'
                      : 'var(--info)'
                    : 'var(--surface-subtle)'
                }
                fillOpacity={day.count > 0 && idx !== 0 ? 0.8 : 1}
              />
              {day.count > 0 && (
                <text
                  x={x + barW / 2}
                  y={y - 3}
                  textAnchor="middle"
                  fill="var(--text-secondary)"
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
                  fill="var(--text-muted)"
                  className="text-[10px]"
                >
                  {day.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Maturity bar */}
      <div className="border-t border-[var(--border-subtle)] pt-3">
        <div className="mb-2 flex items-center justify-between text-xs font-semibold">
          <span className="text-[var(--text-primary)]">Зрелость карточек</span>
          <span className="tabular-nums text-[var(--text-muted)]">всего {maturity.total}</span>
        </div>
        <div className="surface-subtle flex h-2.5 overflow-hidden rounded-full">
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
        <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
          {segments.map((seg) => (
            <div key={seg.key} className="flex items-center justify-between gap-1">
              <span className="inline-flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: seg.color }}
                />
                {seg.label}
              </span>
              <span className="tabular-nums font-bold text-[var(--text-primary)]">{seg.count}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
