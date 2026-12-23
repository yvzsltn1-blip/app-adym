import * as E from './engine.js';
import { createStore, normalizeUsername, DEMO_TTL_HOURS } from './store.js';
import { buildXlsx } from './xlsx.js';
import { pngBlob, pdfBlob, drawSchedule } from './export.js';
import { openDocuments } from './documents.js';
import { buildIcs } from './ics.js';
import { buildInbox } from './inbox.js';

/* ================= Yardımcılar ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const clone = o => JSON.parse(JSON.stringify(o));
const today = (() => { const t = new Date(); return t.getFullYear() + '-' + E.pad(t.getMonth() + 1) + '-' + E.pad(t.getDate()); })();
const trUpper = s => String(s || '').toLocaleUpperCase('tr');
const num = (x, d = 1) => (Math.round(x * 10 ** d) / 10 ** d).toLocaleString('tr-TR', { maximumFractionDigits: d });
function bal(x) {
  if (Math.abs(x) < 0.05) return '<span class="bal zero">0</span>';
  return '<span class="bal ' + (x > 0 ? 'plus' : 'minus') + '">' + (x > 0 ? '+' : '−') + num(Math.abs(x)) + '</span>';
}
const PALETTE = ['#2f6fd6', '#d2552e', '#1e8a5a', '#8a4fd1', '#c4426f', '#a87700', '#13808f', '#5b6472', '#6a8a1e', '#b8448f'];

const ICONS = {
  left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', print: '<path d="M7 9V4h10v5M7 17H5a1 1 0 01-1-1v-6a1 1 0 011-1h14a1 1 0 011 1v6a1 1 0 01-1 1h-2M7 14h10v6H7z"/>',
  pdf: '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 13h6M9 17h4"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M4.5 17l5-5 3.5 3.5 2.5-2.5 4 4"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 4.5v15M15 4.5v15"/>',
  tup: '<path d="M4 17l6-6 4 4 6-7M14 8h6v6"/>', tdn: '<path d="M4 7l6 6 4-4 6 7M14 16h6v-6"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', up: '<path d="M12 20V9M7 14l5-5 5 5M5 4h14"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', pin: '<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>',
  out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  alert: '<path d="M12 4l9 16H3zM12 10v4M12 17v.5"/>', cal: '<rect x="3.5" y="5" width="17" height="15" rx="1"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5M16 4.5a3.5 3.5 0 010 7M18 15c2 .7 3 2.300 3.5 5"/>',
  scale: '<path d="M12 4v16M5 20h14M4 9l3-5 3 5a3 3 0 01-6 0zM14 9l3-5 3 5a3 3 0 01-6 0zM7 4h10"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  leave: '<path d="M4 18h16M6 18l2-9 5 3 4-7 1 13"/>', key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l8-8M16 7l2 2M14 9l2 2"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.5"/>',
  undo: '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.1-1.5 2.2M12 17v.3"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  org: '<path d="M5 20V5h9v15M14 10h5v10M3 20h18M8.5 9h2M8.5 13h2M8.5 17h2"/>',
  phone: '<path d="M6 3.500h3.500l1.500 4.500-2.200 1.600a11 11 0 0 0 5.600 5.600l1.600-2.200 4.500 1.500V18a2.500 2.500 0 0 1-2.500 2.500A15.500 15.500 0 0 1 3.500 6 2.500 2.500 0 0 1 6 3.500z"/>',
  shield: '<path d="M12 3l8 3v6c0 4.500-3.200 7.700-8 9-4.800-1.300-8-4.500-8-9V6z"/><path d="M9 12l2.200 2.200L15 10"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  flag: '<path d="M6 21V4M6 5h12l-2.500 4 2.500 4H6"/>', box: '<path d="M4 8h16v12H4zM3 4h18v4H3zM10 12h4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500V5M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>',
  rule: '<path d="M5 4h14v16H5zM9 9h6M9 13h6M9 17h3"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15zM10 20.5a2 2 0 004 0"/>',
  swap: '<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>', more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'
};
const ic = (n, cls = '') => '<svg class="ic ' + cls + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[n] + '</svg>';

/* ================= Durum ================= */
let store, me = null, data = null, unsub = null;
const pref = (k, d) => { try { return localStorage.getItem('nobet-' + k) || d; } catch (e) { return d; } };
const setPref = (k, v) => { try { localStorage.setItem('nobet-' + k, v); } catch (e) { /* yok say */ } };
const ui = { route: 'cizelge', ym: today.slice(0, 7), focus: null, year: +today.slice(0, 4), leavePerson: '', users: null, showPw: {}, view: pref('view', 'cal'), theme: pref('theme', 'auto') };
function applyTheme() { if (ui.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', ui.theme); }
applyTheme();
const isAdmin = () => !!me && (me.role === 'super' || me.role === 'admin');
const isSuper = () => !!me && me.role === 'super';
const ROLE_LABEL = { super: 'Baş yönetici', admin: 'Yönetici', user: 'Personel' };
const cfg = () => data.config;
const colorOf = pid => { const i = (cfg().people || []).findIndex(p => p.id === pid); return i < 0 ? '#888' : PALETTE[i % PALETTE.length]; };

/* ================= Bildirim, meşgul, modal ================= */
let toastTimer;
function toast(msg, kind = 'ok') {
  const t = $('#toast');
  t.className = 'toast ' + kind; t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, kind === 'err' ? 6000 : 3000);
}
function busy(on, label) { const b = $('#busy'); b.hidden = !on; if (label) $('span', b).textContent = label; }
async function run(fn, okMsg, label) {
  busy(true, label || 'Kaydediliyor…');
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; } catch (e) { console.error(e); toast(e.message || String(e), 'err'); throw e; } finally { busy(false); }
}
function modal({ title, body, foot = '', wide = false, onMount }) {
  const root = $('#modal-root'), el = document.createElement('div');
  el.className = 'modal-wrap';
  el.innerHTML = '<div class="modal' + (wide ? ' wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
    '<header><h2>' + esc(title) + '</h2><button class="icon-btn" data-close aria-label="Kapat">' + ic('x') + '</button></header>' +
    '<div class="modal-body">' + body + '</div>' + (foot ? '<footer>' + foot + '</footer>' : '') + '</div>';
  root.appendChild(el);
  document.body.classList.add('modal-open');
  const close = () => { el.remove(); document.body.classList.toggle('modal-open', !!root.children.length); };
  el.addEventListener('mousedown', e => { if (e.target === el) el.dataset.down = '1'; });
  el.addEventListener('click', e => { if ((e.target === el && el.dataset.down) || e.target.closest('[data-close]')) close(); el.dataset.down = ''; });
  if (onMount) onMount(el, close);
  const f = el.querySelector('input:not([type=hidden]):not([type=checkbox]), select, textarea');
  if (f && window.innerWidth > 700) setTimeout(() => f.focus(), 30);
  return { el, close };
}
function confirmBox(title, text, okLabel = 'Evet', danger = false) {
  return new Promise(res => {
    let done = false;
    const m = modal({
      title, body: '<p class="lead">' + text + '</p>',
      foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn ' + (danger ? 'danger' : 'primary') + '" data-ok>' + esc(okLabel) + '</button>',
      onMount(el, close) { $('[data-ok]', el).onclick = () => { done = true; close(); res(true); }; }
    });
    new MutationObserver((_, o) => { if (!m.el.isConnected) { o.disconnect(); if (!done) res(false); } }).observe($('#modal-root'), { childList: true });
  });
}
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { const all = $$('#modal-root .modal-wrap'); if (all.length) { all[all.length - 1].remove(); document.body.classList.toggle('modal-open', !!$('#modal-root').children.length); } }
});
async function saveCfg(mut, msg) { const c = clone(cfg()); mut(c); await run(() => store.saveConfig(c), msg); }

/* ================= Giriş ve kurulum ================= */
/* Deneme modu: canlı kopya mı örnek veri mi olduğu her zaman açıkça yazılır. */
const demoText = () => store.demo.live
  ? 'Deneme modu: canlı verinin <b>' + new Date(store.demo.at).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) + '</b> tarihli kopyası. Yaptıklarınız gerçek sürüme kaydedilmez; bu sekmeyi kapatınca silinir. <button class="link" data-demo-refresh>Canlıdaki son hali yeniden al</button>'
  : 'Deneme modu: <b>örnek veri</b> gösteriliyor, canlı veri değil. ' + (store.demo.reason === 'signed-out' ? 'Canlının son halini denemek için önce bu tarayıcıda <a href="./" target="_blank" rel="noopener">gerçek sürüme</a> yönetici olarak giriş yapın, sonra bu sayfayı yenileyin.'
    : store.demo.reason === 'not-admin' ? 'Canlı kopya yalnızca yönetici hesabıyla alınabilir.' : 'Canlı veri okunamadı; bağlantınızı kontrol edip sayfayı yenileyin.') + ' Örnek veri son değişiklikten ' + DEMO_TTL_HOURS + ' saat sonra silinir.';
document.addEventListener('click', e => { if (e.target.closest('[data-demo-refresh]')) { store.dropLive(); location.reload(); } });
function renderLogin(setupNeeded, errMsg) {
  const installTools = $('.pwa-tools');
  if (installTools) document.body.appendChild(installTools);
  $('#app').innerHTML = '';
  const nt = $('#notice'); if (nt) nt.remove();
  if (typeof ui !== 'undefined') { ui.knownReq = null; ui.noticeHidden = null; }
  document.title = 'Nöbet Çizelgesi';
  const demo = store.mode === 'demo';
  const box = document.createElement('div');
  box.className = 'auth';
  box.innerHTML = '<div class="auth-card">' +
    '<div class="auth-brand"><div class="logo">' + ic('cal') + '</div><div><b>Nöbet Çizelgesi</b><span>Hukuk Birimi</span></div></div>' +
    (setupNeeded ?
      '<h1>İlk kurulum</h1><p class="muted">Bu formla <b>baş yönetici</b> hesabı açılır. Kayıt ekranı yoktur; diğer yöneticileri ve personel hesaplarını baş yönetici ekler. Bu form yalnızca bir kez görünür.</p>' +
      '<form id="setup-form" class="form">' +
      field('Adınız soyadınız', '<input name="displayName" required autocomplete="name">') +
      field('Baş yönetici e-posta adresi','<input name="username" type="email" required autocomplete="email">', 'Firebase\'de bu e-postayla kayıtlı olur. Girişte ve şifre sıfırlamada kullanılır.') +
      field('Şifre', '<input name="password" type="password" required minlength="6" autocomplete="new-password">') +
      field('Şifre (tekrar)', '<input name="password2" type="password" required minlength="6" autocomplete="new-password">') +
      '<label class="check"><input type="checkbox" name="seed" checked> <span>Mevcut 6 personeli ve Kasım 2026 çizelgesini (PDF\'teki) başlangıç verisi olarak yükle</span></label>' +
      '<button class="btn primary block">Yönetici hesabını oluştur</button></form>'
      :
      '<h1>Giriş</h1>' +
      '<form id="login-form" class="form">' +
      field('Kullanıcı adı', '<input name="username" required autocomplete="username" autocapitalize="none">', 'Yönetici e-posta adresiyle giriş yapar.') +
      field('Şifre', '<input name="password" type="password" required autocomplete="current-password">') +
      '<button class="btn primary block">Giriş yap</button></form>' +
      '<p class="muted small">Hesabınız yoksa veya şifrenizi unuttuysanız yöneticinize başvurun. <button class="link" id="forgot">Yönetici şifremi unuttum</button></p>') +
    '<p class="err-msg" ' + (errMsg ? '' : 'hidden') + '>' + esc(errMsg || '') + '</p>' +
    (demo ? '<p class="demo-note">' + demoText() + '</p>' +
      '<div class="demo-accounts"><b>Tıklayarak giriş yapın</b>' +
      [['Yönetici', store.demoAccounts().filter(a => a.role !== 'user')], ['Personel', store.demoAccounts().filter(a => a.role === 'user')]].map(([t, list]) =>
        '<div class="demo-group"><span>' + t + '</span><div>' + list.map(a => '<button type="button" class="btn sm" data-demo-user="' + esc(a.username) + '" title="' + esc(a.username) + ' · şifre: ' + esc(a.password) + '">' + esc(a.displayName) + '</button>').join('') + '</div></div>').join('') +
      '<small>Tüm hesapların şifresi <code>deneme</code>.' + (setupNeeded || store.demo.live ? '' : ' <button class="link" id="demo-reset">Deneme verisini sıfırla</button>') + '</small></div>' : '') +
    '</div>';
  $('#app').appendChild(box);
  if (installTools) $('.auth-card', box).appendChild(installTools);
  const showErr = m => { const p = $('.err-msg', box); p.textContent = m; p.hidden = !m; if (m) p.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  const f = $('#login-form', box) || $('#setup-form', box);
  f.addEventListener('submit', async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    showErr('');
    const btn = $('button.primary', f); btn.disabled = true;
    busy(true, setupNeeded ? 'Yönetici hesabı oluşturuluyor…' : 'Giriş yapılıyor…');
    try {
      if (setupNeeded) {
        if (v.password !== v.password2) throw new Error('Şifreler aynı değil.');
        await store.setup({ username: v.username, password: v.password, displayName: v.displayName.trim(), seed: !!v.seed });
      } else await store.login(v.username, v.password);
    } catch (err) { showErr(err.message); btn.disabled = false; }
    finally { busy(false); }
  });
  const fg = $('#forgot', box);
  if (fg) fg.onclick = async () => {
    const email = $('[name=username]', box).value.trim();
    if (!email.includes('@')) { showErr('Önce kullanıcı adı alanına yönetici e-posta adresini yazın.'); return; }
    try { await store.resetPassword(email); showErr(''); toast('Şifre sıfırlama bağlantısı ' + email + ' adresine gönderildi'); } catch (e) { showErr(e.message); }
  };
  const r = $('#demo-reset', box);
  if (r) r.onclick = () => { store.resetDemo(); toast('Deneme verisi sıfırlandı'); };
  box.querySelectorAll('[data-demo-user]').forEach(b => b.onclick = () => {
    const a = store.demoAccounts().find(x => x.username === b.dataset.demoUser), lf = $('#login-form', box);
    if (!a || !lf) return;
    $('[name=username]', lf).value = a.username; $('[name=password]', lf).value = a.password; lf.requestSubmit();
  });
}
function field(label, input, hint) {
  return '<label class="field"><span>' + label + '</span>' + input + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
}

/* ================= İskelet ================= */
const TABS = [
  { id: 'cizelge', label: 'Çizelge', icon: 'cal' },
  { id: 'izinler', label: 'İzinler', icon: 'leave' },
  { id: 'denge', label: 'Fazla mesai', icon: 'scale', self: true },
  { id: 'personel', label: 'Personel', icon: 'users', admin: true },
  { id: 'ayarlar', label: 'Ayarlar', icon: 'gear', admin: true }
];
function shell() {
  const installTools = $('.pwa-tools');
  if (installTools) document.body.appendChild(installTools);
  $('#app').innerHTML =
    '<header class="top"><div class="top-in">' +
    '<a class="brand" href="#/cizelge"><span class="logo">' + ic('cal') + '</span><span><b>Nöbet</b><i>Hukuk Birimi</i></span></a>' +
    '<nav class="tabs" id="tabs"></nav>' +
    '<button class="icon-btn bell-btn" data-act="inbox" aria-label="Bildirimler" title="Bildirimler">' + ic('bell') + '<b class="badge" id="bell-n" hidden></b></button>' +
    '<button class="me-btn" data-act="account">' + ic('user') + '<span>' + esc(me.displayName || me.username) + '</span>' + (isAdmin() ? '<em>' + ROLE_LABEL[me.role] + '</em>' : '') + '</button>' +
    '</div></header>' +
    (store.mode === 'demo' ? '<div class="demo-bar">' + demoText() + '</div>' : '') +
    '<main id="view"></main>';
  if (installTools) $('.top-in').insertBefore(installTools, $('.bell-btn'));
}
/* Personel Denge sayfasında yalnızca kendi bakiyesini görür (hesabı bir personele bağlıysa). */
const tabAllowed = t => isAdmin() || (!t.admin && (!t.self || !!me.personId));
function renderTabs() {
  const pendAll = isAdmin() ? (data.requests || []).filter(r => r.status === 'pending') : [];
  const leavesPending = pendAll.filter(r => !isAvail(r)).length, pendAvail = pendAll.length - leavesPending;
  const pending = leavesPending + swapsWaiting().length;
  $('#tabs').innerHTML = TABS.filter(tabAllowed).map(t =>
    '<a href="#/' + t.id + '" class="tab' + (ui.route === t.id ? ' on' : '') + '">' + ic(t.icon) + '<span>' + (t.id === 'denge' && !isAdmin() ? 'Bakiyem' : t.label) + '</span>' +
    (t.id === 'izinler' && pending ? '<b class="badge" title="Bekleyen talep veya takas">' + pending + '</b>' : '') +
    (t.id === 'cizelge' && pendAvail ? '<b class="badge" title="Bekleyen müsaitlik isteği">' + pendAvail + '</b>' : '') + '</a>').join('');
}
function parseRoute() {
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const r = parts[0] || 'cizelge';
  ui.route = TABS.some(t => t.id === r && tabAllowed(t)) ? r : 'cizelge';
  if (ui.route === 'cizelge' && /^\d{4}-\d{2}$/.test(parts[1] || '')) ui.ym = parts[1];
}
function fitCalendar() {
  const cal = document.querySelector('.cal');
  if (!cal) return;
  const top = cal.getBoundingClientRect().top + window.scrollY;
  cal.style.setProperty('--calendar-height', Math.max(520, window.innerHeight - top - 12) + 'px');
}
window.addEventListener('resize', fitCalendar);
document.fonts.ready.then(fitCalendar);
/* Yönetici bildirimi: bekleyen izin talepleri her sayfada sağ altta; oradan onay / ret. */
function renderNotices() {
  let box = $('#notice');
  const pendAll = isAdmin() ? (data.requests || []).filter(r => r.status === 'pending').sort((a, b) => a.createdAt - b.createdAt) : [];
  const pend = pendAll.filter(r => !isAvail(r));
  document.title = (pendAll.length ? '(' + pendAll.length + ') ' : '') + 'Nöbet Çizelgesi';
  /* Oturum açıkken yeni talep gelirse kısa bildirim. */
  if (ui.knownReq) pend.filter(r => !ui.knownReq.has(r.id)).forEach(r => toast('Yeni izin talebi: ' + E.fullName(E.person(cfg(), r.personId)) + ', ' + E.fmtDate(r.from) + (r.to !== r.from ? ' – ' + E.fmtDate(r.to) : ''), 'warn'));
  ui.knownReq = new Set(pend.map(r => r.id));
  const hidden = ui.noticeHidden = ui.noticeHidden || new Set(), show = pend.filter(r => !hidden.has(r.id));
  const avShow = pendAll.filter(r => isAvail(r) && !hidden.has(r.id));
  const swShow = isAdmin() ? swapsWaiting().filter(w => !hidden.has(w.id)) : [];
  if (!show.length && !avShow.length && !swShow.length) { if (box) box.remove(); return; }
  if (!box) { box = document.createElement('aside'); box.id = 'notice'; box.className = 'notice'; box.setAttribute('aria-live', 'polite'); document.body.appendChild(box); }
  const c = cfg();
  const avMonths = [...new Set(avShow.map(r => r.from.slice(0, 7)))].sort();
  const avItem = avShow.length ? avMonths.map(m => { const rs = avShow.filter(r => r.from.slice(0, 7) === m), ppl = new Set(rs.map(r => r.personId)).size;
    return '<div class="nt-item"><div class="nt-main"><b>' + E.monthLabel(m) + ' · müsaitlik istekleri</b><small>' + ppl + ' kişiden ' + rs.length + ' gün “müsait değilim”</small></div><div class="nt-act"><button class="btn sm primary" data-act="avail-review" data-ym="' + m + '">İncele</button></div></div>'; }).join('') : '';
  box.innerHTML = '<header><b>' + ic('leave') + (!show.length ? (avShow.length ? 'Müsaitlik istekleri bekliyor' : 'Takas onayı bekliyor') : show.length > 1 ? show.length + ' izin talebi bekliyor' : 'İzin talebi bekliyor') + '</b><button class="icon-btn" data-act="notice-hide" aria-label="Bildirimi gizle">' + ic('x') + '</button></header>' +
    show.slice(0, 3).map(r => {
      const p = E.person(c, r.personId), x = { from: r.from, to: r.to }, hits = shiftsBetween(r.personId, r.from, r.to);
      return '<div class="nt-item"><div class="nt-main">' + pname(p) + '<small>' + esc(E.leaveType(c, r.type).name) + ' · ' + E.fmtDate(r.from) + (r.to !== r.from ? ' – ' + E.fmtDate(r.to) : '') + ' · ' + spanTxt(r) +
        (hits.length ? ' · <b>' + hits.length + ' nöbeti var</b>' : '') + '</small>' + (r.note ? '<small class="nt-note">“' + esc(r.note) + '”</small>' : '') + '</div>' +
        '<div class="nt-act"><button class="btn sm primary" data-act="req-approve" data-id="' + r.id + '">' + ic('check') + 'Onayla</button><button class="btn sm" data-act="req-reject" data-id="' + r.id + '">Reddet</button></div></div>';
    }).join('') + (show.length > 3 ? '<a class="nt-more" href="#/izinler">Tüm talepler (' + show.length + ')</a>' : '') + avItem +
    swShow.slice(0, 3).map(w => '<div class="nt-item"><div class="nt-main"><b>' + ic('swap', 'inline') + ' Takas onayı bekliyor</b><small>' + esc(swapWho(w)) + ' · ' + esc(swapWhat(w)) + '</small></div><div class="nt-act"><button class="btn sm primary" data-act="swap-open" data-id="' + w.id + '">İncele</button></div></div>').join('');
}
function render() {
  if (!data || !me) return;
  renderTabs();
  renderNotices();
  renderBell();
  const v = $('#view');
  const y = window.scrollY;
  requestAnimationFrame(fitCalendar);
  v.innerHTML = ({ cizelge: viewSchedule, izinler: viewLeaves, denge: viewBalance, personel: viewPeople, ayarlar: viewSettings })[ui.route]();
  if (ui.route === 'ayarlar') loadUsers();
  if (ui.liveModal) ui.liveModal();
  window.scrollTo(0, y);
  settingsSpy();
}
window.addEventListener('hashchange', () => { const before = ui.route; parseRoute(); render(); if (before !== ui.route) window.scrollTo(0, 0); });

/* ================= Çizelge ================= */
function viewSchedule() {
  const c = cfg(), ym = ui.ym, sched = data.schedules[ym], D = E.daysIn(ym);
  const issues = sched ? E.validate(c, data.schedules, ym) : [];
  const errDays = {}; issues.forEach(i => { if (i.day != null && i.level === 'error') errDays[i.day] = (errDays[i.day] || 0) + 1; });
  const posts = E.monthPosts(c, sched);
  const status = !sched ? '<span class="chip">Oluşturulmadı</span>' : sched.status === 'final' ? '<span class="chip ok">' + ic('check') + 'Kesinleşti</span>' : '<span class="chip draft' + (isAdmin() ? '' : ' loud') + '">' + (isAdmin() ? 'Taslak' : ic('alert') + 'Taslak · kesinleşmedi') + '</span>';
  const errCount = issues.filter(i => i.level === 'error').length;
  const wd = E.monthWorkdays(c, ym);
  const wdChip = '<span class="wd-chip" title="Yasal çalışma süresi: hafta sonu ve resmi tatiller hariç iş günü × 8 saat. Çizelge ' + E.monthlyHoursOf(c) + ' saat üzerinden hazırlanır; fark fazla mesai bakiyesine yansır."><b>' + num(wd.days) + '</b> iş günü<i></i><b>' + num(wd.hours) + '</b> saat</span>';

  const thisYm = today.slice(0, 7);
  let h = '<section class="page-head sched-head">' +
    '<div class="month-nav"><button class="icon-btn" data-act="month" data-n="-1" aria-label="Önceki ay">' + ic('left') + '</button>' +
    '<h1>' + E.MONTHS[E.ymParts(ym).m - 1] + ' <span>' + E.ymParts(ym).y + '</span></h1>' +
    '<button class="icon-btn" data-act="month" data-n="1" aria-label="Sonraki ay">' + ic('right') + '</button>' + status + wdChip +
    (ym !== thisYm ? '<button class="link back" data-act="this-month">Bu aya dön</button>' : '') + '</div>' +
    '<div class="actions">';
  h += '<button class="btn" data-act="documents">' + ic('rule') + 'Belgeler</button>';
  if (isAdmin()) {
    h += '<button class="btn primary" data-act="generate">' + ic('spark') + (sched ? 'Yeniden oluştur' : 'Çizelge oluştur') + '</button>';
    h += '<button class="btn' + (ui.rangePick ? ' primary' : '') + '" data-act="range-start" title="Takvimden tarih aralığı seçip vekil atayın">' + ic('shield') + 'Vekalet</button>';
    if (sched) h += '<button class="btn" data-act="finalize">' + ic(sched.status === 'final' ? 'undo' : 'check') + (sched.status === 'final' ? 'Taslağa al' : 'Kesinleştir') + '</button>';
  }
  if (sched && (isAdmin() || sched.status === 'final')) h += '<div class="btn-group export-group" role="group" aria-label="Çıktı"><button class="btn" data-act="pdf" title="PDF olarak indir">' + ic('pdf') + '<span>PDF</span></button><button class="btn" data-act="png" title="Resim (PNG) olarak indir">' + ic('image') + '<span>PNG</span></button><button class="btn" data-act="xlsx" title="Excel olarak indir">' + ic('table') + '<span>Excel</span></button><button class="btn" data-act="print" title="Yazdır">' + ic('print') + '<span>Yazdır</span></button></div>';
  if (isAdmin()) { const n = availReqs(ym).filter(r => r.status === 'pending').length; h += '<button class="btn" data-act="month-requests">' + ic('users') + 'Müsaitlik istekleri' + (n ? ' <b class="badge">' + n + '</b>' : '') + '</button>'; }
  else if (me.personId && openForAvail(ym)) h += '<button class="btn" data-act="avail-open" data-ym="' + ym + '">' + ic('edit') + 'Müsait olmadığım günler</button>';
  h += '<button class="icon-btn" data-act="more" title="Diğer işlemler" aria-label="Diğer işlemler">' + ic('more') + '</button>' +
    '<button class="icon-btn" data-act="help" title="Nasıl kullanılır?" aria-label="Nasıl kullanılır?">' + ic('help') + '</button>';
  h += '</div></section>';

  /* Bugün kimde? */
  const scheduleHeader = h; h = '';
  if (ym === thisYm && sched) {
    const td = +today.slice(8) - 1, tomorrow = E.addDays(today, 1);
    h += '<button class="todaycard" data-act="cell" data-d="' + td + '"><span class="tc-date"><small>Bugün</small><b>' + (td + 1) + ' ' + E.MONTHS[E.ymParts(ym).m - 1] + '</b><small>' + E.WEEKDAYS[E.weekdayOf(today)] + '</small></span>' +
      posts.map(pst => { const ids = E.dayList(sched, pst.id, td); return '<span class="tc-post"><small>' + (E.postLabel(pst) ? esc(pst.name) + ' · ' : '') + '08:00 → ' + E.fmtDate(tomorrow) + ' 08:00</small><b>' + (ids.length ? ids.map(id => esc(E.listName(E.person(c, id)))).join(', ') : '<em>—</em>') + '</b></span>'; }).join('') + '</button>';
  }

  /* Kullanıcıya kendi ayının özeti ve yaklaşan nöbetleri */
  if (me.personId && E.person(c, me.personId)) {
    if (!isAdmin() && openForAvail(ym)) h += availCard(ym);
    h += myMonthCard(ym);
  }

  /* Görünüm seçimi ve kişi lejantı */
  const scheduleToday = h; h = '';
  h += '<div class="view-bar"><div class="seg-tabs" role="tablist">' + [['cal', 'Takvim'], ['list', 'Liste'], ['table', 'Tablo']].map(v =>
    '<button role="tab" aria-selected="' + (ui.view === v[0]) + '" class="' + (ui.view === v[0] ? 'on' : '') + '" data-act="view" data-view="' + v[0] + '">' + v[1] + '</button>').join('') + '</div></div>';
  const scheduleViews = h; h = '';
  const shown = (c.people || []).filter(p => p.active !== false || (sched && posts.some(pst => { for (let d = 0; d < D; d++) if (E.dayList(sched, pst.id, d).includes(p.id)) return true; return false; })));
  h += '<div class="legend">' + shown.map(p => {
    let n = 0; if (sched) for (let d = 0; d < D; d++) posts.forEach(pst => { if (E.dayList(sched, pst.id, d).includes(p.id)) n++; });
    return '<button class="person-chip' + (ui.focus === p.id ? ' on' : '') + '" data-act="focus" data-pid="' + p.id + '" style="--c:' + colorOf(p.id) + '"><i></i>' + esc(E.fullName(p)) + (sched ? '<b>' + n + '</b>' : '') + '</button>';
  }).join('') + (ui.focus ? '<button class="link" data-act="focus" data-pid="">Vurguyu kaldır</button>' : '') + '</div>';

  const schedulePeople = h;
  h = '<section class="schedule-studio">' + scheduleHeader + '<div class="studio-body"><aside class="studio-aside"><div class="studio-label">GÜNLÜK OPERASYON</div>' + (scheduleToday || '<p class="muted">Seçili ayın görev planı</p>') + '<div class="studio-label roster-label">PERSONEL / NÖBET SAYISI</div>' + schedulePeople + '<div class="studio-foot">24 / 72<span>Nöbet planlama merkezi</span></div></aside><div class="studio-main"><div class="studio-toolbar"><span class="studio-label">AYLIK GÖREV PLANI</span>' + (ui.view === 'cal' && posts.length ? '<span class="cal-legend">' + posts.map((pst, i) => i && !E.postLabel(pst) ? '' : '<span><i class="' + (i ? 'n' : 'd') + '"></i>' + esc(i ? E.postLabel(pst) : pst.name) + '</span>').join('') + ((c.oncalls || []).some(o => E.ymOf(o.date) === ym) ? '<span><i class="ic-d"></i>İcapçı</span>' : '') + '</span>' : '') + scheduleViews + '</div>';
  h += restBox();
  h += rangePickBar();
  h += draftBanner(ym);
  h += ui.view === 'list' ? renderList(ym, sched, errDays) : ui.view === 'table' ? renderTable(ym, sched, errDays) : renderCal(ym, sched, errDays);

  h += '</div></div></section>';
  if (!sched) h += '<p class="empty-note">' + (isAdmin() ? 'Günlere tıklayarak atamaları ve gün kısıtlarını seçin. Tüm talepleri yanıtladıktan sonra <b>Çizelge oluştur</b> düğmesine basın. Herkesin aylık hedefi ' + E.monthlyHoursOf(cfg()) + ' saattir; fazla mesai bakiyesi hedefi değiştirmez. İsterseniz <button class="link" data-act="manual">boş çizelge açın</button>.' : 'Gelecek günlere tıklayarak çalışamayacağınız günleri talep edebilirsiniz. Soluk renk bekleyen talebi, belirgin renk onaylanan günü gösterir.') + '</p>';
  else if (isAdmin() && sched.status !== 'final') h += '<p class="hint">Personel bu taslağı <b>“Taslak · kesinleşmedi”</b> uyarısıyla görür ve taslağa göre müsaitlik, izin ve takas talebinde bulunabilir. <b>Kesinleştir</b>\'e bastığınızda kesin çizelge olarak yayınlanır. Bir güne tıklayarak nöbetçiyi elle değiştirebilirsiniz; elle değiştirilen günler sabitlenir (' + ic('pin', 'pin inline') + ').</p>';
  else if (isAdmin()) h += '<p class="hint">Bir güne tıklayarak nöbetçiyi elle değiştirebilirsiniz. Elle değiştirilen günler sabitlenir (' + ic('pin', 'pin inline') + ') ve yeniden oluşturmada korunur.</p>';

  /* Denetim ve özet */
  if (sched) {
    const tot = posts.reduce((a, pst) => { for (let d = 0; d < D; d++) a += E.dayList(sched, pst.id, d).length; return a; }, 0);
    const hrs = +(c.settings.shiftHours || 24), icapH = (c.people || []).reduce((a, p) => a + E.onCallHours(c, p.id, ym), 0);
    const wk = posts.reduce((a, pst) => { for (let d = 0; d < D; d++) { const k = E.dayCat(c, E.dateOf(ym, d)); if (k === 'sat' || k === 'sun' || k === 'hol') a += E.dayList(sched, pst.id, d).length; } return a; }, 0);
    h += '<div class="kpis"><div class="kpi"><b>' + tot + '</b><span>Toplam nöbet</span></div><div class="kpi"><b>' + (tot * hrs + icapH).toLocaleString('tr-TR') + '</b><span>Toplam saat' + (icapH ? ' (' + num(icapH) + ' icap)' : '') + '</span></div>' +
      '<div class="kpi"><b>' + wk + '</b><span>Hafta sonu / tatil nöbeti</span></div><div class="kpi' + (errCount ? ' bad' : ' good') + '"><b>' + errCount + '</b><span>Kural ihlali</span></div></div>';
    h += '<div class="two-col">';
    h += '<section class="panel"><h2>Ay özeti</h2>' + summaryTables(ym) + '</section>';
    h += '<section class="panel issues"><h2>Denetim ' + (errCount ? '<span class="count err">' + errCount + '</span>' : '<span class="count ok">' + ic('check') + '</span>') + '</h2>' +
      (issues.length ? '<ul>' + issues.map(i => '<li class="' + i.level + '">' + (i.day != null ? '<button class="link" data-act="cell" data-d="' + i.day + '">' + (i.day + 1) + ' ' + E.MONTHS[E.ymParts(ym).m - 1] + '</button> ' : '') + esc(i.msg) + '</li>').join('') + '</ul>' : '<p class="muted">Kural ihlali yok. Herkes 24 saat nöbet + ' + (c.settings.restHours || 72) + ' saat dinlenme düzenine uyuyor, izinli günlere nöbet yazılmamış.</p>') +
      (isAdmin() ? '<button class="btn sm explain-btn" data-act="explain">' + ic('help') + 'Hedefler neden tam tutmuyor?</button>' : '') +
      '</section></div>';
  }
  return h;
}

/* Çizelgenin üstündeki küçük kutu: yöneticinin ayarladığı en az / en fazla dinlenme süresi (24'er saat). */
function restBox() {
  if (!isAdmin()) return '';
  const c = cfg(), mn = E.minRestHours(c), mx = E.maxRestHours(c);
  const row = (key, label, v, canDown, canUp) => '<div class="rb-row"><span>' + label + '</span>' +
    '<button class="mini" data-act="rest-step" data-key="' + key + '" data-n="-24" aria-label="' + label + ' 24 saat azalt"' + (canDown ? '' : ' disabled') + '>−</button>' +
    '<b>' + v + ' sa</b>' +
    '<button class="mini" data-act="rest-step" data-key="' + key + '" data-n="24" aria-label="' + label + ' 24 saat artır"' + (canUp ? '' : ' disabled') + '>+</button></div>';
  return '<div class="rest-box" title="Çizelge oluşturulurken iki nöbet arasındaki dinlenme bu aralıkta tutulur. Aşımlar denetimde uyarı olarak görünür; izinli günler en fazla süreye sayılmaz.">' +
    '<span class="studio-label">DİNLENME SÜRESİ</span>' +
    row('minRestHours', 'Min', mn, mn >= 24, mn + 24 <= mx) +
    row('maxRestHours', 'Max', mx, mx - 24 >= mn, mx + 24 <= 720) + '</div>';
}

/* ---- Görünümler ---- */
function dayInfo(ym, sched, d) {
  const c = cfg(), date = E.dateOf(ym, d), wd = E.weekdayOf(date), hol = E.holidayOn(c, date);
  const away = (c.people || []).filter(p => p.active !== false && (p.posts || []).length && E.leaveOn(c, p.id, date));
  const hit = !!ui.focus && ((c.posts || []).some(pst => sched && E.dayList(sched, pst.id, d).includes(ui.focus)) || !!E.onCallOn(c, ui.focus, date));
  return { date, wd, hol, away, hit };
}
function slotsHtml(ym, sched, d) {
  const c = cfg(), posts = E.monthPosts(c, sched);
  let s = '';
  posts.forEach(pst => {
    const ids = sched ? E.dayList(sched, pst.id, d) : [];
    const pinned = sched && E.isPinned(sched, pst.id, d);
    if (!ids.length) {
      if (sched && E.isActivePost(pst) && !E.isCyclePost(pst) && E.needOn(pst, E.dateOf(ym, d))) s += '<div class="slot empty">' + (posts.length > 1 ? '<small>' + esc(pst.short || pst.name) + '</small>' : '') + 'Boş</div>';
      return;
    }
    ids.forEach(id => {
      const p = E.person(c, id);
      s += '<div class="slot' + (pst !== posts[0] ? ' second' : '') + (id === ui.focus ? ' hit' : '') + '" style="--c:' + colorOf(id) + '">' +
        '<i></i><span>' + esc(p ? E.fullName(p) : '?') + '</span>' + (pinned ? ic('pin', 'pin') : '') + '</div>';
    });
  });
  return s + requestBadges(E.dateOf(ym, d));
}
function requestBadges(date) {
  const reqs = (data.requests || []).filter(r => r.status === 'pending' && r.from <= date && date <= r.to);
  const approved = (cfg().leaves || []).filter(l => l.from <= date && date <= l.to);
  const label = (r, pending) => {
    const p = E.person(cfg(), r.personId), t = E.leaveType(cfg(), r.type);
    const meta = ' · ' + (t.unavailable ? 'Çalışamaz' : t.name) + (E.isHourly(r) ? ' ' + num(+r.hours) + ' sa' : '') + (pending ? (isAvail(r) ? ' (istek)' : ' (talep)') : '');
    const title = E.fullName(p) + ' · ' + t.name + (pending ? ' · Onay bekliyor' : ' · Yönetici onaylı');
    return '<span class="request-day ' + (pending ? 'pending' : 'approved') + '" title="' + esc(title) + '"><span class="request-label"><span class="req-name">' + esc(p ? p.name : '?') + '</span><span class="req-meta">' + esc(meta) + '</span></span>' + (pending ? '' : '<span class="request-check" role="img" aria-label="Yönetici onaylı">' + ic('check') + '</span>') + '</span>';
  };
  return reqs.map(r => label(r, true)).join('') + approved.map(l => label(l, false)).join('');
}
/* ================= Müsaitlik istekleri =================
   Çizelge yayınlanmadan önce personel müsait olmadığı günleri işaretler. Bu bir izin talebi değildir:
   yönetici isteği kabul ederse o gün "Bu günlerde çalışamam" kaydı olur ve nöbet yazılmaz; reddederse
   istek kayıtta kalır, dağıtım etkilenmez. Her gün ayrı bir istek kaydıdır (requests, kind: 'avail'). */
const isAvail = r => r.kind === 'avail' || !!E.leaveType(cfg(), r.type).unavailable;
const availTypeId = () => ((cfg().leaveTypes || []).find(t => t.unavailable) || {}).id || 'uygun-degil';
const monthRange = ym => [E.dateOf(ym, 0), E.dateOf(ym, E.daysIn(ym) - 1)];
const availReqs = (ym, pid) => { const [a, b] = monthRange(ym); return (data.requests || []).filter(r => isAvail(r) && r.from <= b && r.to >= a && (!pid || r.personId === pid)); };
const availLeaveOn = (pid, date) => (cfg().leaves || []).find(l => l.personId === pid && !E.isHourly(l) && E.leaveType(cfg(), l.type).unavailable && l.from <= date && date <= l.to);
/* Personel için ay yayınlandı mı? (Personel taslakları göremez; yönetici için kesinleşmiş olması.) */
const published = ym => !!(data.schedules[ym] && data.schedules[ym].status === 'final');
/* Ayın çizelgesi var mı (taslak ya da kesin)? Personel taslak üzerinden de takas önerebilir. */
const hasSched = ym => !!data.schedules[ym];
const isDraft = ym => !!(data.schedules[ym] && data.schedules[ym].status !== 'final');
const finalScheds = () => Object.fromEntries(Object.entries(data.schedules).filter(([, s]) => s.status === 'final'));
/* Personel için taslak uyarısı: çizelgenin üstünde, gözden kaçmayacak şekilde. */
function draftBanner(ym) {
  if (isAdmin() || !isDraft(ym)) return '';
  const s = data.schedules[ym];
  return '<div class="draft-banner" role="alert"><span class="db-ic">' + ic('alert') + '</span><div><b>TASLAK · Bu çizelge henüz kesinleşmedi</b>' +
    '<p>Nöbetler değişebilir; kesin plan olarak kullanmayın. Kesinleşince bildirim alırsınız.' + (s.updatedAt ? ' Son güncelleme: ' + new Date(s.updatedAt).toLocaleDateString('tr-TR') + '.' : '') + '</p>' +
    '<p class="db-act">Taslağa göre talepte bulunabilirsiniz: bir güne dokunup <b>müsait olmadığınız günleri</b> bildirin, <b>izin talebi</b> ya da kendi nöbetiniz için <b>takas</b> önerin.</p></div></div>';
}
const openForAvail = ym => !published(ym) && monthRange(ym)[1] >= today;
const dayShort = dt => +dt.slice(8) + ' ' + E.MONTHS[+dt.slice(5, 7) - 1].slice(0, 3);

/* Personel: ay için durum kartı (Çizelge sayfasında, yayınlanmamış aylarda). */
function availCard(ym) {
  const mine = availReqs(ym, me.personId);
  const n = k => mine.filter(r => r.status === k).length;
  const stats = [['pending', 'bekliyor'], ['approved', 'kabul edildi'], ['rejected', 'kabul edilmedi']].filter(([k]) => n(k)).map(([k, l]) => '<span class="av-stat ' + k + '"><b>' + n(k) + '</b> ' + l + '</span>').join('');
  return '<section class="avail-card"><div class="avc-head"><span class="avc-ic">' + ic('cal') + '</span><b>' + E.monthLabel(ym) + '<small>' + (isDraft(ym) ? 'taslak · kesinleşmedi' : 'henüz yayınlanmadı') + '</small></b></div>' +
    '<p class="avc-txt">' + (isDraft(ym) ? 'Taslağa bakıp nöbet tutamayacağınız günleri bildirin. Yönetici kesinleştirmeden önce değerlendirir.' : 'Nöbet tutamayacağınız günleri şimdiden bildirin. Yönetici çizelgeyi hazırlarken değerlendirir.') + '</p>' + (stats ? '<div class="av-stats">' + stats + '</div>' : '') +
    '<button class="btn primary" data-act="avail-open" data-ym="' + ym + '">' + ic('edit') + (mine.length ? 'Günlerimi düzenle' : 'Günleri işaretle') + '</button></section>';
}

/* Personel: ay takviminde gün seçerek istek gönderme / bekleyen isteği geri çekme. */
function availModal(ym) {
  if (!me.personId) return;
  const c = cfg(), D = E.daysIn(ym), lead = (E.weekdayOf(E.dateOf(ym, 0)) + 6) % 7;
  const mine = availReqs(ym, me.personId), byDate = {};
  mine.forEach(r => { for (let d = r.from; d <= r.to; d = E.addDays(d, 1)) byDate[d] = r; });
  const add = new Set(), drop = new Set(), locked = !openForAvail(ym);
  const cell = d => {
    const dt = E.dateOf(ym, d), r = byDate[dt], hol = E.holidayOn(c, dt), we = [0, 6].includes(E.weekdayOf(dt));
    let st = r ? r.status : availLeaveOn(me.personId, dt) ? 'approved' : '';
    if (add.has(dt)) st = 'sel'; if (r && drop.has(r.id)) st = 'drop';
    const past = dt < today, dis = locked || past || st === 'approved' || st === 'rejected';
    const tip = { pending: 'İstek gönderildi · yönetici yanıtı bekleniyor', approved: 'Kabul edildi · bu gün nöbet yazılmaz', rejected: 'Kabul edilmedi', sel: 'Gönderilecek', drop: 'Geri çekilecek' }[st] || (past ? 'Geçmiş gün' : 'Müsait değilim olarak işaretle');
    return '<button type="button" class="avd ' + (st || '') + (we || hol ? ' we' : '') + (past ? ' past' : '') + '" data-date="' + dt + '"' + (dis ? ' disabled' : '') + ' title="' + esc(tip) + '" aria-pressed="' + (['sel', 'pending'].includes(st)) + '"><span>' + (d + 1) + '</span>' +
      (st === 'approved' ? ic('check') : st === 'rejected' ? ic('x') : st === 'pending' || st === 'sel' ? '<i></i>' : '') + '</button>';
  };
  const grid = () => '<div class="avg-head">' + ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(w => '<span>' + w + '</span>').join('') + '</div><div class="avg">' +
    '<span></span>'.repeat(lead) + Array.from({ length: D }, (_, d) => cell(d)).join('') + '</div>';
  const legend = '<div class="av-legend"><span><i class="lg sel"></i>Seçili</span><span><i class="lg pending"></i>Bekliyor</span><span><i class="lg approved"></i>Kabul edildi</span><span><i class="lg rejected"></i>Kabul edilmedi</span></div>';
  const sum = () => {
    const parts = [];
    if (add.size) parts.push('<b>' + add.size + ' gün</b> gönderilecek');
    if (drop.size) parts.push('<b>' + drop.size + ' istek</b> geri çekilecek');
    return parts.length ? parts.join(' · ') : '<span class="muted">Günlere dokunarak seçin. Bekleyen bir isteğe dokunursanız geri çekilir.</span>';
  };
  modal({
    title: 'Müsait olmadığım günler', wide: true,
    body: '<div class="avail-modal"><div class="av-top"><div><b class="av-month">' + E.monthLabel(ym) + '</b><p class="muted">' + (locked ? 'Bu ayın çizelgesi yayınlandı; değişiklik için izin talebi oluşturun.' : 'Nöbet tutamayacağınız günleri seçin. Bu bir izin talebi değildir; yönetici çizelgeyi hazırlarken isteğinizi kabul edebilir ya da etmeyebilir.') + '</p></div>' +
      '<div class="seg"><button class="icon-btn" data-m="-1" aria-label="Önceki ay"' + (ym <= today.slice(0, 7) ? ' disabled' : '') + '>' + ic('left') + '</button><button class="icon-btn" data-m="1" aria-label="Sonraki ay">' + ic('right') + '</button></div></div>' +
      '<div id="av-grid">' + grid() + '</div>' + legend +
      (locked ? '' : field('Açıklama (isteğe bağlı)', '<input name="note" id="av-note" maxlength="200" placeholder="Ör. Ailevi nedenlerle şehir dışındayım">')) + '</div>',
    foot: '<span class="av-sum" id="av-sum">' + sum() + '</span><button class="btn ghost" data-close>Kapat</button>' + (locked ? '' : '<button class="btn primary" data-save disabled>Gönder</button>'),
    onMount(el, close) {
      const refresh = () => { $('#av-grid', el).innerHTML = grid(); $('#av-sum', el).innerHTML = sum(); const s = $('[data-save]', el); if (s) s.disabled = !add.size && !drop.size; };
      $('#av-grid', el).addEventListener('click', e => {
        const b = e.target.closest('.avd'); if (!b || b.disabled) return;
        const dt = b.dataset.date, r = byDate[dt];
        if (r && r.status === 'pending') { drop.has(r.id) ? drop.delete(r.id) : drop.add(r.id); }
        else if (!r) { add.has(dt) ? add.delete(dt) : add.add(dt); }
        refresh();
      });
      $$('[data-m]', el).forEach(b => { b.onclick = () => { close(); availModal(E.addMonths(ym, +b.dataset.m)); }; });
      const save = $('[data-save]', el);
      if (save) save.onclick = async () => {
        const note = ($('#av-note', el).value || '').trim(), type = availTypeId();
        const list = [...add].sort().map(dt => ({ personId: me.personId, requester: me.displayName, type, kind: 'avail', from: dt, to: dt, note }));
        try {
          await run(async () => { if (list.length) await store.createRequests(list); if (drop.size) await store.deleteRequests([...drop]); },
            list.length ? 'İsteğiniz yöneticiye iletildi' : 'İstek geri çekildi');
          close();
        } catch (err) { /* bildirildi */ }
      };
    }
  });
}

/* Yönetici: ayın müsaitlik istekleri kişi kişi; gün bazında ya da toplu kabul / ret. */
function monthRequestsModal() {
  const ym = ui.ym;
  const body = () => {
    const c = cfg(), [from, to] = monthRange(ym), sched = data.schedules[ym];
    const av = availReqs(ym).sort((a, b) => a.from.localeCompare(b.from));
    const others = (data.requests || []).filter(r => !isAvail(r) && r.from <= to && r.to >= from);
    const leaves = (c.leaves || []).filter(l => l.from <= to && l.to >= from);
    const pend = av.filter(r => r.status === 'pending');
    const byP = {}; av.forEach(r => (byP[r.personId] = byP[r.personId] || []).push(r));
    const duty = r => sched && (c.posts || []).some(p => E.dayList(sched, p.id, +r.from.slice(8) - 1).includes(r.personId));
    let h = '<p class="muted">Personelin “müsait değilim” istekleri. Kabul edilen günlere nöbet yazılmaz; kabul edilmeyenler dağıtımı etkilemez. Çizelge oluşturmadan önce bekleyen istekleri yanıtlayın.</p>';
    if (isAdmin() && pend.length) h += '<div class="av-bulk"><span><b>' + pend.length + '</b> istek bekliyor</span><button class="btn sm primary" data-act="avail-accept" data-ids="' + pend.map(r => r.id).join(',') + '">' + ic('check') + 'Tümünü kabul et</button></div>';
    h += Object.keys(byP).length ? '<div class="av-people">' + Object.entries(byP).map(([pid, rs]) => {
      const p = E.person(c, pid), pp = rs.filter(r => r.status === 'pending'), done = rs.filter(r => r.status !== 'pending');
      return '<div class="av-person" style="--c:' + colorOf(pid) + '"><div class="avp-head">' + pname(p) + '<span class="muted small">' + rs.length + ' gün</span>' +
        (isAdmin() && (pp.length > 1 || done.length > 1) ? '<span class="avp-act">' +
          (pp.length > 1 ? '<button class="btn sm" data-act="avail-accept" data-ids="' + pp.map(r => r.id).join(',') + '">Hepsini kabul et</button><button class="btn sm ghost" data-act="avail-reject" data-ids="' + pp.map(r => r.id).join(',') + '">Hepsini reddet</button>' : '') +
          (done.length > 1 ? '<button class="btn sm ghost" data-act="avail-revoke" data-ids="' + done.map(r => r.id).join(',') + '">Yanıtlananları iptal et</button>' : '') + '</span>' : '') + '</div>' +
        (rs.some(r => r.note) ? '<p class="avp-note">' + [...new Set(rs.map(r => r.note).filter(Boolean))].map(n => '“' + esc(n) + '”').join(' ') + '</p>' : '') +
        '<div class="avp-days">' + rs.map(r => '<span class="avp-day ' + r.status + '" title="' + esc(E.fmtDateLong(r.from) + (duty(r) ? ' · taslakta bu gün nöbeti var' : '')) + '"><b>' + dayShort(r.from) + '</b><small>' + E.WEEKDAYS[E.weekdayOf(r.from)].slice(0, 3) + (duty(r) ? ' · nöbet' : '') + '</small>' +
          (r.status === 'pending' && isAdmin() ? '<span class="avp-btns"><button class="mini ok" data-act="avail-accept" data-ids="' + r.id + '" aria-label="Kabul et" title="Kabul et">' + ic('check') + '</button><button class="mini no" data-act="avail-reject" data-ids="' + r.id + '" aria-label="Reddet" title="Reddet">' + ic('x') + '</button></span>' :
            '<em>' + (r.status === 'approved' ? 'Kabul' : r.status === 'rejected' ? 'Red' : 'Bekliyor') + '</em>' +
            (r.status !== 'pending' && isAdmin() ? '<button class="mini no" data-act="avail-revoke" data-ids="' + r.id + '" aria-label="İptal et ve sil" title="İptal et ve sil">' + ic('x') + '</button>' : '')) + '</span>').join('') + '</div></div>';
    }).join('') + '</div>' : '<p class="empty-note">Bu ay için müsaitlik isteği yok.</p>';
    if (others.length) h += '<h3>İzin talepleri</h3><div class="leave-list">' + others.map(r => reqRow(r, isAdmin())).join('') + '</div>';
    if (leaves.length) h += '<h3>Onaylı günler / izinler</h3>' + leaves.sort((a, b) => a.from.localeCompare(b.from)).map(l => '<p>' + pname(E.person(c, l.personId)) + ' · ' + (E.leaveType(c, l.type).unavailable ? '<b>' + esc(E.leaveType(c, l.type).name) + '</b> (müsaitlik)' : esc(E.leaveType(c, l.type).name)) + ' · ' + E.fmtDate(l.from) + (E.isHourly(l) ? ' · ' + spanTxt(l) : ' – ' + E.fmtDate(l.to)) + (isAdmin() ? ' <button class="btn sm" data-act="leave-edit" data-id="' + l.id + '">Düzenle</button><button class="btn sm" data-act="leave-del" data-id="' + l.id + '">Sil</button>' : '') + '</p>').join('');
    return h;
  };
  modal({ title: E.monthLabel(ym) + ' · Müsaitlik istekleri', wide: true, body: '<div id="mr-body">' + body() + '</div>', foot: '<button class="btn" data-close>Kapat</button>',
    onMount(el) { ui.liveModal = () => { if (!el.isConnected) { ui.liveModal = null; return; } $('#mr-body', el).innerHTML = body(); }; } });
}
/* Toplu kabul: her gün için "çalışamaz" kaydı. Taslak çizelgede o gün nöbeti olanlar yerine atama
   gerektirdiğinden tek tek onay penceresine yönlendirilir. */
async function acceptAvail(ids) {
  const c = cfg(), rs = ids.map(id => (data.requests || []).find(r => r.id === id)).filter(r => r && r.status === 'pending');
  const onDuty = r => { const s = data.schedules[r.from.slice(0, 7)]; return s && (c.posts || []).some(p => E.dayList(s, p.id, +r.from.slice(8) - 1).includes(r.personId)); };
  const direct = rs.filter(r => !onDuty(r)), withDuty = rs.filter(onDuty);
  if (direct.length) {
    const next = clone(c), type = availTypeId();
    next.leaves = next.leaves || [];
    if (!(next.leaveTypes || []).some(t => t.id === type)) (next.leaveTypes = next.leaveTypes || []).unshift({ id: type, name: 'Bu günlerde çalışamam', unavailable: true, compensate: false, color: '#687ca5' });
    direct.forEach(r => { if (!availLeaveOn(r.personId, r.from)) next.leaves.push({ id: uid(), personId: r.personId, type: E.leaveType(c, r.type).unavailable ? r.type : type, from: r.from, to: r.to, note: r.note || '', requestId: r.id }); });
    try { await run(() => store.resolveRequests(direct.map(r => r.id), next, { status: 'approved', decidedBy: me.displayName, decidedAt: Date.now() }), direct.length + ' istek kabul edildi'); } catch (e) { return; }
  }
  if (withDuty.length) {
    if (withDuty.length > 1 || direct.length) toast(withDuty.length + ' gün için taslak çizelgede nöbet var; bunları yerine kişi seçerek tek tek kabul edin.', 'warn');
    else approveRequest(withDuty[0].id);
  }
}
async function rejectAvail(ids) {
  const rs = ids.map(id => (data.requests || []).find(r => r.id === id)).filter(r => r && r.status === 'pending');
  if (!rs.length) return;
  try { await run(() => store.resolveRequests(rs.map(r => r.id), null, { status: 'rejected', decidedBy: me.displayName, decidedAt: Date.now() }), rs.length > 1 ? rs.length + ' istek reddedildi' : 'İstek reddedildi'); } catch (e) { /* bildirildi */ }
}
/* Yanlışlıkla yanıtlanan müsaitlik isteklerini iptal et: istek kaydı ve kabulde oluşan "çalışamaz" kaydı birlikte silinir.
   Bağlı kayıt requestId ile bulunur; eski kayıtlarda aynı kişi ve aynı güne ait "çalışamaz" kaydı kullanılır. */
const availLinked = (c, rs) => l => !E.isHourly(l) && rs.some(r => l.personId === r.personId &&
  (l.requestId === r.id || (!l.requestId && E.leaveType(c, l.type).unavailable && l.from === r.from && l.to === r.to)));
async function revokeAvail(ids) {
  if (!isAdmin()) return;
  const c = cfg(), rs = ids.map(id => (data.requests || []).find(r => r.id === id)).filter(r => r && r.status !== 'pending');
  if (!rs.length) return;
  const linked = (c.leaves || []).filter(availLinked(c, rs));
  const p = E.person(c, rs[0].personId), days = rs.map(r => dayShort(r.from)).join(', ');
  const duty = linked.some(l => data.schedules[l.from.slice(0, 7)]);
  if (!(await confirmBox(rs.length > 1 ? rs.length + ' istek iptal edilsin mi?' : 'İstek iptal edilsin mi?',
    '<b>' + esc(E.fullName(p)) + '</b> · ' + days +
    '<p>İstek kaydı silinir' + (linked.length ? ' ve kabulde oluşan <b>“çalışamaz”</b> kaydı kaldırılır; bu günlere yeniden nöbet yazılabilir' : '') + '. Personel isterse günü yeniden bildirebilir.</p>' +
    (duty ? '<p class="muted">Kabul sırasında çizelgede yapılan yerine atamalar olduğu gibi kalır; gerekirse çizelgeden düzeltin.</p>' : ''), 'İptal et ve sil', true))) return;
  const next = linked.length ? clone(c) : null;
  if (next) next.leaves = next.leaves.filter(l => !linked.some(x => x.id === l.id));
  try { await run(() => store.revokeRequests(rs.map(r => r.id), next), rs.length > 1 ? rs.length + ' istek iptal edildi' : 'İstek iptal edildi'); } catch (e) { /* bildirildi */ }
}

/* ================= Personel bakiye kartları ================= */
/* Yılın hakkı nereden geliyor: önceki yıldan devreden + yöneticinin yüklediği. */
const annualParts = a => a.grant == null ? ' (' + num(a.carry, 1) + ' devreden, ' + a.year + ' izni yüklenmedi)' : a.right !== a.grant ? ' (' + num(a.carry, 1) + ' devreden + ' + num(a.grant, 1) + ' yeni)' : '';
function myBalanceCards(pid, full) {
  const c = cfg(), p = E.person(c, pid), y = +today.slice(0, 4);
  if (!p) return '';
  const L = E.overtimeLedger(c, data.schedules, pid, callouts());
  const [now, ...later] = E.annualStatus(c, pid, y), { right, used, left } = now;
  const pct = right ? Math.max(0, Math.min(100, used / right * 100)) : 0;
  let h = '<section class="bal-cards">';
  if (L) {
    const neg = L.balance < 0;
    h += '<article class="bal-hero' + (neg ? ' neg' : '') + '"><span class="bh-label">' + ic('scale') + 'Fazla mesai bakiyeniz</span>' +
      '<b class="bh-num">' + num(L.balance, 1) + '<small>saat</small></b>' +
      '<span class="bh-sub">' + (L.balance > 0 ? '24 saat = 1 gün (nöbet) = 3 iş günü' : neg ? 'Bakiye eksiye düşmüş' : 'Henüz birikmiş bakiye yok') + '</span>' +
      '<div class="bh-split"><span><small>Hakedilen Fazla Çalışma Gün Sayısı</small><b>' + (neg ? '−' : '') + wdEq(L.balance) + '</b></span></div>' +
      '<div class="bh-split"><span><small>Biriken Saat</small><b>' + num(L.earned, 1) + ' sa</b></span><span><small>Kullanılan Saat</small><b>' + num(L.used, 1) + ' sa</b></span></div>' +
      (full ? '' : '<a class="bh-link" href="#/denge">Neden arttı, neden azaldı? Hareketleri gör ' + ic('right') + '</a>') + '</article>';
  }
  h += '<article class="bal-card"><span class="bc-label">' + ic('leave') + 'Yıllık izin · ' + y + '</span>' +
    (right ? '<b class="bc-num">' + num(left, 1) + '<small> / ' + num(right, 1) + ' gün kaldı</small></b><div class="bc-bar" role="img" aria-label="' + num(used, 1) + ' gün kullanıldı"><i style="width:' + pct + '%"></i></div><span class="bc-sub">' + num(used, 1) + ' gün kullanıldı' + annualParts(now) + '</span>'
      : '<b class="bc-num">' + num(used, 1) + '<small> gün kullanıldı</small></b><span class="bc-sub">Yıllık izin hakkınız henüz girilmemiş.</span>') +
    later.map(a => '<span class="bc-sub">' + a.year + ': ' + num(a.used, 1) + ' gün izin girildi' + (a.right ? ', <b>' + num(a.left, 1) + '</b> / ' + num(a.right, 1) + ' gün kaldı' + annualParts(a) : '') + '</span>').join('') + '</article>';
  h += '</section>';
  if (!full || !L) return h;
  /* Ay ay döküm ve hareketler */
  const months = L.months.slice().reverse();
  const maxH = Math.max(1, ...months.map(m => Math.max(m.hours + dutyH(m), m.target)));
  h += '<section class="panel"><h2>Aylık mesai</h2>' + (months.length ? '<div class="bal-months">' + months.map(m =>
    '<div class="bm-row"><span class="bm-m">' + E.monthLabel(m.ym) + '</span><span class="bm-bar"><i style="width:' + ((m.hours + dutyH(m)) / maxH * 100) + '%"></i><em style="left:' + (m.target / maxH * 100) + '%" title="Hedef ' + Math.round(m.target) + ' sa"></em></span>' +
    '<span class="bm-val" title="Yasal çalışma süresi: iş günü × 8 saat">' + m.shifts + ' nöbet' + (dutyH(m) ? ' + ' + dutyTxt(m, ' sa') : '') + ' · ' + (m.hours + dutyH(m)) + ' / ' + num(m.target, 1) + ' sa</span><span class="bm-diff ' + (m.diff >= 0 ? 'pos' : 'neg') + '">' + (m.diff >= 0 ? '+' : '') + num(m.diff, 1) + '</span></div>').join('') + '</div>' +
    '<p class="note">Çubuk tutulan nöbet saatini, ince çizgi o ayın yasal çalışma süresini (iş günü × 8 saat) gösterir. Çizelge ' + E.monthlyHoursOf(c) + ' saat üzerinden hazırlanır; ay kesinleşip yönetici bakiyeye aktardığında yasal sürenin üstü bakiyenize eklenir, altı bakiyenizden düşer. Acil çağrı saatleri ayrıca eklenir.</p>' : '<p class="muted">Henüz bakiyeye aktarılmış ay yok.</p>') + '</section>';
  const moves = L.manual.map(a => ({ at: a.at || 0, label: adjNote(a), tag: 'Yönetici açıklaması', when: adjWhen(a), h: +a.hours || 0 }))
    .concat(L.months.flatMap(m => {
      // Ayın çalışma farkı ile o ay kullanılan fazla mesai izni ayrı satırlarda gösterilir.
      const at = Date.parse(E.addMonths(m.ym, 1) + '-01') - 1, work = m.diff + (m.otHours || 0), out = [];
      if (Math.abs(work) > 1e-9) out.push({ at, label: E.monthLabel(m.ym) + ' mesaisi', tag: 'Aylık mesai', when: m.shifts + ' nöbet' + (dutyH(m) ? ' + ' + dutyTxt(m, ' sa') : '') + ' = ' + num(m.hours + dutyH(m)) + ' sa; yasal süre ' + num(m.target, 1) + ' sa', h: work });
      if (m.otHours) out.push({ at: at - 1, label: E.monthLabel(m.ym) + ' fazla mesai izni', tag: 'İzin', when: (m.otText || '') + ' · ' + num(m.otHours, 1) + ' saat bakiyeden düştü', h: -m.otHours });
      return out;
    }))
    .concat(L.calls.map(x => ({ at: Date.parse(x.start.slice(0, 10)) || 0, label: 'Acil çağrı' + (x.note ? ' · ' + x.note : ''), tag: 'Acil çağrı', when: calloutSpan(x), h: x.hours })))
    .concat(L.uses.map(u => ({ at: Date.parse(u.leave.from) || 0, label: E.leaveType(c, u.leave.type).name + (E.isHourly(u.leave) ? ' · nöbet içinde saatlik' : u.days ? ' · ' + u.days + ' nöbet' : E.isOvertimeRange(u.leave) ? ' · ' + E.leaveCalendarDays(u.leave) + ' gün × 8' : ''), tag: 'İzin', when: E.fmtDate(u.leave.from), h: -u.hours })))
    .sort((a, b) => b.at - a.at);
  h += '<section class="panel"><h2>Hareketler</h2>' + (moves.length ? pagedList('bal-moves', 8, moves.map(m => '<div class="mv' + (m.tag === 'Yönetici açıklaması' ? ' mv-adj' : '') + '"><span class="mv-dot ' + (m.h >= 0 ? 'pos' : 'neg') + '">' + ic(m.tag === 'İzin' ? 'leave' : m.h >= 0 ? 'tup' : 'tdn') + '</span><span class="mv-t"><b>' + esc(m.label) + '</b><small>' + (m.tag ? '<em class="mv-tag">' + esc(m.tag) + '</em>' : '') + esc(m.when) + '</small></span><span class="mv-h ' + (m.h >= 0 ? 'pos' : 'neg') + '"><b>' + (m.h >= 0 ? '+' : '−') + num(Math.abs(m.h), 1) + ' sa</b><small>' + wdEq(m.h) + '</small></span></div>')) + '<p class="note">Bakiyenizin neden arttığını ya da azaldığını burada görürsünüz: aylık mesai farkı, acil çağrılar, kullanılan izinler ve yöneticinin açıklamalı düzeltmeleri.</p>' : '<p class="muted">Henüz hareket yok.</p>') + '</section>';
  h += calloutsPanel(E.personCallouts(callouts(), pid), false);
  return h;
}
const WD3 = ['PAZ', 'PZT', 'SAL', 'ÇAR', 'PER', 'CUM', 'CMT'];
function avatarHtml(p, cls = '') {
  return '<span class="av ' + cls + '" style="--c:' + (p ? colorOf(p.id) : '#888') + '">' + esc(E.initials(p)) + '</span>';
}
/* Takvim hücresinde ad: geniş ekranda tam ad, dar ekranda yalnız ad. */
const nameSpans = p => '<span class="nm-l">' + esc(E.fullName(p)) + '</span><span class="nm-s">' + esc(p ? p.name : '?') + '</span>';
/* Takvim: sade ay ızgarası, renkli görev kartları ve güçlü bugün vurgusu. */
function renderCal(ym, sched, errDays) {
  const c = cfg(), D = E.daysIn(ym), lead = (E.weekdayOf(E.dateOf(ym, 0)) + 6) % 7, weeks = Math.ceil((lead + D) / 7);
  const posts = E.monthPosts(c, sched);
  const weekdays = [['Pazartesi', 'Pzt'], ['Salı', 'Sal'], ['Çarşamba', 'Çar'], ['Perşembe', 'Per'], ['Cuma', 'Cum'], ['Cumartesi', 'Cmt'], ['Pazar', 'Paz']];
  let h = '<div style="--weeks:' + weeks + '" class="cal' + (ui.focus ? ' focusing' : '') + '"><div class="cal-head">' + weekdays.map((w, i) => '<div class="cal-wd' + (i > 4 ? ' we' : '') + '"><span>' + w[0] + '</span><small>' + w[1] + '</small></div>').join('') + '</div><div class="cal-grid">';
  for (let pos = 0; pos < weeks * 7; pos++) {
    const d = pos - lead;
    if (d < 0 || d >= D) {
      h += '<div class="cal-day out" aria-hidden="true"><span class="cal-top"><span class="cal-num">' + +E.addDays(E.dateOf(ym, 0), d).slice(8) + '</span></span></div>';
      continue;
    }
    const x = dayInfo(ym, sched, d);
    const assign = sched ? posts.flatMap((pst, postIndex) => E.dayList(sched, pst.id, d).map(id => ({ id, pst, postIndex }))) : [];
    const lead1 = assign.filter(a => !a.postIndex), rest = assign.filter(a => a.postIndex);
    const pinned = sched && posts.some(pst => E.isPinned(sched, pst.id, d));
    const excludedNames = isAdmin() ? (c.people || []).filter(p => E.dateRuleOn(c, p.id, x.date, 'cannot')).map(p => E.fullName(p)) : [];
    const cls = ['cal-day', ui.rangePick ? 'picking' : '', ui.rangePick && ui.rangePick.from === x.date ? 'range-from' : '', E.deputyAt(c, x.date) ? 'dep' : '', x.wd === 0 || x.wd === 6 ? 'we' : '', x.hol ? 'hol' : '', x.date === today ? 'today' : '', x.date < today ? 'past' : '', errDays[d] ? 'err' : '', x.hit ? 'hit' : '', sched && !lead1.length ? 'empty' : '', !sched ? 'none' : ''].join(' ').replace(/\s+/g, ' ').trim();
    h += '<button class="' + cls + '" data-act="cell" data-d="' + d + '" aria-label="' + esc(E.fmtDateLong(x.date)) + '">' +
      '<span class="cal-top"><span class="cal-num">' + (d + 1) + '</span><span class="cal-wd-m">' + WD3[x.wd] + '</span><span class="cal-flags">' +
      (x.date === today ? '<em class="cal-today">Bugün</em>' : '') + (errDays[d] ? '<span class="cal-err" title="Kural ihlali">' + ic('alert') + '</span>' : '') + (pinned ? '<span class="cal-pin" title="Elle sabitlendi">' + ic('pin') + '</span>' : '') + '</span></span>' +
      (x.hol ? '<span class="cal-hol" title="' + esc(x.hol.name) + '">' + esc(x.hol.name) + '</span>' : '') +
      (E.deputyAt(c, x.date) ? '<span class="cal-dep" title="Vekalet: ' + esc(E.fullName(E.person(c, E.deputyAt(c, x.date).personId))) + ' (08:00–17:00)">' + ic('shield') + '<span>Vekil: ' + esc((E.person(c, E.deputyAt(c, x.date).personId) || {}).name || '?') + '</span></span>' : '') +
      (ui.rangePick && ui.rangePick.from === x.date ? '<span class="cal-dep pick">' + ic('shield') + '<span>Başlangıç</span></span>' : '') +
      (excludedNames.length ? '<span class="cal-away" title="Nöbet tutamaz: ' + esc(excludedNames.join(', ')) + '">' + ic('rule') + '<span>Tutamaz: ' + esc(excludedNames.join(', ')) + '</span></span>' : '') +
      '<span class="cal-body">' + (lead1.length ? lead1.map(({ id }) => {
        const p = E.person(c, id);
        return '<span class="cal-duty' + (id === ui.focus ? ' sel' : '') + '" title="' + esc(posts[0].name + ': ' + E.fullName(p)) + '">' + nameSpans(p) + '</span>';
      }).join('') : '') +
      rest.map(({ id, pst }) => {
        const p = E.person(c, id);
        return '<span class="cal-second' + (id === ui.focus ? ' sel' : '') + '" title="' + esc((E.postLabel(pst) ? E.postLabel(pst) + ': ' : '') + E.fullName(p)) + '">' + nameSpans(p) + '</span>';
      }).join('') + E.onCallIds(c, x.date).map(id => {
        const p = E.person(c, id);
        return '<span class="cal-second cal-icap' + (id === ui.focus ? ' sel' : '') + '" title="' + esc('İcapçı: ' + E.fullName(p) + ' (08:00–17:00, 8 saat)') + '"><small>İcap </small>' + nameSpans(p) + '</span>';
      }).join('') + (!lead1.length ? (sched ? '<span class="cal-empty">Boş</span>' : '<span class="cal-none">—</span>') : '') + '</span>' +
      requestBadges(x.date) + '</button>';
  }
  return h + '</div></div>';
}
function renderList(ym, sched, errDays) {
  const c = cfg(), D = E.daysIn(ym);
  const mp = E.monthPosts(c, sched), main = mp.slice(0, 1), extra = mp.slice(1);
  let h = '<div class="dlist2' + (ui.focus ? ' focusing' : '') + '">';
  for (let d = 0; d < D; d++) {
    const x = dayInfo(ym, sched, d);
    const ids = sched ? main.flatMap(pst => E.dayList(sched, pst.id, d)) : [];
    const ex = sched ? extra.flatMap(pst => E.dayList(sched, pst.id, d).map(id => ({ id, pst }))) : [];
    const cls = ['dl2', x.wd === 0 || x.wd === 6 ? 'we' : '', x.hol ? 'hol' : '', x.date === today ? 'today' : '', errDays[d] ? 'err' : '', x.hit ? 'hit' : ''].join(' ');
    h += '<button class="' + cls + '" data-act="cell" data-d="' + d + '"' + (ids.length ? ' style="--c:' + colorOf(ids[0]) + '"' : '') + '>' +
      '<span class="dl2-date"><b>' + (d + 1) + '</b><small>' + E.WEEKDAYS[x.wd] + '</small></span>' +
      '<span class="dl2-main">' + (ids.length ? ids.map(id => { const p = E.person(c, id); return '<span class="c2-person">' + avatarHtml(p, 'sm') + '<b>' + esc(E.fullName(p)) + '</b>' + (p && p.code ? '<code>' + esc(p.code) + '</code>' : '') + '</span>'; }).join('') : sched ? '<span class="c2-empty">Boş</span>' : '<span class="faint">—</span>') + '</span>' +
      '<span class="dl2-side">' + ex.map(({ id, pst }) => { const p = E.person(c, id); return '<span class="c2-extra" style="--e:' + colorOf(id) + '"><i></i>' + (E.postLabel(pst) ? '<small>' + esc(E.postLabel(pst)) + '</small>' : '') + '<b>' + esc(p ? p.name : '?') + ' <strong>' + esc(p ? trUpper(p.surname) : '') + '</strong></b></span>'; }).join('') +
      (x.hol ? '<em>' + esc(x.hol.name) + '</em>' : '') + (E.deputyAt(c, x.date) ? '<em class="dep-em">Vekil: ' + esc(E.fullName(E.person(c, E.deputyAt(c, x.date).personId))) + '</em>' : '') + (onCallNames(x.date).length ? '<em class="icap-em">İcapçı: ' + esc(onCallNames(x.date).join(', ')) + '</em>' : '') + requestBadges(x.date) +
      (errDays[d] ? '<span class="err-dot">' + ic('alert') + '</span>' : '') + '</span></button>';
  }
  return h + '</div>';
}
/* Tablo: kişi × gün matrisi. Nöbet günü dolu renkli blok, ardından gelen dinlenme günleri açık tonla gösterilir. */
function renderTable(ym, sched, errDays) {
  const c = cfg(), D = E.daysIn(ym), posts = E.monthPosts(c, sched), cyc = E.cycleDays(c);
  const people = (c.people || []).filter(p => p.active !== false || (sched && posts.some(pst => { for (let d = 0; d < D; d++) if (E.dayList(sched, pst.id, d).includes(p.id)) return true; return false; })));
  let h = '<div class="mx-wrap"><table class="mx"><thead><tr><th class="mx-name">Personel</th>';
  for (let d = 0; d < D; d++) {
    const date = E.dateOf(ym, d), wd = E.weekdayOf(date), hol = E.holidayOn(c, date);
    h += '<th class="' + [wd === 0 || wd === 6 ? 'we' : '', hol ? 'hol' : '', date === today ? 'today' : '', errDays[d] ? 'err' : ''].join(' ') + '" title="' + esc(E.fmtDateLong(date) + (hol ? ' · ' + hol.name : '')) + '"><button data-act="cell" data-d="' + d + '"><b>' + (d + 1) + '</b><small>' + WD3[wd] + '</small></button></th>';
  }
  h += '<th class="mx-sum">Nöbet</th><th class="mx-sum">H.sonu</th></tr></thead><tbody>';
  people.forEach(p => {
    const on = new Array(D).fill(null);
    if (sched) for (let d = 0; d < D; d++) on[d] = posts.find(x => E.dayList(sched, x.id, d).includes(p.id)) || null;
    const rest = new Set();
    on.forEach((pst, d) => { if (pst) for (let k = 1; k < cyc; k++) rest.add(d + k); });
    let n = 0, wk = 0, row = '';
    for (let d = 0; d < D; d++) {
      const date = E.dateOf(ym, d), wd = E.weekdayOf(date), hol = E.holidayOn(c, date), lv = E.leaveOn(c, p.id, date), pst = on[d];
      if (pst) { n++; if (wd === 0 || wd === 6 || hol) wk++; }
      const cell = pst ? '<span class="blk' + (pst !== posts[0] ? ' second' : '') + '"' + (E.postLabel(pst) ? ' title="' + esc(pst.name) + '"' : '') + '>' + (pst !== posts[0] && E.postLabel(pst) ? '2' : '') + '</span>'
        : lv ? '<span class="blk leave" title="' + esc(E.leaveType(c, lv.type).name) + '">İ</span>'
          : E.onCallOn(c, p.id, date) ? '<span class="blk icap" title="İcapçı 08:00–17:00 (8 saat)">8</span>'
            : rest.has(d) ? '<span class="blk rest" title="Dinlenme"></span>' : '';
      row += '<td class="' + [wd === 0 || wd === 6 ? 'we' : '', hol ? 'hol' : '', date === today ? 'today' : ''].join(' ') + '">' + cell + '</td>';
    }
    h += '<tr class="' + (ui.focus && ui.focus !== p.id ? 'dim' : '') + '" style="--c:' + colorOf(p.id) + '"><th class="mx-name"><span class="mx-person">' + avatarHtml(p, 'sm') + '<span><b>' + esc(E.fullName(p)) + '</b>' + (p.code ? '<small>' + esc(p.code) + '</small>' : '') + '</span></span></th>' + row +
      '<td class="mx-sum"><b>' + n + '</b></td><td class="mx-sum">' + wk + '</td></tr>';
  });
  return h + '</tbody></table></div><p class="legend-note"><span class="blk demo"></span>Nöbet <span class="blk rest demo"></span>Dinlenme ' + (posts[1] ? '<span class="blk second demo">' + (E.postLabel(posts[1]) ? '2' : '') + '</span>' + esc(E.postLabel(posts[1]) || 'Sabit döngü') + ' ' : '') + '<span class="blk leave demo">İ</span>İzinli <span class="blk icap demo">8</span>İcapçı (8 saat) · Gün numarasına tıklayarak o günü düzenleyebilirsiniz.</p>';
}

function hoursTable(ym) {
  const c = cfg(), sched = data.schedules[ym], H = E.monthlyHoursOf(c);
  if (!H || !sched) return '';
  const rows = E.monthHours(c, sched, ym).filter(r => r.target > 0 || r.shifts || r.oncall);
  if (!rows.length) return '';
  const extra = Object.values(sched.extra || {}).reduce((a, l) => a + l.length, 0);
  const W = E.monthWorkdays(c, ym), final = sched.status === 'final', transferred = (c.overtimeAdjustments || []).some(a => a.source === 'month' && a.month === ym);
  const sh = +c.settings.shiftHours || 24;
  const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(Math.round(v * 10) / 10)) + ' sa';
  return '<h3>Aylık mesai</h3>' +
    '<div class="hrs-sum"><span><b>' + num(W.days) + '</b> iş günü</span><span><b>' + num(W.hours) + '</b> saat yasal çalışma süresi</span><span><b>' + Math.ceil(H / sh - 1e-9) + '</b> nöbet çizelge hedefi (' + H + ' saat)</span>' +
    (W.hours !== H ? '<span class="' + (W.hours > H ? 'neg' : 'pos') + '">Fark <b>' + sign(H - W.hours) + '</b></span>' : '') + '</div>' +
    '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Personel</th><th>Nöbet</th><th>Saat</th>' +
    '<th title="Bu ay yazılması beklenen nöbet sayısı (izinli iş günleri ve nöbet payı düşülmüş)">Çizelge hedefi</th>' +
    '<th title="İş günü × 8 saat; izinli iş günleri düşülür">Yasal süre</th>' +
    '<th title="Tutulan saat − yasal süre. Kesinleşen ay Fazla mesai sayfasından bakiyeye aktarılır.">Bakiyeye</th></tr></thead><tbody>' +
    rows.map(r => {
      const req = E.requiredHours(c, r.person, ym), diff = r.hours - req, short = r.target > 0 && r.shifts < r.need, goal = Math.ceil(r.target / sh - 1e-9);
      return '<tr><td>' + pname(r.person) + '</td><td class="n">' + r.shifts + '</td><td class="n strong">' + r.hours + (dutyH(r) ? ' <small class="muted" title="Vekalet ve icap saatleri dahil">(' + dutyTxt(r) + ')</small>' : '') + '</td>' +
        '<td class="n">' + goal + ' nöbet' + (r.need !== goal ? ' <small class="muted" title="Vekalet ve icap saatleri hedefe sayılır">(' + [r.deputy ? 'vekalet' : '', r.oncall ? 'icap' : ''].filter(Boolean).join(' ve ') + ' düşülünce ' + r.need + ')</small>' : '') + (short ? ' <small class="bal minus" title="Çizelge hedefinin altında">−' + (r.need - r.shifts) + ' nöbet</small>' : '') + '</td>' +
        '<td class="n"' + (req !== W.hours ? ' title="' + num(W.days) + ' iş gününden ' + num((W.hours - req) / 8) + ' gün düşüldü (izin ya da ay içinde başlama / ayrılma)"' : '') + '>' + num(req) + (req !== W.hours ? ' <small class="muted">(' + num(req / 8) + ' gün × 8)</small>' : '') + '</td>' +
        '<td class="n">' + (req <= 0 && !r.hours ? '<span class="faint">–</span>' : '<span class="ot-diff ' + (diff < 0 ? 'neg' : 'pos') + '">' + sign(diff) + '</span>') + '</td></tr>';
    }).join('') +
    '</tbody></table></div><p class="note">Çizelge ayda ' + H + ' saat (' + Math.round(H / (+c.settings.shiftHours || 24)) + ' nöbet) üzerinden hazırlanır. Fazla mesai bakiyesi ise yasal çalışma süresine göre hesaplanır: iş günü × 8 saat' + (W.hours !== H ? ' (bu ay ' + num(W.days) + ' × 8 = ' + num(W.hours) + ' saat; ' + H + ' saat tutan personelin bakiyesine ' + sign(H - W.hours) + ' yazılır)' : '') + '. İzinli iş günleri yasal süreden düşülür; vekalet edilen her iş günü ve her icap günü +8 saat sayılır.' + (extra ? ' Hedefi doldurmak için bu ay <b>' + extra + ' ek gün</b> açıldı; ek günler normal nöbet gibi sayılır.' : '') +
    ' <b>Bakiyeye</b> sütunu ' + (transferred ? 'bu ay için <a href="#/denge">Fazla mesai</a> sayfasından bakiyeye aktarıldı' + (isAdmin() && E.monthSettlement(c, data.schedules, ym).stale ? '; çizelge aktarımdan sonra değişti, güncel hali için oradan <b>yeniden aktarın</b>.' : '.') : final ? 'kendiliğinden yazılmaz; <a href="#/denge">Fazla mesai</a> sayfasından “Ayları bakiyeye aktar” ile çizelgenin son hali bakiyeye aktarılır.' : 'çizelge kesinleşince <a href="#/denge">Fazla mesai</a> sayfasından bakiyeye aktarılır.') + ' Acil çağrı saatleri ayrıca eklenir.</p>';
}
function summaryTables(ym) { return hoursTable(ym); }
function legacySummaryTables(ym) {
  const c = cfg(), groups = E.monthSummaryAll(c, data.schedules, ym);
  return hoursTable(ym) + groups.map(g => {
    if (!g.rows.length) return '';
    const title = g.post.id === '*' ? (c.posts.length > 1 ? '<h3>Nöbet dengesi <small class="muted">tüm görevler birlikte</small></h3>' : '') : '<h3>' + esc(g.post.name) + '</h3>';
    if (E.isCyclePost(g.post)) {
      return title + '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th>Nöbet</th><th>İzin günü</th></tr></thead><tbody>' +
        g.rows.map(r => '<tr><td>' + pname(r.person) + '</td><td class="n">' + r.count + '</td><td class="n">' + (r.leaveDays || '–') + '</td></tr>').join('') + '</tbody></table></div>' +
        '<p class="note">' + esc(g.post.name) + ' kendi 24/72 döngüsünde tutulur; izin dönüşü döngü kaldığı yerden sürer.</p>';
    }
    const hrs = +(c.settings.shiftHours || 24);
    return title + '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th title="Önceki aylardan devreden bakiye">Devir</th><th title="Bu ayın adil payı">Hak</th><th title="Hak − devir">Hedef</th><th>Tuttu</th><th>Saat</th><th title="Ay sonundaki bakiye">Yeni bakiye</th>' +
      E.CATS.map(k => '<th class="cat">' + k.short + '</th>').join('') + '<th>İzin</th></tr></thead><tbody>' +
      g.rows.map(r => '<tr><td>' + pname(r.person) + '</td><td class="n">' + bal(r.prevBal) + '</td><td class="n">' + num(r.fair) + '</td><td class="n">' + num(r.target) + '</td><td class="n strong">' + r.count + '</td><td class="n">' + r.count * hrs + '</td><td class="n">' + bal(r.newBal) + '</td>' +
        E.CATS.map(k => '<td class="n cat" title="Hak: ' + num(r.catFair[k.key]) + '">' + (r.cats[k.key] || '<span class="faint">0</span>') + '</td>').join('') +
        '<td class="n">' + (r.leaveDays || '<span class="faint">–</span>') + '</td></tr>').join('') +
      '</tbody></table></div>' +
      '<p class="note">Görevler arasında fark yoktur; hangi görevde tutulursa tutulsun her nöbet aynı sayılır. <b>Devir</b>: önceki aylarda hakkından fazla (+) ya da eksik (−) tutulan nöbet. <b>Hedef</b> = bu ayın hakkı − devir; otomatik dağıtım herkesi hedefine yaklaştırır. Telafi gerektiren izinlerde (rapor, yıllık izin vb.) kişinin hakkı sürer, tutamadığı nöbet sonraki aylara eksi devreder.</p>';
  }).join('');
}
/* Nöbet dışı gündüz görevi saatleri (vekalet + icap): toplam ve "8 sa vekalet + 16 sa icap" metni. */
const dutyH = r => (r.deputy || 0) + (r.oncall || 0);
const dutyTxt = (r, unit = '') => [r.deputy ? num(r.deputy) + unit + ' vekalet' : '', r.oncall ? num(r.oncall) + unit + ' icap' : ''].filter(Boolean).join(' + ');
const onCallNames = date => E.onCallIds(cfg(), date).map(id => E.fullName(E.person(cfg(), id)));
const pname = p => p ? '<span class="pn" style="--c:' + colorOf(p.id) + '"><i></i>' + esc(E.fullName(p)) + '</span>' : '?';

async function doGenerate() {
  const c = cfg(), ym = ui.ym, old = data.schedules[ym];
  if (E.pendingRequests(data.requests || [], ym).length) {
    toast('Bu ay için bekleyen talepler var. Önce her talebi onaylayın veya reddedin.', 'err');
    monthRequestsModal(); return;
  }
  for (const pst of (c.posts || []).filter(E.isActivePost)) {
    if (!E.postPeople(c, pst.id).some(p => p.active !== false)) { toast('"' + pst.name + '" görevine atanmış aktif personel yok. Personel sayfasından görev atayın.', 'err'); return; }
  }
  const pins = old ? Object.values(old.pins || {}).reduce((a, l) => a + l.length, 0) : 0;
  if (old) {
    const ok = await confirmBox('Çizelge yeniden oluşturulsun mu?',
      (old.status === 'final' ? '<b>Bu ay kesinleşmiş.</b> ' : '') + 'Mevcut atamalar silinip yeniden dağıtılacak.' + (pins ? ' Sabitlenmiş ' + pins + ' gün korunur.' : ''), 'Yeniden oluştur', old.status === 'final');
    if (!ok) return;
  }
  const prevYm = E.addMonths(ym, -1), start = c.settings.startMonth;
  if (start && prevYm >= start && !data.schedules[prevYm]) toast('Uyarı: ' + E.monthLabel(prevYm) + ' çizelgesi yok; bakiye hesabı eksik olabilir.', 'warn');
  busy(true, 'Çizelge oluşturuluyor…');
  await new Promise(r => setTimeout(r, 30));
  let sched;
  try { sched = E.generate(c, data.schedules, ym, { iters: 50000, tries: 4, requests: data.requests }); } catch (e) { busy(false); toast('Oluşturma hatası: ' + e.message, 'err'); return; }
  busy(false);
  if (E.pendingRequests(data.requests || [], ym).length) { toast('Yeni talep geldi. Önce talepleri yanıtlayın.', 'err'); return; }
  const errors = E.validate(c, { ...data.schedules, [ym]: sched }, ym).filter(i => i.level === 'error');
  if (errors.length) {
    modal({ title: 'Uygun çizelge oluşturulamadı', body: '<p class="lead">Sabitlemeler, izinler veya gün kısıtları birlikte karşılanamıyor. Seçimlerinizi ya da görev kadrosunu düzenleyip tekrar deneyin. Mevcut çizelgeniz korundu.</p><ul class="issue-list">' + errors.map(i => '<li class="error">' + (i.day != null ? (i.day + 1) + '. gün: ' : '') + esc(i.msg) + '</li>').join('') + '</ul>' });
    return;
  }
  await run(() => store.saveSchedule(sched), E.monthLabel(ym) + ' çizelgesi oluşturuldu');
}

function cellModal(d) {
  const cpPosts = () => E.monthPosts(cfg(), data.schedules[ui.ym]);
  const c = cfg(), ym = ui.ym, date = E.dateOf(ym, d), sched = data.schedules[ym], hol = E.holidayOn(c, date);
  const catLabel = E.CATS.find(k => k.key === E.dayCat(c, date)).label;
  const away = (c.people || []).filter(p => E.leaveOn(c, p.id, date));
  const dayIssues = sched ? E.validate(c, data.schedules, ym).filter(i => i.day === d) : [];
  let body = '<p class="lead">' + E.fmtDateLong(date) + ' 08:00 → ' + E.fmtDate(E.addDays(date, 1)) + ' 08:00 <span class="chip">' + catLabel + '</span></p>' +
    (hol ? '<p class="hol-line">' + esc(hol.name) + '</p>' : '') +
    (E.deputyAt(c, date) ? '<p class="cap-note">' + ic('shield') + '<span>Vekalet: <b>' + esc(E.fullName(E.person(c, E.deputyAt(c, date).personId))) + '</b> şube müdürü yerine 08:00–17:00 görevde (' + depSpan(E.deputyAt(c, date)) + ').</span></p>' : '') +
    (!isAdmin() && onCallNames(date).length ? '<p class="cap-note">' + ic('phone') + '<span>İcapçı: <b>' + esc(onCallNames(date).join(', ')) + '</b> (08:00–17:00, 8 saat mesai).</span></p>' : '') +
    (away.length ? '<p class="muted">İzinli: ' + away.map(p => esc(E.fullName(p)) + ' (' + esc(E.leaveType(c, E.leaveOn(c, p.id, date).type).name) + ')').join(', ') + '</p>' : '') +
    (dayIssues.length ? '<ul class="issue-list">' + dayIssues.map(i => '<li class="' + i.level + '">' + esc(i.msg) + '</li>').join('') + '</ul>' : '');

  if (!isAdmin()) {
    body += cpPosts().map((pst, pi) => {
      const ids = sched ? E.dayList(sched, pst.id, d) : [];
      return '<div class="ro-post">' + (E.postLabel(pst) || !pi ? '<h3>' + esc(pst.name) + '</h3>' : '') + (ids.length ? ids.map(id => { const p = E.person(c, id); return '<div class="ro-person">' + pname(p) + (p && p.phone ? ' <a href="tel:' + esc(p.phone) + '">' + esc(p.phone) + '</a>' : '') + '</div>'; }).join('') : '<p class="muted">—</p>') + '</div>';
    }).join('');
    if (isAdmin() && !sched) body += '<p class="muted">Elle düzenleme için önce bu ayın çizelgesini oluşturun.</p>';
    /* Personel: bu gün için izin talebi (bugün ve sonrası); geçmiş ve bugün için acil çağrı kaydı. */
    const canReq = !isAdmin() && me.personId && date >= today;
    const canCall = !isAdmin() && me.personId && date <= today;
    const callBtn = canCall ? '<button class="btn" data-callout>' + ic('alert') + 'Acil çağrı</button>' : '';
    const dayCalls = canCall ? E.personCallouts(callouts(), me.personId).filter(x => x.start.slice(0, 10) === date) : [];
    if (dayCalls.length) body += '<p class="cap-note">' + ic('alert') + '<span>Bu gün için acil çağrı kaydınız: ' + dayCalls.map(x => calloutSpan(x) + ' (' + hrsTxt(E.calloutHours(x)) + ')').join(', ') + '</span></p>';
    const bindCall = (el, close) => { const b = $('[data-callout]', el); if (b) b.onclick = () => { close(); calloutModal(date); }; };
    let foot = '';
    if (canReq) {
      const mine = sched && cpPosts().some(pst => E.dayList(sched, pst.id, d).includes(me.personId));
      const pend = (data.requests || []).find(r => r.personId === me.personId && r.status === 'pending' && r.from <= date && date <= r.to);
      const onLeave = E.leaveOn(c, me.personId, date);
      if (mine) body += '<p class="cap-note ok">' + ic('cal') + '<span>Bu gün nöbetiniz var. İzin talebiniz onaylanırsa yönetici yerinize birini yazar.</span></p>';
      const availOpen = openForAvail(ym), rejected = (data.requests || []).find(r => r.personId === me.personId && isAvail(r) && r.status === 'rejected' && r.from <= date && date <= r.to);
      if (pend && isAvail(pend)) body += '<p class="cap-note">' + ic('cal') + '<span>Bu gün için “müsait değilim” isteğiniz yöneticinin yanıtını bekliyor.</span></p>';
      else if (pend) body += '<p class="muted">Bu tarihi kapsayan bir talebiniz yöneticinin onayını bekliyor (' + E.fmtDate(pend.from) + ' – ' + E.fmtDate(pend.to) + ').</p>';
      else if (onLeave) body += '<p class="muted">' + (E.leaveType(c, onLeave.type).unavailable ? 'Bu gün müsait olmadığınız kabul edildi; nöbet yazılmaz.' : 'Bu gün zaten izinlisiniz.') + '</p>';
      else if (rejected) body += '<p class="muted">Bu gün için müsait değilim isteğiniz kabul edilmedi.</p>';
      if (availOpen) {
        /* Yayınlanmamış ay: izin talebi değil, müsaitlik isteği. */
        foot = '<button class="btn ghost" data-req>' + ic('leave') + 'İzin talebi</button><button class="btn" data-avail-all>Birden çok gün seç</button>' +
          (pend && isAvail(pend) ? '<button class="btn danger" data-avail-drop>İsteği geri çek</button>' : !pend && !onLeave && !rejected ? '<button class="btn primary" data-avail-one>' + ic('x') + 'Bu gün müsait değilim</button>' : '');
      } else if (!pend && !onLeave) foot = '<button class="btn ghost" data-close>Kapat</button><button class="btn primary" data-req>' + ic('leave') + 'Bu gün için izin talebi</button>';
      if (!availOpen && pend) foot = '';
      if (mine && hasSched(ym) && !swapOpenFor(date)) foot = '<button class="btn" data-swap>' + ic('swap') + 'Takas öner</button>' + foot;
      else if (mine && swapOpenFor(date)) body += '<p class="cap-note">' + ic('swap') + '<span>Bu nöbet için açık bir takas öneriniz var.</span></p>';
      foot = callBtn + foot;
      modal({
        title: (d + 1) + ' ' + E.MONTHS[E.ymParts(ym).m - 1], body, foot,
        onMount(el, close) {
          bindCall(el, close);
          const b = $('[data-req]', el); if (b) b.onclick = () => { close(); reqModal(date); };
          const sw = $('[data-swap]', el); if (sw) sw.onclick = () => { close(); swapModal(date); };
          const all = $('[data-avail-all]', el); if (all) all.onclick = () => { close(); availModal(ym); };
          const one = $('[data-avail-one]', el); if (one) one.onclick = async () => { try { await run(() => store.createRequests([{ personId: me.personId, requester: me.displayName, type: availTypeId(), kind: 'avail', from: date, to: date, note: '' }]), 'İsteğiniz yöneticiye iletildi'); close(); } catch (e) { /* */ } };
          const drop = $('[data-avail-drop]', el); if (drop) drop.onclick = async () => { try { await run(() => store.deleteRequests([pend.id]), 'İstek geri çekildi'); close(); } catch (e) { /* */ } };
        }
      });
      return;
    }
    modal({ title: (d + 1) + ' ' + E.MONTHS[E.ymParts(ym).m - 1], body, foot: callBtn ? '<button class="btn ghost" data-close>Kapat</button>' + callBtn : foot, onMount: bindCall });
    return;
  }

  const sel = {}, pin = {};
  const daySched = sched || E.emptySchedule(ym);
  const managed = r => r.type === 'date' && r.mode === 'cannot' && r.source === 'calendar' && r.from === date && r.to === date;
  const excluded = new Set((c.rules || []).filter(managed).map(r => r.personId));
  body += '<p class="hint">Nöbet tutacak kişiyi seçtiğinizde o görev sabitlenir ve otomatik oluşturmada korunur. Aşağıdan bu gün nöbet tutamayacak kişileri de işaretleyebilirsiniz.</p>';
  cpPosts().forEach(pst => { sel[pst.id] = E.dayList(daySched, pst.id, d); pin[pst.id] = E.isPinned(daySched, pst.id, d); });
  body += cpPosts().map((pst, pi) => {
    const cands = E.candidates(c, data.schedules, ym, pst.id, d);
    const multi = E.isCyclePost(pst) || (+pst.required || 1) > 1;
    return '<div class="pick" data-post="' + pst.id + '" data-multi="' + (multi ? 1 : 0) + '"><div class="pick-head"><h3>' + esc(pst.name) + '</h3>' +
      '<label class="check small"><input type="checkbox" data-pin ' + (pin[pst.id] ? 'checked' : '') + '> ' + ic('pin', 'pin inline') + 'Sabit</label></div>' +
      '<div class="cands">' + cands.filter(x => x.inPost || sel[pst.id].includes(x.person.id)).map(x =>
        '<button type="button" class="cand' + (sel[pst.id].includes(x.person.id) ? ' on' : '') + (x.ok ? '' : ' warn') + '" data-pid="' + x.person.id + '" style="--c:' + colorOf(x.person.id) + '">' +
        '<i></i><span><b>' + esc(E.fullName(x.person)) + '</b>' + (x.notes.length ? '<small>' + esc(x.notes.join(' · ')) + '</small>' : '<small class="okay">Uygun</small>') + '</span></button>').join('') +
      '<button type="button" class="cand none' + (!sel[pst.id].length ? ' on' : '') + '" data-pid="">' + '<span><b>Boş bırak</b></span></button>' +
      '</div>' +
      (cands.some(x => !x.inPost && !sel[pst.id].includes(x.person.id)) ? '<details class="others"><summary>Görev listesinde olmayan personel</summary><div class="cands">' +
        cands.filter(x => !x.inPost && !sel[pst.id].includes(x.person.id)).map(x => '<button type="button" class="cand' + (x.ok ? '' : ' warn') + '" data-pid="' + x.person.id + '" style="--c:' + colorOf(x.person.id) + '"><i></i><span><b>' + esc(E.fullName(x.person)) + '</b><small>' + esc(x.notes.join(' · ') || 'Uygun') + '</small></span></button>').join('') + '</div></details>' : '') +
      '</div>';
  }).join('');

  const icap = new Set(E.onCallIds(c, date)), prevDay = E.addDays(date, -1);
  body += '<div class="pick"><h3>' + ic('phone') + ' İcapçı personel</h3><p class="muted">İcapçı 08:00–17:00 çalışır ve öğle arası hariç <b>8 saat</b> mesai sayılır. Bu gün icapçıya nöbet yazılmaz.</p><div class="pool-picks">' +
    (c.people || []).filter(p => p.active !== false || icap.has(p.id)).map(p => {
      const b = E.blockOn(c, p, date), on = icap.has(p.id);
      const no = b && (b.kind === 'leave' || b.kind === 'out') ? b.why : E.deputyAt(c, date, p.id) ? 'Vekalette' : '';
      const note = no || (E.shiftPosts(c, data.schedules[E.ymOf(prevDay)], p.id, prevDay).length ? 'önceki gün nöbetçi, 08:00\'de çıkıyor' : '');
      return '<label class="check pill"><input type="checkbox" data-oncall="' + esc(p.id) + '"' + (on ? ' checked' : '') + (no && !on ? ' disabled' : '') + '> ' + esc(E.fullName(p)) + (note ? ' <small>(' + esc(note) + ')</small>' : '') + '</label>';
    }).join('') + '</div></div>';

  body += '<div class="pick"><h3>Bu gün nöbet tutamaz</h3><p class="muted">İşaretlenen kişiler bu tarihte hiçbir göreve atanmaz. İşareti kaldırarak kısıtı silebilirsiniz.</p><div class="pool-picks">' +
    (c.people || []).filter(p => p.active !== false || excluded.has(p.id)).map(p => {
      const other = (c.rules || []).some(r => !managed(r) && r.type === 'date' && r.mode === 'cannot' && r.personId === p.id && r.from <= date && date <= r.to);
      return '<label class="check pill"><input type="checkbox" data-exclude="' + esc(p.id) + '"' + (excluded.has(p.id) || other ? ' checked' : '') + (other ? ' disabled' : '') + '> ' + esc(E.fullName(p)) + (other ? ' <small>(Özel kurallardan tanımlı)</small>' : '') + '</label>';
    }).join('') + '</div></div>';

  modal({
    title: (d + 1) + ' ' + E.MONTHS[E.ymParts(ym).m - 1] + ' nöbeti', body, wide: true,
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" data-save>Kaydet</button>',
    onMount(el, close) {
      $$('.pick[data-post]', el).forEach(box => {
        const pid = box.dataset.post, multi = box.dataset.multi === '1';
        box.addEventListener('click', e => {
          const b = e.target.closest('.cand'); if (!b) return;
          const id = b.dataset.pid;
          if (!id) sel[pid] = [];
          else if (multi) sel[pid] = sel[pid].includes(id) ? sel[pid].filter(x => x !== id) : sel[pid].concat(id);
          else sel[pid] = [id];
          $$('.cand', box).forEach(x => x.classList.toggle('on', x.dataset.pid ? sel[pid].includes(x.dataset.pid) : !sel[pid].length));
          $('[data-pin]', box).checked = true;
        });
      });
      $('[data-save]', el).onclick = async () => {
        const s = clone(data.schedules[ym] || E.emptySchedule(ym));
        const blocked = $$('[data-exclude]:checked', el).map(x => x.dataset.exclude);
        if (Object.values(sel).some(ids => ids.some(id => blocked.includes(id)))) {
          toast('Aynı kişi hem nöbetçi hem de “Bu gün nöbet tutamaz” olarak seçilemez.', 'err'); return;
        }
        const icapIds = $$('[data-oncall]:checked', el).map(x => x.dataset.oncall);
        const both = icapIds.find(id => Object.values(sel).some(ids => ids.includes(id)));
        if (both) { toast(E.fullName(E.person(c, both)) + ' aynı gün hem nöbetçi hem icapçı olamaz.', 'err'); return; }
        const nextCfg = clone(cfg());
        E.setOnCall(nextCfg, date, icapIds, uid);
        nextCfg.rules = (nextCfg.rules || []).filter(r => !managed(r));
        $$('[data-exclude]:checked:not(:disabled)', el).forEach(x => nextCfg.rules.push({ id: uid(), type: 'date', mode: 'cannot', personId: x.dataset.exclude, from: date, to: date, source: 'calendar', note: 'Takvimden gün kısıtı' }));
        s.pins = s.pins || {};
        cpPosts().forEach(pst => {
          E.setDayList(s, pst.id, d, sel[pst.id]);
          const on = $('.pick[data-post="' + pst.id + '"] [data-pin]', el).checked;
          const l = (s.pins[pst.id] || []).filter(x => x !== d);
          if (on) l.push(d);
          s.pins[pst.id] = l;
        });
        const overfull = cpPosts().find(pst => !E.isCyclePost(pst) && sel[pst.id].length > (+pst.required || 1));
        if (overfull) { toast(overfull.name + ' için en fazla ' + (+overfull.required || 1) + ' kişi seçebilirsiniz.', 'err'); return; }
        try { await run(() => store.saveDayPlan(nextCfg, s), 'Gün seçimleri kaydedildi; çizelge oluştururken uygulanacak'); close(); } catch (e) { /* bildirildi */ }
      };
    }
  });
}

/* ---- Yazdırma: PDF'teki çizelge düzeni (her satırda 7 gün, gün aralığı başlıkları) ---- */
async function printSchedule() {
  const ym = ui.ym, previousTitle = document.title;
  try {
    const canvas = await drawSchedule(cfg(), data.schedules, ym);
    canvas.className = 'pr-artwork';
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', E.monthLabel(ym) + ' Nöbet Çizelgesi');
    $('#print').replaceChildren(canvas);
    document.title = E.monthLabel(ym) + ' Nöbet Çizelgesi';
    window.print();
  } catch (err) {
    toast('Çıktı hazırlanamadı: ' + err.message);
  } finally {
    document.title = previousTitle;
  }
}
const fileBase = () => E.monthLabel(ui.ym).replace(' ', '_') + '_Nobet_Cizelgesi';
async function exportFile(make, ext) {
  busy(true, 'Dosya hazırlanıyor…');
  await new Promise(r => setTimeout(r, 30));
  try { download(await make(), fileBase() + ext); } catch (e) { console.error(e); toast('Dosya oluşturulamadı: ' + e.message, 'err'); } finally { busy(false); }
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ================= İzinler ================= */
function viewLeaves() {
  const c = cfg(), y = ui.year;
  const own = !isAdmin();
  const leaves = (c.leaves || []).filter(l => l.to >= y + '-01-01' && l.from <= y + '-12-31' && (own ? l.personId === me.personId && !E.leaveType(c, l.type).unavailable : (!ui.leavePerson || l.personId === ui.leavePerson)))
    .sort((a, b) => b.from.localeCompare(a.from));
  const people = own ? (c.people || []).filter(p => p.id === me.personId) : (c.people || []).filter(p => p.active !== false || (c.leaves || []).some(l => l.personId === p.id));
  let h = '<section class="page-head"><div><h1>' + (own ? 'İzinlerim' : 'İzinler') + ' <span>' + y + '</span></h1><p class="muted">' + (own ? 'İzin talebinizi buradan iletin; yönetici onayladığında izniniz çizelgeye işlenir ve o günlere nöbet yazılmaz.' : 'Yıllık izin, rapor ve diğer izinler. İzinli günlere nöbet yazılmaz; telafi gerektiren izinler bakiyeye yansır.') + '</p></div>' +
    '<div class="actions"><div class="seg"><button class="icon-btn" data-act="year" data-n="-1" aria-label="Önceki yıl">' + ic('left') + '</button><b>' + y + '</b><button class="icon-btn" data-act="year" data-n="1" aria-label="Sonraki yıl">' + ic('right') + '</button></div>' +
    (isAdmin() ? '<button class="btn primary" data-act="leave-add">' + ic('plus') + 'İzin ekle</button>' : me.personId ? '<button class="btn primary" data-act="req-add">' + ic('plus') + 'İzin talebi oluştur</button>' : '') + '</div></section>';
  if (own && !me.personId) h += '<p class="empty-note">Hesabınız bir personel kaydına bağlı değil. İzin talebi oluşturabilmek için yöneticinizden hesabınızı bağlamasını isteyin.</p>';
  h += requestsPanel();
  h += swapsPanel();

  if (own) h += me.personId ? myBalanceCards(me.personId, false) : '';
  else {
  h += '<section class="panel"><div class="panel-head"><h2>Yıllık izin durumu</h2>' + (y >= E.ANNUAL_BASE_YEAR ? '<button class="btn sm" data-act="annual-load">' + ic('plus') + 'Yıllık izin yükle</button>' : '') + '</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th>Hak (gün)</th><th>Kullanılan</th><th>Kalan</th>' +
    (c.leaveTypes || []).filter(t => !t.annual).map(t => '<th>' + esc(t.name) + '</th>').join('') + '</tr></thead><tbody>' +
    people.map(p => {
      const st = E.annualStatus(c, p.id, y)[0], { used, right } = st;
      return '<tr><td>' + pname(p) + '</td><td class="n">' + (right ? num(right, 1) + '<small class="muted">' + annualParts(st) + '</small>' : '–') + '</td><td class="n strong">' + num(used, 1) + '</td><td class="n">' + (right ? (right - used < 0 ? '<span class="bal minus">' + num(right - used, 1) + '</span>' : num(right - used, 1)) : '–') + '</td>' +
        (c.leaveTypes || []).filter(t => !t.annual).map(t => {
          const own = (c.leaves || []).filter(l => l.personId === p.id && l.type === t.id && l.to >= y + '-01-01' && l.from <= y + '-12-31');
          const n = own.reduce((a, l) => a + E.leaveDays(l, y + '-01-01', y + '-12-31'), 0), hrs = own.filter(E.isHourly).reduce((a, l) => a + +l.hours, 0);
          const txt = [n ? n + '' : '', hrs ? num(hrs) + ' sa' : ''].filter(Boolean).join(' + ');
          return '<td class="n">' + (txt || '<span class="faint">–</span>') + '</td>';
        }).join('') + '</tr>';
    }).join('') + '</tbody></table></div><p class="note">Sayılar gündür; izin aralığındaki her gün, hafta sonları dahil sayılır. Resmi tatiller yıllık izinden düşmez (yarım gün tatil 0,5 gün düşer). Saatlik izinler “sa” olarak gösterilir. Kalan izin sonraki yıla devreder; yeni yılın izni kendiliğinden eklenmez, <b>Yıllık izin yükle</b> ile yönetici girer.</p></section>';
  h += overtimePanel(people);
  h += deputiesPanel();
  }

  h += '<section class="panel"><div class="panel-head"><h2>' + (own ? 'Onaylanmış izinlerim' : 'İzin kayıtları') + '</h2>' + (own ? '' : '<select data-act="leave-filter" aria-label="Personel filtresi"><option value="">Tüm personel</option>' +
    people.map(p => '<option value="' + p.id + '"' + (ui.leavePerson === p.id ? ' selected' : '') + '>' + esc(E.fullName(p)) + '</option>').join('') + '</select>') + '</div>';
  if (!leaves.length) h += '<p class="muted">' + y + ' için kayıtlı izin yok.</p>';
  else h += '<div class="leave-list">' + leaves.map(l => {
    const t = E.leaveType(c, l.type), p = E.person(c, l.personId);
    return '<div class="leave-row" style="--t:' + (t.color || '#888') + '"><div class="lr-main">' + pname(p) + '<span class="ltype">' + esc(t.name) + '</span>' + (t.compensate === false ? '<span class="chip">Telafi yok</span>' : '') + '</div>' +
      '<div class="lr-dates">' + spanDates(l) + '</div>' +
      (l.note ? '<div class="lr-note">' + esc(l.note) + '</div>' : '<div class="lr-note"></div>') +
      (isAdmin() ? '<div class="lr-act"><button class="icon-btn" data-act="leave-edit" data-id="' + l.id + '" aria-label="Düzenle">' + ic('edit') + '</button><button class="icon-btn danger-h" data-act="leave-del" data-id="' + l.id + '" aria-label="Sil">' + ic('trash') + '</button></div>' : '') + '</div>';
  }).join('') + '</div>';
  return h + '</section>';
}

/* ---- Yıllık izin yükleme (elle) ----
   Yönetici seçtiği yıl için kişi kişi gün girer; boş bırakılan yüklenmez, kayıtlı değer silinirse yükleme kaldırılır. */
function annualLoadModal() {
  if (!isAdmin()) return;
  const cy = +today.slice(0, 4), years = [...new Set([cy, cy + 1, ui.year])].filter(y => y >= E.ANNUAL_BASE_YEAR).sort((a, b) => a - b);
  let y = ui.year > cy ? ui.year : today.slice(5, 7) === '12' ? cy + 1 : cy;
  const listOf = () => (cfg().people || []).filter(p => p.active !== false && y >= E.annualBase(p));
  modal({
    title: 'Yıllık izin yükle', wide: true,
    body: '<form class="form" id="al-form">' + field('Yıl', '<select name="year">' + years.map(v => '<option' + (v === y ? ' selected' : '') + '>' + v + '</option>').join('') + '</select>', '10 yılını doldurmuş personele 30, doldurmamış personele 20 gün. Girdiğiniz gün, önceki yıldan kalan izne eklenir; boş bırakılan kişiye yükleme yapılmaz.') + '<div data-al-list></div></form>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="al-form">Kaydet</button>',
    onMount(el, close) {
      const f = $('#al-form', el), box = $('[data-al-list]', el);
      const total = tr => {
        const v = $('input', tr).value, left = +tr.dataset.carry + (+v || 0) - +tr.dataset.used;
        $('[data-al-left]', tr).innerHTML = left < 0 ? '<span class="bal minus">' + num(left, 1) + '</span>' : num(left, 1);
      };
      const draw = () => {
        const c = cfg();
        box.innerHTML = '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th>Devreden</th><th>Yüklenen (gün)</th><th></th><th>Kullanılan</th><th>Kalan</th></tr></thead><tbody>' + listOf().map(p => {
          const a = E.annualStatus(c, p.id, y)[0];
          return '<tr data-pid="' + esc(p.id) + '" data-carry="' + a.carry + '" data-used="' + a.used + '"><td>' + pname(p) + '</td><td class="n">' + num(a.carry, 1) + '</td><td><input type="number" min="0" max="60" step="0.5" value="' + (a.grant == null ? '' : a.grant) + '" placeholder="Boş" aria-label="' + esc(E.fullName(p)) + ' için yüklenecek gün"></td>' +
            '<td><button type="button" class="btn sm ghost" data-al-set="20">20</button> <button type="button" class="btn sm ghost" data-al-set="30">30</button></td><td class="n">' + num(a.used, 1) + '</td><td class="n strong" data-al-left></td></tr>';
        }).join('') + '</tbody></table></div>';
        box.querySelectorAll('tr[data-pid]').forEach(total);
      };
      draw();
      f.elements.year.addEventListener('change', e => { y = +e.target.value; draw(); });
      box.addEventListener('input', e => total(e.target.closest('tr')));
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-al-set]');
        if (b) { const tr = b.closest('tr'); $('input', tr).value = b.dataset.alSet; total(tr); }
      });
      f.addEventListener('submit', async e => {
        e.preventDefault();
        // Yalnızca değiştirilen satırlar yazılır.
        const ch = [...box.querySelectorAll('tr[data-pid]')].map(tr => ({ pid: tr.dataset.pid, i: $('input', tr) })).filter(x => x.i.value !== x.i.defaultValue).map(x => ({ pid: x.pid, days: x.i.value === '' ? null : +x.i.value }));
        if (!ch.length) { toast('Değişiklik yapmadınız.', 'err'); return; }
        try { await saveCfg(cc => { ch.forEach(x => { const p = E.person(cc, x.pid); if (p) E.setAnnualGrant(p, y, x.days); }); }, y + ' yıllık izni ' + ch.length + ' personel için kaydedildi'); close(); } catch (err) { /* bildirildi */ }
      });
    }
  });
}

/* ---- Fazla mesai bakiyesi ---- */
const hrsTxt = x => num(x, 1) + ' sa';
const callouts = () => (data && data.callouts) || [];
/* Acil çağrı aralığı metni: "26.12.2026 22:00 → 27.12.2026 08:00" */
const calloutSpan = c => E.fmtDate(c.start.slice(0, 10)) + ' ' + c.start.slice(11) + ' → ' + (c.end.slice(0, 10) === c.start.slice(0, 10) ? '' : E.fmtDate(c.end.slice(0, 10)) + ' ') + c.end.slice(11);
/* Acil çağrılmalar listesi (personelde kendi kayıtları; yönetici tüm personel). */
function calloutsPanel(list, showName) {
  const c = cfg(), sum = k => list.filter(x => E.calloutPay(x) === k).reduce((a, x) => a + E.calloutHours(x), 0);
  let h = '<section class="panel callouts-panel"><div class="panel-head"><h2>' + ic('alert') + 'Acil çağrılmalar</h2>' + (showName && isAdmin() ? '<button class="btn sm" data-act="callout-add">' + ic('plus') + 'Acil çağrı ekle</button>' : '') + '</div>';
  if (!list.length) return h + '<p class="muted">' + (showName ? 'Henüz acil çağrı kaydı yok. <b>Acil çağrı ekle</b> ile personel adına kayıt açabilirsiniz.' : 'Nöbet dışında çağrıldığınızda Çizelge\'de o güne dokunup <b>Acil çağrı</b> ile çalıştığınız saatleri kaydedin.') + '</p></section>';
  const pending = list.filter(x => !E.calloutPay(x)).length;
  // Karşılık: kayıt açılırken seçilir (zorunlu); yönetici sonradan değiştirebilir.
  const payCell = x => {
    const k = E.calloutPay(x);
    if (isAdmin()) return '<span class="seg-tabs sm" role="group" aria-label="Karşılığı">' + Object.keys(E.CALLOUT_PAY).map(v => '<button type="button" class="' + (k === v ? 'on' : '') + '" data-act="callout-pay" data-id="' + esc(x.id) + '" data-pay="' + v + '" aria-pressed="' + (k === v) + '">' + E.CALLOUT_PAY[v] + '</button>').join('') + '</span>';
    return k ? '<span class="pay-tag ' + k + '">' + E.CALLOUT_PAY[k] + '</span>' : '<span class="pay-tag wait">Seçilmemiş</span>';
  };
  h += (isAdmin() && pending ? '<p class="cap-note">' + ic('alert') + '<span><b>' + pending + '</b> eski acil çağrı kaydının karşılığı seçilmemiş. Seçilene kadar ne bakiyeye ne ücrete yazılır.</span></p>' : '') +
    '<div class="tbl-wrap"><table class="tbl"><thead><tr>' + (showName ? '<th>Personel</th>' : '') + '<th>Çalışılan aralık</th><th>Süre</th><th>Açıklama</th><th title="Kayıtta seçilir: Fazla mesai bakiyeye eklenir, Ücret puantaja ve bildirim formuna girer">Karşılığı</th><th></th></tr></thead><tbody>' +
    list.map(x => '<tr>' + (showName ? '<td>' + pname(E.person(c, x.personId)) + '</td>' : '') + '<td>' + calloutSpan(x) + '</td><td class="n">' + hrsTxt(E.calloutHours(x)) + '</td><td>' + esc(x.note || '') + '</td><td>' + payCell(x) + '</td>' +
      '<td class="n">' + (isAdmin() || (x.uid === me.uid && !x.payBy) ? '<button class="icon-btn" data-act="callout-del" data-id="' + esc(x.id) + '" title="Kaydı sil" aria-label="Acil çağrı kaydını sil">' + ic('trash') + '</button>' : '') + '</td></tr>').join('') +
    '</tbody></table></div><p class="note">Fazla mesai: ' + hrsTxt(sum('izin')) + ' · Ücret: ' + hrsTxt(sum('ucret')) + (pending ? ' · Seçilmemiş: ' + pending + ' kayıt' : '') + '. Karşılığı kayıt açılırken seçilir' + (isAdmin() ? ', buradan değiştirebilirsiniz' : '; yönetici değiştirebilir') + ': <b>Fazla mesai</b> saatleri fazla mesai bakiyesine eklenir; <b>Ücret</b> saatleri bakiyede görünmez, Belgeler → <b>Fazla çalışma puantaj cetveli</b>\'ne işlenir. İkisi de <b>Fazla çalışma / mesai bildirim formu</b>\'na eklenebilir. Acil çağrılar çizelgede görünmez.</p></section>';
  return h;
}
/* Ücrete dönen acil çağrılar: ay ay, kişi kişi toplam saat (yönetici). */
function calloutPayPanel() {
  if (!isAdmin()) return '';
  const c = cfg(), paid = callouts().filter(x => E.calloutValid(x) && E.calloutPay(x) === 'ucret');
  let h = '<section class="panel"><h2>' + ic('alert') + 'Ücrete dönen acil çağrılar</h2>';
  if (!paid.length) return h + '<p class="muted">Henüz “Ücret” olarak işaretlenmiş acil çağrı yok. Aşağıdaki Acil çağrılmalar listesinden karar verebilirsiniz.</p></section>';
  const months = [...new Set(paid.map(x => x.start.slice(0, 7)))].sort().reverse();
  h += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Ay</th><th>Personel</th><th>Kayıt</th><th>Ücrete dönen saat</th></tr></thead><tbody>' +
    months.map(m => {
      const inM = paid.filter(x => x.start.slice(0, 7) === m), pids = [...new Set(inM.map(x => x.personId))];
      return pids.map((pid, i) => { const mine = inM.filter(x => x.personId === pid);
        return '<tr>' + (i ? '<td></td>' : '<td><b>' + E.monthLabel(m) + '</b></td>') + '<td>' + pname(E.person(c, pid)) + '</td><td class="n">' + mine.length + '</td><td class="n strong">' + hrsTxt(mine.reduce((a, x) => a + E.calloutHours(x), 0)) + '</td></tr>'; }).join('') +
        '<tr class="sub-total"><td></td><td class="muted">' + E.monthLabel(m) + ' toplamı</td><td class="n">' + inM.length + '</td><td class="n strong">' + hrsTxt(inM.reduce((a, x) => a + E.calloutHours(x), 0)) + '</td></tr>';
    }).join('') + '</tbody></table></div><p class="note">Bu saatler fazla mesai bakiyesine eklenmez. Belgeler → <b>Fazla çalışma puantaj cetveli</b> ay ay bu kayıtlarla, gün gün doldurulur.</p></section>';
  return h;
}
/* Acil çağrı kaydı. Personel kendi adına, dokunduğu gün için (onaysız) kaydeder; yönetici (admin: true)
   herhangi bir personel ve gün için ekler. Karşılık (Fazla mesai / Ücret) seçimi zorunludur. */
function calloutModal(date, { admin = false } = {}) {
  const c = cfg(), staff = (c.people || []).filter(p => p.active !== false);
  const firstPid = admin ? (staff[0] && staff[0].id) || '' : me.personId;
  const mineOn = (pid, d) => E.personCallouts(callouts(), pid).filter(x => x.start.slice(0, 10) === d);
  const listHtml = (pid, d) => { const l = mineOn(pid, d); return l.length ? '<div class="det-list">' + l.map(x => '<p>' + ic('check', 'inline') + ' ' + calloutSpan(x) + ' · <b>' + hrsTxt(E.calloutHours(x)) + '</b>' + (E.calloutPay(x) ? ' · ' + E.CALLOUT_PAY[E.calloutPay(x)] : '') + (x.note ? ' · ' + esc(x.note) : '') + '</p>').join('') + '</div>' : ''; };
  modal({
    title: admin ? 'Acil çağrı ekle' : 'Acil çağrı · ' + E.fmtDateLong(date),
    body: '<p class="muted">' + (admin ? 'Personelin nöbet dışında çağrıldığı aralığı girin. Kayıt çizelgede görünmez; Fazla mesai sayfasındaki <b>Acil çağrılmalar</b> listesine eklenir.' : 'Yönetici tarafından nöbet dışında çağrıldıysanız çalıştığınız saat aralığını girin. Kayıt çizelgede görünmez; <b>Bakiyem → Acil çağrılmalar</b>\'da listelenir.') + '</p>' +
      '<div data-co-list>' + listHtml(firstPid, date) + '</div>' +
      '<form class="form" id="co-form">' +
      (admin ? '<div class="row2">' + field('Personel', '<select name="pid" required>' + staff.map(p => '<option value="' + esc(p.id) + '">' + esc(E.fullName(p)) + '</option>').join('') + '</select>') +
        field('Başlangıç günü', '<input type="date" name="sd" required value="' + date + '">') + '</div>' : '') +
      '<div class="row2">' + field('Başlangıç saati' + (admin ? '' : ' · ' + E.fmtDate(date)), '<input type="time" name="st" required value="22:00">') +
      field('Bitiş saati', '<input type="time" name="et" required value="08:00">') + '</div>' +
      field('Bitiş günü', '<input type="date" name="ed" required value="' + E.addDays(date, 1) + '" min="' + date + '" max="' + E.addDays(date, 2) + '">', 'Gece yarısını geçtiyse ertesi gün; saatlere göre kendiliğinden ayarlanır.') +
      field('Açıklama', '<input name="note" maxlength="200" placeholder="İsteğe bağlı, ör. Yoğun yağış">') +
      '<fieldset class="pay-pick"><legend>Karşılığı <em>(zorunlu)</em></legend>' +
        Object.keys(E.CALLOUT_PAY).map(v => '<label><input type="radio" name="pay" value="' + v + '"><span><b>' + E.CALLOUT_PAY[v] + '</b><small>' + (v === 'izin' ? 'Saatler fazla mesai bakiyesine eklenir' : 'Bakiyeye eklenmez; ücret puantajına ve bildirim formuna girer') + '</small></span></label>').join('') +
      '</fieldset>' +
      '<p class="cap-note" data-co-sum></p></form>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="co-form">' + ic('check') + 'Kaydet</button>',
    onMount(el, close) {
      const f = $('#co-form', el), E_ = f.elements;
      const pid = () => admin ? E_.pid.value : me.personId, day = () => admin ? E_.sd.value : date;
      const rec = () => ({ personId: pid(), start: day() + 'T' + E_.st.value, end: E_.ed.value + 'T' + E_.et.value, note: E_.note.value.trim(), pay: (f.querySelector('[name=pay]:checked') || {}).value || '' });
      let auto = true;
      const sync = e => {
        if (e && e.target === E_.ed) auto = false;
        if (admin && e && (e.target === E_.sd || e.target === E_.pid)) {
          if (e.target === E_.sd) { auto = true; E_.ed.min = day(); E_.ed.max = E.addDays(day(), 2); }
          $('[data-co-list]', el).innerHTML = day() ? listHtml(pid(), day()) : '';
        }
        if (auto && day() && E_.st.value && E_.et.value) E_.ed.value = E_.et.value > E_.st.value ? day() : E.addDays(day(), 1);
        const h = E.calloutHours(rec());
        $('[data-co-sum]', el).innerHTML = ic('alert') + '<span>' + (h > 0 && h <= E.CALLOUT_MAX_HOURS ? calloutSpan(rec()) + ' · <b>' + hrsTxt(h) + '</b>' : 'Bitiş, başlangıçtan sonra olmalı (en fazla ' + E.CALLOUT_MAX_HOURS + ' saat).') + '</span>';
      };
      f.addEventListener('input', sync); f.addEventListener('change', sync); sync();
      f.onsubmit = async e => {
        e.preventDefault();
        const r = rec();
        if (!r.personId) { toast('Personel seçin.', 'err'); return; }
        if (!E.calloutValid(r)) { toast('Bitiş, başlangıçtan sonra olmalı (en fazla ' + E.CALLOUT_MAX_HOURS + ' saat).', 'err'); return; }
        if (!r.pay) { toast('Karşılığını seçin: Fazla mesai ya da Ücret.', 'err'); $('.pay-pick', el).classList.add('need'); return; }
        if (E.personCallouts(callouts(), r.personId).some(x => x.start < r.end && r.start < x.end)) { toast('Bu aralık ' + (admin ? 'bu personelin' : 'daha önce kaydettiğiniz') + ' bir acil çağrıyla çakışıyor.', 'err'); return; }
        if (!r.note) delete r.note;
        try { await run(() => store.createCallout({ ...r, hours: E.calloutHours(r) }), 'Acil çağrı kaydedildi · ' + hrsTxt(E.calloutHours(r)) + ' · ' + E.CALLOUT_PAY[r.pay]); close(); } catch (err) { /* bildirildi */ }
      };
    }
  });
}
/* İzin süresi: saatlik izinde saat, diğerlerinde gün (hafta sonu ve tatiller dahil). */
const spanTxt = l => E.isHourly(l) ? num(+l.hours) + ' saat' : E.leaveCalendarDays(l) + ' gün';
/* Aralıkta resmi tatil varsa yıllık izinden kaç gün düştüğü yazılır. */
const annualNote = l => {
  if (E.isHourly(l) || !E.leaveType(cfg(), l.type).annual) return '';
  const n = E.annualLeaveDays(cfg(), l);
  return n === E.leaveCalendarDays(l) ? '' : ' · yıllık izinden ' + num(n, 1) + ' gün düşer (resmi tatil hariç)';
};
const spanDates = l => E.fmtDate(l.from) + (E.isHourly(l) ? '' : ' – ' + E.fmtDate(l.to)) + '<small>' + spanTxt(l) + annualNote(l) + (E.isHourly(l) ? ' · nöbet içinde saatlik' : '') + '</small>';
/* İzin formlarında "Süre" seçimi: gün aralığı ya da nöbet günü içinde saatlik izin.
   Saatlik izin yalnızca "Fazla mesaiden düşer" işaretli türlerle verilir ve bakiyeden saat olarak düşer. */
const otTypeIds = () => (cfg().leaveTypes || []).filter(t => t.overtime).map(t => t.id);
function spanFields(l) {
  if (!otTypeIds().length) return '';
  const h = E.isHourly(l);
  return '<div class="row2">' + field('Süre', '<select name="span"><option value="day"' + (h ? '' : ' selected') + '>Gün (tarih aralığı)</option><option value="hour"' + (h ? ' selected' : '') + '>Saatlik (nöbet günü içinde)</option></select>') +
    field('Kaç saat?', '<input type="number" name="hours" min="0.5" max="24" step="0.5" value="' + (h ? +l.hours : 3) + '">') + '</div>';
}
function bindSpan(f) {
  const span = f.elements.span;
  if (!span) return () => false;
  const sync = () => {
    const hour = span.value === 'hour', ids = otTypeIds(), type = f.elements.type;
    f.elements.hours.closest('.field').style.display = hour ? '' : 'none';
    f.elements.to.closest('.field').style.display = hour ? 'none' : '';
    f.elements.from.closest('.field').firstChild.textContent = hour ? 'Nöbet günü' : 'Başlangıç';
    [...type.options].forEach(o => { o.disabled = hour && !ids.includes(o.value); });
    if (hour && !ids.includes(type.value)) type.value = ids[0];
    if (hour) f.elements.to.value = f.elements.from.value;
  };
  span.addEventListener('change', sync); f.elements.from.addEventListener('input', sync); sync();
  return () => span.value === 'hour';
}
/* Fazla mesai izni girilirken: kalan bakiye ve bu iznin düşeceği saat (düzenlenen izin hariç tutulur). */
function overtimeUseNote(pid, x, editingId) {
  const c = cfg(), L = E.overtimeLedger(c, data.schedules, pid, callouts());
  if (!L) return '';
  const prev = editingId ? L.uses.filter(u => u.leave.id === editingId).reduce((a, u) => a + u.hours, 0) : 0;
  const left = L.balance + prev, cost = E.isHourly(x) ? +x.hours : E.overtimeCharge(c, data.schedules, { ...x, personId: pid }).debitHours;
  return 'Fazla mesai bakiyesi ' + hrsTxt(left) + ' (' + wdEq(left) + '); bu izin ' + hrsTxt(cost) + ' (' + wdEq(cost) + ') düşer, kalan ' + hrsTxt(left - cost) + ' (' + (left - cost < 0 ? '−' : '') + wdEq(left - cost) + ').' + (left - cost < 0 ? ' Bakiye yetmiyor.' : '');
}
function overtimePanel(people, annual) {
  const c = cfg(), H = E.monthlyHoursOf(c);
  if (!H || !people.length) return '';
  const otTypes = (c.leaveTypes || []).filter(t => t.overtime);
  const rows = people.map(p => ({ p, L: E.overtimeLedger(c, data.schedules, p.id, callouts()) })).filter(x => x.L);
  let h = '<section class="panel"><h2>Fazla mesai bakiyesi</h2>';
  if (!rows.length) return h + '<p class="muted">Henüz bakiye yok. Bakiye, kesinleşip bakiyeye aktarılan aylardan hesaplanır.</p></section>';
  h += '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th title="Bakiyeye aktarılan aylarda tutulan saat − yasal çalışma süresi (iş günü × 8) + acil çağrılar">Biriken Saat</th><th title="Biriken içindeki acil çağrı saatleri">Acil çağrı</th><th title="Fazla mesai izni olarak kullanılan">Kullanılan Saat</th><th>Kalan Saat</th><th title="Kanunda her 8 saat 1 iş günü sayılır: 24 saat = 3 iş günü">Hakedilen Fazla Çalışma Gün Sayısı</th>' + (annual ? '<th title="Kalan / hak (gün); kalan izin sonraki yıla devreder">Yıllık izin (kalan)</th>' : '') + '</tr></thead><tbody>' +
    rows.map(({ p, L }) => {
      const tip = L.months.map(m => E.monthLabel(m.ym) + ': ' + (m.hours + dutyH(m)) + (dutyH(m) ? ' (' + dutyTxt(m) + ')' : '') + ' / ' + num(m.target, 1) + ' sa (' + (m.diff >= 0 ? '+' : '') + num(m.diff, 1) + ')').join('\n') + (L.callHours ? '\nAcil çağrı: +' + num(L.callHours, 1) + ' sa' : '');
      return '<tr><td>' + pname(p) + (isAdmin() ? '<button class="icon-btn adj-btn" data-act="ot-edit" data-pid="' + p.id + '" title="Bakiye gir" aria-label="' + esc(E.fullName(p)) + ' için bakiye gir">' + ic('plus') + '</button>' : '') + '</td><td class="n" title="' + esc(tip) + '">' + bal(L.earned) + '</td><td class="n">' + (L.callHours ? hrsTxt(L.callHours) : '<span class="faint">–</span>') + '</td><td class="n">' + (L.used ? hrsTxt(L.used) + ' <small class="muted">(' + (L.uses.some(u => u.days) ? L.uses.reduce((a, u) => a + u.days, 0) + ' nöbet · ' : '') + wdEq(L.used) + ')</small>' : '<span class="faint">–</span>') + '</td>' +
        '<td class="n strong">' + (L.balance < 0 ? '<span class="bal minus">' + hrsTxt(L.balance) + '</span>' : hrsTxt(L.balance)) + '</td><td class="n strong wd">' + (L.balance ? (L.balance < 0 ? '−' : '') + wdEq(L.balance) : '<span class="faint">–</span>') + '</td>' +
        (annual ? '<td class="n">' + E.annualStatus(c, p.id, +today.slice(0, 4)).map(a => a.year + ': ' + (a.right ? (a.left < 0 ? '<span class="bal minus">' + num(a.left, 1) + '</span>' : '<b>' + num(a.left, 1) + '</b>') + ' / ' + num(a.right, 1) : '–')).join('<br>') + '</td>' : '') + '</tr>';
    }).join('') + '</tbody></table></div>' +
    '<p class="note">Yönetici, isimlerin yanındaki + ikonuyla bakiye girebilir. 24 saat 1 gün (bir nöbet) eder; kanunda her 8 saat 1 iş günü sayıldığından 24 saat 3 iş günü izne karşılık gelir. Bir nöbetlik fazla mesai izni bakiyeden 24 saat, yani 3 iş günü düşer; nöbet içindeki saatlik izinlerde onaylanan saat kadar düşer.</p></section>';
  return h;
}
/* ---- Kesinleşen ayları bakiyeye aktarma ----
   Aylar bakiyeye kendiliğinden yazılmaz: kesinleşen her ay burada listelenir ve yönetici çizelgenin o anki son
   haliyle aktarır. Ay içinde zaruri bir değişiklik olursa "Yeniden aktar" ile güncel hali yazılır ya da "Geri al"
   ile kaldırılır. Kayıtlar açıklamalıdır; personel de nedenini Bakiyem → Hareketler'de görür. */
function monthTransferPanel() {
  if (!isAdmin()) return '';
  const c = cfg(), start = E.hoursStartOf(c);
  const doneYm = new Set((c.overtimeAdjustments || []).filter(a => a.source === 'month').map(a => a.month));
  const months = Object.keys(data.schedules).filter(m => data.schedules[m] && (data.schedules[m].status === 'final' || doneYm.has(m))).sort().reverse();
  if (!months.length) return '';
  return '<section class="panel"><h2>' + ic('cal') + 'Ayları bakiyeye aktar</h2>' +
    '<p class="muted">Kesinleşen her ay buraya gelir. Ayın farkı (tutulan saat − yasal süre) siz aktarana kadar bakiyeye yazılmaz; aktarırken çizelgenin <b>son hali</b> kullanılır. Ay içinde zaruri bir değişiklik olursa önce çizelgeye işleyin, sonra <b>Yeniden aktar</b> ya da <b>Geri al</b> deyin. ' + E.monthLabel(start) + ' öncesindeki aylarda o ay kullanılan fazla mesai izinleri de farktan düşülür. Her kişiye açıklamalı bir kayıt eklenir; personel de nedenini görür.</p>' +
    '<div class="mt-list">' + months.map(m => {
      const st = E.monthSettlement(c, data.schedules, m), n = st.done.length, last = n ? st.done[st.done.length - 1] : null;
      const info = n ? 'Aktarıldı · ' + esc(last.by || '') + (last.at ? ' · ' + new Date(last.at).toLocaleDateString('tr-TR') : '') + (st.stale ? ' · <span class="err-text">çizelge aktarımdan sonra değişti</span>' : '') + (st.final ? '' : ' · <span class="err-text">çizelge artık taslak</span>')
        : 'Kesinleşmiş · henüz aktarılmadı';
      return '<div class="mt-row"><span class="mt-m"><b>' + E.monthLabel(m) + '</b><small>' + info + '</small></span>' +
        (n ? '<span class="mt-state ok">' + ic('check') + 'Aktarıldı</span>' +
          (st.stale && st.final ? '<button class="btn sm primary" data-act="ot-month" data-ym="' + m + '">Yeniden aktar</button>' : '<button class="btn sm ghost" data-act="ot-month" data-ym="' + m + '">Görüntüle</button>') +
          '<button class="btn sm ghost danger-h" data-act="ot-month-undo" data-ym="' + m + '">Geri al</button>'
          : '<button class="btn sm primary" data-act="ot-month" data-ym="' + m + '">Önizle ve aktar</button>') + '</div>';
    }).join('') + '</div></section>';
}
function monthTransferModal(ym) {
  const c = cfg(), st = E.monthSettlement(c, data.schedules, ym);
  if (!st) return;
  const done = st.done.length > 0, redo = done && st.stale, view = done && !redo, rows = st.rows;
  const sg = v => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), 1) + ' sa';
  const prevOf = pid => st.done.filter(a => a.personId === pid).reduce((n, a) => n + (+a.hours || 0), 0);
  // Şimdiki bakiye; yeniden aktarımda bu ayın eski kaydı çıkarılıp yenisi eklenir.
  const now = r => { const L = E.overtimeLedger(c, data.schedules, r.person.id, callouts()); return L ? L.balance : 0; };
  const lead = view ? '<p class="lead">' + st.label + ' farkı bakiyelere aktarıldı. Kayıtlar aşağıda; çizelge sonradan değişirse burada <b>Yeniden aktar</b> çıkar.</p>'
    : redo ? '<p class="lead">' + st.label + ' çizelgesi aktarımdan sonra değişti. Eski kayıtlar kaldırılıp çizelgenin <b>son hali</b> aktarılacak: ' + num(st.workdays.days) + ' iş günü × 8 = <b>' + num(st.workdays.hours) + ' saat</b> yasal süre.</p>'
    : '<p class="lead">' + st.label + ': ' + num(st.workdays.days) + ' iş günü × 8 = <b>' + num(st.workdays.hours) + ' saat</b> yasal çalışma süresi. Aşağıdaki farklar çizelgenin son haliyle kişilerin <b>mevcut bakiyesine</b> eklenecek ya da düşülecek.</p>';
  const cols = 5 + (redo ? 1 : 0) + (view ? 0 : 1);
  const body = lead + (st.final || view ? '' : '<p class="err-text">' + st.label + ' çizelgesi kesinleşmemiş. Aktarmadan önce Çizelge sayfasından kesinleştirin.</p>') +
    '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Personel</th><th>Nöbet</th><th>Saat</th><th>Yasal süre</th><th>Bakiyeye</th>' + (redo ? '<th>Önce aktarılan</th>' : '') + (view ? '' : '<th>Şimdiki → yeni bakiye</th>') + '</tr></thead><tbody>' +
    rows.map(r => {
      const cur = now(r), prev = redo ? prevOf(r.person.id) : 0;
      return '<tr><td>' + pname(r.person) + '</td><td class="n">' + r.shifts + '</td><td class="n">' + num(r.shiftHours + dutyH(r)) + (dutyH(r) ? ' <small class="muted">(' + dutyTxt(r) + ')</small>' : '') + '</td><td class="n">' + num(r.required) + (r.required !== st.workdays.hours ? ' <small class="muted">(' + num(r.required / 8) + ' gün)</small>' : '') + '</td>' +
        '<td class="n"><span class="ot-diff ' + (r.hours < 0 ? 'neg' : 'pos') + '">' + (r.hours ? sg(r.hours) : '0') + '</span>' + (r.otHours ? '<small class="muted" title="O ay kullanılan fazla mesai izni"> (izin ' + sg(-r.otHours) + ')</small>' : '') + '</td>' +
        (redo ? '<td class="n">' + (Math.abs(prev - r.hours) > 1e-6 ? '<s class="muted">' + sg(prev) + '</s>' : '<span class="faint">aynı</span>') + '</td>' : '') +
        (view ? '' : '<td class="n">' + num(cur, 1) + ' → <b>' + num(cur - prev + r.hours, 1) + '</b> sa</td>') + '</tr>' +
        '<tr class="mt-note"><td colspan="' + cols + '">' + ic('edit') + '<span>' + esc(sentenceCase(r.note)) + '</span></td></tr>';
    }).join('') + '</tbody></table></div>' +
    (view ? '' : '<p class="note">Açıklamalar kişilerin bakiye hareketlerinde görünür. Yanlış aktarırsanız <b>Geri al</b> ile bu ayın kayıtları birlikte kaldırılır. Acil çağrılar zaten bakiyede sayıldığı için buraya eklenmez.</p>');
  modal({ title: st.label + ' · Bakiyeye aktar', wide: true, body,
    foot: '<button class="btn ghost" data-close>' + (view ? 'Kapat' : 'Vazgeç') + '</button>' + (view ? '' : '<button class="btn primary" data-ok' + (st.final ? '' : ' disabled') + '>' + ic('check') + (redo ? 'Son haliyle yeniden aktar' : 'Bakiyelere aktar') + '</button>'),
    onMount(el, close) {
      const ok = $('[data-ok]', el);
      if (!ok) return;
      ok.onclick = async () => {
        try {
          await saveCfg(cc => {
            const fresh = E.monthSettlement(cc, data.schedules, ym);
            if (!fresh || !fresh.final) { const er = new Error(st.label + ' çizelgesi kesinleşmemiş.'); er.local = true; throw er; }
            if (fresh.done.length && !redo) { const er = new Error(st.label + ' zaten aktarılmış.'); er.local = true; throw er; }
            const at = Date.now();
            cc.overtimeAdjustments = (cc.overtimeAdjustments || []).filter(a => !(a.source === 'month' && a.month === ym))
              .concat(E.settlementRecords(fresh, { by: me.displayName, at }).map(a => ({ id: uid(), ...a, note: sentenceCase(a.note) })));
          }, st.label + (redo ? ' son haliyle yeniden aktarıldı' : ' farkı bakiyelere aktarıldı'));
          close();
        } catch (err) { if (err && err.local) toast(err.message, 'err'); }
      };
    }
  });
}
/* Saat ya da gün girişi: "72", "72 saat", "+3 gün", "3g", "-1,5 gün". Gün = bir nöbet (24 saat).
   Birim yazılmamışsa seçilen birim kullanılır. Döner: saat ya da null. */
function parseOtAmount(text, unit, dayH) {
  const m = /^\s*([+-]?)\s*(\d+(?:[.,]\d+)?)\s*(saat|sa|s|h|gün|gun|g|d)?\s*$/i.exec(String(text || '').toLocaleLowerCase('tr'));
  if (!m) return null;
  const n = parseFloat(m[2].replace(',', '.')) * (m[1] === '-' ? -1 : 1);
  const u = m[3] ? (/^(gün|gun|g|d)$/.test(m[3]) ? 'day' : 'hour') : unit;
  return { hours: u === 'day' ? n * dayH : n, signed: !!m[1] };
}
/* Saat karşılıkları: 24 saat = 1 gün (bir nöbet); kanunda her 8 saat = 1 iş günü.
   Ör. 24 saatlik bakiye 1 nöbetlik ya da 3 iş günü izin eder; 1 nöbet izni 3 iş günü düşer. */
const IS_GUNU = 8;
const wdEq = h => num(Math.abs(+h || 0) / IS_GUNU, 2) + ' gün';
/* Sayfalı liste: satırlar bir kez yazılır, sayfa düğmeleri yalnızca görünürlüğü değiştirir. */
function pagedList(cls, size, rows) {
  const pages = Math.ceil(rows.length / size);
  const body = rows.map((r, i) => i < size ? r : r.replace(/^<(\w+)/, '<$1 hidden')).join('');
  if (pages <= 1) return '<div class="' + cls + '">' + body + '</div>';
  return '<div class="pager-box" data-size="' + size + '" data-page="0"><div class="' + cls + '">' + body + '</div>' +
    '<nav class="pager" aria-label="Sayfalar"><button type="button" class="btn sm ghost" data-pg="-1" disabled aria-label="Önceki sayfa">' + ic('left') + '</button>' +
    '<span class="pg-txt">1 / ' + pages + ' <small class="muted">· ' + rows.length + ' kayıt</small></span>' +
    '<button type="button" class="btn sm ghost" data-pg="1" aria-label="Sonraki sayfa">' + ic('right') + '</button></nav></div>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('.pager [data-pg]');
  if (!b) return;
  const box = b.closest('.pager-box'), size = +box.dataset.size, items = [...box.firstElementChild.children], pages = Math.ceil(items.length / size);
  const pg = Math.max(0, Math.min(pages - 1, +box.dataset.page + +b.dataset.pg));
  box.dataset.page = pg;
  items.forEach((x, i) => { x.hidden = Math.floor(i / size) !== pg; });
  $('[data-pg="-1"]', box).disabled = pg === 0; $('[data-pg="1"]', box).disabled = pg === pages - 1;
  $('.pg-txt', box).innerHTML = (pg + 1) + ' / ' + pages + ' <small class="muted">· ' + items.length + ' kayıt</small>';
});
/* Elle girilen bakiye düzeltmeleri. Eski kayıtlarda id olmayabilir; o zaman içerikten anahtar üretilir. */
/* Açıklama yazım kuralı: cümle başı büyük, gerisi küçük (Türkçe); virgül ve noktadan sonra bir boşluk,
   noktalama öncesinde boşluk yok; nokta / ünlem / soru işaretinden sonra gelen harf büyük.
   Rakamlar arasındaki virgül ve nokta (1,5 · 26.11.2026) olduğu gibi kalır. Harf ya da rakam içermeyen metin boş sayılır. */
function sentenceCase(text) {
  let t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!/[\p{L}\d]/u.test(t)) return '';
  const digitsAround = (all, i) => /\d/.test(all[i - 1] || '') && /\d/.test(all[i + 1] || '');
  t = t.toLocaleLowerCase('tr')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/[,;:](?=\S)/g, (m, i, all) => digitsAround(all, i) ? m : m + ' ')
    .replace(/[.!?](?=[^\s.!?)\]"'])/g, (m, i, all) => digitsAround(all, i) ? m : m + ' ')
    .replace(/^[,.;:!?\s]+/, '')
    .replace(/\s+/g, ' ').trim();
  const up = c => c.toLocaleUpperCase('tr');
  /* Cümlenin ilk karakteri (açılış parantezi / tırnak hariç) harfse büyütülür; rakamla başlıyorsa dokunulmaz. */
  t = t.replace(/^([("'[]*)(\p{L})/u, (m, a, b) => a + up(b));
  return t.replace(/([.!?]\s+)([("'[]*)(\p{L})/gu, (m, a, b, c) => a + b + up(c));
}
const adjNote = a => sentenceCase(a && a.note) || 'Bakiye düzeltmesi';
const adjKey = a => a.id || ('k' + (a.at || 0) + '|' + (a.note || '') + '|' + a.hours);
const adjAmt = (h, dayH) => ((+h || 0) >= 0 ? '+' : '−') + num(Math.abs(+h || 0), 1) + ' sa · ' + wdEq(h);
const adjWhen = a => [a.at ? new Date(a.at).toLocaleDateString('tr-TR') : '', a.by || '', a.editedAt ? 'düzenlendi ' + new Date(a.editedAt).toLocaleDateString('tr-TR') : ''].filter(Boolean).join(' · ');
/* Açıklama alanının altında, kaydedilince nasıl görüneceğini gösterir. */
function notePreview(f) {
  const out = $('[data-note-prev]', f), base = out.innerHTML;
  const upd = () => { const raw = f.elements.note.value, t = sentenceCase(raw); out.innerHTML = t && t !== raw.trim() ? 'Şöyle kaydedilecek: <b>' + esc(t) + '</b>' : base; };
  f.elements.note.addEventListener('input', upd); upd();
}
function adjListHtml(list, dayH, admin) {
  return pagedList('adj-list', 5, list.slice().sort((a, b) => (b.at || 0) - (a.at || 0)).map(a => {
    const k = esc(adjKey(a)), pos = (+a.hours || 0) >= 0;
    return '<div class="adj-row ' + (pos ? 'pos' : 'neg') + '"><span class="adj-dot">' + ic(pos ? 'tup' : 'tdn') + '</span><span class="adj-t"><b>' + esc(adjNote(a)) + '</b><small>' + esc(adjWhen(a)) + '</small></span>' +
      '<span class="adj-h"><b>' + (pos ? '+' : '−') + num(Math.abs(+a.hours || 0), 1) + ' sa</b><small>' + wdEq(a.hours) + '</small></span>' +
      (admin ? '<span class="adj-act"><button type="button" class="icon-btn" data-adj-edit="' + k + '" title="Düzenle" aria-label="Düzeltmeyi düzenle">' + ic('edit') + '</button><button type="button" class="icon-btn danger-h" data-adj-del="' + k + '" title="Sil" aria-label="Düzeltmeyi sil">' + ic('trash') + '</button></span>' : '') + '</div>';
  }));
}
function adjEditModal(a, dayH, done) {
  const key = adjKey(a);
  modal({ title: 'Düzeltmeyi düzenle',
    body: '<form class="form" id="adj-form">' +
      field('Açıklama', '<input name="note" required maxlength="160" value="' + esc(sentenceCase(a.note)) + '">', '<span data-note-prev>Personel bu açıklamayı bakiye hareketlerinde görür.</span>') +
      '<div class="row2">' + field('Miktar', '<input name="amount" required inputmode="decimal" autocomplete="off" value="' + ((+a.hours || 0) >= 0 ? '+' : '-') + String(Math.abs(+a.hours || 0)).replace('.', ',') + '">', 'Artı ekler, eksi düşer. Ör. +72, -6, +3 gün.') +
      field('Birim', '<select name="unit"><option value="hour">Saat</option><option value="day">Gün</option></select>') + '</div>' +
      '<div id="adj-prev" class="calc muted"></div></form>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="adj-form">Kaydet</button>',
    onMount(el, close) {
      const f = $('#adj-form', el);
      const read = () => { const v = Object.fromEntries(new FormData(f)), r = parseOtAmount(v.amount, v.unit, dayH); return r ? Math.round(r.hours * 100) / 100 : null; };
      const prev = () => { const h = read(); $('#adj-prev', el).innerHTML = h == null ? 'Anlaşılmadı. Ör. <b>+72</b>, <b>-6</b>, <b>+3 gün</b>.' : '<p>Eski: ' + adjAmt(a.hours, dayH) + '</p><div class="ot-conv">' + hdTxt(h, dayH) + '</div>'; };
      f.addEventListener('input', prev); f.addEventListener('change', prev); prev(); notePreview(f);
      f.onsubmit = async e => {
        e.preventDefault();
        const h = read(), note = sentenceCase(f.elements.note.value);
        if (!note) { toast('Açıklama yazın.', 'err'); return; }
        if (h == null) { toast('Miktarı saat ya da gün olarak girin (ör. +72 ya da -1 gün).', 'err'); return; }
        if (!h) { toast('Miktar sıfır olamaz; kaydı kaldırmak için silin.', 'err'); return; }
        try {
          await saveCfg(c => {
            const i = (c.overtimeAdjustments || []).findIndex(x => adjKey(x) === key);
            if (i < 0) { const er = new Error('Düzeltme bulunamadı; başka biri değiştirmiş olabilir.'); er.local = true; throw er; }
            c.overtimeAdjustments[i] = { ...c.overtimeAdjustments[i], id: c.overtimeAdjustments[i].id || uid(), note, hours: h, editedBy: me.displayName, editedAt: Date.now() };
          }, 'Düzeltme güncellendi');
          close(); done();
        } catch (err) { if (err && err.local) toast(err.message, 'err'); /* diğerleri bildirildi */ }
      };
    }
  });
}
const hdTxt = (h, dayH) => '<b>' + num(h, 1) + ' <small>saat</small></b><b>' + num(h / dayH, 2) + ' <small>gün</small></b><b>' + num(h / IS_GUNU, 2) + ' <small>iş günü</small></b>';
function overtimeBalanceModal(pid) {
  const p = E.person(cfg(), pid), ledger = E.overtimeLedger(cfg(), data.schedules, pid, callouts()), dayH = hrsOf();
  modal({ title: E.fullName(p) + ' · Fazla mesai bakiyesi',
    body: '<p>Mevcut bakiye:</p><div class="ot-conv">' + hdTxt(ledger.balance, dayH) + '</div>' +
      '<form class="form" id="ot-form">' +
      field('İşlem', '<select name="mode"><option value="add">Bakiyeye ekle / çıkar</option><option value="set">Toplam bakiyeyi belirle</option></select>') +
      '<div class="row2">' + field('Miktar', '<input name="amount" required inputmode="decimal" autocomplete="off" placeholder="Ör. 72 ya da +3 gün">', 'Saat ya da gün yazabilirsiniz: 72, 72 saat, +3 gün, -1 gün. 1 gün = ' + dayH + ' saat (bir nöbet).') +
      field('Birim', '<select name="unit"><option value="hour">Saat</option><option value="day">Gün</option></select>') + '</div>' +
      '<div id="ot-prev" class="calc muted"></div>' +
      field('Açıklama', '<input name="note" required maxlength="160" placeholder="Ör. Sistem öncesinden kalan 10 nöbet">', '<span data-note-prev>Personel bu açıklamayı bakiye hareketlerinde görür.</span>') + '</form>' + (ledger.manual.length ? '<h3 class="adj-head">Girilen düzeltmeler <small class="muted">· personel de bu açıklamaları görür</small></h3>' + adjListHtml(ledger.manual, dayH, true) : ''),
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="ot-form">Kaydet</button>',
    onMount(el, close) {
      const f = $('#ot-form', el);
      const read = () => {
        const v = Object.fromEntries(new FormData(f)), a = parseOtAmount(v.amount, v.unit, dayH);
        if (!a) return null;
        const total = v.mode === 'set' && !a.signed ? a.hours : ledger.balance + a.hours;
        return { delta: total - ledger.balance, total, entered: a.hours };
      };
      const prev = () => {
        const out = $('#ot-prev', el), r = read();
        if (!String(f.elements.amount.value).trim()) { out.innerHTML = ''; return; }
        if (!r) { out.innerHTML = 'Anlaşılmadı. Ör. <b>72</b>, <b>72 saat</b>, <b>+3 gün</b>.'; return; }
        out.innerHTML = '<p>Girilen:</p><div class="ot-conv">' + hdTxt(r.entered, dayH) + '</div><p>Yeni bakiye:</p><div class="ot-conv">' + hdTxt(r.total, dayH) + '</div>';
      };
      f.addEventListener('input', prev); f.addEventListener('change', prev); notePreview(f);
      /* Girilen düzeltmeyi düzenle / sil; ardından pencere güncel bakiyeyle yeniden açılır. */
      const reopen = () => { close(); overtimeBalanceModal(pid); };
      el.addEventListener('click', async e => {
        const b = e.target.closest('[data-adj-edit],[data-adj-del]');
        if (!b) return;
        const key = b.dataset.adjEdit || b.dataset.adjDel, a = ledger.manual.find(x => adjKey(x) === key);
        if (!a) return;
        if (b.dataset.adjEdit) { adjEditModal(a, dayH, reopen); return; }
        if (!(await confirmBox('Düzeltme silinsin mi?', '<b>' + esc(adjNote(a)) + '</b> · ' + adjAmt(a.hours, dayH) + '<br>Silinince bu miktar bakiyeden çıkar ve personelin hareketlerinden kalkar.', 'Sil', true))) return;
        try { await saveCfg(c => { c.overtimeAdjustments = (c.overtimeAdjustments || []).filter(x => adjKey(x) !== key); }, 'Düzeltme silindi'); reopen(); } catch (err) { /* bildirildi */ }
      });
      f.onsubmit = async e => {
        e.preventDefault();
        const r = read(), note = sentenceCase(f.elements.note.value);
        if (!note) { toast('Açıklama yazın.', 'err'); return; }
        if (!r) { toast('Miktarı saat ya da gün olarak girin (ör. 72 ya da +3 gün).', 'err'); return; }
        if (Math.abs(r.delta) < 1e-9) { toast('Bakiye değişmiyor.', 'warn'); return; }
        try { await saveCfg(c => { const current = E.overtimeLedger(c, data.schedules, pid, callouts()).balance; (c.overtimeAdjustments = c.overtimeAdjustments || []).push({ id: uid(), personId: pid, hours: Math.round((r.total - current) * 100) / 100, note, by: me.displayName, at: Date.now() }); }, 'Fazla mesai bakiyesi kaydedildi · ' + hrsTxt(r.total) + ' (' + num(r.total / dayH, 2) + ' gün)'); close(); } catch (err) { /* bildirildi */ }
      };
    }
  });
}

/* ---- İzin talepleri ---- */
const REQ_STATUS = { pending: ['Onay bekliyor', 'draft'], approved: ['Onaylandı', 'ok'], rejected: ['Reddedildi', 'rej'] };
function shiftsBetween(pid, from, to) {
  const c = cfg(), hits = [];
  Object.keys(data.schedules).forEach(m => { for (let d = 0; d < E.daysIn(m); d++) { const dt = E.dateOf(m, d); if (dt >= from && dt <= to && (c.posts || []).some(p => E.dayList(data.schedules[m], p.id, d).includes(pid))) hits.push(E.fmtDate(dt)); } });
  return hits;
}
/* Fazla mesaiden düşen talep bakiyeyi aşıyorsa { need, left }; yetiyorsa ya da bakiyeden düşmüyorsa null. Aşan talep onaylanamaz. */
function otShortage(r) {
  const c = cfg();
  if (!E.leaveType(c, r.type).overtime || !E.person(c, r.personId)) return null;
  const L = E.overtimeLedger(c, data.schedules, r.personId, callouts()), left = L ? L.balance : 0;
  const need = E.isHourly(r) ? +r.hours : E.overtimeCharge(c, data.schedules, r).debitHours;
  return left < need ? { need, left } : null;
}
function otShortageModal(r, s) {
  const c = cfg();
  modal({
    title: 'Fazla mesai bakiyesi yetersiz',
    body: '<p class="lead"><b>' + esc(E.fullName(E.person(c, r.personId))) + '</b> · ' + esc(E.leaveType(c, r.type).name) + ' · ' + E.fmtDate(r.from) + (E.isHourly(r) ? '' : ' – ' + E.fmtDate(r.to)) + '</p>' +
      '<p class="cap-note bad">' + ic('alert') + '<span>Bu izin için <b>' + hrsTxt(s.need) + '</b> gerekiyor, mevcut bakiye <b>' + hrsTxt(s.left) + '</b>. Eksik: <b>' + hrsTxt(s.need - s.left) + '</b>. Bakiye yetmediği için talep onaylanamaz.</span></p>',
    foot: '<button class="btn primary" data-close>Tamam</button>'
  });
}
/* Talebin tarihleriyle çakışan onaylı kayıtlar (izin ya da "çalışamam" günü). Bunlar durdukça talep onaylanamaz. */
const reqConflicts = r => E.isHourly(r) ? [] : (cfg().leaves || []).filter(l => l.personId === r.personId && !E.isHourly(l) && l.from <= r.to && l.to >= r.from).sort((a, b) => a.from.localeCompare(b.from));
/* Çakışan kayıtları listeler; yönetici seçtiklerini kaldırır ya da tek tek düzenler. Çakışma kalmayınca onay penceresine geçilir. */
function conflictModal(id) {
  const c = cfg(), r = data.requests.find(x => x.id === id), list = r ? reqConflicts(r) : [];
  if (!list.length) return;
  const reqOf = l => l.requestId && (data.requests || []).find(x => x.id === l.requestId);
  modal({
    title: 'Bu tarihlerde onaylı kayıt var', wide: true,
    body: '<p class="lead"><b>' + esc(E.fullName(E.person(c, r.personId))) + '</b> · ' + esc(E.leaveType(c, r.type).name) + ' talebi · ' + E.fmtDate(r.from) + ' – ' + E.fmtDate(r.to) + '</p>' +
      '<p class="muted">Aşağıdaki ' + list.length + ' kayıt talebin tarihleriyle çakıştığı için talep onaylanamıyor. Kaldırmak istediklerinizi işaretleyip kaydedin. Yalnızca tarihini ya da türünü değiştirmek için <b>Düzenle</b>’ye basın.</p>' +
      (list.length > 1 ? '<label class="check"><input type="checkbox" data-all> <span>Tümünü seç</span></label>' : '') +
      '<div class="leave-list">' + list.map(l => {
        const t = E.leaveType(c, l.type), q = reqOf(l), wider = l.from < r.from || l.to > r.to;
        return '<div class="leave-row req" style="--t:' + (t.color || '#888') + '"><label class="check lr-main"><input type="checkbox" data-drop="' + esc(l.id) + '"> <span>' + esc(t.name) + '</span></label><div class="lr-dates">' + spanDates(l) + '</div>' +
          '<div class="lr-note">' + esc(l.note || '') + '<small>' + (q ? (isAvail(q) ? 'Müsaitlik isteğinden; kaldırılırsa istek de silinir' : 'Onaylanan izin talebinden') : 'Yönetici tarafından girilmiş') + '</small>' +
          (wider ? '<small class="err-text">Talep dışındaki günleri de kapsıyor; kaldırılırsa tamamı silinir</small>' : '') +
          (t.overtime ? '<small>Kaldırılırsa ' + hrsTxt(E.overtimeLeaveHours(c, l)) + ' fazla mesai bakiyesine geri döner</small>' : '') + '</div>' +
          '<div class="lr-act"><button type="button" class="btn sm" data-fix="' + esc(l.id) + '">Düzenle</button></div></div>';
      }).join('') + '</div><p class="note">Bu kayıtlar yüzünden daha önce çizelgede yapılmış değişiklikler olduğu gibi kalır.</p>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn danger" data-save disabled>Seçilenleri kaldır ve kaydet</button>',
    onMount(el, close) {
      const boxes = $$('[data-drop]', el), save = $('[data-save]', el), all = $('[data-all]', el);
      const sync = () => { const n = boxes.filter(b => b.checked).length; save.disabled = !n; if (all) all.checked = n === boxes.length; };
      boxes.forEach(b => b.addEventListener('change', sync));
      if (all) all.addEventListener('change', () => { boxes.forEach(b => { b.checked = all.checked; }); sync(); });
      $$('[data-fix]', el).forEach(b => { b.onclick = () => { close(); leaveModal(b.dataset.fix); }; });
      save.onclick = async () => {
        const ids = boxes.filter(b => b.checked).map(b => b.dataset.drop), next = clone(cfg());
        const reqs = (next.leaves || []).filter(l => ids.includes(l.id)).map(reqOf).filter(q => q && isAvail(q)).map(q => q.id);
        next.leaves = (next.leaves || []).filter(l => !ids.includes(l.id));
        try { await run(() => store.revokeRequests([...new Set(reqs)], next), ids.length + ' kayıt kaldırıldı'); } catch (e) { return; /* bildirildi */ }
        close();
        /* Canlı veri bu ekrana yansıyınca devam et. */
        for (let i = 0; i < 30 && (cfg().leaves || []).some(l => ids.includes(l.id)); i++) await new Promise(res => setTimeout(res, 100));
        if (!reqConflicts(r).length) approveRequest(id);
      };
    }
  });
}
function reqRow(r, admin) {
  const clash = admin && r.status === 'pending' ? reqConflicts(r).length : 0;
  const lack = admin && r.status === 'pending' ? otShortage(r) : null;
  const c = cfg(), t = E.leaveType(c, r.type), p = E.person(c, r.personId), st = REQ_STATUS[r.status] || REQ_STATUS.pending;
  return '<div class="leave-row req" style="--t:' + (t.color || '#888') + '"><div class="lr-main">' + pname(p) + '<span class="ltype">' + esc(t.name) + '</span><span class="chip ' + st[1] + '">' + st[0] + '</span></div>' +
    '<div class="lr-dates">' + spanDates(r) + '</div>' +
    '<div class="lr-note">' + (r.note ? esc(r.note) : '') + (r.reply ? '<small class="reply">' + (r.status === 'rejected' ? 'Red gerekçesi: ' : 'Not: ') + esc(r.reply) + '</small>' : '') +
    (r.decidedBy ? '<small>' + esc(r.decidedBy) + ' · ' + new Date(r.decidedAt).toLocaleDateString('tr-TR') + '</small>' : '<small>Talep: ' + new Date(r.createdAt).toLocaleDateString('tr-TR') + '</small>') +
    (lack ? '<small class="err-text">Fazla mesai bakiyesi yetersiz: ' + hrsTxt(lack.need) + ' gerekiyor, bakiye ' + hrsTxt(lack.left) + '</small>' : '') +
    (clash ? '<small class="err-text">Bu tarihlerde ' + clash + ' onaylı kayıt var. <button class="link" data-act="req-conflicts" data-id="' + r.id + '">Sebepleri göster</button></small>' : '') + '</div>' +
    '<div class="lr-act">' + (admin && r.status === 'pending' ? '<button class="btn sm primary" data-act="req-approve" data-id="' + r.id + '">' + ic('check') + 'Onayla</button><button class="btn sm" data-act="req-reject" data-id="' + r.id + '">Reddet</button>' :
      admin && ['approved', 'rejected'].includes(r.status) ? '<button class="btn sm danger" data-act="req-delete" data-id="' + r.id + '">' + ic('trash') + 'Sil</button>' :
      !admin && r.uid === me.uid && r.status === 'pending' ? '<button class="btn sm" data-act="req-cancel" data-id="' + r.id + '">Geri çek</button>' : '') + '</div></div>';
}
function requestsPanel() {
  const reqs = (data.requests || []).filter(r => !isAvail(r) && ((r.to || '') >= ui.year + '-01-01' && (r.from || '') <= ui.year + '-12-31' || r.status === 'pending'));
  if (isAdmin()) {
    const pend = reqs.filter(r => r.status === 'pending'), done = reqs.filter(r => r.status !== 'pending');
    if (!pend.length && !done.length) return '';
    return '<section class="panel"><h2>İzin talepleri ' + (pend.length ? '<span class="count err">' + pend.length + '</span>' : '') + '</h2>' +
      (pend.length ? '<div class="leave-list">' + pend.map(r => reqRow(r, true)).join('') + '</div>' : '<p class="muted">Bekleyen talep yok.</p>') +
      (done.length ? '<details class="others"><summary>Sonuçlanan talepler (' + done.length + ')</summary><div class="leave-list">' + done.map(r => reqRow(r, true)).join('') + '</div></details>' : '') + '</section>';
  }
  if (!me.personId) return '';
  return '<section class="panel"><h2>Tüm talepler</h2>' + (reqs.length ? '<div class="leave-list">' + reqs.map(r => reqRow(r, false)).join('') + '</div>' : '<p class="muted">Henüz talep yok.</p>') + '</section>';
}
function reqModal(date) {
  const c = cfg(), day = typeof date === 'string' ? date : E.addDays(today, 1);
  modal({
    title: 'İzin talebi',
    body: '<form class="form" id="req-form">' +
      spanFields({}) +
      field('İzin türü', '<select name="type">' + (c.leaveTypes || []).filter(t => !t.unavailable).map(t => '<option value="' + t.id + '">' + esc(t.name) + '</option>').join('') + '</select>') +
      '<div class="row2">' + field('Başlangıç', '<input type="date" name="from" required min="' + today + '" value="' + day + '">') + field('Bitiş (dahil)', '<input type="date" name="to" required min="' + today + '" value="' + day + '">') + '</div>' +
      '<p class="calc muted" id="req-calc"></p>' +
      field('Açıklama', '<input name="note" placeholder="İsteğe bağlı">') + '</form>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="req-form">Talebi gönder</button>',
    onMount(el, close) {
      const f = $('#req-form', el), hourly = bindSpan(f);
      const calc = () => {
        const v = Object.fromEntries(new FormData(f)), out = $('#req-calc', el);
        if (hourly()) v.to = v.from;
        if (!v.from || !v.to) { out.textContent = ''; return; }
        if (v.to < v.from) { out.textContent = 'Bitiş tarihi başlangıçtan önce olamaz.'; return; }
        const hits = shiftsBetween(me.personId, v.from, v.to);
        if (hourly()) {
          const x = { from: v.from, to: v.from, hours: +v.hours };
          out.textContent = (hits.length ? 'Bu gün nöbetiniz var; nöbet sırasında ' + num(+v.hours || 0) + ' saat izin istiyorsunuz.' : 'Bu gün nöbetiniz görünmüyor. Saatlik izin yalnızca nöbet gününde alınabilir.') + (+v.hours > 0 ? ' ' + overtimeUseNote(me.personId, x) : '');
          return;
        }
        const x = { from: v.from, to: v.to, type: v.type };
        out.textContent = spanTxt(x) + annualNote(x) + '.' + (hits.length ? ' Bu tarihlerde nöbetiniz var (' + hits.join(', ') + '); onaylanırsa yerinize başka biri yazılır.' : '') +
          (E.leaveType(c, v.type).overtime ? ' ' + overtimeUseNote(me.personId, x) : '');
      };
      f.addEventListener('input', calc); f.addEventListener('change', calc); calc();
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f)), isH = hourly();
        if (isH) v.to = v.from;
        if (v.to < v.from) { toast('Bitiş tarihi başlangıçtan önce olamaz.', 'err'); return; }
        if (isH && !(+v.hours > 0 && +v.hours <= 24)) { toast('Saatlik izin için 0,5 ile 24 arasında bir saat girin.', 'err'); return; }
        if (isH && !shiftsBetween(me.personId, v.from, v.from).length) { toast('Saatlik izin yalnızca nöbet tuttuğunuz günde alınabilir.', 'err'); return; }
        if (!me.personId || (data.requests || []).some(r => r.personId === me.personId && r.status === 'pending' && r.from <= v.to && r.to >= v.from)) { toast('Personel bağlantınızı ve aynı tarihleri kapsayan bekleyen taleplerinizi kontrol edin.', 'err'); return; }
        const req = { personId: me.personId, requester: me.displayName, type: v.type, from: v.from, to: v.to, note: v.note.trim() };
        if (isH) req.hours = +v.hours;
        try { await run(() => store.createRequest(req), 'Talebiniz yöneticiye iletildi'); close(); } catch (err) { /* bildirildi */ }
      });
    }
  });
}
/* İzin kaydedilmeden önce: kişinin o tarihlerdeki nöbetlerine yerine atanacakları hesapla. */
const noPlan = () => ({ schedules: {}, changes: [] });
const cfgWith = leave => { const c2 = clone(cfg()); c2.leaves = (c2.leaves || []).filter(x => x.id !== leave.id).concat(leave); return c2; };
function planCover(leave, picks) {
  if (E.isHourly(leave)) return noPlan();
  return E.coverLeave(cfgWith(leave), data.schedules, leave.personId, leave.from, leave.to, { picks, leaveId: leave.id, type: leave.type, paired: true });
}
const hrsOf = () => +(cfg().settings.shiftHours || 24);
const balH = x => bal(x * hrsOf()) + (Math.abs(x) < 0.05 ? '' : ' <small class="muted">sa</small>');
/* İzinle boşalan her nöbet için yerine tutacak kişiyi yöneticiye seçtirir.
   Adaylar en uygundan başlayarak sıralanır (kurallara uygun olanlar, bakiyesi en eksik olan önce).
   Döner: { picks } ya da vazgeçilirse null. Boşalan nöbet yoksa doğrudan onay kutusu. */
function pickCover(leave, title, intro, okLabel, o = {}) {
  const c = cfg(), dep = !!o.deputy, slots = E.coverOptions(o.cfg2 || cfgWith(leave), data.schedules, leave.personId, o.from || leave.from, o.to || leave.to, { leaveId: leave.id, paired: !dep });
  if (!slots.length) return confirmBox(title, intro, okLabel).then(ok => (ok ? { picks: {} } : null));
  const who = esc(E.fullName(E.person(c, leave.personId)));
  /* Adayın durumu: bakiye, bu ayki mesai, önceki ve sonraki nöbet. */
  const ago = (dt, n, word) => dt ? E.fmtDate(dt).slice(0, -5) + ' (' + n + ' gün ' + word + ')' : 'yok';
  const facts = (s, o) => [
    'Bakiye ' + balH(o.bal),
    o.monthTarget ? 'Bu ay ' + o.monthHours + ' / ' + Math.round(o.monthTarget) + ' sa' : 'Bu ay ' + o.monthHours + ' sa',
    'Son nöbet ' + ago(o.lastDate, o.gapPrev, 'önce'),
    'Sonraki ' + ago(o.nextDate, o.gapNext, 'sonra')
  ].join(' · ');
  /* Neden üstte: uygun adaylar arasında en eksik bakiye, mesaisi hedefin altında, en uzun dinlenmiş. */
  const why = (s, o, okList) => {
    const r = [], minBal = Math.min(...okList.map(x => x.bal)), maxRest = Math.max(...okList.map(x => Math.min(x.gapPrev, x.gapNext)));
    if (o.bal <= minBal + 1e-9) r.push('nöbet bakiyesi en eksik');
    if (o.monthTarget && o.monthHours < o.monthTarget) r.push('bu ay mesaisi ' + Math.round(o.monthTarget - o.monthHours) + ' saat eksik');
    if (Math.min(o.gapPrev, o.gapNext) >= maxRest && okList.length > 1) r.push('en uzun dinlenmiş');
    if (o.move) r.push('o gün zaten ek nöbette, saati değişmez');
    return r.length ? 'Neden: ' + r.join(', ') : '';
  };
  const optRow = (s, o, i, rec) => '<label class="cand' + (o.ok ? '' : ' bad') + '" style="--c:' + colorOf(o.person.id) + '"><input type="radio" name="' + s.key + '" value="' + o.person.id + '"' + (i === 0 && o.ok ? ' checked' : '') + '><i></i>' +
    '<span><b>' + esc(E.fullName(o.person)) + (rec ? ' <em class="rec">Önerilen</em>' : '') + '</b><small class="facts">' + facts(s, o) + '</small>' +
    (o.ok ? (rec && s.whyTop ? '<small class="okay">' + esc(s.whyTop) + '</small>' : '') + (o.move ? '<small class="okay">O gün ek ' + esc(o.move.map(id => (E.post(c, id) || {}).name || '').join(', ')) + ' nöbetinde; oradan alınır, dinlenmesi ve saati değişmez</small>' : '') : '<small>' + esc(o.notes.join(' · ')) + '</small>') + '</span></label>';
  const body = '<p class="lead">' + intro + '</p><p class="muted">' + who + (dep ? ' vekalet süresince ve vekaletin ' + E.DEPUTY_BEFORE + ' gün öncesi / ' + E.DEPUTY_AFTER + ' gün sonrasında nöbet tutamaz; aşağıdaki nöbetleri iptal edilecek. <b>Vekalet verebilmek için her nöbete yerine tutacak kişiyi seçmeniz zorunludur.</b>' : ' aşağıdaki günlerde <b>tek başına nöbetçi</b>. İznin kaydedilmesi için her gün yerine tutacak kişiyi belirlemeniz gerekir; belirlendikten sonra nöbetten düşer.') + ' Her biri için yerine kimin tutacağını seçin. Liste en uygundan başlar: önce dinlenme ve diğer kurallara uyanlar; aralarında nöbet bakiyesi en eksik olan, bu ay mesaisi hedefin altında kalan ve en uzun dinlenmiş olan üstte. ' +
    (E.leaveType(c, leave.type).overtime ? 'İzinlinin bakiyesinden toplam <b>' + leave.debitHours + ' saat</b> düşer. Yerine tutanın çalıştığı saatler kendi aylık hesabına eklenir. Kurala uymayan birini de seçebilirsiniz; ihlal uyarı olarak gösterilir.' : 'Yerine tutanın çalıştığı saatler aylık hesabına eklenir.') + '</p>' +
    '<form id="cover-form" class="cover-pick">' + slots.map(s => {
      const pst = E.post(c, s.postId), ok = s.options.filter(o => o.ok), bad = s.options.filter(o => !o.ok);
      s.whyTop = ok.length ? why(s, ok[0], ok) : '';
      return '<div class="pick" role="radiogroup" aria-label="' + esc(E.fmtDateLong(s.date)) + '"><h3 class="pick-title">' + E.fmtDateLong(s.date) + (c.posts.length > 1 ? ' · ' + esc(pst.name) : '') + '</h3>' +
        (ok.length ? '<div class="cands">' + ok.map((o, i) => optRow(s, o, i, i === 0)).join('') + '</div>' : dep ? '<p class="err-text">Bu gün için dinlenme ve diğer kurallara uyan kimse yok. Önerilen: ayın kalanını yeniden düzenlemek (sistem 24/72 kuralına uyan kişiyi yazar). Ya da aşağıdan birini seçin; ihlal denetimde gösterilir.</p>' : '<p class="err-text">Bu gün için dinlenme ve diğer kurallara uyan kimse yok. Önerilen: ayın kalanını yeniden düzenlemek.</p>') +
        (dep && ok.length ? '' : '<div class="cands"><label class="cand none"><input type="radio" name="' + s.key + '" value="*"' + (ok.length ? '' : ' checked') + '><span><b>Ayın kalanını yeniden düzenle' + (ok.length ? '' : ' <em class="rec">Önerilen</em>') + '</b><small>Bu günden ay sonuna kadar dağıtım yeniden yapılır; önceki günler, sabitlenenler ve diğer seçimleriniz korunur, 24/72 bozulmaz. Yerine yazılan kişi kayda geçer.</small></span></label></div>') +
        '<details class="others"' + (dep && !ok.length ? ' open' : '') + '><summary>Kurala uymayanlar (' + bad.length + ')</summary><div class="cands">' + bad.map((o, i) => optRow(s, o, i, false)).join('') +
        '</div></details></div>';
    }).join('') + '</form><p class="note">Seçim sonrası Çizelge sayfasındaki denetim, kalan kural ihlallerini gösterir.</p>';
  return new Promise(resolve => {
    let done = false;
    modal({
      title, wide: true, body,
      foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" data-ok>' + okLabel + '</button>',
      onMount(el, close) {
        $('[data-ok]', el).onclick = () => {
          const picks = {};
          slots.forEach(s => { const r = $('input[name="' + s.key + '"]:checked', el); picks[s.key] = r ? r.value : ''; });
          if (Object.values(picks).some(v => !v)) { toast((dep ? 'Vekalet verebilmek' : 'İzni kaydetmek') + ' için her nöbete yerine tutacak bir kişi seçin.', 'err'); return; }
          if (E.leaveType(c, leave.type).overtime && Object.values(picks).some(v => !v || v === '*')) { toast('Fazla mesai izni için her nöbete yerine tutacak bir isim seçin. Kurala uymayanlar listesinden de seçim yapabilirsiniz.', 'err'); return; }
          done = true; close(); resolve({ picks });
        };
        const obs = new MutationObserver(() => { if (!el.isConnected) { obs.disconnect(); if (!done) resolve(null); } });
        obs.observe($('#modal-root'), { childList: true });
      }
    });
  });
}
async function saveCover(plan) {
  for (const ym of Object.keys(plan.schedules)) await store.saveSchedule(plan.schedules[ym]);
}
async function approveRequest(id) {
  const c = cfg(), r = data.requests.find(x => x.id === id);
  if (!r || r.status !== 'pending') return;
  const p = E.person(c, r.personId);
  if (!p) { toast('Talebin bağlı olduğu personel bulunamadı.', 'err'); return; }
  const lack = otShortage(r);
  if (lack) { otShortageModal(r, lack); return; }
  const leave = { id: uid(), personId: r.personId, type: r.type, from: r.from, to: r.to, note: r.note || '', requestId: r.id };
  if (E.isHourly(r)) {
    leave.to = leave.from; leave.hours = +r.hours; leave.debitHours = leave.hours;
    if (!E.leaveType(c, leave.type).overtime) { toast('Saatlik izin yalnızca fazla mesaiden düşen izin türüyle onaylanabilir.', 'err'); return; }
    if (!shiftsBetween(p.id, leave.from, leave.from).length) { toast('Bu gün kişinin nöbeti yok; saatlik izin yalnızca nöbet gününde onaylanır.', 'err'); return; }
    const L = E.overtimeLedger(c, data.schedules, p.id, callouts());
    if (!L || L.balance < leave.hours) { toast('Fazla mesai bakiyesi bu izin için yetersiz (' + hrsTxt(L ? L.balance : 0) + ').', 'err'); return; }
    const ok = await confirmBox('Saatlik izin onaylansın mı?', '<b>' + esc(E.fullName(p)) + '</b> · ' + E.fmtDate(leave.from) + ' nöbeti sırasında <b>' + num(leave.hours) + ' saat</b> izin. Kişi nöbette kalır, çizelge değişmez. Fazla mesai bakiyesi ' + hrsTxt(L.balance) + ' → ' + hrsTxt(L.balance - leave.hours) + '.', 'Onayla');
    if (!ok) return;
    try {
      const nextCfg = clone(cfg()); (nextCfg.leaves = nextCfg.leaves || []).push(leave);
      await run(() => store.resolveRequest(id, nextCfg, {}, { status: 'approved', decidedBy: me.displayName, decidedAt: Date.now() }), 'Saatlik izin onaylandı, bakiyeden düşüldü');
    } catch (e) { /* bildirildi */ }
    return;
  }
  if (reqConflicts(r).length) { conflictModal(id); return; }
  let otNote = '';
  if (E.leaveType(c, leave.type).overtime) {
    Object.assign(leave, E.overtimeCharge(c, data.schedules, leave));
    const left = E.overtimeLedger(c, data.schedules, p.id, callouts()).balance;
    if (left < leave.debitHours) { toast('Fazla mesai bakiyesi bu izin için yetersiz: ' + hrsTxt(leave.debitHours) + ' gerekiyor, bakiye ' + hrsTxt(left) + '.', 'err'); return; }
    otNote = '<br>Fazla mesai bakiyesinden <b>' + hrsTxt(leave.debitHours) + '</b> düşer (' + (leave.releasedDates.length ? leave.releasedDates.length + ' nöbet × ' + hrsOf() : E.leaveCalendarDays(leave) + ' gün × ' + E.DAY_HOURS) + ' saat): ' + hrsTxt(left) + ' → ' + hrsTxt(left - leave.debitHours) + '. Bu günlerde nöbet yazılmaz.';
  }
  const sel = await pickCover(leave, isAvail(r) ? 'İstek kabul edilsin mi?' : 'İzin onaylansın mı?', '<b>' + esc(E.fullName(p)) + '</b> · ' + esc(E.leaveType(c, r.type).name) + ' · ' + E.fmtDate(r.from) + ' – ' + E.fmtDate(r.to) + otNote, 'Onayla ve işle');
  if (!sel) return;
  if (E.leaveType(cfg(), leave.type).overtime) {
    const fresh = E.overtimeCharge(cfg(), data.schedules, leave);
    if (JSON.stringify(fresh.releasedDates) !== JSON.stringify(leave.releasedDates) || E.overtimeLedger(cfg(), data.schedules, leave.personId, callouts()).balance < leave.debitHours) { toast('Çizelge veya bakiye değişti. Talebi güncel bilgilerle tekrar onaylayın.', 'err'); return; }
  }
  const plan = planCover(leave, sel.picks);
  try {
    const nextCfg = clone(cfg()); (nextCfg.leaves = nextCfg.leaves || []).push(leave);
    await run(() => store.resolveRequest(id, nextCfg, plan.schedules, { status: 'approved', decidedBy: me.displayName, decidedAt: Date.now() }),
      plan.changes.length ? 'İzin onaylandı, yerine atama çizelgeye işlendi' : 'İzin onaylandı ve kayda işlendi');
  } catch (e) { /* bildirildi */ }
}
function rejectRequest(id) {
  const c = cfg(), r = data.requests.find(x => x.id === id);
  if (!r || r.status !== 'pending') return;
  const p = E.person(c, r.personId);
  modal({
    title: 'Talebi reddet',
    body: '<p class="lead">' + esc(p ? E.fullName(p) : r.requester || '') + ' · ' + E.fmtDate(r.from) + ' – ' + E.fmtDate(r.to) + '</p><form class="form" id="rej-form">' + field('Gerekçe', '<input name="reply" placeholder="Personel bu notu görür (isteğe bağlı)">') + '</form>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn danger" form="rej-form">Reddet</button>',
    onMount(el, close) {
      $('#rej-form', el).addEventListener('submit', async e => {
        e.preventDefault();
        const reply = new FormData(e.target).get('reply').trim();
        try { await run(() => store.updateRequest(id, { status: 'rejected', reply, decidedBy: me.displayName, decidedAt: Date.now() }), 'Talep reddedildi'); close(); } catch (err) { /* */ }
      });
    }
  });
}

function leaveModal(id) {
  let c = cfg();
  const l = id ? (c.leaves || []).find(x => x.id === id) : { personId: ui.leavePerson || '', type: (c.leaveTypes[0] || {}).id, from: today, to: today, note: '' };
  const people = (c.people || []).filter(p => p.active !== false || p.id === l.personId);
  modal({
    title: id ? 'İzni düzenle' : 'İzin ekle',
    body: '<form class="form" id="leave-form">' +
      field('Personel', '<select name="personId" required><option value="">Seçin</option>' + people.map(p => '<option value="' + p.id + '"' + (p.id === l.personId ? ' selected' : '') + '>' + esc(E.fullName(p)) + '</option>').join('') + '</select>') +
      spanFields(l) +
      field('İzin türü', '<select name="type" required data-original-type="' + esc(id ? l.type : '') + '">' + leaveTypeOptions(l.type) + '</select><button type="button" class="link" data-act="lt-manage">İzin türlerini yönet</button>') +
      '<div class="row2">' + field('Başlangıç', '<input type="date" name="from" required value="' + l.from + '">') + field('Bitiş (dahil)', '<input type="date" name="to" required value="' + l.to + '">') + '</div>' +
      '<p class="calc muted" id="leave-calc"></p>' +
      field('Not', '<input name="note" value="' + esc(l.note || '') + '" placeholder="İsteğe bağlı">') + '</form>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="leave-form">Kaydet</button>',
    onMount(el, close) {
      const f = $('#leave-form', el), hourly = bindSpan(f);
      const calc = () => {
        c = cfg();
        const v = Object.fromEntries(new FormData(f)), out = $('#leave-calc', el);
        if (hourly()) {
          v.to = v.from;
          if (!v.from) { out.textContent = ''; return; }
          const on = v.personId && shiftsBetween(v.personId, v.from, v.from).length;
          out.textContent = (!v.personId ? '' : on ? 'Bu gün nöbeti var; nöbette kalır, çizelge değişmez.' : 'Bu gün nöbeti görünmüyor. Saatlik izin yalnızca nöbet gününde verilir.') +
            (v.personId && +v.hours > 0 ? ' ' + overtimeUseNote(v.personId, { from: v.from, to: v.from, hours: +v.hours }, id) : '');
          return;
        }
        if (!v.from || !v.to || v.to < v.from) { out.textContent = v.to < v.from ? 'Bitiş tarihi başlangıçtan önce olamaz.' : ''; return; }
        const x = { from: v.from, to: v.to, type: v.type };
        let txt = spanTxt(x) + annualNote(x) + '.';
        if (v.personId) {
          const hits = [];
          Object.keys(data.schedules).forEach(m => { for (let d = 0; d < E.daysIn(m); d++) { const dt = E.dateOf(m, d); if (dt >= v.from && dt <= v.to && (c.posts || []).some(p => E.dayList(data.schedules[m], p.id, d).includes(v.personId))) hits.push(E.fmtDate(dt)); } });
          if (hits.length) txt += ' Bu tarihlerde nöbeti var (' + hits.join(', ') + '); kaydedince nöbetten düşer. O gün başka nöbetçi varsa hemen çıkarılır; tek başınaysa önce yerine kimin tutacağı sorulur. Yine de nöbet tutacaksa çizelgede o güne tıklayıp geri ekleyebilirsiniz.';
          if (E.leaveType(c, v.type).overtime) txt += ' ' + overtimeUseNote(v.personId, x, id);
        }
        out.textContent = txt;
      };
      f.addEventListener('input', calc); f.addEventListener('change', calc); calc();
      f.addEventListener('submit', async e => {
        e.preventDefault();
        c = cfg();
        const v = Object.fromEntries(new FormData(f));
        if (hourly()) {
          const hours = +v.hours;
          if (!(hours > 0 && hours <= 24)) { toast('Saatlik izin için 0,5 ile 24 arasında bir saat girin.', 'err'); return; }
          if (!E.leaveType(c, v.type).overtime) { toast('Saatlik izin için fazla mesaiden düşen bir izin türü seçin.', 'err'); return; }
          if (!shiftsBetween(v.personId, v.from, v.from).length) { toast('Bu gün kişinin nöbeti yok; saatlik izin yalnızca nöbet gününde verilir.', 'err'); return; }
          const ledger = E.overtimeLedger(c, data.schedules, v.personId, callouts());
          const refund = ledger ? ledger.uses.filter(u => u.leave.id === id).reduce((n, u) => n + u.hours, 0) : 0;
          if (!ledger || ledger.balance + refund < hours) { toast('Fazla mesai bakiyesi bu izin için yetersiz.', 'err'); return; }
          const rec = { id: id || uid(), personId: v.personId, type: v.type, from: v.from, to: v.from, hours, debitHours: hours, note: v.note.trim() };
          if (l.requestId) rec.requestId = l.requestId;
          try {
            await saveCfg(cc => {
              cc.leaves = cc.leaves || [];
              const i = cc.leaves.findIndex(x => x.id === id);
              if (i >= 0) cc.leaves[i] = rec; else cc.leaves.push(rec);
            }, 'Saatlik izin kaydedildi, bakiyeden düşüldü');
            close();
          } catch (err) { /* bildirildi */ }
          return;
        }
        if (v.to < v.from) { toast('Bitiş tarihi başlangıçtan önce olamaz.', 'err'); return; }
        const overlap = (c.leaves || []).find(x => x.id !== id && !E.isHourly(x) && x.personId === v.personId && x.from <= v.to && v.from <= x.to);
        if (overlap && !(await confirmBox('Çakışan izin', 'Bu kişinin ' + E.fmtDate(overlap.from) + ' – ' + E.fmtDate(overlap.to) + ' tarihli başka bir izni var. Yine de kaydedilsin mi?', 'Kaydet'))) return;
        const rec = { id: id || uid(), personId: v.personId, type: v.type, from: v.from, to: v.to, note: v.note.trim() };
        if (E.leaveType(c, rec.type).overtime) {
          const current = E.overtimeCharge(c, data.schedules, rec);
          const kept = l.personId === rec.personId ? (l.releasedDates || []).filter(dt => dt >= rec.from && dt <= rec.to) : [];
          rec.releasedDates = [...new Set(kept.concat(current.releasedDates))];
          rec.debitHours = rec.releasedDates.length ? rec.releasedDates.length * hrsOf() : current.debitHours;
          const ledger = E.overtimeLedger(c, data.schedules, rec.personId, callouts());
          const refund = ledger.uses.filter(u => u.leave.id === id).reduce((n, u) => n + u.hours, 0);
          if (ledger.balance + refund < rec.debitHours) { toast('Fazla mesai bakiyesi bu izin için yetersiz: ' + hrsTxt(rec.debitHours) + ' gerekiyor, bakiye ' + hrsTxt(ledger.balance + refund) + '.', 'err'); return; }
        }
        if (l.requestId) rec.requestId = l.requestId;
        let picks = {};
        /* Yalnızca tek başına nöbetçi olduğu günler sorulur; başka nöbetçi olan günlerden doğrudan düşer. */
        if (E.coverOptions(cfgWith(rec), data.schedules, rec.personId, rec.from, rec.to, { leaveId: rec.id, paired: true }).length) {
          const sel = await pickCover(rec, 'Yerine kim tutacak?', '<b>' + esc(E.fullName(E.person(c, v.personId))) + '</b> · ' + esc(E.leaveType(c, v.type).name) + ' · ' + E.fmtDate(v.from) + ' – ' + E.fmtDate(v.to), 'Kaydet ve ata');
          if (!sel) return;
          picks = sel.picks;
        }
        const plan = planCover(rec, picks);
        try {
          const cc = clone(cfg());
          cc.leaves = cc.leaves || [];
          const i = cc.leaves.findIndex(x => x.id === id);
          if (i >= 0) cc.leaves[i] = rec; else cc.leaves.push(rec);
          await run(() => store.saveLeavePlan(cc, plan.schedules), plan.changes.length ? 'İzin kaydedildi; kişi nöbetten çıkarıldı' + (plan.empty.length ? ', boş kalan gün: ' + plan.empty.map(E.fmtDate).join(', ') : '') : 'İzin kaydedildi');
          close();
        } catch (err) { /* bildirildi */ }
      });
    }
  });
}

/* ================= Vekalet =================
   Şube müdürü izindeyken yerine bir personel vekil bırakılır (08:00–17:00 çalışır). Vekalet aralığında ve
   aralığın 3 gün öncesi / 1 gün sonrasında vekile nöbet yazılmaz; vekalet edilen her iş günü +8 saat sayılır.
   Çizelge varsa bu günlerdeki nöbetleri için yerine tutacak kişi zorunlu olarak seçtirilir. */
const deputies = () => (cfg().deputies || []).slice().sort((a, b) => b.from.localeCompare(a.from));
const depSpan = dp => E.fmtDate(dp.from) + ' – ' + E.fmtDate(dp.to);
const depWorkdays = dp => E.deputyDays(cfg(), dp);
function deputyLine(dp) {
  const days = depWorkdays(dp), h = days.reduce((a, x) => a + x.hours, 0), w = E.deputyWindow(dp);
  return days.length + ' iş günü · +' + num(h) + ' saat · ' + E.fmtDate(w.from) + ' – ' + E.fmtDate(w.to) + ' arası nöbet yazılmaz';
}
function deputiesPanel() {
  if (!isAdmin()) return '';
  const list = deputies();
  return '<section class="panel"><div class="panel-head"><h2>' + ic('shield') + 'Vekaletler</h2><button class="btn sm" data-act="deputy-add">' + ic('plus') + 'Vekalet ver</button></div>' +
    (list.length ? '<div class="leave-list">' + list.map(dp => '<div class="leave-row dep-row" style="--t:#0f766e"><div class="lr-main">' + pname(E.person(cfg(), dp.personId)) + '<span class="ltype">Vekalet</span></div>' +
      '<div class="lr-dates">' + depSpan(dp) + '<small>' + esc(deputyLine(dp)) + '</small></div>' +
      '<div class="lr-note">' + esc(dp.note || '') + '</div>' +
      '<div class="lr-act"><button class="icon-btn danger-h" data-act="deputy-del" data-id="' + esc(dp.id) + '" aria-label="Vekaleti sil">' + ic('trash') + '</button></div></div>').join('') + '</div>'
      : '<p class="muted">Kayıtlı vekalet yok. Çizelge sayfasında <b>Vekalet</b> düğmesiyle tarihleri takvimden işaretleyebilir ya da buradan ekleyebilirsiniz.</p>') +
    '<p class="note">Vekil 08:00–17:00 çalışır. Vekalet günlerinde ve vekaletin ' + E.DEPUTY_BEFORE + ' gün öncesi ile ' + E.DEPUTY_AFTER + ' gün sonrasında nöbet yazılmaz. Vekalet edilen her iş günü kişinin çalışma saatine 8 saat eklenir (yarım gün arifede 4 saat).</p></section>';
}
/* Takvimden aralık seçimi: ilk dokunuş başlangıç, ikincisi bitiş. */
function rangePickBar() {
  const r = ui.rangePick;
  if (!r) return '';
  return '<div class="range-bar">' + ic('shield') + '<span>' + (r.from ? '<b>Başlangıç: ' + E.fmtDate(r.from) + '</b>. Şimdi vekaletin <b>bitiş</b> gününe dokunun (aynı güne dokunursanız tek gün).' : 'Vekalet aralığını seçin: önce <b>başlangıç</b> gününe dokunun.') + '</span><button class="btn sm ghost" data-act="range-cancel">Vazgeç</button></div>';
}
function rangeCell(d) {
  const date = E.dateOf(ui.ym, d), r = ui.rangePick;
  if (!r.from) { r.from = date; render(); return; }
  const from = r.from < date ? r.from : date, to = r.from < date ? date : r.from;
  ui.rangePick = null; render();
  deputyModal({ from, to });
}
function deputyModal(pre = {}) {
  const c = cfg(), first = E.dateOf(E.addMonths(today.slice(0, 7), 1), 0);
  const people = (c.people || []).filter(p => p.active !== false);
  modal({
    title: 'Vekalet ver',
    body: '<p class="muted">Şube müdürü izindeyken yerine vekil bırakılacak personeli seçin. Vekil bu günlerde 08:00–17:00 çalışır; vekalet süresince ve vekaletin <b>' + E.DEPUTY_BEFORE + ' gün öncesi</b> ile <b>' + E.DEPUTY_AFTER + ' gün sonrasında</b> nöbet yazılmaz. Her vekalet iş günü çalışma saatine +8 saat eklenir.</p>' +
      '<form class="form" id="dep-form">' +
      field('Vekil (personel)', '<select name="personId" required><option value="">Seçin</option>' + people.map(p => '<option value="' + p.id + '"' + (p.id === pre.personId ? ' selected' : '') + '>' + esc(E.fullName(p)) + '</option>').join('') + '</select>') +
      '<div class="row2">' + field('Başlangıç', '<input type="date" name="from" required value="' + (pre.from || first) + '">') + field('Bitiş (dahil)', '<input type="date" name="to" required value="' + (pre.to || pre.from || first) + '">') + '</div>' +
      '<p class="calc muted" id="dep-calc"></p>' +
      field('Not', '<input name="note" placeholder="İsteğe bağlı, ör. Şube müdürü yıllık izinde">') + '</form>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="dep-form">Vekalet ver</button>',
    onMount(el, close) {
      const f = $('#dep-form', el);
      const calc = () => {
        const v = Object.fromEntries(new FormData(f)), out = $('#dep-calc', el);
        if (!v.from || !v.to) { out.textContent = ''; return; }
        if (v.to < v.from) { out.textContent = 'Bitiş tarihi başlangıçtan önce olamaz.'; return; }
        const dp = { id: '', personId: v.personId, from: v.from, to: v.to }, w = E.deputyWindow(dp);
        let txt = (E.diffDays(v.from, v.to) + 1) + ' gün, ' + deputyLine(dp) + '.';
        if (v.personId) {
          const hits = shiftsBetween(v.personId, w.from, w.to);
          if (hits.length) txt += ' Bu aralıkta nöbetleri var (' + hits.join(', ') + '); iptal edilecek, her biri için yerine tutacak kişiyi seçmeniz istenecek.';
        }
        const clash = E.deputyClash(cfg(), dp);
        if (clash) txt += ' Uyarı: ' + E.fullName(E.person(cfg(), clash.personId)) + ' için ' + depSpan(clash) + ' vekaleti ile çakışıyor.';
        out.textContent = txt;
      };
      f.addEventListener('input', calc); f.addEventListener('change', calc); calc();
      f.addEventListener('submit', async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(f));
        if (!v.personId) { toast('Vekil olacak personeli seçin.', 'err'); return; }
        if (v.to < v.from) { toast('Bitiş tarihi başlangıçtan önce olamaz.', 'err'); return; }
        const dp = { id: uid(), personId: v.personId, from: v.from, to: v.to, note: (v.note || '').trim(), by: me.displayName, at: Date.now() };
        const clash = E.deputyClash(cfg(), dp);
        if (clash) { toast('Bu tarihlerde zaten bir vekalet var (' + E.fullName(E.person(cfg(), clash.personId)) + ', ' + depSpan(clash) + ').', 'err'); return; }
        const c2 = clone(cfg()); c2.deputies = (c2.deputies || []).concat(dp);
        const w = E.deputyWindow(dp), p = E.person(c2, dp.personId);
        let plan = { schedules: {}, changes: [] };
        if (shiftsBetween(dp.personId, w.from, w.to).length) {
          const sel = await pickCover({ personId: dp.personId, type: 'vekalet', from: w.from, to: w.to }, 'Vekalet: yerine kim tutacak?',
            '<b>' + esc(E.fullName(p)) + '</b> · Vekalet ' + depSpan(dp) + ' · Nöbet yazılmayacak aralık ' + E.fmtDate(w.from) + ' – ' + E.fmtDate(w.to), 'Vekalet ver ve ata', { deputy: true, cfg2: c2 });
          if (!sel) return;
          plan = E.coverLeave(c2, data.schedules, dp.personId, w.from, w.to, { picks: sel.picks, leaveId: dp.id, type: 'vekalet' });
        }
        try {
          await saveCfg(cc => { cc.deputies = (cc.deputies || []).filter(x => x.id !== dp.id).concat(dp); });
          await run(() => saveCover(plan), plan.changes.length ? 'Vekalet verildi; nöbetleri yerine seçilen kişilere atandı' : 'Vekalet verildi' + (Object.keys(data.schedules).some(m => m >= E.ymOf(w.from) && m <= E.ymOf(w.to)) ? '' : '; çizelge oluşturulurken bu günlere nöbet yazılmayacak'));
          close();
        } catch (err) { /* bildirildi */ }
      });
    }
  });
}

/* ================= Denge (birikimli bakiye) ================= */
function viewBalance() {
  if (!isAdmin()) return '<section class="page-head"><div><h1>Bakiyem</h1><p class="muted">Fazla mesai bakiyeniz, yıllık izniniz, acil çağrılarınız ve hareketleriniz. Her ay iş günü × 8 saat çalışmakla yükümlüsünüz (ör. Aralık 2026: 184 saat). Çizelge ' + E.monthlyHoursOf(cfg()) + ' saat üzerinden hazırlanır; kesinleşen her ayda tuttuğunuz nöbet saatinin yasal süreden farkı ve acil çağrı saatleriniz bakiyenize yazılır.</p></div></section>' + (me.personId ? myBalanceCards(me.personId, true) : '<p class="empty-note">Hesabınız bir personel kaydına bağlı değil.</p>');
  const people = (cfg().people || []).filter(p => p.active !== false && (isAdmin() || p.id === me.personId));
  return '<section class="page-head"><div><h1>Fazla mesai bakiyesi</h1><p class="muted">Çizelge ' + E.monthlyHoursOf(cfg()) + ' saat üzerinden hazırlanır. Bakiye ise her ayın yasal çalışma süresine göre hesaplanır: iş günü × 8 saat (ör. Aralık 2026: 23 iş günü = 184 saat; çizelge 168 saatse aradaki 16 saat bakiyeden düşer, gerekirse eksiye iner). Kesinleşen her ay, çizelgenin son haliyle aşağıdan bakiyeye aktarılır. Acil çağrı saatleri bakiyeye eklenir. Bir nöbetlik izin 24 saat bakiyeden düşer.</p></div></section>' + overtimePanel(people, true) + monthTransferPanel() +
    calloutPayPanel() + calloutsPanel(callouts().filter(x => E.calloutValid(x)).slice().sort((a, b) => String(b.start).localeCompare(String(a.start))), true);
}
function viewLegacyBalance() {
  const c = cfg(), months = Object.keys(data.schedules).filter(m => !c.settings.startMonth || m >= c.settings.startMonth).sort();
  const admin = isAdmin(), mine = r => admin || r.p.id === me.personId, H = hrsOf();
  const sa = x => num(x * H, 0) + ' <small class="muted">sa</small>';
  const detBtn = pid => ' <button class="icon-btn adj-btn" data-act="bal-detail" data-pid="' + pid + '" title="Ayrıntı" aria-label="Bakiye ayrıntısı">' + ic('eye') + '</button>';
  let h = '<section class="page-head"><div><h1>' + (admin ? 'Nöbet dengesi' : 'Nöbet bakiyem') + '</h1><p class="muted">' + (admin ? 'Başlangıçtan bu yana kim hakkından fazla ya da eksik saat nöbet tuttu? Hak, o günlerde nöbet beklenen herkes arasında eşit paydır; artı bakiyesi olana sonraki çizelgelerde daha az, eksi bakiyesi olana daha çok nöbet yazılır. Biri izinliyken yerine tutan +' + H + ', izinli olan (telafi gerektiren izinde) −' + H + ' saat alır. ' + ic('eye', 'inline') + ' ile ayrıntıya, <b>±</b> ile elle düzeltmeye ulaşırsınız.' : 'Başlangıçtan bu yana hakkınızdan fazla (+) ya da eksik (−) tuttuğunuz nöbet saati. Artı bakiyede sonraki çizelgelerde size daha az, eksi bakiyede daha çok nöbet yazılır. Yalnızca kesinleşmiş çizelgeler hesaba katılır. Ayrıntı için ' + ic('eye', 'inline') + ' düğmesine basın.') + '</p></div>' +
    (isAdmin() ? '<div class="actions"><button class="btn" data-act="adj-add">' + ic('plus') + 'Bakiyeye ekle / çıkar</button></div>' : '') + '</section>';
  if (!months.length) return h + '<p class="empty-note">Henüz çizelge yok.</p>';
  const last = months[months.length - 1], next = E.addMonths(last, 1);
  const cum = E.balancesBefore(c, data.schedules, next);
  /* Genel bakiye: tüm günlük görevler birlikte, saat cinsinden. */
  const ids = new Set(); Object.values(cum).forEach(o => Object.keys(o).forEach(id => ids.add(id)));
  const gen = [...ids].map(id => ({ p: E.person(c, id) })).filter(r => r.p && mine(r)).map(r => ({ ...r, det: E.balanceDetail(c, data.schedules, r.p.id) }))
    .sort((a, b) => E.fullName(a.p).localeCompare(E.fullName(b.p), 'tr'));
  if (gen.length) {
    h += '<section class="panel"><h2>Genel bakiye <small class="muted">' + E.monthLabel(months[0]) + ' – ' + E.monthLabel(last) + ' · saat</small></h2>' +
      '<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th><th title="Tutulan nöbetlerin toplam saati">Çalışılan</th><th title="Eşit paya göre çalışması gereken">Hak</th><th>Bakiye</th><th title="Başkasının yerine tutulan / yerine başkasının tuttuğu nöbet">Yerine tutma</th></tr></thead><tbody>' +
      gen.map(r => {
        const w = r.det.months.reduce((a, m) => a + m.count, 0), f = r.det.months.reduce((a, m) => a + m.fair, 0);
        const plus = r.det.covers.filter(x => x.sign > 0).length, minus = r.det.covers.filter(x => x.sign < 0 && x.to).length;
        return '<tr><td>' + pname(r.p) + '</td><td class="n">' + sa(w) + '</td><td class="n">' + sa(f) + '</td><td class="n strong">' + balH(r.det.balance) + detBtn(r.p.id) +
          (admin ? ' <button class="icon-btn adj-btn" data-act="adj-add" data-pid="' + r.p.id + '" title="Bakiyeye elle ekle / çıkar" aria-label="Bakiyeye elle ekle / çıkar">±</button>' : '') + '</td>' +
          '<td class="n">' + (plus || minus ? (plus ? '<span class="bal plus">+' + plus + '</span>' : '') + (plus && minus ? ' / ' : '') + (minus ? '<span class="bal minus">−' + minus + '</span>' : '') : '<span class="faint">–</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div><p class="note">Bakiye = çalışılan − hak (+ elle düzeltmeler). Örneğin aynı dönemde biri 144, diğeri 192 saat çalıştıysa ve hakları 168 saatse birine −24, diğerine +24 yazılır. <b>Yerine tutma</b>: başkasının yerine tuttuğu (+) ve yerine başkasının tuttuğu (−) nöbet sayısı.</p></section>';
  }
  if (!gen.length) return h;
  /* Gün türlerine göre (tüm görevler birlikte): çalışılan saat ve o türdeki bakiye. */
  const catOf = pid => {
    const t = { cats: {}, catBal: {} };
    E.CATS.forEach(k => { t.cats[k.key] = 0; t.catBal[k.key] = 0; });
    Object.values(cum).forEach(o => { const r = o[pid]; if (r) E.CATS.forEach(k => { t.cats[k.key] += r.cats[k.key] || 0; t.catBal[k.key] += r.catBal[k.key] || 0; }); });
    return t;
  };
  h += '<section class="panel"><h2>Gün türlerine göre <small class="muted">saat</small></h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Personel</th>' + E.CATS.map(k => '<th class="cat">' + k.label + '</th>').join('') + '</tr></thead><tbody>' +
    gen.map(r => { const t = catOf(r.p.id); return '<tr><td>' + pname(r.p) + '</td>' + E.CATS.map(k => '<td class="n cat">' + num(t.cats[k.key] * H, 0) + ' <small>' + bal(t.catBal[k.key] * H) + '</small></td>').join('') + '</tr>'; }).join('') +
    '</tbody></table></div><p class="note">Her sütunda o gün türünde çalışılan saat ve yanında o türdeki bakiye var. Hafta sonu, Cuma ve tatil nöbetleri ayrıca dengelenir; görevler arasında fark gözetilmez.</p>';
  /* Aylık seyir */
  h += '<h3>Aylık seyir</h3><div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Personel</th>' + months.map(m => '<th>' + E.MONTHS[E.ymParts(m).m - 1].slice(0, 3) + ' ' + String(E.ymParts(m).y).slice(2) + '</th>').join('') + '</tr></thead><tbody>' +
    gen.map(r => '<tr><td>' + pname(r.p) + '</td>' + months.map(m => {
      const x = r.det.months.find(z => z.ym === m), prevCum = r.det.months.filter(z => z.ym < m).reduce((a, z) => a + z.diff + z.adj, 0);
      return '<td class="n">' + num((x ? x.count : 0) * H, 0) + ' <small>' + bal((x ? x.cum : prevCum) * H) + '</small></td>';
    }).join('') + '</tr>').join('') + '</tbody></table></div><p class="note">Her ayda çalışılan saat ve ay sonundaki birikimli bakiye (saat).</p>';
  const adj = (c.adjustments || []).filter(a => admin || a.personId === me.personId);
  if (adj.length) {
    h += '<h3>Elle yapılan eklemeler / çıkarmalar</h3><div class="leave-list">' + adj.map(a => '<div class="leave-row"><div class="lr-main">' + pname(E.person(c, a.personId)) + '</div><div class="lr-dates">' + bal(+a.value * H) + ' saat<small>' + E.monthLabel(a.month) + ' sonu' + (a.by ? ' · ' + esc(a.by) : '') + '</small></div><div class="lr-note">' + esc(a.note || '') + '</div>' +
      (isAdmin() ? '<div class="lr-act"><button class="icon-btn danger-h" data-act="adj-del" data-id="' + a.id + '" aria-label="Sil">' + ic('trash') + '</button></div>' : '') + '</div>').join('') + '</div>';
  }
  h += '</section>';
  return h;
}
/* Bakiye ayrıntısı: ay ay çalışılan / hak / fark, yerine tutma kayıtları ve elle düzeltmeler (saat). */
function balDetailModal(pid) {
  const c = cfg(), p = E.person(c, pid), H = hrsOf(), det = E.balanceDetail(c, data.schedules, pid);
  if (!p) return;
  const sa = x => num(x * H, 0);
  const nm = id => id ? esc(E.fullName(E.person(c, id))) : '';
  const mo = m => E.MONTHS[E.ymParts(m).m - 1] + ' ' + E.ymParts(m).y;
  let body = '<p class="lead">' + pname(p) + ' · Bakiye <b>' + balH(det.balance) + '</b></p>';
  body += '<h3>Ay ay</h3>' + (det.months.length ? '<div class="tbl-wrap"><table class="tbl compact"><thead><tr><th>Ay</th><th>Çalışılan</th><th title="Eşit paya göre çalışması gereken">Hak</th><th>Fark</th><th>Elle</th><th>Ay sonu bakiye</th></tr></thead><tbody>' +
    det.months.map(m => '<tr><td>' + mo(m.ym) + '</td><td class="n">' + sa(m.count) + '</td><td class="n">' + sa(m.fair) + '</td><td class="n">' + bal(m.diff * H) + '</td><td class="n">' + (m.adj ? bal(m.adj * H) : '<span class="faint">–</span>') + '</td><td class="n strong">' + bal(m.cum * H) + '</td></tr>').join('') +
    '</tbody></table></div>' : '<p class="muted">Henüz kayıt yok.</p>');
  body += '<h3>Yerine tutma</h3>' + (det.covers.length ? '<div class="det-list">' + det.covers.map(x => {
    const t = x.type ? E.leaveType(c, x.type).name : 'izin', pst = E.post(c, x.postId);
    const txt = x.sign > 0 ? nm(x.other) + ' yerine tuttu' + (x.moved ? ' (o gün zaten ek nöbetteydi; saati değişmedi)' : '') : x.other ? 'Yerine ' + nm(x.other) + ' tuttu' : 'Nöbetten çıkarıldı';
    const val = x.sign > 0 ? (x.moved ? '<span class="faint">0</span>' : bal(H)) : E.leaveType(c, x.type).compensate !== false ? bal(-H) : '<span class="faint">0</span>';
    return '<div><span class="dl-date">' + E.fmtDate(x.date) + ' ' + E.WEEKDAYS_SHORT[E.weekdayOf(x.date)] + '</span><span>' + txt + ' <small class="muted">(' + esc(t) + (c.posts.length > 1 && pst ? ' · ' + esc(pst.name) : '') + ')</small></span><b>' + val + '</b></div>';
  }).join('') + '</div>' : '<p class="muted">Yerine tutma kaydı yok.</p>');
  if (det.adjustments.length) body += '<h3>Elle düzeltmeler</h3><div class="det-list">' + det.adjustments.map(a => '<div><span class="dl-date">' + E.monthLabel(a.month) + '</span><span>' + esc(a.note || 'Açıklama yok') + (a.by ? ' <small class="muted">· ' + esc(a.by) + '</small>' : '') + '</span><b>' + bal(+a.value * H) + '</b></div>').join('') + '</div>';
  body += '<p class="note"><b>Hak</b>: o ay nöbet beklenen herkes arasında eşit pay (telafi gerektiren izindeyken de işler). <b>Fark</b> = çalışılan − hak. Yerine tutmalar zaten çalışılan saate yansıdığı için ayrıca eklenmez; liste bilgi içindir.' + (isAdmin() ? '' : ' Yalnızca kesinleşmiş çizelgeler hesaba katılır.') + '</p>';
  modal({ title: 'Bakiye ayrıntısı', wide: true, body, foot: '<button class="btn" data-close>Kapat</button>' });
}
function adjModal(pid, postId) {
  const c = cfg(), daily = (c.posts || []).filter(p => !E.isCyclePost(p) && E.isActivePost(p));
  /* Varsayılan ay: son çizelge ayı. Böylece düzeltme Denge sayfasında hemen görünür ve sonraki çizelgede dikkate alınır. */
  const lastYm = Object.keys(data.schedules).sort().pop() || today.slice(0, 7);
  modal({
    title: 'Bakiyeye elle ekle / çıkar',
    body: '<p class="muted">Sistem öncesinden kalan fazla/eksik nöbetleri ya da çizelgeye yansımamış değişimleri girmek için. Artı değer "fazla tuttu" (sonra daha az nöbet), eksi değer "eksik tuttu" demektir.</p><form class="form" id="adj-form">' +
      field('Personel', '<select name="personId" required>' + (c.people || []).filter(p => p.active !== false || p.id === pid).map(p => '<option value="' + p.id + '"' + (p.id === pid ? ' selected' : '') + '>' + esc(E.fullName(p)) + '</option>').join('') + '</select>') +
      /* Görevler arasında fark yok: düzeltme ilk günlük göreve yazılır, toplam bakiyeye yansır. */
      '<input type="hidden" name="postId" value="' + ((daily.find(p => p.id === postId) || daily[0]) || {}).id + '">' +
      field('İşlem', '<span class="seg"><label class="check"><input type="radio" name="sign" value="1" checked> <span><b>Ekle (+)</b> fazla tutmuş say</span></label><label class="check"><input type="radio" name="sign" value="-1"> <span><b>Çıkar (−)</b> eksik tutmuş say</span></label></span>') +
      '<div class="row2">' + field('Saat', '<input type="number" name="value" min="1" step="1" required value="' + hrsOf() + '">', 'Bir nöbet = ' + hrsOf() + ' saat') + field('Hangi ayın sonuna', '<input type="month" name="month" required value="' + lastYm + '">', 'Bu aydan sonraki çizelgelerde dikkate alınır.') + '</div>' +
      field('Açıklama', '<input name="note" placeholder="Ör. Ekim ayından devir">') + '</form>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="adj-form">Ekle</button>',
    onMount(el, close) {
      $('#adj-form', el).addEventListener('submit', async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.target));
        /* Bakiye nöbet cinsinden saklanır; girilen saat nöbete çevrilir. */
        const value = Math.abs(+v.value) / hrsOf() * (+v.sign || 1);
        if (!value) { toast('Saat girin.', 'err'); return; }
        try { await saveCfg(cc => { (cc.adjustments = cc.adjustments || []).push({ id: uid(), personId: v.personId, postId: v.postId, value, month: v.month, note: v.note.trim(), by: me.displayName || '', at: Date.now() }); }, 'Bakiye güncellendi'); close(); } catch (err) { /* bildirildi */ }
      });
    }
  });
}

/* ================= Personel ================= */
function viewPeople() {
  const c = cfg(), people = c.people || [];
  let h = '<section class="page-head"><div><h1>Personel</h1><p class="muted">' + people.filter(p => p.active !== false).length + ' aktif personel. Ayrılan personeli silmek yerine pasife alın; geçmiş çizelgeler bozulmaz.</p></div>' +
    '<div class="actions"><button class="btn primary" data-act="person-add">' + ic('plus') + 'Personel ekle</button></div></section><div class="people">';
  people.forEach(p => {
    h += '<article class="pcard' + (p.active === false ? ' off' : '') + '" style="--c:' + colorOf(p.id) + '">' +
      '<div class="avatar">' + esc(E.initials(p)) + '</div><div class="pc-main"><h3>' + esc(E.fullName(p)) + (p.code ? '<span class="code">' + esc(p.code) + '</span>' : '') + '</h3>' +
      (p.title ? '<p class="muted">' + esc(p.title) + '</p>' : '') +
      '<p>' + ((p.posts || []).map(id => esc((E.post(c, id) || {}).name || '?')).join(', ') || '<span class="bal minus">Görev atanmamış</span>') + '</p>' +
      '<p class="muted small">' + [p.active === false ? 'Pasif' : '', p.phone ? esc(p.phone) : '', (p.offWeekdays || []).length ? 'Tutmadığı günler: ' + p.offWeekdays.map(w => E.WEEKDAYS[w]).join(', ') : '', (p.offDates || []).length ? 'Tutmadığı tarihler: ' + p.offDates.length + ' gün' : '', (p.mustWeekdays || []).length ? 'Tuttuğu günler: ' + p.mustWeekdays.map(w => E.WEEKDAYS[w]).join(', ') : '', (p.mustDates || []).length ? 'Tutacağı tarihler: ' + p.mustDates.length + ' gün' : '', E.annualStatus(c, p.id, +today.slice(0, 4)).slice(0, 1).map(a => a.year + ' yıllık izin: ' + num(a.left, 1) + ' / ' + num(a.right, 1) + ' gün')[0], E.shareOf(p) !== 1 ? 'Nöbet payı: %' + Math.round(E.shareOf(p) * 100) : ''].filter(Boolean).join(' · ') + '</p></div>' +
      '<div class="pc-act"><button class="icon-btn" data-act="person-edit" data-id="' + p.id + '" aria-label="Düzenle">' + ic('edit') + '</button></div></article>';
  });
  return h + '</div>' + (people.length ? '' : '<p class="empty-note">Henüz personel yok.</p>');
}
function personModal(id) {
  if (!isAdmin()) return;
  const c = cfg(), p = id ? E.person(c, id) : { name: '', surname: '', code: '', phone: '', posts: (c.posts[0] ? [c.posts[0].id] : []), active: true, offWeekdays: [], annualLeave: 20, annualYear: +today.slice(0, 4), startDate: '', endDate: '', note: '' };
  const used = id && Object.values(data.schedules).some(s => Object.values(s.assign || {}).some(a => a.some(x => x && x.split(',').includes(id)))) || (id && (c.oncalls || []).some(o => o.personId === id));
  modal({
    title: id ? E.fullName(p) : 'Yeni personel', wide: true,
    body: '<form class="form" id="person-form"><div class="row2">' + field('Ad', '<input name="name" required value="' + esc(p.name) + '">') + field('Soyad', '<input name="surname" required value="' + esc(p.surname) + '">') + '</div>' +
      '<div class="row2">' + field('Kod / sicil', '<input name="code" value="' + esc(p.code) + '" placeholder="ör. 7690">', 'Çizelgede adın yanında yazılır: Gülden GENÇ-7690') + field('Telefon', '<input name="phone" type="tel" value="' + esc(p.phone || '') + '">') + '</div>' +
      field('Unvan', '<input name="title" value="' + esc(p.title || '') + '" placeholder="ör. Enformasyon Memuru">') +
      '<fieldset><legend>Tuttuğu nöbet görevleri</legend>' + (c.posts || []).filter(pst => assignOf(pst) === 'people').map(pst => '<label class="check"><input type="checkbox" name="posts" value="' + pst.id + '"' + ((p.posts || []).includes(pst.id) ? ' checked' : '') + '> ' + esc(pst.name) + '</label>').join('') + ((c.posts || []).some(pst => assignOf(pst) !== 'people') ? '<small class="muted">' + (c.posts || []).filter(pst => assignOf(pst) !== 'people').map(pst => esc(pst.name)).join(', ') + ' için kimin tutacağı Ayarlar → Nöbet görevleri bölümünden seçilir.</small>' : '') + '</fieldset>' +
      '<fieldset><legend>Nöbet tutmadığı günler</legend><div class="wd-row">' + [1, 2, 3, 4, 5, 6, 0].map(w => '<label class="check pill"><input type="checkbox" name="off" value="' + w + '"' + ((p.offWeekdays || []).includes(w) ? ' checked' : '') + '> ' + E.WEEKDAYS_SHORT[w] + '</label>').join('') + '</div><small class="muted">Kalıcı kısıtlar için. Tek seferlik durumlar için izin girin.</small></fieldset>' +
      '<fieldset><legend>Nöbet tuttuğu günler</legend><div class="wd-row">' + [1, 2, 3, 4, 5, 6, 0].map(w => '<label class="check pill"><input type="checkbox" name="must" value="' + w + '"' + ((p.mustWeekdays || []).includes(w) ? ' checked' : '') + '> ' + E.WEEKDAYS_SHORT[w] + '</label>').join('') + '</div><small class="muted">Seçilen günlerde mutlaka nöbet yazılır (izinli ya da nöbet tutmadığı günler hariç).</small></fieldset>' +
      '<fieldset class="off-cal"><legend>Nöbet tutacağı / tutmadığı tarihler</legend><div class="oc-head"><span class="seg-tabs sm oc-mode" role="group" aria-label="İşaret türü"><button type="button" class="on" data-oc-mode="must" aria-pressed="true"><i class="oc-dot must"></i>Tutar</button><button type="button" data-oc-mode="off" aria-pressed="false"><i class="oc-dot off"></i>Tutamaz</button></span>' +
      '<button type="button" class="icon-btn" data-oc-nav="-1" aria-label="Önceki ay">' + ic('left') + '</button><input type="month" data-oc-month aria-label="Ay seçin" value="' + ui.ym + '"><button type="button" class="icon-btn" data-oc-nav="1" aria-label="Sonraki ay">' + ic('right') + '</button></div>' +
      '<div class="oc-grid" data-oc-grid></div><div class="oc-chips" data-oc-chips></div><small class="muted">Önce <b>Tutar</b> (yeşil) ya da <b>Tutamaz</b> (kırmızı) seçin, sonra ayı seçip günlere dokunun. Yeşil günlerde mutlaka nöbet yazılır (izinliyse yazılmaz); kırmızı günlerde yazılmaz. Aynı renge tekrar dokunursanız işaret kalkar.</small></fieldset>' +
      '<div class="row3">' + field((p.annualYear || E.ANNUAL_BASE_YEAR) + ' yılı izin hakkı (gün)', '<input type="number" name="annualLeave" min="0" max="60" value="' + (p.annualLeave || 0) + '">', 'Sonraki yıllar: İzinler → Yıllık izin yükle') +
      field('Göreve başlama', '<input type="date" name="startDate" value="' + (p.startDate || '') + '">', 'Boşsa sınır yok') + field('Ayrılış', '<input type="date" name="endDate" value="' + (p.endDate || '') + '">', 'Boşsa sınır yok') + '</div>' +
      '<div class="row2">' + field('Nöbet payı (%)', '<input type="number" name="share" min="0" max="200" step="5" value="' + (p.share != null && p.share !== '' ? p.share : 100) + '">', 'Herkes %100. Kısmi görevli için ör. %50: hakkı diğerlerinin yarısı olur.') +
      field('Not', '<input name="note" value="' + esc(p.note || '') + '">') + '</div>' +
      '<label class="check"><input type="checkbox" name="active"' + (p.active !== false ? ' checked' : '') + '> Aktif (nöbet listesine dahil)</label></form>',
    foot: (id ? '<button class="btn danger ghost" data-del>' + ic('trash') + (used ? 'Pasife al' : 'Sil') + '</button><span class="grow"></span>' : '') + '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="person-form">Kaydet</button>',
    onMount(el, close) {
      /* Tek takvim: Tutar (yeşil) ya da Tutamaz (kırmızı) seçilir, günlere dokunularak işaretlenir.
         Bir tarih aynı anda iki işarette olamaz; aynı işarete tekrar dokunulursa kalkar. */
      const sets = { off: new Set(p.offDates || []), must: new Set(p.mustDates || []) }, other = { off: 'must', must: 'off' };
      const cal = $('.off-cal', el), monthIn = $('[data-oc-month]', cal);
      let mode = 'must';
      const drawCal = () => {
        const ym = /^\d{4}-\d{2}$/.test(monthIn.value) ? monthIn.value : ui.ym, D = E.daysIn(ym), lead = (E.weekdayOf(E.dateOf(ym, 0)) + 6) % 7;
        let g = [1, 2, 3, 4, 5, 6, 0].map(w => '<span class="oc-wd">' + E.WEEKDAYS_SHORT[w] + '</span>').join('') + '<span></span>'.repeat(lead);
        for (let d = 0; d < D; d++) {
          const dt = E.dateOf(ym, d), w = E.weekdayOf(dt), k = sets.must.has(dt) ? 'must' : sets.off.has(dt) ? 'off' : '';
          g += '<button type="button" class="oc-day' + (k ? ' on ' + k : '') + (w === 0 || w === 6 ? ' we' : '') + '" data-oc-day="' + dt + '" aria-pressed="' + !!k + '" title="' + E.fmtDateLong(dt) + (k ? ' · ' + (k === 'must' ? 'tutar' : 'tutamaz') : '') + '">' + (d + 1) + '</button>';
        }
        $('[data-oc-grid]', cal).innerHTML = g;
        const all = [...sets.must].map(dt => [dt, 'must']).concat([...sets.off].map(dt => [dt, 'off'])).sort((a, b) => a[0].localeCompare(b[0]));
        $('[data-oc-chips]', cal).innerHTML = all.map(([dt, k]) => '<span class="oc-chip ' + k + '" title="' + (k === 'must' ? 'Tutar' : 'Tutamaz') + '">' + E.fmtDate(dt) + '<button type="button" data-oc-del="' + dt + '" aria-label="' + E.fmtDate(dt) + ' kaldır">×</button></span>').join('');
      };
      cal.addEventListener('click', e => {
        const day = e.target.closest('[data-oc-day]'), del = e.target.closest('[data-oc-del]'), nav = e.target.closest('[data-oc-nav]'), md = e.target.closest('[data-oc-mode]');
        if (md) { mode = md.dataset.ocMode; cal.querySelectorAll('[data-oc-mode]').forEach(b => { b.classList.toggle('on', b === md); b.setAttribute('aria-pressed', b === md); }); return; }
        if (day) { const dt = day.dataset.ocDay; if (sets[mode].has(dt)) sets[mode].delete(dt); else { sets[mode].add(dt); sets[other[mode]].delete(dt); } }
        else if (del) { sets.off.delete(del.dataset.ocDel); sets.must.delete(del.dataset.ocDel); }
        else if (nav) monthIn.value = E.addMonths(/^\d{4}-\d{2}$/.test(monthIn.value) ? monthIn.value : ui.ym, +nav.dataset.ocNav);
        else return;
        drawCal();
      });
      monthIn.addEventListener('change', drawCal);
      drawCal();
      /* Haftanın günü: tutmadığı ve tuttuğu gün aynı anda seçilemez. */
      el.querySelectorAll('input[name="off"], input[name="must"]').forEach(cb => cb.addEventListener('change', () => {
        if (!cb.checked) return;
        const twin = el.querySelector('input[name="' + (cb.name === 'off' ? 'must' : 'off') + '"][value="' + cb.value + '"]');
        if (twin) twin.checked = false;
      }));
      $('#person-form', el).addEventListener('submit', async e => {
        e.preventDefault();
        const f = e.target, fd = new FormData(f);
        const rec = {
          ...(id ? p : {}), id: id || uid(), name: fd.get('name').trim(), surname: trUpper(fd.get('surname').trim()), code: fd.get('code').trim(), phone: fd.get('phone').trim(),
          title: fd.get('title').trim(), posts: fd.getAll('posts'), offWeekdays: fd.getAll('off').map(Number), offDates: [...sets.off].sort(), mustWeekdays: fd.getAll('must').map(Number), mustDates: [...sets.must].sort(), annualLeave: +fd.get('annualLeave') || 0, annualYear: p.annualYear || E.ANNUAL_BASE_YEAR,
          startDate: fd.get('startDate'), endDate: fd.get('endDate'), note: fd.get('note').trim(), active: !!fd.get('active'),
          share: fd.get('share') === '' ? 100 : Math.max(0, +fd.get('share'))
        };
        try { await saveCfg(cc => { const i = cc.people.findIndex(x => x.id === rec.id); if (i >= 0) cc.people[i] = rec; else cc.people.push(rec); }, 'Personel kaydedildi'); close(); } catch (err) { /* bildirildi */ }
      });
      const del = $('[data-del]', el);
      if (del) del.onclick = async () => {
        if (used) {
          if (!(await confirmBox('Pasife alınsın mı?', esc(E.fullName(p)) + ' geçmiş çizelgelerde yer aldığı için silinmez, pasife alınır. Yeni çizelgelere yazılmaz.', 'Pasife al'))) return;
          try { await saveCfg(cc => { cc.people.find(x => x.id === id).active = false; }, 'Pasife alındı'); close(); } catch (err) { /* */ }
        } else {
          if (!(await confirmBox('Personel silinsin mi?', esc(E.fullName(p)) + ' ve izin kayıtları silinecek.', 'Sil', true))) return;
          try { await saveCfg(cc => { cc.people = cc.people.filter(x => x.id !== id); cc.leaves = (cc.leaves || []).filter(l => l.personId !== id); cc.adjustments = (cc.adjustments || []).filter(a => a.personId !== id); }, 'Silindi'); close(); } catch (err) { /* */ }
        }
      };
    }
  });
}

/* ================= Ayarlar ================= */
const SET_NAV = [
  ['Çizelge', [['genel', 'org', 'Kurum ve çizelge'], ['gorevler', 'shield', 'Nöbet görevleri'], ['dagitim', 'sliders', 'Dağıtım kuralları'], ['ozel', 'rule', 'Özel kurallar']]],
  ['Takvim', [['izin', 'leave', 'İzin türleri'], ['tatil', 'flag', 'Resmi tatiller']]],
  ['Sistem', [['kullanici', 'users', 'Kullanıcılar'], ['yedek', 'box', 'Yedek'], ['gorunum', 'sun', 'Görünüm']]]
];
function setCard(id, icon, title, desc, body, foot) {
  return '<section class="set-card" id="set-' + id + '"><header class="sc-head"><span class="sc-ic">' + ic(icon) + '</span><div><h2>' + title + '</h2>' + (desc ? '<p>' + desc + '</p>' : '') + '</div></header>' +
    '<div class="sc-body">' + body + '</div>' + (foot ? '<footer class="sc-foot">' + foot + '</footer>' : '') + '</section>';
}
const optRow = (title, desc, control, tag = 'div', cls = '') => '<' + tag + ' class="opt ' + cls + '"><span class="opt-txt"><b>' + title + '</b>' + (desc ? '<small>' + desc + '</small>' : '') + '</span><span class="opt-ctl">' + control + '</span></' + tag + '>';
const saveFoot = (note, btns) => '<span class="sc-note">' + (note || '') + '</span><span class="sc-dirty">Kaydedilmemiş değişiklik</span>' + btns;
function leaveTypeOptions(selected) {
  const types = [...(cfg().leaveTypes || [])];
  if (selected && !types.some(t => t.id === selected)) types.push(E.leaveType(cfg(), selected));
  return types.map(t => '<option value="' + esc(t.id) + '"' + (t.id === selected ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('');
}
function leaveTypesModal() {
  if (!isAdmin()) return;
  modal({ title: 'İzin türlerini yönet', wide: true,
    body: '<p class="muted">Tür adını ve özelliklerini düzenleyin, yeni tür ekleyin veya çöp kutusuyla kaldırın. Değişiklikleri Kaydet ile uygulayın. Kaldırılan türlerin geçmiş izin ve bakiye kayıtları korunur.</p><section class="set-card"><div class="sc-body"><div class="posts">' + (cfg().leaveTypes || []).map(ltRow).join('') + '</div><div class="btn-row"><button class="btn" data-act="lt-add">' + ic('plus') + 'Tür ekle</button><button class="btn primary" data-act="lt-save">Kaydet</button></div></div></section>',
    foot: '<button class="btn" data-close>Kapat</button>' });
}
const ltRow = t => '<div class="post-row lt-row" data-id="' + t.id + '"><input type="color" name="color" value="' + (t.color || '#888888') + '" aria-label="Renk"><input name="name" value="' + esc(t.name) + '" aria-label="Tür adı">' +
  '<label class="check pill"><input type="checkbox" name="compensate"' + (t.compensate !== false ? ' checked' : '') + '> Telafi edilir</label><label class="check pill"><input type="checkbox" name="annual"' + (t.annual ? ' checked' : '') + '> Yıllık izinden düşer</label><label class="check pill"><input type="checkbox" name="overtime"' + (t.overtime ? ' checked' : '') + '> Fazla mesaiden düşer</label>' +
  '<label class="check pill"><input type="checkbox" name="unavailable"' + (t.unavailable ? ' checked' : '') + '> Çalışılamayan gün</label>' +
  '<button class="icon-btn danger-h" data-act="lt-del" data-id="' + t.id + '" aria-label="Türü sil">' + ic('trash') + '</button></div>';

function viewSettings() {
  const c = cfg(), s = c.settings || {};
  const holidays = c.holidays || [];
  const years = [...new Set(holidays.map(h => h.date.slice(0, 4)))].sort();
  const mid = E.ymParts(ui.ym).y + ' ' + trUpper(E.MONTHS[E.ymParts(ui.ym).m - 1]) + ' AYI';

  let h = '<section class="page-head"><div><h1>Ayarlar</h1><p class="muted">Çizelgenin nasıl hazırlanacağını, takvimi ve hesapları buradan yönetirsiniz. Her bölüm kendi <b>Kaydet</b> düğmesiyle kaydedilir.</p></div></section>' +
    '<div class="settings"><nav class="set-nav" aria-label="Ayar bölümleri">' +
    SET_NAV.map(([g, items]) => '<div><i>' + g + '</i>' + items.map(([id, icon, label]) => '<button data-act="set-go" data-id="set-' + id + '">' + ic(icon) + label + '</button>').join('') + '</div>').join('') +
    '</nav><div class="set-main">';

  /* --- Kurum ve çizelge --- */
  h += setCard('genel', 'org', 'Kurum ve çizelge', 'Çıktıların başlığı, nöbet süresi ve imza alanları.',
    '<form class="form" id="set-general">' +
    '<h3 class="sc-sub">Çıktı başlığı</h3>' +
    field('Kurum başlığı', '<input name="org" value="' + esc(s.org || '') + '">') +
    field('Çizelge başlığı', '<input name="title" value="' + esc(s.title || '') + '">') +
    '<div class="preview"><small>Çıktının üstünde böyle görünür</small><output id="title-prev" data-mid="' + mid + '">' + esc((s.org || '') + ' ' + mid + ' ' + (s.title || '')) + '</output></div>' +
    '<h3 class="sc-sub">Nöbet düzeni</h3>' +
    '<div class="row3">' + field('Nöbet süresi (saat)', '<input type="number" name="shiftHours" min="8" max="48" value="' + (s.shiftHours || 24) + '">') +
    field('Nöbet sonrası dinlenme (saat)', '<input type="number" name="restHours" min="0" max="168" value="' + (s.restHours ?? 72) + '">', '24/72 düzeninde aynı kişi en erken 4 gün sonra yeniden tutar.') +
    field('Bakiye başlangıç ayı', '<input type="month" name="startMonth" value="' + (s.startMonth || '') + '">', 'Bundan önceki aylar dengeye katılmaz.') + '</div>' +
    '<h3 class="sc-sub">İmza alanları</h3>' +
    field('Çıktının altında imza atacak kişiler', '<textarea name="signers" rows="3" placeholder="Ad SOYAD | Unvan">' + esc((s.signers || []).map(x => x.name + ' | ' + x.title).join('\n')) + '</textarea>', 'Her satıra bir kişi yazın, ad ile unvanı <code>|</code> ile ayırın. Örnek: <code>Recep ÇAPKIN | Şube Müdürü</code>') +
    '</form>',
    saveFoot('', '<button class="btn primary" form="set-general">Kaydet</button>'));

  /* --- Nöbet görevleri --- */
  h += postsSection(c);

  /* --- Dağıtım kuralları --- */
  h += setCard('dagitim', 'sliders', 'Dağıtım kuralları', 'Otomatik dağıtımın herkese uyguladığı genel kurallar.',
    '<form class="opts" id="set-rules">' +
    optRow('Aylık mesai hedefi (saat)', 'Çizelge herkes için bu saat üzerinden hazırlanır (168 saat = 7 nöbet). Değişiklik yeni oluşturulan çizelgelerde uygulanır. Fazla mesai bakiyesi ise ayın yasal çalışma süresine (iş günü × 8 saat) göre hesaplanır.', '<input type="number" class="num" name="monthlyHours" min="1" max="744" step="1" required aria-label="Aylık mesai hedefi" value="' + E.monthlyHoursOf(c) + '">', 'label') +
    optRow('Fazla mesai bakiyesi başlangıcı', 'Bu aydan itibaren fazla mesai izinleri bakiyeden ayrıca düşülür ve çizelgede aylık mesai uyarıları gösterilir. Kesinleşen aylar (öncesi de dahil) Fazla mesai sayfasından bakiyeye aktarılır.', '<input type="month" name="hoursStartMonth" aria-label="Fazla mesai bakiyesi başlangıcı" value="' + E.hoursStartOf(c) + '">', 'label') +
    optRow('Hafta sonu, Cuma ve tatilleri dengeli dağıt', 'Açıkken bu günler ayrı ayrı dengelenir; aynı kişiye hep aynı gün düşmez. Kapalıyken yalnızca toplam nöbet sayısı dengelenir.', '<input type="checkbox" class="sw" name="balanceWeekends"' + (s.balanceWeekends !== false ? ' checked' : '') + '>', 'label') +
    optRow('Art arda iki hafta sonu nöbet yazma', 'Bir hafta sonu nöbet tutan, sonraki hafta sonu boş kalır. Önceki ayın son hafta sonu da dikkate alınır. Sabit döngü görevleri (ör. 2. nöbetçi) bu kurala tabi değildir.', '<input type="checkbox" class="sw" name="noConsecutiveWeekends"' + (s.noConsecutiveWeekends ? ' checked' : '') + '>', 'label') +
    optRow('Ayda en fazla hafta sonu / tatil nöbeti', 'Kişi başı Cumartesi, Pazar ve resmi tatil nöbeti üst sınırı. Boş bırakırsanız sınır uygulanmaz.', '<input type="number" class="num" name="maxWeekend" min="0" max="15" placeholder="Yok" aria-label="Üst sınır" value="' + (s.maxWeekend ?? '') + '">', 'label') +
    '</form>',
    saveFoot('Yeni oluşturulan çizelgelerde uygulanır.', '<button class="btn primary" form="set-rules">Kaydet</button>'));

  /* --- Özel kurallar --- */
  const rules = (c.rules || []);
  const ruleRow = r => {
    let chip, text;
    if (r.type === 'apart') {
      chip = '<span class="chip">Birlikte tutamaz</span>';
      text = '<b>' + esc(E.fullName(E.person(c, r.a))) + '</b> ile <b>' + esc(E.fullName(E.person(c, r.b))) + '</b> aynı gün nöbet tutamaz';
    } else {
      const must = r.mode === 'must', range = r.from === r.to ? E.fmtDate(r.from) : E.fmtDate(r.from) + ' – ' + E.fmtDate(r.to);
      chip = must ? '<span class="chip ok">Mutlaka tutar</span>' : '<span class="chip rej">Tutamaz</span>';
      text = '<b>' + esc(E.fullName(E.person(c, r.personId))) + '</b> <span class="rl-date">' + range + '</span>' +
        (must && r.postId ? ' <small class="muted">· ' + esc((E.post(c, r.postId) || {}).name || '') + '</small>' : '') + (r.note ? ' <small class="muted">· ' + esc(r.note) + '</small>' : '');
    }
    return '<li>' + chip + '<span>' + text + '</span><button class="icon-btn danger-h" data-act="rule-del" data-id="' + r.id + '" aria-label="Kuralı sil">' + ic('trash') + '</button></li>';
  };
  h += setCard('ozel', 'rule', 'Özel kurallar', 'Belirli kişi ve tarihlere özel istisnalar. Kalıcı gün kısıtları (ör. hiç Pazar tutmaz) ve nöbet payı <a href="#/personel">personel kartından</a> ayarlanır.',
    (rules.length ? '<ul class="rule-list">' + rules.map(ruleRow).join('') + '</ul>' : '<p class="empty">Henüz özel kural yok.</p>') +
    '<div class="btn-row"><button class="btn" data-act="rule-date">' + ic('plus') + 'Tarih kuralı ekle</button><button class="btn" data-act="rule-apart">' + ic('plus') + 'Birlikte tutamaz kuralı ekle</button></div>');

  /* --- İzin türleri --- */
  h += setCard('izin', 'leave', 'İzin türleri', 'İzin girerken seçilen türler ve nöbet dengesine etkileri.',
    '<dl class="defs"><div><dt>Telafi edilir</dt><dd>Kişi izindeyken de nöbet hakkı işler. Tutamadığı nöbetler eksi bakiye olur, sonraki aylarda tamamlanır. İşaretli değilse (ör. görevlendirme) payı o ay diğerlerine geçer, borç doğmaz.</dd></div>' +
    '<div><dt>Yıllık izinden düşer</dt><dd>Bu türdeki izin günleri kişinin yıllık izin hakkından düşülür.</dd></div>' +
    '<div><dt>Fazla mesaiden düşer</dt><dd>Aylık mesai hedefinin üstünde biriken saatler izin olarak kullanılır; her nöbet günü ' + num(24) + ' saat bakiyeden düşer. Bakiye İzinler sayfasında görünür. Bu türü “Telafi edilir” işaretlemeyin: kişi zaten fazla çalıştığı için nöbet borcu doğmamalı.</dd></div></dl>' +
    '<div class="posts">' + (c.leaveTypes || []).map(ltRow).join('') + '</div>' +
    '<div class="btn-row"><button class="btn" data-act="lt-add">' + ic('plus') + 'Tür ekle</button>' +
    ((c.leaveTypes || []).some(t => t.overtime) ? '' : '<button class="btn" data-act="lt-add-ot">' + ic('plus') + 'Fazla mesai izni türünü ekle</button>') + '</div>',
    saveFoot('', '<button class="btn primary" data-act="lt-save">Kaydet</button>'));

  /* --- Resmi tatiller --- */
  h += setCard('tatil', 'flag', 'Resmi tatiller', 'Tatil günleri hafta sonu gibi ayrıca dengelenir. Dini bayram tarihlerini Diyanet takvimiyle kontrol edin.',
    '<form class="hol-add" id="hol-form"><input type="date" name="date" required aria-label="Tarih"><input name="name" required placeholder="Tatil adı" aria-label="Tatil adı"><button class="btn">' + ic('plus') + 'Tatil ekle</button></form>' +
    (years.length ? '<div class="hol-years">' + years.map(y => {
      const list = holidays.filter(h2 => h2.date.startsWith(y));
      return '<details class="hol-year"' + (y === String(ui.year) || y === today.slice(0, 4) ? ' open' : '') + '><summary><b>' + y + '</b><small class="muted">' + list.length + ' gün</small></summary><ul class="hol-list">' +
        list.map(h2 => '<li><span>' + E.fmtDate(h2.date) + ' <small class="muted">' + E.WEEKDAYS[E.weekdayOf(h2.date)] + '</small></span><span>' + esc(h2.name) + '</span><button class="icon-btn danger-h" data-act="hol-del" data-date="' + h2.date + '" aria-label="Tatili sil">' + ic('x') + '</button></li>').join('') + '</ul></details>';
    }).join('') + '</div>' : '<p class="empty">Henüz tatil girilmemiş.</p>') +
    '<div class="btn-row"><button class="btn" data-act="hol-year">' + ic('plus') + 'Bir sonraki yılın sabit tatillerini ekle</button></div>');

  /* --- Kullanıcılar --- */
  h += setCard('kullanici', 'users', 'Kullanıcılar', 'Kayıt ekranı yoktur; hesapları yöneticiler açar ve şifreleri belirler.', '<div id="users-box"><p class="muted">Yükleniyor…</p></div>');

  /* --- Yedek --- */
  h += setCard('yedek', 'box', 'Yedek', 'Ayarlar, personel, izinler ve çizelgeler tek dosyada saklanır. Kullanıcı hesapları yedeğe dahil değildir.',
    '<div class="opts">' +
    optRow('Yedeği indir', 'Tüm verileri bu cihaza bir JSON dosyası olarak kaydeder.', '<button class="btn" data-act="backup">' + ic('down') + 'İndir</button>') +
    optRow('Yedekten geri yükle', 'Mevcut verilerin tümü seçtiğiniz yedek dosyasındakilerle değiştirilir.', '<button class="btn" data-act="restore">' + ic('up') + 'Dosya seç</button>') +
    (isSuper() ? optRow('Tüm verileri sıfırla', 'Ayarlar, personel, izinler ve bütün çizelgeler silinir; başlangıç verisi yüklenir. Geri alınamaz, önce yedek indirin.', '<button class="btn danger" data-act="reset-all">' + ic('trash') + 'Sıfırla</button>', 'div', 'danger') : '') +
    '</div>');

  /* --- Görünüm --- */
  h += setCard('gorunum', 'sun', 'Görünüm', '',
    '<div class="opts">' + optRow('Tema', 'Yalnızca bu cihazda geçerlidir. Otomatik seçeneği cihazınızın ayarına uyar.',
      '<div class="seg-tabs">' + [['auto', 'Otomatik'], ['light', 'Açık'], ['dark', 'Koyu']].map(t => '<button class="' + (ui.theme === t[0] ? 'on' : '') + '" data-act="theme" data-theme="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>') + '</div>');

  return h + '</div></div>';
}
/* Ayarlar: gezinme menüsünde bulunulan bölümü işaretle */
function settingsSpy() {
  const nav = $('.set-nav'); if (!nav) return;
  const top = $('.top'), topH = top ? top.offsetHeight : 0, narrow = window.innerWidth <= 860;
  document.documentElement.style.setProperty('--top-h', topH + 'px');
  const line = topH + (narrow ? nav.offsetHeight : 0) + 40, cards = $$('.set-card');
  let cur = cards[0] && cards[0].id;
  cards.forEach(s => { if (s.getBoundingClientRect().top <= line) cur = s.id; });
  if (cards.length && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = cards[cards.length - 1].id;
  $$('button', nav).forEach(b => {
    const on = b.dataset.id === cur;
    if (on && !b.classList.contains('on') && narrow) nav.scrollTo({ left: b.offsetLeft - nav.clientWidth / 2 + b.offsetWidth / 2 });
    b.classList.toggle('on', on);
  });
}
window.addEventListener('scroll', settingsSpy, { passive: true });
window.addEventListener('resize', settingsSpy);

/* ---- Nöbet görevleri: kimler tutar, ne sıklıkla ---- */
const ASSIGN = [
  ['people', 'Personel kartında işaretlenenler'],
  ['fixed', 'Sabit tek kişi'],
  ['pool', 'Seçilen kişiler arasında dönüşümlü'],
  ['all', 'Tüm personel arasında karışık'],
  ['off', 'Kapalı (bu görev yok)']
];
const assignOf = p => p.assign || (p.mode === 'cycle' ? 'fixed' : 'people');
function postCard(c, p, isNew) {
  const as = assignOf(p), members = (c.people || []).filter(x => (x.posts || []).includes(p.id));
  const fixedId = p.fixedId || (as === 'fixed' && members[0] ? members[0].id : '');
  const active = (c.people || []).filter(x => x.active !== false);
  return '<div class="post-card" data-id="' + p.id + '" data-assign="' + as + '">' +
    '<div class="pc-row"><input name="name" value="' + esc(p.name) + '" aria-label="Görev adı"><button class="icon-btn danger-h" data-act="post-del" data-id="' + (isNew ? '' : p.id) + '" aria-label="Görevi sil">' + ic('trash') + '</button></div>' +
    '<label class="field"><span>Kimler tutar?</span><select name="assign">' + ASSIGN.map(([v, l]) => '<option value="' + v + '"' + (as === v ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></label>' +
    '<div class="show-fixed">' + field('Sabit nöbetçi', '<select name="fixedId"><option value="">Seçin</option>' + active.map(x => '<option value="' + x.id + '"' + (x.id === fixedId ? ' selected' : '') + '>' + esc(E.fullName(x)) + '</option>').join('') + '</select>', 'İhtiyaca göre seçiliyken aylık hedefi tamamlamak için atanır. Diğer sıklıklarda kendi 24/72 döngüsünü sürdürür.') + '</div>' +
    '<div class="show-pool"><span class="lbl">Dönüşüme katılacak kişiler</span><div class="pool-picks">' + active.map(x => '<label class="check pill"><input type="checkbox" name="poolIds" value="' + x.id + '"' + ((p.poolIds || []).includes(x.id) ? ' checked' : '') + '> ' + esc(E.fullName(x)) + '</label>').join('') + '</div><small class="muted">Nöbetler bu kişiler arasında adil dağıtılır; fazla tutan sonraki aylarda daha az alır.</small></div>' +
    '<div class="show-people"><span class="lbl">Bu nöbeti tutan kişiler</span><div class="pool-picks">' + active.map(x => '<label class="check pill"><input type="checkbox" name="members" value="' + x.id + '"' + ((x.posts || []).includes(p.id) ? ' checked' : '') + '> ' + esc(E.fullName(x)) + ((c.posts || []).some(o => o.id !== p.id && o.assign === 'fixed' && o.fixedId === x.id && o.assign !== 'off') ? ' <small class="muted">(sabit ' + esc((c.posts.find(o => o.assign === 'fixed' && o.fixedId === x.id) || {}).name || '') + ', bu dağıtıma girmez)</small>' : '') + '</label>').join('') + '</div><small class="muted">Aynı seçim personel kartındaki "Tuttuğu nöbet görevleri" kısmında da görünür.</small></div>' +
    '<div class="row2 show-daily">' +
    field('Sıklık', '<select name="every">' + [['need', 'İhtiyaca göre'], [1, 'Her gün'], [2, '2 günde bir'], [3, '3 günde bir'], [4, '4 günde bir']].map(([v, l]) => '<option value="' + v + '"' + (String(p.every ?? (p.id === 'ek' ? 'need' : 1)) === String(v) ? ' selected' : '') + '>' + l + '</option>').join('') + '</select>', 'İhtiyaca göre: aylık mesai / nöbet hedefi eksik kalan personel için açılır; belirli günlerde zorunlu değildir. 24/72 dinlenme kuralı korunur.') +
    field('Günde kaç kişi', '<input type="number" name="required" min="1" max="5" value="' + (p.required || 1) + '">') + '</div>' +
    '</div>';
}
function capacityNote(c) {
  const cyc = E.cycleDays(c), active = (c.people || []).filter(p => p.active !== false).length;
  let perDay = 0;
  (c.posts || []).filter(E.isActivePost).forEach(p => { perDay += E.isOnDemandPost(p) ? 0 : E.isCyclePost(p) ? 1 / cyc : (+p.required || 1) / Math.max(1, +p.every || 1); });
  const needPeople = Math.ceil(perDay * cyc - 1e-9);
  /* Mesai hedefi: 30 günlük bir ayda herkesin hedefi doldurması için günde gereken ortalama nöbetçi. */
  const H = E.monthlyHoursOf(c), per = H ? Math.ceil(H / (+(c.settings.shiftHours) || 24) - 1e-9) : 0;
  const hoursPerDay = per * active / 30, canExtra = (c.posts || []).some(p => E.isActivePost(p) && !E.isCyclePost(p) && (E.isOnDemandPost(p) || (+p.every || 1) > 1));
  const hoursNote = per ? ' Aylık ' + H + ' saat mesai için kişi başı en az <b>' + per + ' nöbet</b>, yani günde ortalama <b>' + num(hoursPerDay) + ' nöbetçi</b> gerekir.' +
    (hoursPerDay > perDay + 1e-9 ? (canExtra ? ' Aradaki fark, her gün olmayan görevlere açılan ek günlerle otomatik kapatılır.' : ' Ek gün açılabilecek (her gün olmayan) bir görev yok; bu haliyle bazı kişilerin mesaisi eksik kalır.') : '') : '';
  return '<p class="cap-note ' + (needPeople > active ? 'bad' : 'ok') + '">' + ic(needPeople > active ? 'alert' : 'check') + '<span>Bu ayarlarla günde ortalama <b>' + num(perDay) + ' nöbetçi</b> gerekiyor. 24/72 düzeninde herkes en fazla 4 günde bir tutabildiği için en az <b>' + needPeople + ' kişi</b> lazım; şu an <b>' + active + ' aktif personel</b> var.' + (needPeople > active ? ' Bu haliyle bazı günler boş kalır ya da dinlenme kuralı ihlal edilir; sıklığı azaltın veya personel ekleyin.' : '') + hoursNote + '</span></p>';
}
function postsSection(c) {
  return setCard('gorevler', 'shield', 'Nöbet görevleri', 'Her gün doldurulacak nöbet görevleri ve bunları kimlerin tutacağı. İlk görev 1. Nöbetçi; diğerleri (ör. 2. Nöbetçi) sabit bir kişiye, seçtiğiniz kişilere ya da herkese verilebilir. Personel unvanları Personel bölümünden düzenlenir.',
    '<div class="post-cards">' + (c.posts || []).map(p => postCard(c, p)).join('') + '</div>' + capacityNote(c) +
    '<div class="btn-row"><button class="btn" data-act="post-add">' + ic('plus') + 'Görev ekle</button></div>',
    saveFoot('Yeni oluşturulan çizelgelerde uygulanır; mevcut ayı güncellemek için o ayı yeniden oluşturun.', '<button class="btn primary" data-act="posts-save">Görevleri kaydet</button>'));
}

async function loadUsers(force) {
  const box = $('#users-box'); if (!box) return;
  try {
    if (!ui.users || force) ui.users = await store.listUsers();
  } catch (e) { box.innerHTML = '<p class="bal minus">' + esc(e.message) + '</p>'; return; }
  const c = cfg();
  const canEdit = u => u.uid !== me.uid && (isSuper() ? u.role !== 'super' : u.role === 'user');
  box.innerHTML = '<div class="roles"><div><b>Baş yönetici</b>Her şeye yetkilidir; yönetici hesaplarını açar.</div><div><b>Yönetici</b>E-postayla girer. Çizelge, personel, izin ve personel hesaplarını yönetir.</div><div><b>Personel</b>İsim ve şifreyle girer. Kesinleşmiş çizelgeyi görür, çıktı alır, izin talebi gönderir.</div></div>' +
    '<div class="user-list">' + ui.users.map(u => {
      const p = u.personId && E.person(c, u.personId);
      return '<div class="user-row"><div class="avatar sm" style="--c:' + (p ? colorOf(p.id) : u.role === 'user' ? '#555' : 'var(--accent)') + '">' + esc((u.displayName || u.username).slice(0, 1).toLocaleUpperCase('tr')) + '</div>' +
        '<div class="ur-main"><b>' + esc(u.displayName || u.username) + '</b>' + (u.role !== 'user' ? '<span class="chip ok">' + ROLE_LABEL[u.role] + '</span>' : '') + (u.active === false ? '<span class="chip">Pasif</span>' : '') + (u.uid === me.uid ? '<span class="chip">Siz</span>' : '') +
        '<small>' + (u.role === 'user' ? 'Kullanıcı adı' : 'E-posta') + ': <code>' + esc(u.username) + '</code>' + (p ? ' · ' + esc(E.fullName(p)) : '') +
        (canEdit(u) && u.password ? ' · Şifre: <code>' + (ui.showPw[u.uid] ? esc(u.password) : '••••••') + '</code> <button class="link" data-act="pw-show" data-uid="' + u.uid + '">' + (ui.showPw[u.uid] ? 'gizle' : 'göster') + '</button>' : '') + '</small></div>' +
        (canEdit(u) ? '<div class="ur-act"><button class="btn sm" data-act="user-edit" data-uid="' + u.uid + '">' + ic('edit') + 'Düzenle</button></div>' : '') + '</div>';
    }).join('') + '</div><div class="btn-row"><button class="btn primary" data-act="user-add">' + ic('plus') + (isSuper() ? 'Kullanıcı / yönetici ekle' : 'Personel hesabı ekle') + '</button></div>';
  settingsSpy();
}
function userModal(u) {
  const c = cfg();
  const opts = '<option value="">Bağlı değil</option>' + (c.people || []).map(p => '<option value="' + p.id + '"' + (u && u.personId === p.id ? ' selected' : '') + '>' + esc(E.fullName(p)) + '</option>').join('');
  modal({
    title: u ? (u.displayName || u.username) : 'Yeni kullanıcı',
    body: '<form class="form" id="user-form">' +
      (!u && isSuper() ? field('Hesap türü', '<select name="role"><option value="user">Personel — isim ve şifreyle girer; çizelge, çıktı, izin talebi</option><option value="admin">Yönetici — e-postayla girer; çizelge, personel, izin yönetimi</option></select>') : '') +
      field('Ad soyad', '<input name="displayName" required value="' + esc(u ? u.displayName : '') + '">') +
      (u ? '<p class="muted">' + (u.role === 'user' ? 'Kullanıcı adı' : 'E-posta') + ': <code>' + esc(u.username) + '</code> · ' + ROLE_LABEL[u.role] + '</p>' : field('<span id="un-label">Kullanıcı adı</span>', '<input name="username" required autocapitalize="none" autocomplete="off">', '<span id="un-hint">E-posta değil, isim. Kullanıcı girişte "Gülden Genç" ya da "gulden.genc" yazabilir; ikisi de aynı hesaba gider.</span>')) +
      field(u ? 'Yeni şifre' : 'Şifre', '<input name="password" ' + (u ? '' : 'required ') + 'minlength="6" autocomplete="new-password" placeholder="' + (u ? 'Değiştirmeyecekseniz boş bırakın' : 'En az 6 karakter') + '">') +
      field('Bağlı personel', '<select name="personId">' + opts + '</select>', 'Mutlaka seçin: kullanıcı kendi nöbetlerini, bakiyesini (Bakiyem) ve izin talebi ekranını yalnızca bağlı personel seçiliyse görür.') +
      (u ? '<label class="check"><input type="checkbox" name="active"' + (u.active !== false ? ' checked' : '') + '> Aktif (giriş yapabilir)</label>' : '') + '</form>',
    foot: (u ? '<button class="btn danger ghost" data-del>' + ic('trash') + 'Kullanıcıyı sil</button><span class="grow"></span>' : '') + '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="user-form">Kaydet</button>',
    onMount(el, close) {
      const roleSel = $('[name=role]', el);
      if (roleSel) roleSel.addEventListener('change', () => {
        const adm = roleSel.value === 'admin', inp = $('[name=username]', el);
        $('#un-label', el).textContent = adm ? 'E-posta adresi' : 'Kullanıcı adı';
        $('#un-hint', el).textContent = adm ? 'Yönetici bu e-posta ve şifreyle girer.' : 'E-posta değil, isim. Kullanıcı girişte "Gülden Genç" ya da "gulden.genc" yazabilir; ikisi de aynı hesaba gider.';
        inp.type = adm ? 'email' : 'text';
      });
      $('#user-form', el).addEventListener('submit', async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.target));
        try {
          await run(async () => {
            if (!u) {
              const role = v.role === 'admin' ? 'admin' : 'user';
              if (role === 'user' && v.username.includes('@')) throw new Error('Kullanıcı adı e-posta biçiminde olamaz; isim yazın (ör. gulden.genc).');
              if (role === 'admin' && !v.username.includes('@')) throw new Error('Yönetici hesabı için e-posta adresi girin.');
              if (role === 'user' && !normalizeUsername(v.username)) throw new Error('Kullanıcı adı geçersiz.');
              await store.createUser({ username: v.username, password: v.password, displayName: v.displayName.trim(), personId: v.personId, role });
            } else {
              await store.updateUser(u.uid, { displayName: v.displayName.trim(), personId: v.personId, active: !!v.active });
              if (v.password) await store.setUserPassword(u, v.password);
            }
          }, u ? 'Kullanıcı güncellendi' : 'Kullanıcı oluşturuldu: ' + (v.role === 'admin' ? v.username.trim().toLowerCase() : normalizeUsername(v.username || '')));
          close(); loadUsers(true);
        } catch (err) { /* bildirildi */ }
      });
      const del = $('[data-del]', el);
      if (del) del.onclick = async () => {
        if (!(await confirmBox('Kullanıcı silinsin mi?', esc(u.displayName || u.username) + ' artık giriş yapamaz.', 'Sil', true))) return;
        try { await run(() => store.deleteUser(u), 'Kullanıcı silindi'); close(); loadUsers(true); } catch (err) { /* */ }
      };
    }
  });
}
function accountModal() {
  modal({
    title: 'Hesabım',
    body: '<p class="lead">' + esc(me.displayName) + ' <span class="muted">(' + esc(me.username) + ')</span> <span class="chip ok">' + ROLE_LABEL[me.role] + '</span></p>' +
      '<form class="form" id="pw-form"><h3>Şifre değiştir</h3>' + field('Mevcut şifre', '<input type="password" name="old" required autocomplete="current-password">') +
      field('Yeni şifre', '<input type="password" name="n1" required minlength="6" autocomplete="new-password">') + field('Yeni şifre (tekrar)', '<input type="password" name="n2" required minlength="6" autocomplete="new-password">') +
      '<button class="btn">' + ic('key') + 'Şifreyi değiştir</button></form>' +
      '<div><h3>Tema</h3><div class="seg-tabs" style="margin-top:8px">' + [['auto', 'Otomatik'], ['light', 'Açık'], ['dark', 'Koyu']].map(t => '<button type="button" class="' + (ui.theme === t[0] ? 'on' : '') + '" data-theme="' + t[0] + '">' + t[1] + '</button>').join('') + '</div></div>',
    foot: (isAdmin() && store.mode !== 'demo' ? '<a class="btn" href="?demo" target="_blank" rel="noopener" title="Canlı verinin kopyasıyla dener; hiçbir şey kaydedilmez">Deneme modunda aç</a>' : '') + '<button class="btn danger ghost" data-logout>' + ic('out') + 'Çıkış yap</button>',
    onMount(el, close) {
      $$('[data-theme]', el).forEach(b => { b.onclick = () => { ui.theme = b.dataset.theme; setPref('theme', ui.theme); applyTheme(); $$('[data-theme]', el).forEach(x => x.classList.toggle('on', x === b)); }; });
      $('#pw-form', el).addEventListener('submit', async e => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.target));
        if (v.n1 !== v.n2) { toast('Yeni şifreler aynı değil.', 'err'); return; }
        try { await run(() => store.changeOwnPassword(v.old, v.n1), 'Şifreniz değiştirildi'); close(); } catch (err) { /* */ }
      });
      $('[data-logout]', el).onclick = () => { close(); store.logout(); };
    }
  });
}

/* ================= Benim ayım ================= */
/* Personelin seçili ay özeti: nöbet ve saat, hafta sonu/tatil, fazla mesai bakiyesi, yıllık izin ve sıradaki nöbetler. */
function myMonthCard(ym) {
  const c = cfg(), pid = me.personId, p = E.person(c, pid), sched = data.schedules[ym], y = +today.slice(0, 4);
  if (!p) return '';
  const monthName = E.MONTHS[E.ymParts(ym).m - 1];
  const shifts = sched ? E.personShifts(c, { [ym]: sched }, pid) : [];
  const row = sched ? E.monthHours(c, sched, ym).find(r => r.person.id === pid) : null;
  const target = row ? Math.round(row.target) : Math.round(E.hoursTarget(c, p, ym));
  const hours = row ? row.hours : shifts.length * hrsOf(), icapDays = E.onCallDates(c, pid, ym);
  const wk = shifts.filter(x => ['sat', 'sun', 'hol'].includes(E.dayCat(c, x.date))).length;
  const L = E.overtimeLedger(c, data.schedules, pid, callouts());
  const [{ right, left }, ...later] = E.annualStatus(c, pid, y);
  const next = E.personShifts(c, data.schedules, pid, today).slice(0, 4);
  const multi = (c.posts || []).filter(E.isActivePost).length > 1;
  const stat = (v, l, cls = '') => '<span class="mm-stat ' + cls + '"><b>' + v + '</b><small>' + l + '</small></span>';
  const pct = target > 0 ? Math.min(100, hours / target * 100) : 0;
  let h = '<section class="my-month" aria-label="Benim ayım"><div class="mm-head"><b>Benim ayım</b><small>' + monthName + (sched ? (sched.status === 'final' ? '' : ' · <em class="draft-tag">taslak</em>') : ' · yayınlanmadı') + '</small></div>';
  if (sched) {
    h += '<div class="mm-stats">' + stat(shifts.length, 'nöbet') + stat(hours, target > 0 ? '/ ' + target + ' saat' : 'saat', target > 0 && hours < target ? 'warn' : '') + stat(wk, 'h.sonu / tatil') +
      (L ? stat((L.balance > 0 ? '+' : '') + num(L.balance, 0), 'sa bakiye', L.balance < 0 ? 'neg' : '') : stat(right ? num(left, 1) : '–', 'gün izin')) + '</div>' +
      (target > 0 ? '<div class="mm-bar" role="img" aria-label="Aylık hedefin yüzde ' + Math.round(pct) + ' kadarı"><i style="width:' + pct + '%"></i></div>' : '');
    if (L && right) h += '<p class="mm-sub">Yıllık izin: <b>' + num(left, 1) + '</b> / ' + num(right, 1) + ' gün kaldı' + later.map(a => ' · ' + a.year + ': <b>' + num(a.left, 1) + '</b> / ' + num(a.right, 1)).join('') + '</p>';
  }
  if (icapDays.length) h += '<p class="mm-sub">İcap günleriniz: <b>' + icapDays.map(x => +x.slice(8)).join(', ') + ' ' + monthName + '</b> (' + icapDays.length + ' × 8 saat)</p>';
  h += '<div class="mm-next"><small>Sıradaki nöbetleriniz</small>' + (next.length ? next.map(x => {
    const pst = E.post(c, x.postId), busy = swapOpenFor(x.date);
    return '<span class="mm-item" title="' + esc(E.fmtDateLong(x.date) + (pst ? ' · ' + pst.name : '')) + '"><em>' + E.fmtDate(x.date).slice(0, -5) + '</em> ' + E.WEEKDAYS_SHORT[E.weekdayOf(x.date)] + (multi && pst ? ' · ' + esc(E.postLabel(pst)) : '') + (isDraft(x.date.slice(0, 7)) ? '<i class="mm-tag draft-tag" title="Çizelge kesinleşmedi; değişebilir">taslak</i>' : '') +
      (busy ? '<i class="mm-tag">takasta</i>' : !isAdmin() ? '<button class="link mm-swap" data-act="swap-new" data-date="' + x.date + '" title="Bu nöbet için takas öner">Takas</button>' : '') + '</span>';
  }).join('') : '<span class="muted">Yayınlanmış yaklaşan nöbetiniz yok.</span>') + '</div>';
  if (next.some(x => published(x.date.slice(0, 7))) || (published(ym) && icapDays.length)) h += '<button class="btn sm mm-ics" data-act="ics">' + ic('cal') + 'Takvime ekle</button>';
  return h + '</section>';
}

/* ================= Takvime ekle (.ics) ================= */
function downloadIcs() {
  if (!me.personId) return;
  const from = E.dateOf(E.addMonths(today.slice(0, 7), -1), 0);
  const { text, count, icap } = buildIcs(cfg(), finalScheds(), me.personId, { from });
  if (!count) { toast('Takvime eklenecek yayınlanmış nöbetiniz ya da icap gününüz yok.', 'warn'); return; }
  download(new Blob([text], { type: 'text/calendar;charset=utf-8' }), 'nobetlerim.ics');
  toast([count - icap ? (count - icap) + ' nöbet' : '', icap ? icap + ' icap günü' : ''].filter(Boolean).join(' ve ') + ' takvim dosyasına yazıldı. Dosyayı açıp takviminize ekleyin; her görevden önceki akşam 20:00\'de hatırlatma gelir.');
}

/* ================= Nöbet takası ================= */
const SWAP_STATUS = { peer: ['Karşı tarafın yanıtı bekleniyor', 'draft'], admin: ['Yönetici onayı bekleniyor', 'draft'], approved: ['Onaylandı', 'ok'], rejected: ['Yönetici reddetti', 'rej'], declined: ['Karşı taraf kabul etmedi', 'rej'] };
const swapsAll = () => (data && data.swaps) || [];
const swapOpen = w => w.status === 'peer' || w.status === 'admin';
/* Yanıt bekleyen takaslar: yöneticide onay sırası, personelde kendisine gelen öneriler. */
const swapsWaiting = () => !data ? [] : isAdmin() ? swapsAll().filter(w => w.status === 'admin') : swapsAll().filter(w => w.status === 'peer' && w.toPersonId === me.personId);
const swapOpenFor = date => swapsAll().some(w => swapOpen(w) && ((w.fromPersonId === me.personId && w.fromDate === date) || (w.toPersonId === me.personId && w.toDate === date)));
const swapWho = w => E.fullName(E.person(cfg(), w.fromPersonId)) + ' ⇄ ' + E.fullName(E.person(cfg(), w.toPersonId));
const swapWhat = w => E.fmtDate(w.fromDate) + (w.toDate ? ' ↔ ' + E.fmtDate(w.toDate) : ' (karşılıksız devir)');
const fmtStamp = ms => new Date(ms).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });
const shiftLabel = (date, postId) => { const pst = E.post(cfg(), postId), multi = (cfg().posts || []).filter(E.isActivePost).length > 1; return E.fmtDateLong(date) + (multi && pst ? ' · ' + esc(pst.name) : ''); };
function swapIssuesHtml(plan) {
  if (!plan.ok) return '<p class="cap-note bad">' + ic('alert') + '<span>' + esc(plan.stale) + '</span></p>';
  if (!plan.issues.length) return '<p class="cap-note ok">' + ic('check') + '<span>Takas 24/72 ve diğer kurallara uygun.</span></p>';
  return '<div class="cap-note warn">' + ic('alert') + '<span>Takas şu kurallarla çelişiyor; yönetici yine de onaylayabilir:<ul>' + plan.issues.map(i => '<li>' + esc(i.msg) + '</li>').join('') + '</ul></span></div>';
}

/* Personel: kendi nöbeti için takas önerisi. */
function swapModal(date) {
  const c = cfg(), ym = date.slice(0, 7), sched = data.schedules[ym];
  const myPost = E.shiftPosts(c, sched, me.personId, date)[0];
  if (!myPost || !hasSched(ym) || date < today) { toast('Bu gün çizelgede bir nöbetiniz yok.', 'err'); return; }
  if (swapOpenFor(date)) { toast('Bu nöbet için zaten açık bir takas öneriniz var.', 'warn'); return; }
  const people = (c.people || []).filter(p => p.active !== false && p.id !== me.personId && (p.posts || []).length);
  if (!people.length) { toast('Takas yapılabilecek başka personel yok.', 'err'); return; }
  const st = { to: '', mode: 'swap', toDate: '' };
  const theirShifts = pid => E.personShifts(c, data.schedules, pid, today).filter(x => x.date !== date && hasSched(x.date.slice(0, 7)));
  const current = () => ({ fromPersonId: me.personId, fromDate: date, fromPost: myPost, toPersonId: st.to, toDate: st.mode === 'swap' ? st.toDate : '', toPost: st.mode === 'swap' && st.toDate ? (theirShifts(st.to).find(x => x.date === st.toDate) || {}).postId || '' : '' });
  const part = () => {
    if (!st.to) return '<p class="muted">Önce takas yapmak istediğiniz kişiyi seçin.</p>';
    const ts = theirShifts(st.to), who = esc(E.fullName(E.person(c, st.to)));
    let h = '<div class="seg-tabs sw-mode" role="tablist">' + [['swap', 'Nöbet değiş'], ['give', 'Karşılıksız devret']].map(m => '<button type="button" role="tab" aria-selected="' + (st.mode === m[0]) + '" class="' + (st.mode === m[0] ? 'on' : '') + '" data-mode="' + m[0] + '">' + m[1] + '</button>').join('') + '</div>';
    if (st.mode === 'swap') {
      h += ts.length ? '<p class="muted small">Karşılığında ' + who + ' kişisinin hangi nöbetini alırsınız?</p><div class="sw-days">' + ts.slice(0, 24).map(x => '<button type="button" class="sw-day' + (st.toDate === x.date ? ' on' : '') + '" data-date="' + x.date + '"><b>' + E.fmtDate(x.date).slice(0, -5) + '</b><small>' + E.WEEKDAYS_SHORT[E.weekdayOf(x.date)] + '</small></button>').join('') + '</div>'
        : '<p class="muted">' + who + ' için çizelgede yaklaşan nöbet yok. Karşılıksız devredebilirsiniz.</p>';
    } else h += '<p class="muted small">Nöbetinizi karşılıksız devredersiniz: ' + who + ' sizin yerinize tutar, saatler ona yazılır.</p>';
    const w = current();
    if (st.mode === 'give' || w.toDate) h += swapIssuesHtml(E.swapPlan(c, data.schedules, w));
    return h;
  };
  modal({
    title: 'Takas öner', wide: true,
    body: '<p class="lead">Sizin nöbetiniz: <b>' + shiftLabel(date, myPost) + '</b></p>' + (isDraft(ym) ? '<p class="cap-note">' + ic('alert') + '<span><b>Taslak çizelge.</b> Takas taslağa göre önerilir; yönetici çizelgeyi kesinleştirmeden önce nöbetler değişebilir.</span></p>' : '') + '<form class="form" id="sw-form" onsubmit="return false">' +
      field('Kiminle?', '<select name="to"><option value="">Seçin</option>' + people.map(p => '<option value="' + p.id + '">' + esc(E.fullName(p)) + '</option>').join('') + '</select>') +
      '<div id="sw-part">' + part() + '</div>' +
      field('Not (isteğe bağlı)', '<input name="note" maxlength="200" placeholder="Ör. O gün ailevi bir işim var">') + '</form>' +
      '<p class="note">Öneri önce karşı tarafa gider. Kabul ederse yönetici onaylar ve çizelgeye işlenir.</p>',
    foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" data-send disabled>' + ic('swap') + 'Öneriyi gönder</button>',
    onMount(el, close) {
      const f = $('#sw-form', el), send = $('[data-send]', el);
      const refresh = () => { $('#sw-part', el).innerHTML = part(); const w = current(); send.disabled = !w.toPersonId || (st.mode === 'swap' && !w.toDate); };
      f.elements.to.addEventListener('change', () => { st.to = f.elements.to.value; st.toDate = ''; st.mode = st.to && !theirShifts(st.to).length ? 'give' : 'swap'; refresh(); });
      $('#sw-part', el).addEventListener('click', e => {
        const m = e.target.closest('[data-mode]'), d = e.target.closest('.sw-day');
        if (m) { st.mode = m.dataset.mode; refresh(); }
        if (d) { st.toDate = d.dataset.date; refresh(); }
      });
      send.onclick = async () => {
        const w = current(), plan = E.swapPlan(cfg(), data.schedules, w);
        if (!plan.ok) { toast(plan.stale, 'err'); return; }
        try { await run(() => store.createSwap({ ...w, fromName: me.displayName || '', note: f.elements.note.value.trim() }), 'Takas öneriniz ' + E.fullName(E.person(c, w.toPersonId)) + ' kişisine iletildi'); close(); } catch (err) { /* bildirildi */ }
      };
    }
  });
}

/* Takas ayrıntısı: duruma ve role göre kabul / ret / onay / geri çekme. */
function swapDetailModal(id) {
  const body = () => {
    const w = swapsAll().find(x => x.id === id);
    if (!w) return '<p class="muted">Bu takas kaydı artık yok.</p>';
    const c = cfg(), st = SWAP_STATUS[w.status] || SWAP_STATUS.peer, plan = swapOpen(w) ? E.swapPlan(c, data.schedules, w) : null;
    const pn = pid => pname(E.person(c, pid));
    let h = '<div class="sw-card"><div class="sw-side"><small>Öneren</small>' + pn(w.fromPersonId) + '<span>' + shiftLabel(w.fromDate, w.fromPost) + '</span><em>nöbetini veriyor</em></div><span class="sw-arrow">' + ic('swap') + '</span>' +
      '<div class="sw-side"><small>Karşı taraf</small>' + pn(w.toPersonId) + (w.toDate ? '<span>' + shiftLabel(w.toDate, w.toPost) + '</span><em>nöbetini veriyor</em>' : '<span>Karşılıksız devir</span><em>yalnızca nöbeti alıyor</em>') + '</div></div>' +
      '<p><span class="chip ' + st[1] + '">' + st[0] + '</span></p>' +
      (w.note ? '<p class="muted">Öneren notu: “' + esc(w.note) + '”</p>' : '') + (w.peerNote ? '<p class="muted">Karşı taraf notu: “' + esc(w.peerNote) + '”</p>' : '') + (w.reply ? '<p class="muted">Yönetici notu: “' + esc(w.reply) + '”</p>' : '') +
      '<ul class="sw-steps"><li class="done">Önerildi · ' + fmtStamp(w.createdAt) + '</li>' +
      (w.peerAt ? '<li class="' + (w.status === 'declined' ? 'no' : 'done') + '">Karşı taraf ' + (w.status === 'declined' ? 'kabul etmedi' : 'kabul etti') + ' · ' + fmtStamp(w.peerAt) + '</li>' : '<li>Karşı tarafın yanıtı</li>') +
      (w.decidedAt ? '<li class="' + (w.status === 'approved' ? 'done' : 'no') + '">' + esc(w.decidedBy || 'Yönetici') + ' ' + (w.status === 'approved' ? 'onayladı' : 'reddetti') + ' · ' + fmtStamp(w.decidedAt) + '</li>' : w.status === 'declined' ? '' : '<li>Yönetici onayı</li>') + '</ul>';
    if (plan) h += swapIssuesHtml(plan);
    const acts = [];
    if (w.status === 'peer' && w.toPersonId === me.personId) acts.push('<button class="btn" data-sw="decline">Kabul etme</button><button class="btn primary" data-sw="accept"' + (plan && !plan.ok ? ' disabled' : '') + '>' + ic('check') + 'Kabul et</button>');
    if (swapOpen(w) && w.fromUid === me.uid) acts.push('<button class="btn danger" data-sw="cancel">Öneriyi geri çek</button>');
    if (isAdmin() && w.status === 'admin') acts.push('<button class="btn" data-sw="reject">Reddet</button><button class="btn primary" data-sw="approve"' + (plan && !plan.ok ? ' disabled' : '') + '>' + ic('check') + 'Onayla ve işle</button>');
    if (isAdmin() && w.status !== 'admin' && w.fromUid !== me.uid) acts.push('<button class="btn danger ghost" data-sw="delete">' + ic('trash') + 'Kaydı sil</button>');
    if ((w.status === 'peer' && w.toPersonId === me.personId) || (isAdmin() && w.status === 'admin')) h += field('Not (isteğe bağlı)', '<input id="sw-note" maxlength="200" placeholder="Karşı taraf bu notu görür">');
    return h + (acts.length ? '<div class="sw-acts">' + acts.join('') + '</div>' : '');
  };
  modal({
    title: 'Nöbet takası', wide: true, body: '<div id="swd-body">' + body() + '</div>',
    onMount(el, close) {
      ui.liveModal = () => { if (!el.isConnected) { ui.liveModal = null; return; } const n = $('#sw-note', el), v = n ? n.value : ''; $('#swd-body', el).innerHTML = body(); if (v && $('#sw-note', el)) $('#sw-note', el).value = v; };
      el.addEventListener('click', async e => {
        const b = e.target.closest('[data-sw]'); if (!b) return;
        const w = swapsAll().find(x => x.id === id); if (!w) return;
        const note = (($('#sw-note', el) || {}).value || '').trim(), k = b.dataset.sw;
        try {
          if (k === 'accept' || k === 'decline') await run(() => store.answerSwap(id, k === 'accept', note), k === 'accept' ? 'Kabul ettiniz; yönetici onayına gönderildi' : 'Takas önerisi kabul edilmedi');
          else if (k === 'cancel') { if (!(await confirmBox('Öneri geri çekilsin mi?', 'Takas önerisi silinecek.', 'Geri çek', true))) return; await run(() => store.deleteSwap(id), 'Takas önerisi geri çekildi'); }
          else if (k === 'delete') { if (!(await confirmBox('Takas kaydı silinsin mi?', 'Kayıt kalıcı olarak silinir. Çizelgeye işlenmiş değişiklikler korunur.', 'Sil', true))) return; await run(() => store.deleteSwap(id), 'Takas kaydı silindi'); }
          else if (k === 'reject') await run(() => store.resolveSwap(id, {}, { status: 'rejected', reply: note, decidedBy: me.displayName, decidedAt: Date.now() }), 'Takas reddedildi');
          else if (k === 'approve') {
            const plan = E.swapPlan(cfg(), data.schedules, w);
            if (!plan.ok) { toast(plan.stale, 'err'); return; }
            if (plan.issues.length && !(await confirmBox('Kural ihlali var', 'Takas şu ihlallere yol açıyor:<ul class="issue-list">' + plan.issues.map(i => '<li class="error">' + esc(i.msg) + '</li>').join('') + '</ul>Yine de onaylansın mı?', 'Onayla'))) return;
            await run(() => store.resolveSwap(id, plan.schedules, { status: 'approved', reply: note, decidedBy: me.displayName, decidedAt: Date.now() }), 'Takas onaylandı ve çizelgeye işlendi');
          }
          close();
        } catch (err) { /* bildirildi */ }
      });
    }
  });
}

/* İzinler sayfasında takas listesi. */
function swapsPanel() {
  const list = swapsAll().filter(w => isAdmin() || w.fromPersonId === me.personId || w.toPersonId === me.personId);
  if (!list.length) return isAdmin() || !me.personId ? '' : '<section class="panel"><h2>Nöbet takasları</h2><p class="muted">Takas önermek için Çizelge sayfasında kendi nöbet gününüze dokunun ve <b>Takas öner</b>\'i seçin.</p></section>';
  const waiting = new Set(swapsWaiting().map(w => w.id)), open = list.filter(swapOpen), done = list.filter(w => !swapOpen(w));
  const row = w => { const st = SWAP_STATUS[w.status] || SWAP_STATUS.peer, wait = waiting.has(w.id);
    return '<div class="leave-row req sw-row' + (wait ? ' waiting' : '') + '"><div class="lr-main">' + ic('swap') + '<span>' + esc(swapWho(w)) + '</span><span class="chip ' + st[1] + '">' + st[0] + '</span></div>' +
      '<div class="lr-dates">' + swapWhat(w) + '</div><div class="lr-note">' + (w.note ? esc(w.note) : '') + '<small>Öneri: ' + new Date(w.createdAt).toLocaleDateString('tr-TR') + '</small></div>' +
      '<div class="lr-act"><button class="btn sm' + (wait ? ' primary' : '') + '" data-act="swap-open" data-id="' + w.id + '">' + (wait ? 'Yanıtla' : 'Aç') + '</button></div></div>'; };
  return '<section class="panel"><h2>Nöbet takasları ' + (waiting.size ? '<span class="count err">' + waiting.size + '</span>' : '') + '</h2>' +
    (open.length ? '<div class="leave-list">' + open.map(row).join('') + '</div>' : '<p class="muted">Açık takas yok.</p>') +
    (done.length ? '<details class="others"><summary>Sonuçlanan takaslar (' + done.length + ')</summary><div class="leave-list">' + done.map(row).join('') + '</div></details>' : '') + '</section>';
}

/* ================= Bildirim merkezi =================
   Sunucusuz: bildirimler veriden türetilir (inbox.js). Uygulama açıkken yeni bildirim gelirse ekranda kısa
   uyarı, sekme arka plandaysa (izin verilmişse) sistem bildirimi gösterilir. Nöbet hatırlatması günde bir kez. */
const inboxItems = () => buildInbox({ me, admin: isAdmin(), cfg: cfg(), schedules: data.schedules, requests: data.requests, swaps: data.swaps, today });
const seenAt = () => Math.max(+me.seenAt || 0, +pref('seen-' + me.uid, 0) || 0);
const agoTxt = ms => { const s = (Date.now() - ms) / 1000; return s < 60 ? 'az önce' : s < 3600 ? Math.floor(s / 60) + ' dk önce' : s < 86400 ? Math.floor(s / 3600) + ' sa önce' : s < 7 * 86400 ? Math.floor(s / 86400) + ' gün önce' : new Date(ms).toLocaleDateString('tr-TR'); };
const notifyOk = () => 'Notification' in window && Notification.permission === 'granted';
async function systemNotify(title, body, tag, url) {
  if (!notifyOk()) return;
  try {
    const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
    if (reg) await reg.showNotification(title, { body, tag, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', data: { url: '/' + (url || '') } });
    else new Notification(title, { body, tag, icon: '/icons/icon-192.png' });
  } catch (e) { /* yok say */ }
}
function renderBell() {
  const items = inboxItems(), seen = seenAt(), unread = items.filter(x => x.at > seen);
  const b = $('#bell-n');
  if (b) { b.hidden = !unread.length; b.textContent = unread.length > 9 ? '9+' : unread.length; }
  try { if (navigator.setAppBadge) { if (unread.length) navigator.setAppBadge(unread.length); else navigator.clearAppBadge(); } } catch (e) { /* yok say */ }
  /* Oturum açıkken yeni gelenler (yöneticinin izin talebi uyarısı zaten ayrı gösteriliyor) */
  if (ui.inboxKnown) unread.filter(x => !ui.inboxKnown.has(x.id) && !x.id.startsWith('adm-req-') && !x.id.startsWith('rem-')).forEach(x => {
    if (document.hidden) systemNotify(x.title, x.text, x.id, x.href); else toast(x.title, 'warn');
  });
  ui.inboxKnown = new Set(items.map(x => x.id));
  /* Nöbet hatırlatması: günde bir kez sistem bildirimi */
  const rem = items.find(x => x.id.startsWith('rem-'));
  if (rem && notifyOk() && pref('rem-' + me.uid, '') !== rem.id) { setPref('rem-' + me.uid, rem.id); systemNotify(rem.title, rem.text, rem.id, rem.href); }
  if (ui.liveInbox) ui.liveInbox();
}
function inboxModal() {
  const seen0 = seenAt();
  const body = () => {
    const items = inboxItems();
    let h = items.length ? '<div class="inbox">' + items.map(x => '<button type="button" class="ib-item' + (x.at > seen0 ? ' new' : '') + '" data-ib="' + esc(x.id) + '"><span class="ib-ic">' + ic(x.icon) + '</span><span class="ib-t"><b>' + esc(x.title) + '</b><small>' + esc(x.text) + '</small></span><time>' + agoTxt(x.at) + '</time></button>').join('') + '</div>'
      : '<p class="empty-note">Henüz bildirim yok. Çizelge yayınlandığında, talebiniz yanıtlandığında ya da size takas önerildiğinde burada görünür.</p>';
    if ('Notification' in window && Notification.permission === 'default') h += '<div class="ib-perm"><span>' + ic('bell') + 'Uygulama arka plandayken de bildirim ve nöbet hatırlatması alın.</span><button class="btn sm primary" data-perm>Bildirimleri aç</button></div>';
    else if ('Notification' in window && Notification.permission === 'denied') h += '<p class="note">Sistem bildirimleri tarayıcı ayarlarından kapatılmış. Açmak için adres çubuğundaki site ayarlarını kullanın.</p>';
    if (me.personId) h += '<p class="note">Uygulama kapalıyken de hatırlatma için nöbetlerinizi <button class="link" data-ics>takviminize ekleyin</button>: her nöbetten önceki akşam 20:00\'de telefonunuz hatırlatır.</p>';
    return h;
  };
  modal({
    title: 'Bildirimler', body: '<div id="ib-body">' + body() + '</div>',
    onMount(el, close) {
      ui.liveInbox = () => { if (!el.isConnected) { ui.liveInbox = null; return; } $('#ib-body', el).innerHTML = body(); };
      const now = Date.now(); setPref('seen-' + me.uid, String(now)); me.seenAt = now;
      store.markSeen(now).catch(e => console.warn('Okundu bilgisi kaydedilemedi:', e));
      renderBell();
      el.addEventListener('click', async e => {
        if (e.target.closest('[data-perm]')) { try { await Notification.requestPermission(); } catch (x) { /* yok say */ } if (notifyOk()) toast('Bildirimler açıldı'); if (ui.liveInbox) ui.liveInbox(); return; }
        if (e.target.closest('[data-ics]')) { downloadIcs(); return; }
        const b = e.target.closest('[data-ib]'); if (!b) return;
        const x = inboxItems().find(i => i.id === b.dataset.ib); if (!x) return;
        close();
        if (x.act === 'swap-open') swapDetailModal(x.data);
        else if (x.act === 'avail-review') { ui.ym = x.data; location.hash = '#/cizelge/' + ui.ym; monthRequestsModal(); }
        else if (x.href) { if (x.href.startsWith('#/cizelge/')) ui.ym = x.href.slice(10); location.hash = x.href; }
      });
    }
  });
}

/* ================= Olaylar ================= */
const actions = {
  month(t) { ui.ym = E.addMonths(ui.ym, +t.dataset.n); location.hash = '#/cizelge/' + ui.ym; },
  year(t) { ui.year += +t.dataset.n; render(); },
  'annual-load'() { annualLoadModal(); },
  focus(t) { ui.focus = t.dataset.pid && ui.focus !== t.dataset.pid ? t.dataset.pid : null; render(); },
  cell(t) { if (ui.rangePick) rangeCell(+t.dataset.d); else cellModal(+t.dataset.d); },
  'range-start'() { ui.rangePick = ui.rangePick ? null : { from: null }; if (ui.rangePick && ui.view === 'table') { ui.view = 'cal'; } render(); },
  'range-cancel'() { ui.rangePick = null; render(); },
  'deputy-add'() { deputyModal({}); },
  async 'deputy-del'(t) {
    const dp = (cfg().deputies || []).find(x => x.id === t.dataset.id);
    if (!dp || !(await confirmBox('Vekalet silinsin mi?', esc(E.fullName(E.person(cfg(), dp.personId))) + ' · ' + depSpan(dp) + '. Vekalet saatleri hesaptan çıkar ve bu günlere yeniden nöbet yazılabilir. Daha önce yerine atanan nöbetler olduğu gibi kalır.', 'Sil', true))) return;
    await saveCfg(c => { c.deputies = (c.deputies || []).filter(x => x.id !== dp.id); }, 'Vekalet silindi').catch(() => { });
  },
  'month-requests'() { monthRequestsModal(); },
  'ot-edit'(t) { overtimeBalanceModal(t.dataset.pid); },
  'ot-month'(t) { monthTransferModal(t.dataset.ym); },
  async 'ot-month-undo'(t) {
    const ym = t.dataset.ym, n = (cfg().overtimeAdjustments || []).filter(a => a.source === 'month' && a.month === ym).length;
    if (!n || !(await confirmBox(E.monthLabel(ym) + ' aktarımı geri alınsın mı?', E.monthLabel(ym) + ' için eklenen aktarım kayıtları silinir; bakiyeler aktarım öncesine döner. Elle girdiğiniz diğer düzeltmeler etkilenmez.', 'Geri al', true))) return;
    await saveCfg(c => { c.overtimeAdjustments = (c.overtimeAdjustments || []).filter(a => !(a.source === 'month' && a.month === ym)); }, E.monthLabel(ym) + ' aktarımı geri alındı').catch(() => { });
  },
  generate: doGenerate,
  async finalize() {
    const s = clone(data.schedules[ui.ym]);
    s.status = s.status === 'final' ? 'draft' : 'final';
    if (s.status === 'final') {
      s.finalizedAt = Date.now();
      const errs = E.validate(cfg(), data.schedules, ui.ym).filter(i => i.level === 'error').length;
      if (errs && !(await confirmBox('Kural ihlali var', errs + ' ihlal bulunuyor. Yine de kesinleştirilsin mi?', 'Kesinleştir'))) return;
    }
    await run(() => store.saveSchedule(s), s.status === 'final' ? 'Çizelge kesinleştirildi' : 'Taslağa alındı').catch(() => { });
  },
  async 'delete-sched'() {
    if (!(await confirmBox('Çizelge silinsin mi?', E.monthLabel(ui.ym) + ' çizelgesi tamamen silinecek. Bu ayın nöbetleri bakiye hesabından da çıkar.', 'Sil', true))) return;
    await run(() => store.deleteSchedule(ui.ym), 'Silindi').catch(() => { });
  },
  print: printSchedule,
  documents() { openDocuments({ cfg: cfg(), schedules: data.schedules, ym: ui.ym, modal, download, toast, store, busy, admin: isAdmin(), me, callouts: callouts() }); },
  async 'callout-pay'(t) {
    const x = callouts().find(c => c.id === t.dataset.id), pay = t.dataset.pay;
    if (!x || E.calloutPay(x) === pay) return;
    await run(() => store.setCalloutPay(x.id, pay), 'Acil çağrı · ' + (pay === 'ucret' ? 'ücret olarak işaretlendi; bakiyeye yazılmaz' : 'fazla mesai bakiyesine eklendi')).catch(() => { });
  },
  'callout-add'() { calloutModal(today, { admin: true }); },
  async 'callout-del'(t) {
    const x = callouts().find(c => c.id === t.dataset.id);
    if (!x || !(await confirmBox('Acil çağrı kaydı silinsin mi?', calloutSpan(x) + ' · ' + hrsTxt(E.calloutHours(x)) + (E.calloutPay(x) === 'izin' ? ' bakiyeden çıkarılacak.' : E.calloutPay(x) === 'ucret' ? ' ücret listesinden çıkarılacak.' : ''), 'Sil', true))) return;
    await run(() => store.deleteCallout(x.id), 'Acil çağrı kaydı silindi').catch(() => { });
  },
  xlsx() { download(buildXlsx(cfg(), data.schedules, ui.ym), fileBase() + '.xlsx'); },
  async png() { await exportFile(() => pngBlob(cfg(), data.schedules, ui.ym), '.png'); },
  async pdf() { await exportFile(() => pdfBlob(cfg(), data.schedules, ui.ym), '.pdf'); },
  account: accountModal,
  inbox: inboxModal,
  ics: downloadIcs,
  'swap-new'(t) { swapModal(t.dataset.date); },
  'swap-open'(t) { $$('#modal-root .modal-wrap').forEach(m => m.remove()); document.body.classList.remove('modal-open'); swapDetailModal(t.dataset.id); },
  theme(t) { ui.theme = t.dataset.theme; setPref('theme', ui.theme); applyTheme(); render(); },
  async 'rule-del'(t) { await saveCfg(c => { c.rules = (c.rules || []).filter(r => r.id !== t.dataset.id); }, 'Kural silindi').catch(() => { }); },
  'rule-date'() {
    const c = cfg(), people = (c.people || []).filter(p => p.active !== false);
    modal({
      title: 'Tarih kuralı',
      body: '<form class="form" id="rule-form">' + field('Personel', '<select name="personId" required>' + people.map(p => '<option value="' + p.id + '">' + esc(E.fullName(p)) + '</option>').join('') + '</select>') +
        field('Kural', '<select name="mode"><option value="cannot">Bu tarihlerde nöbet tutamaz</option><option value="must">Bu tarihlerde mutlaka nöbet tutar</option></select>', '"Mutlaka tutar" genelde tek gün için kullanılır; 24/72 nedeniyle art arda günler tutulamaz.') +
        '<div class="row2">' + field('Başlangıç', '<input type="date" name="from" required value="' + E.dateOf(E.addMonths(today.slice(0, 7), 1), 0) + '">') + field('Bitiş (dahil)', '<input type="date" name="to" required value="' + E.dateOf(E.addMonths(today.slice(0, 7), 1), 0) + '">') + '</div>' +
        ((c.posts || []).length > 1 ? field('Görev (mutlaka tutar için)', '<select name="postId"><option value="">Kişinin görevi</option>' + c.posts.map(p => '<option value="' + p.id + '">' + esc(p.name) + '</option>').join('') + '</select>') : '') +
        field('Açıklama', '<input name="note" placeholder="İsteğe bağlı, ör. eğitim, bayram talebi">') + '</form>',
      foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="rule-form">Ekle</button>',
      onMount(el, close) {
        $('#rule-form', el).addEventListener('submit', async e => {
          e.preventDefault();
          const v = Object.fromEntries(new FormData(e.target));
          if (v.to < v.from) { toast('Bitiş tarihi başlangıçtan önce olamaz.', 'err'); return; }
          try { await saveCfg(c2 => { (c2.rules = c2.rules || []).push({ id: uid(), type: 'date', personId: v.personId, mode: v.mode, from: v.from, to: v.to, postId: v.mode === 'must' ? (v.postId || '') : '', note: (v.note || '').trim() }); }, 'Kural eklendi; etkisi için çizelgeyi yeniden oluşturun'); close(); } catch (err) { /* */ }
        });
      }
    });
  },
  'rule-apart'() {
    const c = cfg(), people = (c.people || []).filter(p => p.active !== false);
    if (people.length < 2) { toast('En az iki aktif personel gerekli.', 'err'); return; }
    const opts = sel => people.map((p, i) => '<option value="' + p.id + '"' + (i === sel ? ' selected' : '') + '>' + esc(E.fullName(p)) + '</option>').join('');
    modal({
      title: 'Birlikte tutamaz',
      body: '<p class="muted">Seçilen iki kişi aynı gün (hangi görevde olursa olsun) nöbete yazılmaz.</p><form class="form" id="apart-form"><div class="row2">' + field('1. kişi', '<select name="a">' + opts(0) + '</select>') + field('2. kişi', '<select name="b">' + opts(1) + '</select>') + '</div></form>',
      foot: '<button class="btn ghost" data-close>Vazgeç</button><button class="btn primary" form="apart-form">Ekle</button>',
      onMount(el, close) {
        $('#apart-form', el).addEventListener('submit', async e => {
          e.preventDefault();
          const v = Object.fromEntries(new FormData(e.target));
          if (v.a === v.b) { toast('İki farklı kişi seçin.', 'err'); return; }
          try { await saveCfg(c2 => { (c2.rules = c2.rules || []).push({ id: uid(), type: 'apart', a: v.a, b: v.b }); }, 'Kural eklendi'); close(); } catch (err) { /* */ }
        });
      }
    });
  },
  async 'reset-all'() {
    if (!(await confirmBox('Tüm veriler sıfırlansın mı?', '<b>Tüm ayarlar, personel, izin kayıtları ve bütün çizelgeler silinir</b>; başlangıçtaki 6 personel ve Kasım 2026 çizelgesi yüklenir. Kullanıcı hesapları ve izin talepleri silinmez. Bu işlem geri alınamaz; önce yedek indirmeniz önerilir.', 'Sıfırla', true))) return;
    const s = E.sampleNovember();
    run(() => store.replaceAll({ config: E.defaultConfig(), schedules: { [s.ym]: s } }), 'Veriler sıfırlandı').catch(() => { });
  },
  'this-month'() { ui.ym = today.slice(0, 7); location.hash = '#/cizelge/' + ui.ym; },
  view(t) { ui.view = t.dataset.view; setPref('view', ui.view); render(); },
  more() {
    const sched = data.schedules[ui.ym];
    const items = [
      sched && ['share', 'share', 'Metin olarak paylaş', 'WhatsApp vb. için gün gün liste'],
      isAdmin() && sched && ['unpin-all', 'pin', 'Sabitlemeleri kaldır', 'Tüm günler yeniden dağıtılabilir olur'],
      isAdmin() && !sched && ['manual', 'edit', 'Elle doldurmaya başla', 'Boş bir çizelge açılır, günlere tıklayarak doldurursunuz'],
      isAdmin() && ui.ym === '2026-11' && ['restore-nov', 'undo', 'Kurumun Kasım çizelgesine geri dön', 'PDF’teki orijinal Kasım 2026 nöbetlerini geri yükler'],
      isAdmin() && sched && ['explain', 'help', 'Hedefler neden tam tutmuyor?', 'Kişi bazında gündelik dille açıklama'],
      isAdmin() && sched && ['delete-sched', 'trash', 'Çizelgeyi sil', E.monthLabel(ui.ym) + ' nöbetlerini siler', 'danger'],
      ['help', 'help', 'Nasıl kullanılır?', 'Kısa kullanım rehberi']
    ].filter(Boolean);
    modal({
      title: 'İşlemler', body: '<div class="menulist">' + items.map(x => '<button data-run="' + x[0] + '" class="' + (x[4] || '') + '">' + ic(x[1]) + '<span><b>' + x[2] + '</b><small>' + esc(x[3]) + '</small></span></button>').join('') + '</div>',
      onMount(el, close) { el.addEventListener('click', e => { const b = e.target.closest('[data-run]'); if (!b) return; close(); actions[b.dataset.run](b); }); }
    });
  },
  async share() {
    const txt = E.shareText(cfg(), data.schedules, ui.ym);
    if (navigator.share) { try { await navigator.share({ title: E.monthLabel(ui.ym) + ' Nöbet Çizelgesi', text: txt }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    modal({
      title: 'Metin olarak paylaş', body: '<textarea class="share-text" rows="14" readonly>' + esc(txt) + '</textarea>',
      foot: '<button class="btn ghost" data-close>Kapat</button><button class="btn primary" data-copy>' + ic('check') + 'Kopyala</button>',
      onMount(el) { $('[data-copy]', el).onclick = async () => { try { await navigator.clipboard.writeText(txt); toast('Kopyalandı; WhatsApp\'a yapıştırabilirsiniz'); } catch (e) { $('textarea', el).select(); document.execCommand('copy'); toast('Kopyalandı'); } }; }
    });
  },
  async 'unpin-all'() {
    if (!(await confirmBox('Sabitlemeler kaldırılsın mı?', 'Bu aydaki tüm sabitlemeler kaldırılır; yeniden oluşturmada bütün günler yeniden dağıtılır. Mevcut atamalar değişmez.', 'Kaldır'))) return;
    const s = clone(data.schedules[ui.ym]); s.pins = {};
    run(() => store.saveSchedule(s), 'Sabitlemeler kaldırıldı').catch(() => { });
  },
  async 'restore-nov'() {
    if (!(await confirmBox('Kasım 2026 geri yüklensin mi?', 'Bu ayın mevcut hali silinir ve kurumun PDF’teki orijinal Kasım 2026 çizelgesi kesinleşmiş olarak yüklenir. Sonraki ayların dengesi buna göre hesaplanır; Aralık ve sonrasını yeniden oluşturmanız önerilir.', 'Geri yükle'))) return;
    run(() => store.saveSchedule(E.sampleNovember()), 'Kasım 2026 orijinal haline döndü').catch(() => { });
  },
  manual() { run(() => store.saveSchedule(E.emptySchedule(ui.ym)), 'Boş çizelge açıldı; günlere tıklayarak doldurun').catch(() => { }); },
  'rest-step'(t) {
    const key = t.dataset.key, n = +t.dataset.n, c = cfg();
    let mn = E.minRestHours(c), mx = E.maxRestHours(c);
    if (key === 'minRestHours') mn = Math.max(0, Math.min(mx, mn + n)); else mx = Math.max(mn, Math.min(720, mx + n));
    saveCfg(x => { x.settings = x.settings || {}; x.settings.minRestHours = mn; x.settings.maxRestHours = mx; }, 'Dinlenme: en az ' + mn + ', en fazla ' + mx + ' saat').catch(() => { });
  },
  explain() {
    const secs = E.explain(cfg(), data.schedules, ui.ym);
    const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    modal({ title: 'Hedefler neden tam tutmuyor?', wide: true, body: secs.length ? secs.map(x => '<div class="exp"><h3>' + esc(x.title) + '</h3>' + x.details.map(d => '<p>' + md(d) + '</p>').join('') + '</div>').join('') : '<p>Herkes hedefine uygun nöbet aldı.</p>' });
  },
  help() {
    const tips = isAdmin() ? [
      ['Personel ve görevler', 'Personel sayfasından kişileri ekleyin ve hangi nöbet görevini tuttuklarını işaretleyin. Kısmi çalışanlar için "nöbet payı"nı düşürebilirsiniz (ör. %50).'],
      ['İzinler', 'İzinleri önceden girin veya personelin gönderdiği talepleri İzinler sayfasından onaylayın. İzinli günlere nöbet yazılmaz.'],
      ['Çizelge oluştur', 'Kurallara (24/72, izinler, hafta sonu dengesi, özel kurallar) göre otomatik dağıtır. Önceki aylarda fazla tutanlara daha az, eksik tutanlara daha çok nöbet yazılır.'],
      ['Elle düzenleme', 'Bir güne tıklayıp nöbetçiyi değiştirin. Elle değiştirilen günler sabitlenir; yeniden oluşturmada korunur. Uygun olmayan kişiler kırmızı açıklamayla görünür.'],
      ['İcapçı personel', 'Takvimde bir güne tıklayıp "İcapçı personel" bölümünden kişi seçin. İcapçı 08:00–17:00 çalışır, 8 saat mesai sayılır; o gün nöbet yazılmaz.'],
      ['Kesinleştir', 'Taslak çizelgeyi yalnızca yöneticiler görür. Kesinleştirince personel görür ve çıktı alabilir.'],
      ['Çıktı', 'PDF, PNG, Excel veya yazdır. Düzen kurumun mevcut çizelgesiyle aynıdır. Metin olarak paylaşım İşlemler menüsündedir.'],
      ['Denge', 'Denge sayfası başlangıçtan bu yana kimin hakkından fazla/eksik nöbet tuttuğunu ve hafta sonu/tatil dağılımını gösterir.']
    ] : [
      ['Çizelge', 'Kesinleşmiş çizelgeleri görürsünüz. Adınıza tıklayarak kendi günlerinizi vurgulayabilirsiniz; sıradaki nöbetleriniz üstte listelenir.'],
      ['Çıktı', 'PDF, PNG, Excel olarak indirebilir ya da yazdırabilirsiniz.'],
      ['İzin talebi', 'İzinlerim sayfasından izin talebi gönderin. Yönetici onaylayınca izniniz işlenir; reddedilirse gerekçesini görürsünüz.']
    ];
    modal({ title: 'Nasıl kullanılır?', wide: true, body: tips.map((t, i) => '<div class="tip"><span>' + (i + 1) + '</span><div><b>' + t[0] + '</b><p>' + t[1] + '</p></div></div>').join('') });
  },
  'leave-add'() { leaveModal(null); },
  'req-add'() { reqModal(); },
  'avail-open'(t) { availModal(t.dataset.ym || ui.ym); },
  'avail-review'(t) { ui.ym = t.dataset.ym; location.hash = '#/cizelge/' + ui.ym; monthRequestsModal(); },
  'avail-accept'(t) { acceptAvail(t.dataset.ids.split(',')); },
  'avail-reject'(t) { rejectAvail(t.dataset.ids.split(',')); },
  'avail-revoke'(t) { revokeAvail(t.dataset.ids.split(',')); },
  'notice-hide'() { (data.requests || []).filter(r => r.status === 'pending').forEach(r => ui.noticeHidden.add(r.id)); swapsWaiting().forEach(w => ui.noticeHidden.add(w.id)); renderNotices(); },
  'req-conflicts'(t) { conflictModal(t.dataset.id); },
  'req-approve'(t) { approveRequest(t.dataset.id); },
  'req-reject'(t) { rejectRequest(t.dataset.id); },
  async 'req-delete'(t) {
    const r = (data.requests || []).find(r => r.id === t.dataset.id);
    if (!isAdmin() || !r || !['approved', 'rejected'].includes(r.status)) return;
    if (!(await confirmBox('Sonuçlanan talep silinsin mi?', esc(E.fullName(E.person(cfg(), r.personId))) + ': ' + E.fmtDate(r.from) + ' – ' + E.fmtDate(r.to) + '<p>Talep kaydı kalıcı olarak silinecek. Onaylanmış izin kaydı ve çizelge korunur.</p>', 'Sil', true))) return;
    run(() => store.deleteRequest(r.id), 'Talep silindi').catch(() => { });
  },
  async 'req-cancel'(t) {
    if (!(await confirmBox('Talep geri çekilsin mi?', 'Bekleyen izin talebiniz silinecek.', 'Geri çek', true))) return;
    run(() => store.deleteRequest(t.dataset.id), 'Talep geri çekildi').catch(() => { });
  },
  'leave-edit'(t) { leaveModal(t.dataset.id); },
  async 'leave-del'(t) {
    const l = cfg().leaves.find(x => x.id === t.dataset.id);
    // Müsaitlik isteğinden doğan kayıtta istek de silinir; yoksa istek "Kabul" görünmeye devam eder.
    const req = l.requestId && (data.requests || []).find(r => r.id === l.requestId && isAvail(r));
    if (!(await confirmBox('İzin silinsin mi?', esc(E.fullName(E.person(cfg(), l.personId))) + ': ' + E.fmtDate(l.from) + ' – ' + E.fmtDate(l.to) + (req ? '<p>Bağlı müsaitlik isteği de silinecek.</p>' : ''), 'Sil', true))) return;
    if (req) { const next = clone(cfg()); next.leaves = next.leaves.filter(x => x.id !== l.id); run(() => store.revokeRequests([req.id], next), 'İzin ve istek silindi').catch(() => { }); return; }
    saveCfg(c => { c.leaves = c.leaves.filter(x => x.id !== l.id); }, 'İzin silindi').catch(() => { });
  },
  'adj-add'(t) { adjModal(t.dataset.pid, t.dataset.post); },
  'bal-detail'(t) { balDetailModal(t.dataset.pid); },
  async 'adj-del'(t) {
    if (!(await confirmBox('Devir silinsin mi?', 'Bu düzeltme bakiyeden çıkarılacak.', 'Sil', true))) return;
    saveCfg(c => { c.adjustments = c.adjustments.filter(a => a.id !== t.dataset.id); }, 'Silindi').catch(() => { });
  },
  'person-add'() { personModal(null); },
  'person-edit'(t) { personModal(t.dataset.id); },
  'post-add'() {
    const box = $('.post-cards'), tmp = document.createElement('div');
    tmp.innerHTML = postCard(cfg(), { id: uid(), name: 'Yeni görev', assign: 'pool', every: 1, required: 1, poolIds: [] }, true);
    const card = tmp.firstChild; box.appendChild(card); $('input', card).select();
    box.closest('.set-card').classList.add('dirty');
  },
  'set-go'(t) {
    const el = document.getElementById(t.dataset.id);
    if (el) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  },
  'post-del'(t) {
    const id = t.dataset.id, used = id && Object.values(data.schedules).some(s => (s.assign || {})[id] && s.assign[id].some(Boolean));
    if (used) { toast('Bu görev geçmiş çizelgelerde kullanılıyor; silinemez. Adını değiştirebilirsiniz.', 'err'); return; }
    t.closest('.set-card').classList.add('dirty');
    t.closest('.post-card').remove();
  },
  async 'posts-save'() {
    const posts = $$('.post-card').map(r => {
      const assign = $('[name=assign]', r).value;
      return {
        id: r.dataset.id, name: $('[name=name]', r).value.trim() || 'Görev', assign,
        mode: assign === 'fixed' ? 'cycle' : assign === 'off' ? 'off' : 'daily',
        members: $$('[name=members]:checked', r).map(x => x.value),
        fixedId: $('[name=fixedId]', r).value, poolIds: $$('[name=poolIds]:checked', r).map(x => x.value),
        every: $('[name=every]', r).value === 'need' ? 'need' : (+$('[name=every]', r).value || 1), frequencyVersion: 1, required: Math.max(1, +$('[name=required]', r).value || 1)
      };
    });
    if (!posts.length) { toast('En az bir görev olmalı.', 'err'); return; }
    const bad = posts.find(p => (p.assign === 'fixed' && !p.fixedId) || (p.assign === 'pool' && !p.poolIds.length) || (p.assign === 'people' && !p.members.length));
    if (bad) { toast('"' + bad.name + '" için ' + (bad.assign === 'fixed' ? 'sabit nöbetçiyi seçin.' : 'en az bir kişi işaretleyin.'), 'err'); return; }
    await saveCfg(c => { c.posts = posts.map(p => ({ ...(c.posts.find(x => x.id === p.id) || {}), ...p, short: p.name })); c.people.forEach(pp => { pp.posts = (pp.posts || []).filter(id => posts.some(x => x.id === id)); posts.filter(x => x.assign === 'people').forEach(x => { const on = x.members.includes(pp.id), has = pp.posts.includes(x.id); if (on && !has) pp.posts.push(x.id); if (!on && has && pp.active !== false) pp.posts = pp.posts.filter(id => id !== x.id); }); }); c.posts.forEach(x => { delete x.members; }); }, 'Görevler kaydedildi').catch(() => { });
  },
  'lt-manage'() { leaveTypesModal(); },
  'lt-add'(t) {
    const box = $('.posts', t.closest('.set-card')), tmp = document.createElement('div');
    tmp.innerHTML = ltRow({ id: uid(), name: 'Yeni izin türü', color: '#6b6f7a' });
    const div = tmp.firstChild; box.appendChild(div); $('[name=name]', div).select();
    box.closest('.set-card').classList.add('dirty');
  },
  'lt-add-ot'(t) {
    const box = $('.posts', t.closest('.set-card')), tmp = document.createElement('div');
    tmp.innerHTML = ltRow({ id: (cfg().leaveTypes || []).some(x => x.id === 'mesai') ? uid() : 'mesai', name: 'Fazla mesai izni', color: '#7a4fd1', compensate: false, overtime: true });
    box.appendChild(tmp.firstChild); box.closest('.set-card').classList.add('dirty'); t.remove();
    toast('Tür eklendi; kaydetmek için Kaydet\'e basın.');
  },
  'lt-del'(t) {
    t.closest('.set-card').classList.add('dirty');
    t.closest('.post-row').remove();
  },
  async 'lt-save'(t) {
    if (!isAdmin()) return;
    const card = t.closest('.set-card');
    const types = $$('.lt-row', card).map(r => ({ ...E.leaveType(cfg(), r.dataset.id), id: r.dataset.id, name: $('[name=name]', r).value.trim(), color: $('[name=color]', r).value, compensate: $('[name=compensate]', r).checked, annual: $('[name=annual]', r).checked, overtime: $('[name=overtime]', r).checked, unavailable: $('[name=unavailable]', r).checked }));
    if (!types.length || types.some(x => !x.name)) { toast('En az bir izin türü bırakın ve her türe bir ad verin.', 'err'); return; }
    if (types.some(x => x.overtime && (x.annual || x.unavailable || x.compensate))) { toast('Fazla mesai izninde yalnızca Fazla mesaiden düşer seçeneğini işaretleyin.', 'err'); return; }
    try {
      await saveCfg(c => { E.setLeaveTypes(c, types); }, 'İzin türleri kaydedildi');
      card.classList.remove('dirty');
      $$('#leave-form select[name=type]').forEach(select => { const selected = select.value; select.innerHTML = leaveTypeOptions(types.some(x => x.id === selected) || selected === select.dataset.originalType ? selected : types[0].id); select.dispatchEvent(new Event('input', { bubbles: true })); });
    } catch (err) { /* bildirildi */ }
  },
  async 'hol-del'(t) { await saveCfg(c => { c.holidays = c.holidays.filter(h => h.date !== t.dataset.date); }, 'Tatil silindi').catch(() => { }); },
  async 'hol-year'() {
    const ys = (cfg().holidays || []).map(h => +h.date.slice(0, 4));
    const y = (ys.length ? Math.max(...ys) : +today.slice(0, 4) - 1) + 1;
    await saveCfg(c => { const add = E.defaultHolidays([y]).filter(h => !c.holidays.some(x => x.date === h.date)); c.holidays = c.holidays.concat(add).sort((a, b) => a.date.localeCompare(b.date)); }, y + ' sabit tatilleri eklendi; dini bayramları elle ekleyin').catch(() => { });
  },
  'user-add'() { userModal(null); },
  'user-edit'(t) { userModal(ui.users.find(u => u.uid === t.dataset.uid)); },
  'pw-show'(t) { ui.showPw[t.dataset.uid] = !ui.showPw[t.dataset.uid]; loadUsers(); },
  backup() {
    const blob = new Blob([JSON.stringify({ app: 'nobet', version: 1, exportedAt: new Date().toISOString(), config: cfg(), schedules: data.schedules }, null, 1)], { type: 'application/json' });
    download(blob, 'nobet-yedek-' + today + '.json');
  },
  restore() { $('#import-file').click(); }
};
document.addEventListener('click', e => {
  const t = e.target.closest('[data-act]');
  if (!t || t.tagName === 'SELECT' || !actions[t.dataset.act]) return;
  if (t.closest('.modal') && !['lt-manage', 'lt-add', 'lt-add-ot', 'lt-del', 'lt-save', 'req-conflicts', 'req-approve', 'req-reject', 'req-delete', 'req-cancel', 'leave-edit', 'leave-del', 'avail-accept', 'avail-reject', 'avail-revoke', 'swap-open', 'swap-new', 'ics'].includes(t.dataset.act)) return;
  e.preventDefault();
  actions[t.dataset.act](t, e);
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset && t.dataset.act === 'leave-filter') { ui.leavePerson = t.value; render(); }
  if (t.name === 'assign' && t.closest('.post-card')) t.closest('.post-card').dataset.assign = t.value;
});
/* Ayarlar: kaydedilmemiş değişikliği işaretle, başlık önizlemesini güncelle */
document.addEventListener('input', e => {
  const t = e.target, card = t.closest && t.closest('.set-card');
  if (!card || t.closest('#hol-form')) return;
  if ($('.sc-dirty', card)) card.classList.add('dirty');
  if (t.form && t.form.id === 'set-general' && (t.name === 'org' || t.name === 'title')) {
    const out = $('#title-prev');
    out.textContent = (t.form.org.value.trim() + ' ' + out.dataset.mid + ' ' + t.form.title.value.trim()).trim();
  }
});
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.id === 'set-general') {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    const signers = v.signers.split('\n').map(l => l.trim()).filter(Boolean).map(l => { const [name, ...rest] = l.split('|'); return { name: name.trim(), title: rest.join('|').trim() }; });
    await saveCfg(c => { Object.assign(c.settings, { org: v.org.trim(), title: v.title.trim(), shiftHours: +v.shiftHours || 24, restHours: +v.restHours, startMonth: v.startMonth, signers }); }, 'Ayarlar kaydedildi').catch(() => { });
  }
  if (f.id === 'set-rules') {
    e.preventDefault();
    const fd = new FormData(f);
    await saveCfg(c => { Object.assign(c.settings, { monthlyHours: +fd.get('monthlyHours') > 0 ? +fd.get('monthlyHours') : E.DEFAULT_MONTHLY_HOURS, monthlyHoursVersion: 1, hoursStartMonth: fd.get('hoursStartMonth') || E.hoursStartOf(c), maxWeekend: fd.get('maxWeekend') === '' ? '' : +fd.get('maxWeekend'), noConsecutiveWeekends: !!fd.get('noConsecutiveWeekends'), balanceWeekends: !!fd.get('balanceWeekends') }); }, 'Kurallar kaydedildi; yeni çizelgelerde uygulanır').catch(() => { });
  }
  if (f.id === 'hol-form') {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(f));
    await saveCfg(c => { c.holidays = c.holidays.filter(h => h.date !== v.date).concat({ date: v.date, name: v.name.trim() }).sort((a, b) => a.date.localeCompare(b.date)); }, 'Tatil eklendi').catch(() => { });
  }
});
$('#import-file').addEventListener('change', async e => {
  const file = e.target.files[0]; e.target.value = '';
  if (!file) return;
  try {
    const j = JSON.parse(await file.text());
    if (j.app !== 'nobet' || !j.config || !j.schedules) throw new Error('Bu dosya bir nöbet yedeği değil.');
    if (!(await confirmBox('Yedek geri yüklensin mi?', 'Mevcut tüm ayarlar, personel, izinler ve çizelgeler yedekteki verilerle <b>değiştirilecek</b>. (' + Object.keys(j.schedules).length + ' aylık çizelge, ' + (j.config.people || []).length + ' personel)', 'Geri yükle', true))) return;
    await run(() => store.replaceAll({ config: j.config, schedules: j.schedules }), 'Yedek geri yüklendi');
  } catch (err) { toast(err.message, 'err'); }
});

/* ================= Başlangıç ================= */
function finishStartup() {
  document.body.classList.remove('app-loading');
  $('#startup').hidden = true;
}
(async function boot() {
  try { store = await createStore(); } catch (e) {
    $('#app').innerHTML = '<div class="auth"><div class="auth-card"><h1>Bağlantı kurulamadı</h1><p class="muted">Firebase kitaplıkları yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.</p><p class="err-msg">' + esc(e.message) + '</p></div></div>';
    finishStartup();
    return;
  }
  store.onAuth(async (user, err) => {
    if (unsub) { unsub(); unsub = null; }
    me = user; data = null; ui.users = null;
    if (!user) {
      let setupNeeded = false, msg = err ? err.message : '';
      try { setupNeeded = !(await store.isSetup()); } catch (e) { msg = msg || e.message; }
      renderLogin(setupNeeded, msg);
      finishStartup();
      return;
    }
    shell();
    $('#view').innerHTML = '<p class="muted loading">Veriler yükleniyor…</p>';
    if (me.personId) ui.focus = me.personId;
    parseRoute();
    unsub = store.subscribe(d => {
      /* Personel taslakları da görür (büyük "kesinleşmedi" uyarısıyla); takvim dosyası ve bildirimler yalnızca kesinleşmişleri kullanır. */
      data = d; render(); finishStartup();
    }, e => { $('#view').innerHTML = '<div class="panel"><h2>Veriler okunamadı</h2><p class="err-msg">' + esc(e.message) + '</p></div>'; finishStartup(); });
  });
})();
