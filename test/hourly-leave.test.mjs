import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';

test('annual leave counts weekends but not public holidays', () => {
  const cfg = E.defaultConfig();
  cfg.leaves.push({ id: 'a1', personId: 'p_mehmet', type: 'yillik', from: '2026-11-16', to: '2026-12-08' });
  assert.equal(E.annualUsed(cfg, 'p_mehmet', 2026), 23);
  // Yıl sınırını aşan izin her yıla kendi günleriyle yazılır.
  cfg.leaves.push({ id: 'a2', personId: 'p_kutay', type: 'yillik', from: '2026-12-28', to: '2027-01-03' });
  assert.equal(E.annualUsed(cfg, 'p_kutay', 2026), 4);
  assert.equal(E.annualUsed(cfg, 'p_kutay', 2027), 2, '1 Ocak düşmez');
  // 1–10 Ocak: hafta sonları sayılır, Yılbaşı sayılmaz.
  E.person(cfg, 'p_gulden').annualLeave = 11;
  cfg.leaves.push({ id: 'a3', personId: 'p_gulden', type: 'yillik', from: '2027-01-01', to: '2027-01-10' });
  assert.deepEqual(E.annualStatus(cfg, 'p_gulden', 2026), [
    { year: 2026, carry: 0, grant: 11, right: 11, used: 0, left: 11 },
    { year: 2027, carry: 11, grant: null, right: 11, used: 9, left: 2 }], 'yeni yılın izni kendiliğinden yüklenmez');
  // Yönetici elle yükler; kalan devreder; yükleme geri alınabilir.
  const g = E.person(cfg, 'p_gulden'), right = y => E.annualRight(cfg, 'p_gulden', y).right;
  E.setAnnualGrant(g, 2027, 20); assert.deepEqual([right(2027), right(2028)], [31, 22]);
  E.setAnnualGrant(g, 2027, 30); assert.equal(right(2027), 41);
  E.setAnnualGrant(g, 2027, null); assert.equal(right(2027), 11);
  E.setAnnualGrant(g, 2026, 12); assert.deepEqual([g.annualLeave, right(2027), right(2025)], [12, 12, 0]);
  // Sonradan eklenen personelin hakkı kendi başlangıç yılından işler.
  g.annualYear = 2028; assert.equal(right(2028), 12);
  // Hafta sonuna denk gelen tatil de düşmez; arife yarım gün düşer.
  assert.equal(E.annualLeaveDays(cfg, { from: '2027-05-14', to: '2027-05-20' }), 2.5);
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
