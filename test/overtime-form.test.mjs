import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';
import { buildDocument, documentDefaults, overtimeXlsx } from '../public/js/documents.js';
import { overtimeRows, overtimeSummary, parseHours, fmtHours, OT_HEAD } from '../public/js/overtime-form.js';
import { documentDraftKey } from '../public/js/document-editor.js';
import { createStore } from '../public/js/store.js';

test('overtime summary rows still compute the hours beyond the legal working time (workdays × 8)', () => {
  const cfg = E.defaultConfig(), ym = '2026-12', s = E.emptySchedule(ym), pid = cfg.people[0].id;
  [0, 4, 8, 12, 16, 20, 24, 30].forEach(d => E.setDayList(s, cfg.posts[0].id, d, [pid]));
  E.setDayList(s, cfg.posts[0].id, 5, [cfg.people[1].id]);
  const sum = overtimeSummary(cfg, { [ym]: s }, ym, pid);
  // Aralık 2026: 23 iş günü × 8 = 184 saat
  assert.deepEqual([sum.shifts, sum.hours, sum.target, sum.over], [8, 192, 184, 8]);
  const rows = overtimeRows(cfg, { [ym]: s }, ym, pid, { time: '08:00', otType: 'Ücret' });
  assert.deepEqual(rows, [['1.1.2027 00:00', '1.1.2027 08:00', 'Nöbet (1. Nöbetçi)', 'Ücret', '8']]);
  const html = buildDocument('overtime', cfg, { [ym]: s }, ym, documentDefaults(cfg, ym), pid);
  assert.match(html, /FAZLA ÇALIŞMA \/ MESAİ BİLDİRİM FORMU/);
  assert.ok(html.includes(E.fullName(cfg.people[0])));
  assert.ok(!html.includes('Nöbet ('), 'bildirim formu yalnızca ücretli acil çağrılar içindir; nöbetler girmez');
  assert.ok(html.includes(fmtHours(0)));
  assert.match(html, /sürelerde Trabzon İl Afet ve Acil Durum Müdürlüğü bünyesindeki/);
  assert.doesNotMatch(html, new RegExp(E.fullName(cfg.people[1])));
});

test('a partly overtime shift lists only its last hours', () => {
  const cfg = E.defaultConfig(), ym = '2026-12', s = E.emptySchedule(ym), pid = cfg.people[0].id;
  cfg.people[0].endDate = '2026-12-15';
  [0, 4, 8, 12].forEach(d => E.setDayList(s, cfg.posts[0].id, d, [pid]));
  const sum = overtimeSummary(cfg, { [ym]: s }, ym, pid);
  // 1–15 Aralık: 11 iş günü × 8 = 88 saat; 4 nöbet = 96 saat → 8 saat fazla
  assert.equal(sum.target, 88);
  assert.equal(sum.over, 8);
  const rows = overtimeRows(cfg, { [ym]: s }, ym, pid, { time: '08:00' });
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], ['14.12.2026 00:00', '14.12.2026 08:00', 'Nöbet (1. Nöbetçi)', 'İzin', '8']);
});

test('overtime spanning more than one shift splits across the last shifts', () => {
  const cfg = E.defaultConfig(), ym = '2026-12', s = E.emptySchedule(ym), pid = cfg.people[0].id;
  for (let d = 0; d < 31; d += 3) E.setDayList(s, cfg.posts[0].id, d, [pid]);
  const rows = overtimeRows(cfg, { [ym]: s }, ym, pid, {});
  assert.equal(overtimeSummary(cfg, { [ym]: s }, ym, pid).over, 11 * 24 - 184);
  assert.deepEqual(rows.map(r => r[4]), ['8', '24', '24', '24']);
  assert.equal(rows.at(-1)[0], '31.12.2026 08:00');
});

test('no overtime when the target is not exceeded', () => {
  const cfg = E.defaultConfig(), ym = '2026-12', s = E.emptySchedule(ym), pid = cfg.people[0].id;
  [0, 4].forEach(d => E.setDayList(s, cfg.posts[0].id, d, [pid]));
  assert.deepEqual(overtimeRows(cfg, { [ym]: s }, ym, pid, {}), []);
});

