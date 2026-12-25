import { useMemo, useState } from 'react';
import {
  computeActivityHeatmap,
  computeMaturityDistribution,
  computeRetentionStats,
  computeWeakSpots,
  computeWorkloadForecast,
  type RetentionWindowDays,
} from '../../core/analytics/metrics';
import { useAppStore } from '../../store/useAppStore';
import { ActivityHeatmap } from './ActivityHeatmap';
import { RetentionChart } from './RetentionChart';
import { WeakSpotsList } from './WeakSpotsList';
import { WorkloadForecastChart } from './WorkloadForecastChart';

export function ProgressDashboard() {
  const cards = useAppStore((s) => s.cards);
  const reviewLogs = useAppStore((s) => s.reviewLogs);
  const dailyStats = useAppStore((s) => s.dailyStats);
  const grammarNodes = useAppStore((s) => s.catalog.grammarNodes);
  const drills = useAppStore((s) => s.catalog.drills);
  const startGrammarTopicSession = useAppStore((s) => s.startGrammarTopicSession);

  const [windowDays, setWindowDays] = useState<RetentionWindowDays>(30);

  const retention = useMemo(
    () => computeRetentionStats(reviewLogs, windowDays),
    [reviewLogs, windowDays]
  );
  const maturity = useMemo(() => computeMaturityDistribution(cards), [cards]);
  const forecast = useMemo(() => computeWorkloadForecast(cards, 14), [cards]);
  const heatmap = useMemo(() => computeActivityHeatmap(dailyStats, 60), [dailyStats]);
  const weakSpots = useMemo(
    () => computeWeakSpots(grammarNodes, drills, cards, reviewLogs),
    [grammarNodes, drills, cards, reviewLogs]
  );

  return (
    <div className="space-y-4">
      <RetentionChart stats={retention} onChangeWindow={setWindowDays} />
      <WorkloadForecastChart forecast={forecast} maturity={maturity} />
      <ActivityHeatmap days={heatmap} />
      <WeakSpotsList items={weakSpots} onPracticeTopic={startGrammarTopicSession} />
    </div>
  );
}
