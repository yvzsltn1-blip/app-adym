import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';

test('annual leave counts every day in the range, weekends and holidays included', () => {
  const cfg = E.defaultConfig();
  cfg.leaves.push({ id: 'a1', personId: 'p_mehmet', type: 'yillik', from: '2026-11-16', to: '2026-12-08' });
  assert.equal(E.annualUsed(cfg, 'p_mehmet', 2026), 23);
  // Yıl sınırını aşan izin her yıla kendi günleriyle yazılır.
  cfg.leaves.push({ id: 'a2', personId: 'p_kutay', type: 'yillik', from: '2026-12-28', to: '2027-01-03' });
  assert.equal(E.annualUsed(cfg, 'p_kutay', 2026), 4);
  assert.equal(E.annualUsed(cfg, 'p_kutay', 2027), 3);
});

test('hourly leave on a duty day keeps the duty and debits only its hours from the overtime balance', () => {
  const cfg = E.defaultConfig(), ym = '2026-12', pid = 'p_kutay';
  cfg.overtimeAdjustments = [{ personId: pid, hours: 40, note: 'Açılış' }];
  const s = E.emptySchedule(ym); s.status = 'final';
  for (const d of [0, 4, 8, 12, 16, 20, 24]) E.setDayList(s, 'enf', d, [pid]);
  const schedules = { [ym]: s };
  const before = E.overtimeLedger(cfg, schedules, pid).balance;
  const targetBefore = E.hoursTarget(cfg, E.person(cfg, pid), ym);
  cfg.leaves.push({ id: 'h1', personId: pid, type: 'mesai', from: ym + '-13', to: ym + '-13', hours: 3, debitHours: 3 });
  assert.equal(E.overtimeLedger(cfg, schedules, pid).balance, before - 3);
  assert.equal(E.leaveOn(cfg, pid, ym + '-13'), null, 'saatlik izin kişiyi nöbetten düşürmez');
  assert.equal(E.blockOn(cfg, E.person(cfg, pid), ym + '-13'), null);
  assert.equal(E.hoursTarget(cfg, E.person(cfg, pid), ym), targetBefore, 'aylık hedef değişmez');
  assert.ok(!E.validate(cfg, schedules, ym).some(i => i.level === 'error' && /izinli/.test(i.msg)));
  cfg.leaves.push({ id: 'h2', personId: pid, type: 'mesai', from: ym + '-17', to: ym + '-17', hours: 8, debitHours: 8 });
  assert.equal(E.overtimeLedger(cfg, schedules, pid).balance, before - 11);
  assert.equal(E.annualUsed(cfg, pid, 2026), 0);
});
