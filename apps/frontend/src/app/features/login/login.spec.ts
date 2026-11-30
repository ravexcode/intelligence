import { safeNext } from './login';

describe('safeNext', () => {
  it('keeps internal paths', () => {
    expect(safeNext('/o/123/p/456')).toBe('/o/123/p/456');
  });

  it.each([undefined, '', 'https://evil.example', '//evil.example', 'javascript:alert(1)'])(
    'falls back to / for %s',
    (value) => {
      expect(safeNext(value)).toBe('/');
    },
  );
});
