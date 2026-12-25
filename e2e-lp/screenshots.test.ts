import { test } from 'bun:test';

for (const size of ['desktop', 'mobile']) {
  test.skip(`invite while signed out at ${size} (requires pixel-accurate screenshots)`, () => {});
  test.skip(`screens at ${size} (requires pixel-accurate screenshots)`, () => {});
}
