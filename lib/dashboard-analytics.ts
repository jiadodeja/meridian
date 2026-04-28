export const FUNNEL_STAGES = ["Interested", "Applied", "Interview", "Offer"] as const;
export const TIME_IN_STAGE_STAGES = ["Applied", "Interview", "Offer"] as const;

type DateLike = Date | string;

export interface AnalyticsStageHistory {
  toStage: string;
  changedAt: DateLike;
}

export interface AnalyticsJob {
  id: string;
  stage: string;
  createdAt: DateLike;
  stageHistory: AnalyticsStageHistory[];
}

export interface StageConversionMetric {
  fromStage: string;
  toStage: string;
  fromCount: number;
  toCount: number;
  rate: number | null;
}

export interface TimeInStageMetric {
  stage: string;
  averageDays: number | null;
  sampleSize: number;
}

export interface DashboardAnalytics {
  stageConversion: StageConversionMetric[];
  timeInStage: TimeInStageMetric[];
}

function toTime(value: DateLike): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function getStageEntries(job: AnalyticsJob): { stage: string; time: number }[] {
  const entries = job.stageHistory
    .map((entry) => ({ stage: entry.toStage, time: toTime(entry.changedAt) }))
    .filter((entry) => Number.isFinite(entry.time))
    .sort((a, b) => a.time - b.time);

  if (entries.length === 0) {
    const createdTime = toTime(job.createdAt);
    return Number.isFinite(createdTime) ? [{ stage: job.stage, time: createdTime }] : [];
  }

  return entries;
}

export function buildDashboardAnalytics(
  jobs: AnalyticsJob[],
  now: DateLike = new Date()
): DashboardAnalytics {
  const enteredByStage = new Map<string, Set<string>>();
  const durationsByStage = new Map<string, number[]>();
  const nowTime = toTime(now);

  for (const job of jobs) {
    const entries = getStageEntries(job);
    const enteredStages = new Set(entries.map((entry) => entry.stage));
    enteredStages.add(job.stage);

    for (const stage of enteredStages) {
      const ids = enteredByStage.get(stage) ?? new Set<string>();
      ids.add(job.id);
      enteredByStage.set(stage, ids);
    }

    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const endTime = entries[i + 1]?.time ?? nowTime;
      const duration = endTime - entry.time;
      if (duration <= 0) continue;

      const durations = durationsByStage.get(entry.stage) ?? [];
      durations.push(duration);
      durationsByStage.set(entry.stage, durations);
    }
  }

  const stageConversion = FUNNEL_STAGES.slice(0, -1).map((fromStage, index) => {
    const toStage = FUNNEL_STAGES[index + 1];
    const fromIds = enteredByStage.get(fromStage) ?? new Set<string>();
    const toIds = enteredByStage.get(toStage) ?? new Set<string>();
    const fromCount = fromIds.size;
    const toCount = [...fromIds].filter((id) => toIds.has(id)).length;

    return {
      fromStage,
      toStage,
      fromCount,
      toCount,
      rate: fromCount > 0 ? Math.round((toCount / fromCount) * 100) : null,
    };
  });

  const millisPerDay = 1000 * 60 * 60 * 24;
  const timeInStage = TIME_IN_STAGE_STAGES.map((stage) => {
    const durations = durationsByStage.get(stage) ?? [];
    const averageMillis =
      durations.length > 0
        ? durations.reduce((total, duration) => total + duration, 0) / durations.length
        : null;

    return {
      stage,
      averageDays: averageMillis === null ? null : Math.round(averageMillis / millisPerDay),
      sampleSize: durations.length,
    };
  });

  return { stageConversion, timeInStage };
}
