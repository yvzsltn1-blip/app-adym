/* Bildirim merkezi: bildirimler ayrıca saklanmaz, mevcut veriden (çizelgeler, talepler, takaslar) türetilir.
   Her bildirimin sabit bir kimliği ve zamanı vardır; kullanıcının "son baktığı an"dan (seenAt) yeni olanlar okunmamıştır.
   Sunucu gerektirmez: uygulama açıkken sistem bildirimi olarak da gösterilebilir. */
import * as E from './engine.js';

const isAvail = (cfg, r) => r.kind === 'avail' || !!E.leaveType(cfg, r.type).unavailable;
const range = r => E.fmtDate(r.from) + (r.to && r.to !== r.from ? ' – ' + E.fmtDate(r.to) : '');
const localMidnight = date => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).getTime(); };
const dayList = dates => dates.slice(0, 6).map(dt => +dt.slice(8)).join(', ') + (dates.length > 6 ? '…' : '');

/* ctx: { me: { uid, personId }, admin, cfg, schedules, requests, swaps, today: 'YYYY-MM-DD' }
   Döner: [{ id, at, icon, title, text, href?, act?, data? }] yeniden eskiye. */
export function buildInbox(ctx) {
  const { me, admin, cfg, today } = ctx, schedules = ctx.schedules || {}, requests = ctx.requests || [], swaps = ctx.swaps || [];
  const pid = me && me.personId, nm = id => E.fullName(E.person(cfg, id)), items = [];
  const push = x => { if (x.at) items.push(x); };
  const thisYm = today.slice(0, 7);

  if (pid && !admin) {
    /* Yayınlanan / güncellenen çizelgeler (geçen aydan itibaren) */
    Object.keys(schedules).filter(ym => ym >= E.addMonths(thisYm, -1) && schedules[ym].status === 'final').forEach(ym => {
      /* Kesinleştirme zamanı (finalizedAt) bu sürümle eklendi; eskiden kesinleşmiş aylarda yalnızca son
         7 gündeki güncellemeler bildirilir, böylece eski aylar "yeni yayınlandı" görünmez. */
      const s = schedules[ym], fin = s.finalizedAt || 0, now = ctx.now || Date.now();
      const mine = E.personShifts(cfg, { [ym]: s }, pid).map(x => x.date);
      if (fin) push({ id: 'fin-' + ym + '-' + fin, at: fin, icon: 'cal', title: E.monthLabel(ym) + ' çizelgesi yayınlandı',
        text: mine.length ? mine.length + ' nöbetiniz var: ' + dayList(mine) : 'Bu ay nöbetiniz yok.', href: '#/cizelge/' + ym });
      if ((s.updatedAt || 0) > fin + 60000 && (fin || s.updatedAt > now - 7 * 864e5)) push({ id: 'upd-' + ym + '-' + s.updatedAt, at: s.updatedAt, icon: 'edit', title: E.monthLabel(ym) + ' çizelgesi güncellendi',
        text: 'Güncel nöbetleriniz: ' + (mine.length ? dayList(mine) : 'yok'), href: '#/cizelge/' + ym });
    });
    /* Bugün / yarın nöbet hatırlatması */
    const tomorrow = E.addDays(today, 1);
    [[today, 'Bugün nöbetiniz var'], [tomorrow, 'Yarın nöbetiniz var']].forEach(([dt, title]) => {
      const s = schedules[dt.slice(0, 7)], posts = E.shiftPosts(cfg, s, pid, dt);
      if (posts.length) push({ id: 'rem-' + dt, at: localMidnight(today), icon: 'alert', title,
        text: E.fmtDateLong(dt) + ' 08:00 · ' + posts.map(id => (E.post(cfg, id) || {}).name || 'Nöbet').join(', '), href: '#/cizelge/' + dt.slice(0, 7) });
    });
    [[today, 'Bugün icapçısınız'], [tomorrow, 'Yarın icapçısınız']].forEach(([dt, title]) => {
      if (E.onCallDates(cfg, pid, dt.slice(0, 7)).includes(dt)) push({ id: 'icap-' + dt, at: localMidnight(today), icon: 'alert', title,
        text: E.fmtDateLong(dt) + ' 08:00–17:00', href: '#/cizelge/' + dt.slice(0, 7) });
    });
  }

  if (pid) {
    /* Kendi taleplerimin sonucu */
    const mine = requests.filter(r => (r.uid === me.uid || r.personId === pid) && r.status !== 'pending' && r.decidedAt);
    mine.filter(r => !isAvail(cfg, r)).forEach(r => push({ id: 'req-' + r.id + '-' + r.status, at: r.decidedAt, icon: r.status === 'approved' ? 'check' : 'x',
      title: 'İzin talebiniz ' + (r.status === 'approved' ? 'onaylandı' : 'reddedildi'),
      text: E.leaveType(cfg, r.type).name + ' · ' + range(r) + (r.reply ? ' · “' + r.reply + '”' : ''), href: '#/izinler' }));
    const groups = {};
    mine.filter(r => isAvail(cfg, r)).forEach(r => { const k = r.status + '-' + r.decidedAt; (groups[k] = groups[k] || []).push(r); });
    Object.entries(groups).forEach(([k, rs]) => push({ id: 'av-' + k, at: rs[0].decidedAt, icon: rs[0].status === 'approved' ? 'check' : 'x',
      title: 'Müsaitlik isteğiniz ' + (rs[0].status === 'approved' ? 'kabul edildi' : 'kabul edilmedi'),
      text: rs.length + ' gün: ' + dayList(rs.map(r => r.from).sort()), href: '#/cizelge/' + rs[0].from.slice(0, 7) }));
    /* Takaslar */
    swaps.forEach(w => {
      const out = w.fromPersonId === pid, inc = w.toPersonId === pid;
      if (!out && !inc) return;
      const what = E.fmtDate(w.fromDate) + (w.toDate ? ' ↔ ' + E.fmtDate(w.toDate) : ' (devir)');
      if (inc && w.status === 'peer') push({ id: 'sw-in-' + w.id, at: w.createdAt, icon: 'swap', title: nm(w.fromPersonId) + ' takas öneriyor', text: what, act: 'swap-open', data: w.id });
      if (out && w.peerAt && ['admin', 'declined'].includes(w.status)) push({ id: 'sw-peer-' + w.id + '-' + w.status, at: w.peerAt, icon: w.status === 'admin' ? 'check' : 'x',
        title: nm(w.toPersonId) + ' takası ' + (w.status === 'admin' ? 'kabul etti' : 'kabul etmedi'), text: what + (w.status === 'admin' ? ' · yönetici onayı bekleniyor' : ''), act: 'swap-open', data: w.id });
      if (w.decidedAt && ['approved', 'rejected'].includes(w.status)) push({ id: 'sw-dec-' + w.id + '-' + w.status, at: w.decidedAt, icon: w.status === 'approved' ? 'check' : 'x',
        title: 'Takas ' + (w.status === 'approved' ? 'onaylandı, çizelgeye işlendi' : 'yönetici tarafından reddedildi'), text: what + (w.reply ? ' · “' + w.reply + '”' : ''), act: 'swap-open', data: w.id });
    });
  }

  if (admin) {
    const pend = requests.filter(r => r.status === 'pending');
    pend.filter(r => !isAvail(cfg, r)).forEach(r => push({ id: 'adm-req-' + r.id, at: r.createdAt, icon: 'leave', title: 'Yeni izin talebi · ' + nm(r.personId),
      text: E.leaveType(cfg, r.type).name + ' · ' + range(r), href: '#/izinler' }));
    const byMonth = {};
    pend.filter(r => isAvail(cfg, r)).forEach(r => (byMonth[r.from.slice(0, 7)] = byMonth[r.from.slice(0, 7)] || []).push(r));
    Object.entries(byMonth).forEach(([ym, rs]) => { const at = Math.max(...rs.map(r => r.createdAt || 0));
      push({ id: 'adm-av-' + ym + '-' + at, at, icon: 'users', title: E.monthLabel(ym) + ' · müsaitlik istekleri',
        text: new Set(rs.map(r => r.personId)).size + ' kişiden ' + rs.length + ' gün bekliyor', act: 'avail-review', data: ym }); });
    swaps.filter(w => w.status === 'admin').forEach(w => push({ id: 'adm-sw-' + w.id, at: w.peerAt || w.createdAt, icon: 'swap', title: 'Takas onayı bekliyor',
      text: nm(w.fromPersonId) + ' ⇄ ' + nm(w.toPersonId) + ' · ' + E.fmtDate(w.fromDate) + (w.toDate ? ' ↔ ' + E.fmtDate(w.toDate) : ' (devir)'), act: 'swap-open', data: w.id }));
  }
  return items.sort((a, b) => b.at - a.at).slice(0, 40);
}
