/* İcap: yöneticinin gün gün seçtiği icapçı personel (08:00–17:00, 8 saat mesai). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';
import { buildInbox } from '../public/js/inbox.js';
import { buildIcs } from '../public/js/ics.js';
import { drawSchedule } from '../public/js/export.js';
import { buildXlsx } from '../public/js/xlsx.js';

const KUTAY = 'p_kutay', YM = '2026-12', nov = E.sampleNovember();
let n = 0;
const withOnCall = (...dates) => { const cfg = E.defaultConfig(); dates.forEach(d => E.setOnCall(cfg, d, [KUTAY], () => 'o' + ++n)); return cfg; };
const row = (cfg, s) => E.monthHours(cfg, s, YM).find(r => r.person.id === KUTAY);
const errors = (cfg, s) => E.validate(cfg, { '2026-11': nov, [YM]: s }, YM).filter(i => i.level === 'error');

test('each on-call day counts 8 hours, weekends and holidays included', () => {
  const cfg = withOnCall('2026-12-02', '2026-12-05');            // Çarşamba, Cumartesi
  assert.equal(E.onCallHours(cfg, KUTAY, YM), 16);
  assert.equal(E.onCallHours(cfg, KUTAY, '2026-11'), 0);
  const s = E.emptySchedule(YM);
  E.setDayList(s, 'enf', 9, [KUTAY]);
  assert.equal(row(cfg, s).hours, 24 + 16);
  assert.equal(E.monthOvertime(cfg, s, YM, KUTAY, []).diff, 24 + 16 - 184);
});

test('leave and deputy days are not counted twice', () => {
  const cfg = withOnCall('2026-12-02', '2026-12-03', '2026-12-04');
  cfg.leaves = [{ id: 'l', personId: KUTAY, type: 'yillik', from: '2026-12-02', to: '2026-12-02' }];
  cfg.deputies = [{ id: 'v', personId: KUTAY, from: '2026-12-03', to: '2026-12-03' }];
  assert.deepEqual(E.onCallDates(cfg, KUTAY, YM), ['2026-12-04']);
  assert.equal(E.dayDutyHours(cfg, KUTAY, YM), 16);
  assert.ok(E.validate(cfg, { [YM]: E.emptySchedule(YM) }, YM).some(i => i.level === 'warn' && i.day === 1 && /icapçı/.test(i.msg)));
});

test('setOnCall replaces only that day, supports several people and clears', () => {
  const cfg = withOnCall('2026-12-02', '2026-12-03'), keep = E.onCallOn(cfg, KUTAY, '2026-12-02').id;
  E.setOnCall(cfg, '2026-12-02', [KUTAY, 'p_omer'], () => 'new');
  assert.deepEqual(E.onCallIds(cfg, '2026-12-02'), [KUTAY, 'p_omer']);
  assert.equal(E.onCallOn(cfg, KUTAY, '2026-12-02').id, keep);
  E.setOnCall(cfg, '2026-12-02', [], () => 'x');
  assert.deepEqual(cfg.oncalls.map(o => o.date), ['2026-12-03']);
});

test('generation avoids the on-call day and the day before, and lowers the shift target', () => {
  const dates = ['2026-12-09', '2026-12-16', '2026-12-23'], cfg = withOnCall(...dates);
  assert.equal(E.minShifts(E.defaultConfig(), E.person(cfg, KUTAY), YM), 7);
  assert.equal(E.minShifts(cfg, E.person(cfg, KUTAY), YM), 6);   // 168 − 24 = 144 saat
  const s = E.generate(cfg, { '2026-11': nov }, YM, { seed: 7, iters: 20000, tries: 2 });
  assert.deepEqual(errors(cfg, s), []);
  const mine = E.personShifts(cfg, { [YM]: s }, KUTAY).map(x => x.date);
  for (const d of dates) { assert.ok(!mine.includes(d), d); assert.ok(!mine.includes(E.addDays(d, -1)), 'önceki gün ' + d); }
  assert.equal(row(cfg, s).hours, mine.length * 24 + 24);
});

test('shift on the on-call day is an error; shift the day before is a warning', () => {
  const cfg = withOnCall('2026-12-09'), s = E.emptySchedule(YM);
  E.setDayList(s, 'enf', 8, [KUTAY]);
  assert.ok(errors(cfg, s).some(i => i.day === 8 && i.pid === KUTAY));
  E.setDayList(s, 'enf', 8, []); E.setDayList(s, 'enf', 7, [KUTAY]);
  const mine = E.validate(cfg, { [YM]: s }, YM).filter(i => i.pid === KUTAY && i.day === 8);
  assert.deepEqual(mine.map(i => i.level), ['warn']);
});

test('month transfer carries on-call hours to the ledger and goes stale when they change', () => {
  const cfg = withOnCall('2026-12-02', '2026-12-05'), s = E.emptySchedule(YM);
  s.status = 'final'; E.setDayList(s, 'enf', 9, [KUTAY]);
  const all = { [YM]: s };
  cfg.overtimeAdjustments = E.settlementRecords(E.monthSettlement(cfg, all, YM));
  const m = E.overtimeLedger(cfg, all, KUTAY).months[0];
  assert.equal(m.oncall, 16);
  assert.equal(m.diff, 24 + 16 - 184);
  assert.match(cfg.overtimeAdjustments.find(a => a.personId === KUTAY).note, /icap 2 gün = 16 saat/);
  assert.equal(E.monthSettlement(cfg, all, YM).stale, false);
  E.setOnCall(cfg, '2026-12-05', [], () => 'x');
  assert.equal(E.monthSettlement(cfg, all, YM).stale, true);
});

test('on-call person gets a reminder', () => {
  const items = buildInbox({ me: { uid: 'u', personId: KUTAY }, admin: false, cfg: withOnCall('2026-12-09'), today: '2026-12-08' });
  assert.deepEqual(items.map(i => i.title), ['Yarın icapçısınız']);
});

test('outputs show on-call staff: artwork, Excel, share text and calendar file', async () => {
  const cfg = withOnCall('2026-12-09'), s = E.emptySchedule(YM), text = [], fills = [];
  E.setOnCall(cfg, '2026-12-10', ['p_omer'], () => 'izinli');
  cfg.leaves = [{ id: 'l', personId: 'p_omer', type: 'yillik', from: '2026-12-10', to: '2026-12-10' }];
  s.status = 'final'; E.setDayList(s, 'enf', 8, ['p_gulden']);
  const all = { [YM]: s };
  const ctx = { scale() {}, fillRect() {}, beginPath() {}, roundRect() {}, fill() { fills.push(this.fillStyle); }, measureText: x => ({ width: String(x).length * 7 }), fillText: x => text.push(String(x)) };
  const original = globalThis.document;
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  try { await drawSchedule(cfg, all, YM, 1); } finally { globalThis.document = original; }
  assert.ok(text.includes('İcap: Kutay ZENGİN') && text.includes('İcapçı') && fills.includes('#1b7f52'));
  assert.ok(!text.some(x => /Ömer/.test(x)));                    // izinli icapçı çıktıya yazılmaz
  const book = await buildXlsx(cfg, all, YM).text();
  assert.match(book, /s="8" t="inlineStr"><is><t xml:space="preserve">İcapçı: Kutay ZENGİN/);
  assert.doesNotMatch(book, /İcapçı: Ömer/);
  const rows = [...book.matchAll(/<row r="(\d+)"/g)].map(m => +m[1]), second = rows.indexOf(1, 1);
  for (const part of [rows.slice(0, second), rows.slice(second)]) assert.ok(part.every((r, i) => !i || r > part[i - 1]), 'satır numaraları artmalı');
  assert.match(E.shareText(cfg, all, YM), /09 Çar \| Gülden GENÇ \| İcapçı: Kutay ZENGİN/);
  const ics = buildIcs(cfg, all, KUTAY, { now: 0 });
  assert.equal(ics.count, 1); assert.equal(ics.icap, 1);
  assert.match(ics.text, /DTSTART:20261209T050000Z\r\nDTEND:20261209T140000Z\r\nSUMMARY:İcapçı/);
  assert.equal(buildIcs(cfg, {}, KUTAY).count, 0);
});
