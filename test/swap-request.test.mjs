/* Personel nöbet takası (swapPlan), takvim dosyası (buildIcs) ve bildirim merkezi (buildInbox). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../public/js/engine.js';
import { buildIcs } from '../public/js/ics.js';
import { buildInbox } from '../public/js/inbox.js';

const cfg = E.defaultConfig();
const sc = { '2026-11': E.sampleNovember() };
sc['2026-12'] = E.generate(cfg, sc, '2026-12', { seed: 3, iters: 20000 });
sc['2026-12'].status = 'final';
const enf = (cfg.posts.find(p => E.isActivePost(p) && !E.isCyclePost(p)) || cfg.posts[0]).id;
const shiftsOf = pid => E.personShifts(cfg, { '2026-12': sc['2026-12'] }, pid).filter(x => x.postId === enf);

/* İki kişi ve birbirini 24/72 açısından bozmayan iki nöbet bul. */
function findSwap(wantClean) {
  const ids = cfg.people.map(p => p.id);
  for (const a of ids) for (const b of ids) {
    if (a === b) continue;
    for (const x of shiftsOf(a)) for (const y of shiftsOf(b)) {
      const w = { id: 'w1', fromPersonId: a, fromDate: x.date, fromPost: x.postId, toPersonId: b, toDate: y.date, toPost: y.postId };
      const plan = E.swapPlan(cfg, sc, w);
      if (plan.ok && (wantClean ? !plan.issues.length : plan.issues.length)) return { w, plan };
    }
  }
  return null;
}

test('uygun takas: iki nöbet yer değiştirir, sabitlenir ve kayda geçer', () => {
  const found = findSwap(true);
  assert.ok(found, 'kurallara uygun bir takas bulunmalı');
  const { w, plan } = found, s = plan.schedules['2026-12'];
  const d1 = +w.fromDate.slice(8) - 1, d2 = +w.toDate.slice(8) - 1;
  assert.ok(E.dayList(s, w.fromPost, d1).includes(w.toPersonId));
  assert.ok(!E.dayList(s, w.fromPost, d1).includes(w.fromPersonId));
  assert.ok(E.dayList(s, w.toPost, d2).includes(w.fromPersonId));
  assert.ok(E.isPinned(s, w.fromPost, d1) && E.isPinned(s, w.toPost, d2));
  assert.equal(s.swaps.length, 2);
  /* Orijinal çizelge değişmemeli */
  assert.ok(E.dayList(sc['2026-12'], w.fromPost, d1).includes(w.fromPersonId));
  /* Takas sonrası toplam saat değişmez: iki taraf da bir nöbet verip bir nöbet aldı */
  const count = (sched, pid) => E.personShifts(cfg, { '2026-12': sched }, pid).length;
  assert.equal(count(s, w.fromPersonId), count(sc['2026-12'], w.fromPersonId));
});

test('kurala aykırı takas ihlalleriyle birlikte döner', () => {
  const found = findSwap(false);
  assert.ok(found, 'ihlal üreten bir takas bulunmalı');
  assert.ok(found.plan.issues.every(i => i.level === 'error' && i.msg));
});

test('devir: karşı taraf yalnızca nöbeti alır', () => {
  const a = cfg.people[0].id, x = shiftsOf(a)[0];
  const b = cfg.people.find(p => p.id !== a && !E.shiftPosts(cfg, sc['2026-12'], p.id, x.date).length).id;
  const plan = E.swapPlan(cfg, sc, { fromPersonId: a, fromDate: x.date, fromPost: x.postId, toPersonId: b, toDate: '' });
  assert.ok(plan.ok);
  const s = plan.schedules['2026-12'];
  assert.equal(E.personShifts(cfg, { '2026-12': s }, a).length, E.personShifts(cfg, { '2026-12': sc['2026-12'] }, a).length - 1);
  assert.equal(s.swaps.length, 1);
});

test('çizelge değişmişse takas geçersiz sayılır', () => {
  const a = cfg.people[0].id, x = shiftsOf(a)[0];
  const notMine = E.addDays(x.date, 1);
  const b = cfg.people[1].id;
  const plan = E.swapPlan(cfg, sc, { fromPersonId: a, fromDate: notMine, fromPost: x.postId, toPersonId: b, toDate: '' });
  assert.equal(plan.ok, false);
  assert.match(plan.stale, /nöbetinde değil|zaten nöbette/);
  assert.equal(E.swapPlan(cfg, sc, { fromPersonId: a, fromDate: x.date, fromPost: x.postId, toPersonId: a }).ok, false);
});

