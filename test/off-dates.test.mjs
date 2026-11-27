/* Personel kartındaki takvimden seçilen tarihler: haftanın günü kısıtıyla aynı mantık. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';

test('dates picked on the person calendar block the person like an off weekday', () => {
  const cfg = E.defaultConfig(), p = E.person(cfg, 'p_zeynep');
  p.offDates = ['2026-12-03', '2026-12-10', '2026-12-24'];
  assert.equal(E.blockOn(cfg, p, '2026-12-10').kind, 'off');
  assert.equal(E.blockOn(cfg, p, '2026-12-11'), null);
  const s = E.generate(cfg, { '2026-11': E.sampleNovember() }, '2026-12', { seed: 5 });
  for (const dt of p.offDates) {
    const d = +dt.slice(8) - 1;
    assert.ok(cfg.posts.every(pst => !E.dayList(s, pst.id, d).includes(p.id)), dt);
  }
});

test('weekdays and dates the person must work are filled like a "must" rule, once per day', () => {
  const cfg = E.defaultConfig(), p = E.person(cfg, 'p_zeynep');
  p.mustDates = ['2026-12-05', '2026-12-19'];
  p.mustWeekdays = [3];
  assert.ok(E.dateRuleOn(cfg, p.id, '2026-12-05', 'must'));
  assert.ok(E.dateRuleOn(cfg, p.id, '2026-12-02', 'must'), 'Çarşamba');
  assert.equal(E.dateRuleOn(cfg, p.id, '2026-12-04', 'must'), null);
  assert.equal(E.dateRuleOn(cfg, p.id, '2026-12-05', 'cannot'), null);
  const s = E.generate(cfg, { '2026-11': E.sampleNovember() }, '2026-12', { seed: 5 });
  for (const dt of ['2026-12-05', '2026-12-19', '2026-12-02', '2026-12-16']) {
    const d = +dt.slice(8) - 1, n = cfg.posts.filter(pst => E.dayList(s, pst.id, d).includes(p.id)).length;
    assert.equal(n, 1, dt);
  }
});
