import { z } from 'zod';

/** Path params. An invalid id is a 400 before any query runs. */
export const uuidParam = z.uuid({ error: 'must be a valid id' });

/** Cursor pagination: `?limit=1..100&cursor=<last id>`. Ids are UUIDv7 (time-ordered). */
export const pageQuery = {
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.uuid().optional(),
};

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export function toPage<T extends { id: string }, R>(
  rows: T[],
  limit: number,
  map: (row: T) => R,
): Page<R> {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items: items.map(map), nextCursor: hasMore ? items.at(-1)!.id : null };
}
