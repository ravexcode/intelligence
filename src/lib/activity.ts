import type { RunSummary } from './api';

export type DayCount = { date: Date; count: number };
export type WeekActivity = { days: DayCount[]; total: number; previous: number };

/** Local midnight `offset` days before `now`. */
export const dayStart = (now: Date, offset: number) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);

/** Runs of the last seven days, one entry per day, and the total of the seven days before. */
export function weekActivity(runs: Pick<RunSummary, 'createdAt'>[], now = new Date()): WeekActivity {
  const times = runs.map((run) => Date.parse(run.createdAt));
  const between = (from: Date, to: Date) => times.filter((time) => time >= from.getTime() && time < to.getTime()).length;
  const days = [6, 5, 4, 3, 2, 1, 0].map((offset) => ({
    date: dayStart(now, offset),
    count: between(dayStart(now, offset), dayStart(now, offset - 1)),
  }));
  return {
    days,
    total: days.reduce((sum, day) => sum + day.count, 0),
    previous: between(dayStart(now, 13), dayStart(now, 6)),
  };
}

/**
 * Smooth SVG path through evenly spaced points. Monotone tangents keep the
 * curve between neighbouring values, so it never dips below zero.
 */
export function smoothPath(ys: number[], step: number, startX = 0): string {
  const slopes = ys.slice(1).map((y, index) => (y - (ys[index] as number)) / step);
  const tangents = ys.map((_, index) => {
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before === undefined || after === undefined || before * after <= 0) return 0;
    return (2 * before * after) / (before + after);
  });
  const round = (value: number) => Math.round(value * 100) / 100;
  return ys
    .map((y, index) => {
      const x = startX + index * step;
      if (index === 0) return `M${round(x)} ${round(y)}`;
      const third = step / 3;
      const startY = (ys[index - 1] as number) + (tangents[index - 1] as number) * third;
      const endY = y - (tangents[index] as number) * third;
      return `C${round(x - step + third)} ${round(startY)} ${round(x - third)} ${round(endY)} ${round(x)} ${round(y)}`;
    })
    .join('');
}
