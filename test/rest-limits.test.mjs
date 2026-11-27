/* En az / en fazla dinlenme süresi: varsayılan 48 / 120 saat, ayarlardan değiştirilebilir. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';

const sched = (cfg, ym, days, pid) => {
  const s = E.emptySchedule(ym), pst = cfg.posts.find(p => !E.isCyclePost(p));
  for (const d of days) E.setDayList(s, pst.id, d, [pid]);
  return s;
};

test('defaults are 48 h minimum and 120 h maximum', () => {
  const cfg = E.defaultConfig();
  assert.equal(E.minRestHours(cfg), 48);
  assert.equal(E.maxRestHours(cfg), 120);
  assert.equal(E.shortRestDays(cfg), 3);
  assert.equal(E.maxRestDays(cfg), 6);
});

test('settings override the limits', () => {
  const cfg = E.defaultConfig();
  cfg.settings.minRestHours = 24; cfg.settings.maxRestHours = 144;
  assert.equal(E.shortRestDays(cfg), 2);
  assert.equal(E.maxRestDays(cfg), 7);
});

test('a gap longer than the maximum is warned, unless leave covers it', () => {
  const cfg = E.defaultConfig(), pid = cfg.people[0].id, ym = '2026-12';
  const msgs = c => E.validate(c, { [ym]: sched(c, ym, [0, 10], pid) }, ym).filter(i => i.pid === pid && /en fazla/.test(i.msg));
  assert.equal(msgs(cfg).length, 1);
  cfg.settings.maxRestHours = 240;
  assert.equal(msgs(cfg).length, 0);
  cfg.settings.maxRestHours = 120;
  cfg.leaves = [{ id: 'l', personId: pid, type: 'yillik', from: '2026-12-03', to: '2026-12-08', status: 'approved' }];
  assert.equal(msgs(cfg).length, 0);
});

test('a gap shorter than the configured minimum is an error', () => {
  const cfg = E.defaultConfig(), pid = cfg.people[0].id, ym = '2026-12';
  const errs = c => E.validate(c, { [ym]: sched(c, ym, [0, 3], pid) }, ym).filter(i => i.pid === pid && i.level === 'error' && /dinlenip/.test(i.msg));
  assert.equal(errs(cfg).length, 0, '48 h allowed by default');
  cfg.settings.minRestHours = 72;
  assert.equal(errs(cfg).length, 1);
});
