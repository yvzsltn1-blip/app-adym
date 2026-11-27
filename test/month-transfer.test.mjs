/* Bakiye başlangıcından önceki ayı (ör. Kasım) elle bakiyeye aktarma hesabı. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';

const setup = () => { const cfg = E.defaultConfig(), s = E.sampleNovember(); s.status = 'final'; return { cfg, schedules: { '2026-11': s } }; };

test('November difference = shift hours − legal hours (21 workdays × 8)', () => {
  const { cfg, schedules } = setup();
  const st = E.monthSettlement(cfg, schedules, '2026-11');
  assert.equal(st.workdays.hours, 168);
  assert.equal(st.counted, false);
  for (const r of st.rows) {
    assert.equal(r.hours, r.shifts * 24 - 168, r.person.name);
    assert.match(r.note, /^Kasım 2026 çizelgesi: \d+ nöbet = \d+ saat, yasal süre 168 saat \(21 iş günü\), çalışma farkı /);
  }
});

test('leave lowers legal hours; transferred entries are not counted twice', () => {
  const { cfg, schedules } = setup();
  cfg.leaves = [{ id: 'l1', personId: 'p_kutay', type: 'yillik', from: '2026-11-02', to: '2026-11-06', status: 'approved' }];
  let st = E.monthSettlement(cfg, schedules, '2026-11');
  const k = st.rows.find(r => r.person.id === 'p_kutay');
  assert.equal(k.required, 168 - 5 * 8);
  assert.match(k.note, /16 iş günü, izinli günler düşüldü/);
  const before = E.overtimeLedger(cfg, schedules, 'p_kutay').balance;
  cfg.overtimeAdjustments = st.rows.filter(r => r.hours).map(r => ({ id: 'a' + r.person.id, personId: r.person.id, hours: r.hours, note: r.note, month: '2026-11', source: 'month' }));
  assert.equal(E.overtimeLedger(cfg, schedules, 'p_kutay').balance, before + k.hours);
  st = E.monthSettlement(cfg, schedules, '2026-11');
  assert.equal(st.done.length, cfg.overtimeAdjustments.length);
});

test('a finalized month after the balance start (December) is only counted once transferred, with its latest schedule', () => {
  const cfg = E.defaultConfig(), nov = E.sampleNovember();
  const dec = E.generate(cfg, { '2026-11': nov }, '2026-12', { seed: 3 });
  dec.status = 'final';
  const schedules = { '2026-11': nov, '2026-12': dec }, pid = 'p_zeynep';
  assert.equal(E.overtimeLedger(cfg, schedules, pid).balance, 0, 'aktarılmadan yazılmaz');
  let st = E.monthSettlement(cfg, schedules, '2026-12');
  assert.equal(st.counted, true);
  assert.equal(st.stale, false);
  cfg.overtimeAdjustments = E.settlementRecords(st, { by: 'Yönetici', at: 1 });
  const row = st.rows.find(r => r.person.id === pid);
  const L = E.overtimeLedger(cfg, schedules, pid);
  assert.equal(L.balance, row.hours);
  assert.equal(L.months.length, 1);
  assert.equal(L.manual.length, 0, 'ay kayıtları elle düzeltme sayılmaz');
  // Zaruri değişiklik: kişinin bir nöbeti başkasına verilir.
  const post = cfg.posts.find(p => dec.assign[p.id] && dec.assign[p.id].some(x => x.split(',').includes(pid)));
  const d = dec.assign[post.id].findIndex(x => x.split(',').includes(pid));
  E.setDayList(dec, post.id, d, E.dayList(dec, post.id, d).filter(x => x !== pid));
  assert.equal(E.overtimeLedger(cfg, schedules, pid).balance, row.hours, 'aktarılan değer kendiliğinden değişmez');
  st = E.monthSettlement(cfg, schedules, '2026-12');
  assert.equal(st.stale, true);
  cfg.overtimeAdjustments = E.settlementRecords(st);
  assert.equal(E.overtimeLedger(cfg, schedules, pid).balance, row.hours - 24);
  // Geri al: kayıtlar silinince bakiye aktarım öncesine döner.
  cfg.overtimeAdjustments = [];
  assert.equal(E.overtimeLedger(cfg, schedules, pid).balance, 0);
});

test('overtime leave after the balance start is not deducted twice in the transfer', () => {
  const cfg = E.defaultConfig(), ym = '2026-12', pid = 'p_kutay';
  const s = E.emptySchedule(ym); s.status = 'final';
  for (const d of [0, 4, 8, 12, 16, 20, 24]) E.setDayList(s, 'enf', d, [pid]);
  cfg.leaves.push({ id: 'm1', personId: pid, type: 'mesai', from: '2026-12-14', to: '2026-12-15' });
  const st = E.monthSettlement(cfg, { [ym]: s }, ym);
  assert.equal(st.rows.find(r => r.person.id === pid).otHours, 0);
});

test('a day-range overtime leave (4–11 Nov) debits 8 calendar days × 8 and its workdays leave the legal hours', () => {
  const cfg = E.defaultConfig(), ym = '2026-11', pid = 'p_omer';
  const s = E.emptySchedule(ym); s.status = 'final';
  const shifts = n => { s.assign = {}; [0, 1, 12, 16, 20, 24, 28].slice(0, n).forEach(d => E.setDayList(s, 'enf', d, [pid])); };
  cfg.leaves.push({ id: 'o1', personId: pid, type: 'mesai', from: '2026-11-04', to: '2026-11-11' });
  shifts(5);
  let r = E.monthSettlement(cfg, { [ym]: s }, ym).rows.find(x => x.person.id === pid);
  assert.equal(r.required, 120, '15 iş günü × 8');
  assert.equal(r.work, 0);
  assert.equal(r.otHours, 64);
  assert.equal(r.hours, -64);
  assert.match(r.note, /çalışma farkı 0 saat; fazla mesai izni 4\.11\.2026–11\.11\.2026 \(8 gün × 8\) −64 saat; bakiyeye net −64 saat\.$/);
  shifts(6);
  r = E.monthSettlement(cfg, { [ym]: s }, ym).rows.find(x => x.person.id === pid);
  assert.equal(r.work, 24);
  assert.equal(r.hours, 24 - 64);
});
