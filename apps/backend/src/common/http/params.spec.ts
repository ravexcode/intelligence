import { describe, expect, it } from 'vitest';
import { toPage } from './params.js';

describe('toPage', () => {
  const rows = [{ id: 'c' }, { id: 'b' }, { id: 'a' }];

  it('returns a cursor when there is one more row than the limit', () => {
    expect(toPage(rows, 2, (r) => r.id)).toEqual({ items: ['c', 'b'], nextCursor: 'b' });
  });

  it('returns no cursor on the last page', () => {
    expect(toPage(rows, 5, (r) => r.id)).toEqual({ items: ['c', 'b', 'a'], nextCursor: null });
  });
});
