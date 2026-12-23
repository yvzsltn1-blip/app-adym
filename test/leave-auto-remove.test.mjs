/* İzin / rapor girilince kişi nöbetten çıkar; yöneticinin geri eklediği nöbete izin yeniden kaydedilince dokunulmaz. */
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';

const ym = '2026-12', pid = 'p_zeynep', post = 'enf', d = 18, leave = { id: 'l1', personId: pid, type: 'rapor', from: '2026-12-18', to: '2026-12-19' };
const cfg = E.defaultConfig();
const s = E.emptySchedule(ym);
[2, 6, 10, 14, 18, 22, 26, 30].forEach(k => E.setDayList(s, post, k, [pid]));
s.pins[post] = [d];
cfg.leaves.push(leave);
const cover = (sch, picks, l = leave) => E.coverLeave(cfg, { [ym]: sch }, pid, l.from, l.to, { picks, leaveId: l.id, type: l.type });
const key = ym + '|' + d + '|' + post;

const removed = cover(s, { [key]: '' }).schedules[ym];
assert.deepEqual(E.dayList(removed, post, d), [], 'sabitlenmiş nöbetten de çıkarılmalı');
assert.deepEqual(cover(s, { [key]: '' }).empty, ['2026-12-19']);
/* 22 iş günü × 8 = 176; 7 nöbet = 168 → −8 */
const o = E.monthOvertime(cfg, removed, ym, pid, []);
assert.deepEqual([o.shifts, o.hours, o.required, o.diff], [7, 168, 176, -8]);

const readded = structuredClone(removed);
E.setDayList(readded, post, d, [pid]);
assert.equal(cover(readded, {}).changes.length, 0, 'yöneticinin geri eklediği nöbet korunmalı');
assert.equal(E.coverOptions(cfg, { [ym]: readded }, pid, leave.from, leave.to, { leaveId: leave.id }).length, 0);
assert.equal(cover(readded, { [key]: '' }, { ...leave, id: 'l2' }).changes.length, 1, 'başka bir izin kaydı yine çıkarmalı');
/* O gün 2. nöbetçi varsa: soru sorulmaz, raporlu düşer, kalan kişi 1. nöbetçi olur. */
const go = (sch) => ({ slots: E.coverOptions(cfg, { [ym]: sch }, pid, leave.from, leave.to, { leaveId: 'l1', paired: true }).length, r: E.coverLeave(cfg, { [ym]: sch }, pid, leave.from, leave.to, { picks: {}, leaveId: 'l1', type: 'rapor', paired: true }) });
const two = structuredClone(s);
E.setDayList(two, 'ek', d, ['p_omer']); two.extra = { ek: [d] };
let g = go(two), n = g.r.schedules[ym];
assert.equal(g.slots, 0);
assert.deepEqual([E.dayList(n, post, d), E.dayList(n, 'ek', d), n.extra.ek], [['p_omer'], [], []]);
assert.equal(g.r.changes.every(c => c.d === d), true, 'başka gün değişmemeli');
/* Raporlu kişi 2. nöbetçiyse 1. nöbetçi yerinde kalır. */
const sec = structuredClone(s);
E.setDayList(sec, post, d, ['p_omer']); E.setDayList(sec, 'ek', d, [pid]); sec.extra = { ek: [d] };
g = go(sec); n = g.r.schedules[ym];
assert.equal(g.slots, 0);
assert.deepEqual([E.dayList(n, post, d), E.dayList(n, 'ek', d)], [['p_omer'], []]);
/* Tek başınaysa yerine biri sorulur. */
assert.equal(go(s).slots, 1);
console.log('İzinle otomatik nöbetten çıkarma: tamam');
