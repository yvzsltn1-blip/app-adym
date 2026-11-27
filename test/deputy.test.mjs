/* Vekalet: şube müdürü izindeyken yerine bırakılan personel. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';

const DP = { id: 'v1', personId: 'p_kutay', from: '2026-12-21', to: '2026-12-31', note: '' };
const withDeputy = () => { const cfg = E.defaultConfig(); cfg.deputies = [{ ...DP }]; return cfg; };
const shiftsOf = (cfg, s, pid) => { const out = []; for (let d = 0; d < E.daysIn(s.ym); d++) if (cfg.posts.some(p => E.dayList(s, p.id, d).includes(pid))) out.push(E.dateOf(s.ym, d)); return out; };

test('deputy blocks the period plus 3 days before and 1 day after', () => {
  const cfg = withDeputy(), p = E.person(cfg, 'p_kutay');
  assert.equal(E.blockOn(cfg, p, '2026-12-17'), null);
  assert.equal(E.blockOn(cfg, p, '2026-12-18').kind, 'deputy');
  assert.equal(E.blockOn(cfg, p, '2026-12-25').kind, 'deputy');
  assert.equal(E.blockOn(cfg, p, '2027-01-01').kind, 'deputy');
  assert.equal(E.blockOn(cfg, p, '2027-01-02'), null);
});

test('deputy workdays add 8 hours each; schedule never puts the deputy on shift in the window', () => {
  const cfg = withDeputy();
  // 21–31 Aralık 2026: 9 iş günü
  assert.equal(E.deputyHours(cfg, 'p_kutay', '2026-12'), 72);
  const nov = E.sampleNovember();
  const s = E.generate(cfg, { '2026-11': nov }, '2026-12', { seed: 7, iters: 20000, tries: 2 });
  const mine = shiftsOf(cfg, s, 'p_kutay');
  assert.ok(mine.every(d => d < '2026-12-18'), mine.join());
  assert.equal(E.validate(cfg, { '2026-11': nov, '2026-12': s }, '2026-12').filter(i => i.level === 'error').length, 0);
  const row = E.monthHours(cfg, s, '2026-12').find(r => r.person.id === 'p_kutay');
  assert.equal(row.deputy, 72);
  assert.equal(row.hours, row.shifts * 24 + 72);
  s.status = 'final';
  cfg.overtimeAdjustments = E.settlementRecords(E.monthSettlement(cfg, { '2026-12': s }, '2026-12'));
  const L = E.overtimeLedger(cfg, { '2026-11': nov, '2026-12': s }, 'p_kutay');
  const m = L.months.find(x => x.ym === '2026-12');
  assert.equal(m.diff, m.shifts * 24 + 72 - 184);
});

test('after the schedule exists, the deputy shifts in the window are reassigned to chosen people', () => {
  const base = E.defaultConfig(), nov = E.sampleNovember();
  const s = E.generate(base, { '2026-11': nov }, '2026-12', { seed: 3, iters: 20000, tries: 2 });
  const schedules = { '2026-11': nov, '2026-12': s };
  const cfg = withDeputy(), w = E.deputyWindow(DP);
  const slots = E.coverOptions(cfg, schedules, 'p_kutay', w.from, w.to);
  assert.ok(slots.length > 0);
  for (const sl of slots) assert.ok(sl.options.every(o => o.person.id !== 'p_kutay'));
  const picks = Object.fromEntries(slots.map(sl => [sl.key, (sl.options.find(o => o.ok) || sl.options[0]).person.id]));
  const plan = E.coverLeave(cfg, schedules, 'p_kutay', w.from, w.to, { picks, type: 'vekalet', leaveId: DP.id });
  const after = shiftsOf(cfg, plan.schedules['2026-12'], 'p_kutay');
  assert.ok(after.every(d => d < '2026-12-18'), after.join());
  assert.equal(plan.empty.length, 0);
});
