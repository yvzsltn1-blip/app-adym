/* Yasal çalışma süresi: iş günü × 8 saat; izinli iş günleri kişinin süresinden düşer. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';

const withLeave = type => {
  const cfg = E.defaultConfig();
  cfg.leaves = [{ id: 'l1', personId: 'p_kutay', type, from: '2026-12-01', to: '2026-12-04', status: 'approved' }];
  return cfg;
};

test('December 2026 has 23 workdays = 184 legal hours', () => {
  const cfg = E.defaultConfig();
  assert.deepEqual(E.monthWorkdays(cfg, '2026-12'), { days: 23, hours: 184 });
  assert.equal(E.requiredHours(cfg, E.person(cfg, 'p_kutay'), '2026-12'), 184);
});

test('leave on 1-4 December leaves 19 workdays = 152 hours', () => {
  for (const type of ['yillik', 'rapor', 'mazeret', 'gorev', 'diger']) {
    const cfg = withLeave(type);
    assert.equal(E.requiredHours(cfg, E.person(cfg, 'p_kutay'), '2026-12'), 19 * 8, type);
    assert.equal(E.requiredHours(cfg, E.person(cfg, 'p_gulden'), '2026-12'), 184, 'others unaffected');
  }
});

test('"cannot work" marks and shift-release overtime leave do not reduce legal hours; a day-range overtime leave does', () => {
  let cfg = withLeave('uygun-degil');
  assert.equal(E.requiredHours(cfg, E.person(cfg, 'p_kutay'), '2026-12'), 184);
  cfg = withLeave('mesai');
  const l = cfg.leaves[cfg.leaves.length - 1];
  assert.ok(E.isOvertimeRange(l));
  assert.equal(E.requiredHours(cfg, E.person(cfg, 'p_kutay'), '2026-12'), 184 - E.leaveWorkdays(cfg, l, l.from, l.to) * 8);
  l.releasedDates = [l.from];
  assert.equal(E.requiredHours(cfg, E.person(cfg, 'p_kutay'), '2026-12'), 184 - 24, 'bırakılan nöbet kadar düşer');
});
