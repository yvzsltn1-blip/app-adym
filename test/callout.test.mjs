/* Yasal çalışma süresi (iş günü × 8), acil çağrılar ve fazla çalışma formuna aktarımı. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';
import { buildDocument, documentDefaults } from '../public/js/documents.js';
import { calloutRows } from '../public/js/overtime-form.js';
import { createStore } from '../public/js/store.js';

test('legal working time is workdays × 8 hours; holidays, weekends, half days and leave are handled', () => {
  const cfg = E.defaultConfig(), p = cfg.people[0];
  assert.equal(E.requiredHours(cfg, p, '2026-12'), 184);           // 23 iş günü
  assert.equal(E.requiredHours(cfg, p, '2027-01'), 160);           // 1 Ocak tatil → 20 iş günü
  assert.equal(E.requiredHours(cfg, p, '2026-10'), 20 * 8 + 4);    // 28 Ekim yarım gün, 29 Ekim tatil
  cfg.leaves.push({ id: 'y', personId: p.id, type: 'yillik', from: '2026-12-07', to: '2026-12-11' });
  assert.equal(E.requiredHours(cfg, p, '2026-12'), 184 - 40);
});

test('a final month of 168 schedule hours lowers the balance by 184 − 168 = 16 and may go negative', () => {
  const cfg = E.defaultConfig(), ym = '2026-12', pid = 'p_kutay', s = E.emptySchedule(ym); s.status = 'final';
  for (const d of [0, 4, 8, 12, 16, 20, 24]) E.setDayList(s, 'enf', d, [pid]);
  assert.equal(E.overtimeLedger(cfg, { [ym]: s }, pid).balance, 0, 'aktarılmadan bakiyeye yazılmaz');
  cfg.overtimeAdjustments = E.settlementRecords(E.monthSettlement(cfg, { [ym]: s }, ym));
  const L = E.overtimeLedger(cfg, { [ym]: s }, pid);
  assert.equal(L.months[0].target, 184);
  assert.equal(L.months[0].shifts, 7);
  assert.equal(L.balance, -16);
});

test('the admin decides each emergency call: overtime goes to the balance, pay goes only to the overtime form', () => {
  const cfg = E.defaultConfig(), ym = '2026-12', pid = 'p_gulden';
  const calls = [
    { id: 'c1', personId: pid, start: '2026-12-26T22:00', end: '2026-12-27T08:00', note: 'Yağış', pay: 'ucret' },
    { id: 'c2', personId: pid, start: '2026-12-05T13:00', end: '2026-12-05T17:30', pay: 'ucret' },
    { id: 'i1', personId: pid, start: '2026-12-10T20:00', end: '2026-12-10T23:00', pay: 'izin' },
    { id: 'w1', personId: pid, start: '2026-12-12T20:00', end: '2026-12-12T22:00' },
    { id: 'bad', personId: pid, start: '2026-12-05T13:00', end: '2026-12-05T12:00' },
    { id: 'x', personId: 'p_kutay', start: '2026-12-06T10:00', end: '2026-12-06T12:00' }
  ];
  assert.equal(E.calloutHours(calls[0]), 10);
  assert.equal(E.calloutHours(calls[1]), 4.5);
  assert.ok(!E.calloutValid(calls.find(c => c.id === 'bad')));
  assert.ok(!E.calloutValid({ start: '2026-12-01T08:00', end: '2026-12-04T08:00' }), '48 saatten uzun olamaz');
  assert.deepEqual(E.personCallouts(calls, pid).map(c => c.id), ['c1', 'w1', 'i1', 'c2'], 'en yeni önce, geçersiz hariç');
  assert.deepEqual(E.paidCallouts(calls, pid).map(c => c.id), ['c1', 'c2']);
  const L = E.overtimeLedger(cfg, {}, pid, calls);
  assert.equal(L.callHours, 3, 'yalnızca fazla mesai kararı verilen bakiyeye girer; ücret ve karar bekleyen girmez');
  assert.equal(L.balance, 3);
  assert.equal(E.overtimeLedger(cfg, {}, pid).balance, 0);
  assert.deepEqual(calloutRows([calls[0]], { otType: 'Ücret' }), [['26.12.2026 22:00', '27.12.2026 08:00', 'Acil çağrı (Yağış)', 'Ücret', '10']]);
  const v = documentDefaults(cfg, ym);
  const none = buildDocument('overtime', cfg, {}, ym, v, pid, calls);
  assert.ok(!none.includes('Acil çağrı'), 'hiçbiri seçili gelmez');
  const html = buildDocument('overtime', cfg, {}, ym, { ...v, calloutIds: ['c1', 'c2', 'x', 'i1', 'w1'] }, pid, calls);
  assert.ok(html.indexOf('5.12.2026 13:00') < html.indexOf('26.12.2026 22:00'), 'tarih sırasıyla');
  assert.ok(html.includes('14,5 Saat'), 'fazla mesai ve karar bekleyen kayıtlar forma girmez');
  assert.ok(!html.includes('10.12.2026 20:00'));
  assert.ok(!html.includes('>6.12.2026 10:00<'), 'başka kişinin kaydı forma girmez');
});

test('monthly schedule target is editable; legacy configs migrate once to 168', () => {
  const cfg = E.defaultConfig();
  cfg.settings.monthlyHours = 160;
  const first = E.normalizeConfig(cfg);
  assert.equal(E.monthlyHoursOf(first), 168);
  first.settings.monthlyHours = 144;
  const again = E.normalizeConfig(first);
  assert.equal(E.monthlyHoursOf(again), 144);
  assert.equal(E.hoursTarget(again, again.people[0], '2026-12'), 144);
});

test('demo store keeps callouts per person and staff cannot record for others', async () => {
  const m = new Map(), m2 = new Map();
  const mk = x => ({ getItem: k => x.get(k) ?? null, setItem: (k, v) => x.set(k, v), removeItem: k => x.delete(k) });
  globalThis.localStorage = mk(m); globalThis.sessionStorage = mk(m2); globalThis.location = { search: '?demo' };
  const store = await createStore();
  await store.setup({ username: 'co@example.com', password: 'test123', displayName: 'Yönetici', seed: true });
  await store.createUser({ username: 'gulden', password: 'test123', displayName: 'Gülden', personId: 'p_gulden', role: 'user' });
  await store.logout(); await store.login('gulden', 'test123');
  await store.createCallout({ personId: 'p_gulden', start: '2026-12-26T22:00', end: '2026-12-27T08:00', hours: 10 });
  await assert.rejects(store.createCallout({ personId: 'p_kutay', start: '2026-12-26T22:00', end: '2026-12-27T08:00', hours: 10 }));
  const got = await new Promise(r => { const off = store.subscribe(d => { off(); r(d); }); });
  assert.equal(got.callouts.length, 1);
  assert.equal(got.callouts[0].personId, 'p_gulden');
});