test('overtime form without shifts keeps three empty template rows', () => {
  const cfg = E.defaultConfig(), ym = '2026-12';
  const html = buildDocument('overtime', cfg, {}, ym, documentDefaults(cfg, ym), cfg.people[0].id);
  assert.equal((html.match(/<tr><td>\d<\/td>/g) || []).length, 3);
  assert.ok(html.includes(fmtHours(0)));
});

test('hours parsing accepts Turkish decimals and Saat suffix', () => {
  assert.equal(parseHours('24'), 24);
  assert.equal(parseHours('7,5'), 7.5);
  assert.equal(parseHours('48,0 Saat'), 48);
  assert.equal(parseHours(''), null);
});

test('overtime Excel keeps template layout, edited rows and a SUM total', async () => {
  const blocks = [
    { type: 'heading', text: 'T.C.\nTRABZON VALİLİĞİ\nİl Afet ve Acil Durum Müdürlüğü' },
    { type: 'heading', text: 'FAZLA ÇALIŞMA / MESAİ BİLDİRİM FORMU' },
    { type: 'table', cls: 'doc-ot-info', rows: [['PERSONEL BİLGİLERİ:'], ['Adı ve Soyadı:', 'Örnek <Kişi>'], ['Unvanı', 'Memur']] },
    { type: 'table', cls: 'doc-overtime', rows: [['FAZLA ÇALIŞMA TARİH VE SAAT ARALIĞI DETAYLARI'], OT_HEAD, ['1', '1.12.2026 08:00', '2.12.2026 08:00', 'Nöbet', 'İzin', '24'], ['2', '5.12.2026 17:00', '5.12.2026 20:30', 'Acil müdahale', 'Ücret', '3,5'], ['TOPLAM FAZLA ÇALIŞMA SÜRESİ', '27,5 Saat']] },
    { type: 'paragraph', text: 'BEYAN VE ONAY' },
    { type: 'paragraph', text: 'Beyan metni & onay' },
    { type: 'table', cls: 'doc-ot-sign', rows: [['BEYAN EDEN PERSONEL', 'ONAY / UYGUNDUR'], ['Tarih: 3.1.2027', 'Adı Soyadı: Recep ÇAPKIN'], ['İmza:', 'İmza:'], ['', 'Şube Müdürü']] }
  ];
  const xml = await overtimeXlsx(blocks).text();
  assert.match(xml, /Fazla Çalışma Formu/);
  assert.match(xml, /Örnek &lt;Kişi&gt;/);
  assert.match(xml, /Beyan metni &amp; onay/);
  assert.match(xml, /<v>3.5<\/v>/);
  assert.match(xml, /<f>SUM\(F12:F13\)<\/f><v>27.5<\/v>/);
  assert.match(xml, /<mergeCell ref="A14:E14"\/>/);
  assert.match(xml, /Adı Soyadı: Recep ÇAPKIN/);
  assert.match(xml, /#,##0.0&quot; Saat&quot;/);
});

test('personal overtime drafts are separated per person; staff settings stay out of shared settings', async () => {
  const s = { kind: 'overtime', month: '2026-12', personId: 'a' };
  assert.notEqual(documentDraftKey(s), documentDraftKey({ ...s, personId: 'b' }));
  const local = new Map(), session = new Map();
  const storage = m => ({ getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) });
  globalThis.localStorage = storage(local); globalThis.sessionStorage = storage(session); globalThis.location = { search: '?demo' };
  const store = await createStore();
  await store.setup({ username: 'ot@example.com', password: 'test123', displayName: 'Test', seed: true });
  await store.saveDocumentDraft('settings-probe', { html: '<p>x</p>' }, { defaults: { chief: 'Ortak' } });
  await store.saveDocumentDraft('u_abc_' + documentDraftKey(s), { html: '<p>Benim</p>' }, { lastSelection: s }, 'u_abc_settings');
  assert.equal((await store.loadDocumentSettings()).defaults.chief, 'Ortak');
  assert.deepEqual((await store.loadDocumentSettings('u_abc_settings')).lastSelection, s);
  assert.equal((await store.loadDocumentDraft('u_abc_' + documentDraftKey(s))).html, '<p>Benim</p>');
});
