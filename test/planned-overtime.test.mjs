/* Çizelge oluşturulmadan alınan fazla mesai izni: gün × 8 düşer, o günlere nöbet yazılmaz, hedef izinli iş günleri kadar azalır. */
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';
const cfg = E.normalizeConfig(E.defaultConfig()), ym = '2027-01', pid = 'p_gulden', p = E.person(cfg, pid);
cfg.posts[1].assign = 'all';
cfg.overtimeAdjustments = [{ personId: pid, hours: 200 }];
const l = { id: 'g', personId: pid, type: 'mesai', from: '2027-01-01', to: '2027-01-20' };
const need = E.requiredHours(cfg, p, ym);
Object.assign(l, E.overtimeCharge(cfg, {}, l));
assert.deepEqual([l.releasedDates, l.debitHours], [[], 160]);
cfg.leaves.push(l);
assert.equal(E.overtimeLedger(cfg, {}, pid).balance, 40);
/* 1 Ocak tatil: 4–8, 11–15, 18–20 = 13 iş günü */
assert.equal(need - E.requiredHours(cfg, p, ym), 104);
assert.equal(E.hoursTarget(cfg, p, ym), 168 - 104);
assert.equal(E.minShifts(cfg, p, ym), 3);
const s = E.generate(cfg, {}, ym, { seed: 7 });
for (let d = 0; d < 20; d++) for (const x of cfg.posts) assert.ok(!E.dayList(s, x.id, d).includes(pid));
/* Nöbeti varsa eskisi gibi nöbet × 24. */
const w = E.emptySchedule(ym); E.setDayList(w, 'enf', 4, [pid]);
assert.equal(E.overtimeCharge(cfg, { [ym]: w }, l).debitHours, 24);
console.log('Planlı fazla mesai izni: tamam');
