import { describe, expect, it } from '@jest/globals';
import { smoothPath, weekActivity } from '../src/lib/activity';

describe('weekActivity', () => {
  const now = new Date(2026, 11, 19, 15);
  const run = (day: number, hour = 12) => ({ createdAt: new Date(2026, 11, day, hour).toISOString() });

  it('counts each of the last seven days and the week before', () => {
    const week = weekActivity([run(19), run(19, 0), run(13, 0), run(12, 23), run(6, 0), run(5, 23)], now);
    expect(week.days.map((day) => day.count)).toEqual([1, 0, 0, 0, 0, 0, 2]);
    expect(week.total).toBe(3);
    expect(week.previous).toBe(2);
  });
});

describe('smoothPath', () => {
  it('passes through every point and stays within neighbouring values', () => {
    const path = smoothPath([100, 100, 0, 50], 30, 10);
    expect(path.startsWith('M10 100')).toBe(true);
    expect(path.endsWith('100 50')).toBe(true);
    const ys = [...path.matchAll(/-?[\d.]+ (-?[\d.]+)/g)].map((match) => Number(match[1]));
    expect(Math.min(...ys)).toBe(0);
    expect(Math.max(...ys)).toBe(100);
  });
});
