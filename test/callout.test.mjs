/* Yasal çalışma süresi (iş günü × 8), acil çağrılar ve fazla çalışma formuna aktarımı. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';
import { buildDocument, documentDefaults } from '../public/js/documents.js';
import { calloutRows } from '../public/js/overtime-form.js';
import { createStore } from '../public/js/store.js';
import { buildPuantaj, puantajHours, puantajXlsx } from '../public/js/puantaj.js';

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

test('each emergency call is overtime (balance) or pay; the notification form lists both with their type', () => {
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
  assert.deepEqual(calloutRows([calls[0]], { otType: 'Ücret' }), [['26.12.2026 22:00', '27.12.2026 08:00', 'Yağış', 'Ücret', '10']]);
  assert.deepEqual(calloutRows([calls[2]])[0].slice(3), ['Fazla Çalışma İzni', '3']);
  const v = documentDefaults(cfg, ym);
  const none = buildDocument('overtime', cfg, {}, ym, v, pid, calls);
  assert.ok(!none.includes('Acil çağrı'), 'hiçbiri seçili gelmez');
  const html = buildDocument('overtime', cfg, {}, ym, { ...v, calloutIds: ['c1', 'c2', 'x', 'i1', 'w1'] }, pid, calls);
  assert.ok(html.indexOf('5.12.2026 13:00') < html.indexOf('26.12.2026 22:00'), 'tarih sırasıyla');
  assert.ok(html.includes('19,5 Saat'), 'seçilen fazla mesai ve ücret kayıtlarının hepsi forma girer');
  assert.ok(html.includes('10.12.2026 20:00') && html.includes('Fazla Çalışma İzni'));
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
  await assert.rejects(store.createCallout({ personId: 'p_gulden', start: '2026-12-26T22:00', end: '2026-12-27T08:00', hours: 10 }), /Karşılığını seçin/, 'karşılık seçimi zorunlu');
  await store.createCallout({ personId: 'p_gulden', start: '2026-12-26T22:00', end: '2026-12-27T08:00', hours: 10, pay: 'ucret' });
  await assert.rejects(store.createCallout({ personId: 'p_kutay', start: '2026-12-26T22:00', end: '2026-12-27T08:00', hours: 10, pay: 'izin' }));
  let got = await new Promise(r => { const off = store.subscribe(d => { off(); r(d); }); });
  assert.equal(got.callouts.length, 1);
  assert.equal(got.callouts[0].personId, 'p_gulden');
  assert.equal(got.callouts[0].pay, 'ucret');
  assert.ok(!got.callouts[0].payBy, 'personelin kendi seçimi yönetici kararı sayılmaz');
  await store.logout(); await store.login('co@example.com', 'test123');
  await store.createCallout({ personId: 'p_kutay', start: '2026-12-02T09:00', end: '2026-12-02T12:00', hours: 3, pay: 'izin' });
  got = await new Promise(r => { const off = store.subscribe(d => { off(); r(d); }); });
  const k = got.callouts.find(c => c.personId === 'p_kutay');
  assert.ok(k && k.pay === 'izin' && k.payBy === 'Yönetici', 'yönetici herkes adına ekleyebilir');
});

test('pay callouts fill the overtime pay roll by calendar day with row and grand totals', () => {
  const cfg = E.defaultConfig(), ym = '2026-11';
  const calls = [
    { id: 'a', personId: 'p_kutay', start: '2026-11-05T10:00', end: '2026-11-05T17:00', pay: 'ucret' },
    { id: 'b', personId: 'p_kutay', start: '2026-11-21T22:00', end: '2026-11-22T06:00', pay: 'ucret' },
    { id: 'c', personId: 'p_gulden', start: '2026-11-30T20:00', end: '2026-12-01T08:00', pay: 'ucret' },
    { id: 'd', personId: 'p_gulden', start: '2026-11-10T10:00', end: '2026-11-10T14:00', pay: 'izin' }
  ];
  assert.deepEqual(E.calloutDayHours(calls[1]), [{ date: '2026-11-21', hours: 2 }, { date: '2026-11-22', hours: 6 }]);
  const h = puantajHours(calls, ym, ['p_kutay', 'p_gulden']);
  assert.equal(h.get('p_kutay')[4], 7);
  assert.equal(h.get('p_kutay')[20], 2);
  assert.equal(h.get('p_kutay')[21], 6);
  assert.equal(h.get('p_gulden')[29], 4, 'aya düşen kısım; ertesi ay bir sonraki cetvele');
  assert.equal(h.get('p_gulden')[9], 0, 'fazla mesai (izin) cetvele girmez');
  const html = buildPuantaj(cfg, ym, documentDefaults(cfg, ym), ['p_kutay', 'p_gulden'], calls);
  assert.ok(html.includes('Kasım 2026'));
  assert.ok(html.includes('<td class="doc-pt-total">15</td>'), 'Kutay satır toplamı');
  assert.ok(html.includes('<td class="doc-pt-total">19</td>'), 'genel toplam');
  assert.equal((html.match(/<th>\d+<\/th>/g) || []).length, 30, 'ayın gün sayısı kadar sütun');
  assert.ok(buildDocument('puantaj', cfg, {}, ym, { ...documentDefaults(cfg, ym), personIds: ['p_kutay'] }, '', calls).includes('Kutay'));
  const blocks = [
    { type: 'heading', text: 'TRABZON İL AFET VE ACİL DURUM MÜDÜRLÜĞÜ' },
    { type: 'table', cls: 'doc-pt-meta', rows: [['Birim Müdürlüğü : Hukuk Birimi', ''], ['Puantajın Ait Olduğu Ay/Yıl: Kasım 2026', 'Fazla Çalışma Puantaj Cetveli']] },
    { type: 'table', cls: 'doc-puantaj', rows: [['SIRA NO.', 'ADI ve SOYADI', 'BU AY', 'TOPLAM'], Array.from({ length: 30 }, (_, i) => String(i + 1)),
      ['1', 'Kutay ZENGİN', ...Array.from({ length: 30 }, (_, i) => i === 4 ? '7' : i === 20 ? '2,5' : ''), '9,5'], ['GENEL TOPLAM', '', '9,5']] },
    { type: 'paragraph', text: '1) Not' },
    { type: 'table', cls: 'doc-pt-sign', rows: [['DÜZENLEYEN', 'KONTROL EDEN', 'ONAYLAYAN']] }
  ];
  assert.ok(puantajXlsx(blocks).size > 1000);
});