test('takvim dosyası: her nöbet bir etkinlik, akşam hatırlatması ve 75 baytlık satırlar', () => {
  const pid = cfg.people[0].id, n = E.personShifts(cfg, sc, pid, '2026-12-01').length;
  const { text, count } = buildIcs(cfg, sc, pid, { from: '2026-12-01', now: Date.UTC(2026, 10, 16) });
  assert.equal(count, n);
  assert.equal((text.match(/BEGIN:VEVENT/g) || []).length, n);
  assert.equal((text.match(/TRIGGER:-PT12H/g) || []).length, n);
  assert.ok(text.startsWith('BEGIN:VCALENDAR\r\n') && text.endsWith('END:VCALENDAR\r\n'));
  const enc = new TextEncoder();
  text.split('\r\n').forEach(l => assert.ok(enc.encode(l).length <= 75, 'uzun satır: ' + l));
  /* 08:00 Türkiye = 05:00 UTC, 24 saat sürer */
  const first = E.personShifts(cfg, sc, pid, '2026-12-01')[0].date.replace(/-/g, '');
  assert.match(text, new RegExp('DTSTART:' + first + 'T050000Z'));
  assert.ok(!text.includes('\n\n'));
});

test('bildirimler: personel yayın, talep sonucu ve takas önerisi görür; yönetici onay bekleyenleri', () => {
  const [a, b] = cfg.people.map(p => p.id), lt = cfg.leaveTypes.find(t => !t.unavailable).id;
  const schedules = { '2026-12': { ...sc['2026-12'], finalizedAt: 1000, updatedAt: 1000 } };
  const requests = [{ id: 'r1', uid: 'uA', personId: a, type: lt, from: '2026-12-20', to: '2026-12-21', status: 'approved', decidedAt: 2000, createdAt: 500 },
    { id: 'r2', uid: 'uB', personId: b, type: lt, from: '2026-12-22', to: '2026-12-22', status: 'pending', createdAt: 2500 }];
  const x = shiftsOf(a)[0];
  const swaps = [{ id: 'w1', fromUid: 'uB', fromPersonId: b, fromDate: x.date, fromPost: x.postId, toPersonId: a, toDate: '', status: 'peer', createdAt: 3000 },
    { id: 'w2', fromUid: 'uA', fromPersonId: a, fromDate: x.date, fromPost: x.postId, toPersonId: b, toDate: '', status: 'admin', createdAt: 3100, peerAt: 3200 }];
  const ctx = { cfg, schedules, requests, swaps, today: '2026-12-05' };
  const mine = buildInbox({ ...ctx, me: { uid: 'uA', personId: a }, admin: false });
  const ids = mine.map(i => i.id);
  assert.ok(ids.includes('fin-2026-12-1000'));
  assert.ok(ids.includes('req-r1-approved'));
  assert.ok(ids.includes('sw-in-w1'), 'b kişisinden gelen takas önerisi');
  assert.ok(ids.includes('sw-peer-w2-admin'));
  assert.ok(!ids.some(id => id.startsWith('adm-')));
  assert.deepEqual(mine.map(i => i.at), mine.map(i => i.at).slice().sort((p, q) => q - p));
  const adm = buildInbox({ ...ctx, me: { uid: 'uX', personId: '' }, admin: true }).map(i => i.id);
  assert.ok(adm.includes('adm-req-r2') && adm.includes('adm-sw-w2'));
  assert.ok(!adm.includes('adm-req-r1'));
});

test('bildirimler: kesinleştirme zamanı olmayan eski ay "yeni yayınlandı" görünmez', () => {
  const a = cfg.people[0].id, now = Date.UTC(2026, 11, 5);
  const old = { ...sc['2026-12'], finalizedAt: undefined, updatedAt: now - 30 * 864e5 };
  const ids = s => buildInbox({ cfg, schedules: { '2026-12': s }, requests: [], swaps: [], today: '2026-12-05', now, me: { uid: 'uA', personId: a }, admin: false }).map(i => i.id);
  assert.ok(!ids(old).some(id => id.startsWith('fin-') || id.startsWith('upd-')));
  assert.ok(ids({ ...old, updatedAt: now - 864e5 }).some(id => id.startsWith('upd-')), 'son günlerdeki güncelleme bildirilir');
});
