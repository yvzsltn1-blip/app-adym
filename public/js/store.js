/* Veri ve oturum katmanı.
   - Firebase modu: Firebase Authentication (e-posta/şifre) + Cloud Firestore.
     Kullanıcı adı, "kullaniciadi@KULLANICI_ALANI" biçiminde bir e-postaya çevrilir; kayıt ekranı yoktur.
     Yönetici yeni kullanıcıları ikincil bir Firebase örneğiyle oluşturur, böylece kendi oturumu kapanmaz.
     Firebase istemci tarafında başka bir kullanıcının şifresini doğrudan değiştiremediğinden, yöneticinin
     belirlediği şifreler yalnızca yöneticinin okuyabildiği "secrets" koleksiyonunda saklanır; şifre
     değiştirme ve silme bu şifreyle ikincil örnekte oturum açılarak yapılır.
   - Deneme modu (?demo), canlı kopya: bu tarayıcıda gerçek sürüme yönetici olarak giriş yapılmışsa canlı veri bir kez
     OKUNUR ve yalnızca o sekmede (sessionStorage) tutulur. Yapılanlar sunucuya yazılmaz; sekme kapanınca silinir,
     yeniden açılınca canlının son hali alınır.
   - Deneme modu (?demo), örnek veri (gerçek oturum yoksa): veri bu tarayıcının localStorage'ında tutulur ve son
     değişiklikten DEMO_TTL_HOURS saat sonra kendiliğinden silinir. Oturum sekmeye özeldir (sessionStorage), böylece
     iki sekmede aynı veriyle biri yönetici biri personel olarak denenebilir. İlk açılışta örnek veri ve hazır
     deneme hesapları (DEMO_ACCOUNTS) oluşur. */

import * as E from './engine.js';

const FB = 'https://www.gstatic.com/firebasejs/10.14.1/';
export const firebaseConfig = {
  apiKey: 'AIzaSyC3uTXlfvf8KWl5bsJK6WFkPhw47Ezqthc',
  authDomain: 'afetlere.firebaseapp.com',
  projectId: 'afetlere',
  storageBucket: 'afetlere.firebasestorage.app',
  messagingSenderId: '95516870693',
  appId: '1:95516870693:web:e88d2b944c07490a3997cc'
};
const USER_DOMAIN = 'nobet.afetlere.app';

export function normalizeUsername(u) {
  const map = { ç: 'c', ğ: 'g', ı: 'i', i: 'i', ö: 'o', ş: 's', ü: 'u' };
  return String(u || '').trim().toLocaleLowerCase('tr').replace(/[çğıöşü]/g, c => map[c]).replace(/\s+/g, '.').replace(/[^a-z0-9._-]/g, '');
}
/* Yönetici gerçek e-postasıyla, diğer kullanıcılar yöneticinin verdiği isimle girer. Firebase yalnızca
   e-posta kabul ettiğinden isim, kullanıcının hiç görmediği iç bir adrese çevrilir. */
export const isEmail = u => String(u || '').includes('@');
const loginKey = u => isEmail(u) ? String(u).trim().toLowerCase() : normalizeUsername(u);
const emailOf = u => isEmail(u) ? String(u).trim().toLowerCase() : normalizeUsername(u) + '@' + USER_DOMAIN;
const clean = o => JSON.parse(JSON.stringify(o));

function friendly(err) {
  const code = (err && err.code) || '';
  const m = {
    'auth/invalid-credential': 'Kullanıcı adı veya şifre hatalı.',
    'auth/wrong-password': 'Kullanıcı adı veya şifre hatalı.',
    'auth/user-not-found': 'Kullanıcı adı veya şifre hatalı.',
    'auth/invalid-email': 'Kullanıcı adı geçersiz.',
    'auth/too-many-requests': 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.',
    'auth/weak-password': 'Şifre en az 6 karakter olmalı.',
    'auth/email-already-in-use': 'Bu kullanıcı adı zaten kullanılıyor.',
    'auth/network-request-failed': 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.',
    'auth/operation-not-allowed': 'Firebase konsolunda E-posta/Şifre girişi etkin değil (Authentication → Sign-in method).',
    'auth/configuration-not-found': 'Firebase Authentication bu projede henüz etkinleştirilmemiş (Authentication → Get started).',
    'auth/requires-recent-login': 'Güvenlik için yeniden giriş yapmanız gerekiyor.',
    'permission-denied': 'Bu işlem için yetkiniz yok (Firestore güvenlik kuralları).',
    'unavailable': 'Veritabanına ulaşılamadı. İnternet bağlantınızı kontrol edin.',
    'not-found': 'Firestore veritabanı bulunamadı. Firebase konsolunda Firestore Database oluşturun.'
  };
  const e = new Error(m[code] || (err && err.message) || 'Bilinmeyen hata');
  e.code = code;
  return e;
}

/* ================= Firebase ================= */
async function firebaseStore() {
  const [{ initializeApp, deleteApp }, A, F] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  const ref = (...p) => F.doc(db, ...p);
  let me = null, setupPromise = null;

  async function doSetup({ username, password, displayName, seed }) {
    try {
      if (!isEmail(username)) throw new Error('Yönetici için geçerli bir e-posta adresi girin.');
      if (await store.isSetup()) throw new Error('Kurulum zaten yapılmış.');
      let cred;
      try { cred = await A.createUserWithEmailAndPassword(auth, emailOf(username), password); } catch (e) {
        /* Önceki yarım kalmış kurulumdan kalan hesap: aynı şifreyle devam et. */
        if (e.code !== 'auth/email-already-in-use') throw e;
        cred = await A.signInWithEmailAndPassword(auth, emailOf(username), password);
      }
      const uid = cred.user.uid;
      await F.setDoc(ref('meta', 'setup'), { adminUid: uid, createdAt: Date.now() });
      await F.setDoc(ref('users', uid), { username: loginKey(username), email: loginKey(username), displayName, role: 'super', active: true, personId: '', createdAt: Date.now() });
      const cfg = E.defaultConfig();
      if (!seed) { cfg.people = []; cfg.settings.startMonth = ''; }
      await F.setDoc(ref('app', 'config'), clean(cfg));
      if (seed) { const s = E.sampleNovember(); await F.setDoc(ref('schedules', s.ym), clean(s)); }
    } catch (e) {
      try { await A.signOut(auth); } catch (x) { /* yok say */ }
      throw e.code ? friendly(e) : e;
    }
  }

  /* Diğer kullanıcılar için ikincil, oturumu kalıcı olmayan Firebase örneği. */
  async function withSecondary(fn) {
    const sec = initializeApp(firebaseConfig, 'yonetim-' + Date.now() + Math.random());
    const sa = A.getAuth(sec);
    await A.setPersistence(sa, A.inMemoryPersistence);
    try { return await fn(sa); } finally { try { await A.signOut(sa); } catch (e) { /* yok say */ } await deleteApp(sec); }
  }

  const store = {
    mode: 'firebase',
    async isSetup() {
      try { return (await F.getDoc(ref('meta', 'setup'))).exists(); } catch (e) { throw friendly(e); }
    },
    async setup(args) {
      /* Hesap oluşturulunca Firebase hemen oturum açar; kullanıcı kaydı yazılana kadar
         oturum dinleyicisi bu işi bekler. */
      setupPromise = doSetup(args);
      try { await setupPromise; } finally { setupPromise = null; }
    },
    async login(username, password) {
      try { await A.signInWithEmailAndPassword(auth, emailOf(username), password); } catch (e) { throw friendly(e); }
    },
    async logout() { await A.signOut(auth); },
    async resetPassword(email) {
      if (!isEmail(email)) throw new Error('Şifre sıfırlama yalnızca yönetici e-postası için yapılabilir. Kullanıcılar şifrelerini yöneticiden ister.');
      try { await A.sendPasswordResetEmail(auth, emailOf(email)); } catch (e) { throw friendly(e); }
    },
    onAuth(cb) {
      return A.onAuthStateChanged(auth, async u => {
        if (setupPromise) { try { await setupPromise; } catch (e) { return; } }
        if (!u || !auth.currentUser) { me = null; cb(null); return; }
        try {
          const [snap, setup] = await Promise.all([F.getDoc(ref('users', u.uid)), F.getDoc(ref('meta', 'setup'))]);
          let d = snap.exists() ? snap.data() : null;
          /* Yarım kalmış kurulumu tamamla: baş yöneticinin kullanıcı kaydı ya da ayarlar eksikse yaz. */
          if (setup.exists() && setup.data().adminUid === u.uid) {
            if (!d) {
              const mail = String(u.email || '').toLowerCase();
              d = { username: mail, email: mail, displayName: mail.split('@')[0], role: 'super', active: true, personId: '', createdAt: Date.now() };
              await F.setDoc(ref('users', u.uid), d);
            }
            if (!(await F.getDoc(ref('app', 'config'))).exists()) {
              await F.setDoc(ref('app', 'config'), clean(E.defaultConfig()));
              const s = E.sampleNovember();
              if (!(await F.getDoc(ref('schedules', s.ym))).exists()) await F.setDoc(ref('schedules', s.ym), clean(s));
            }
          }
          if (!d || d.active === false) { await A.signOut(auth); cb(null, new Error('Bu hesap devre dışı bırakılmış veya silinmiş.')); return; }
          me = { uid: u.uid, ...d, role: setup.exists() && setup.data().adminUid === u.uid ? 'super' : d.role === 'admin' ? 'admin' : 'user' };
          cb(me);
        } catch (e) { cb(null, friendly(e)); }
      });
    },
    subscribe(cb, onError) {
      let config = null, schedules = null, requests = null;
      const admin = me && (me.role === 'super' || me.role === 'admin');
      /* Takaslar: yönetici hepsini, personel yalnızca tarafı olduklarını okur (kurallar sorgu biçimini denetler). */
      const sw = { out: null, inc: null };
      const swaps = () => { const m = new Map(); [sw.out, sw.inc].forEach(l => (l || []).forEach(x => m.set(x.id, x))); return [...m.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); };
      let callouts = null;
      const emit = () => { if (config && schedules && requests && sw.out && sw.inc && callouts) cb({ config, schedules, requests, swaps: swaps(), callouts }); };
      const u1 = F.onSnapshot(ref('app', 'config'), s => { config = E.normalizeConfig(s.exists() ? s.data() : E.defaultConfig()); emit(); }, e => onError && onError(friendly(e)));
      const col = F.collection(db, 'schedules');
      /* Personel taslakları da görür; uygulama taslağı "kesinleşmedi" uyarısıyla gösterir. */
      const q = col;
      const u2 = F.onSnapshot(q, qs => {
        schedules = {}; qs.forEach(d => { schedules[d.id] = d.data(); }); emit();
      }, e => onError && onError(friendly(e)));
      const rcol = F.collection(db, 'requests');
      const u3 = F.onSnapshot(rcol, qs => {
        requests = []; qs.forEach(d => requests.push({ id: d.id, ...d.data() }));
        requests.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)); emit();
      }, e => onError && onError(friendly(e)));
      const scol = F.collection(db, 'swaps'), toList = qs => { const l = []; qs.forEach(d => l.push({ id: d.id, ...d.data() })); return l; };
      const swErr = k => e => { console.warn('Takaslar okunamadı:', e); sw[k] = []; emit(); };
      const u4 = F.onSnapshot(admin ? scol : F.query(scol, F.where('fromUid', '==', me.uid)), qs => { sw.out = toList(qs); emit(); }, swErr('out'));
      let u5 = () => {};
      if (!admin && me.personId) u5 = F.onSnapshot(F.query(scol, F.where('toPersonId', '==', me.personId)), qs => { sw.inc = toList(qs); emit(); }, swErr('inc'));
      else sw.inc = [];
      /* Acil çağrılar: yönetici hepsini, personel yalnızca kendi kayıtlarını okur. */
      const ccol = F.collection(db, 'callouts');
      let u6 = () => {};
      if (admin || me.personId) u6 = F.onSnapshot(admin ? ccol : F.query(ccol, F.where('personId', '==', me.personId)), qs => { callouts = toList(qs); emit(); }, e => { console.warn('Acil çağrılar okunamadı:', e); callouts = []; emit(); });
      else callouts = [];
      return () => { u1(); u2(); u3(); u4(); u5(); u6(); };
    },
    /* Bildirim merkezinde son bakılan an (kullanıcı kaydında; kurallar yalnız bu alanın değişmesine izin verir). */
    async markSeen(at) { try { await F.updateDoc(ref('users', me.uid), { seenAt: at }); me.seenAt = at; } catch (e) { throw friendly(e); } },

    /* ---- Nöbet takasları ---- */
    async createSwap(w) { try { await F.addDoc(F.collection(db, 'swaps'), clean({ ...w, fromUid: me.uid, status: 'peer', createdAt: Date.now() })); } catch (e) { throw friendly(e); } },
    async answerSwap(id, accept, peerNote) {
      try { await F.runTransaction(db, async tx => {
        const r = await tx.get(ref('swaps', id));
        if (!r.exists() || r.data().status !== 'peer') throw new Error('Bu takas önerisi artık geçerli değil.');
        tx.update(ref('swaps', id), clean({ status: accept ? 'admin' : 'declined', peerAt: Date.now(), peerNote: peerNote || '' }));
      }); } catch (e) { throw e.code ? friendly(e) : e; }
    },
    /* Yönetici kararı: onayda takas uygulanmış çizelgeler aynı işlemde yazılır. */
    async resolveSwap(id, schedules, decision) {
      try { await F.runTransaction(db, async tx => {
        const r = await tx.get(ref('swaps', id));
        if (!r.exists() || r.data().status !== 'admin') throw new Error('Bu takas daha önce yanıtlandı ya da geri çekildi.');
        for (const ym of Object.keys(schedules)) {
          const cur = await tx.get(ref('schedules', ym));
          if (!cur.exists() || (cur.data().updatedAt || 0) !== (schedules[ym].updatedAt || 0)) throw new Error('Çizelge değişti. Tekrar deneyin.');
        }
        for (const ym of Object.keys(schedules)) tx.set(ref('schedules', ym), clean({ ...schedules[ym], updatedAt: Date.now(), updatedBy: me.displayName }));
        tx.update(ref('swaps', id), clean(decision));
      }); } catch (e) { throw e.code ? friendly(e) : e; }
    },
    async deleteSwap(id) { try { await F.deleteDoc(ref('swaps', id)); } catch (e) { throw friendly(e); } },
    /* ---- Acil çağrılar (onaysız kayıt) ---- */
    async createCallout(c) {
      if (!['izin', 'ucret'].includes(c && c.pay)) throw new Error('Karşılığını seçin: Fazla mesai ya da Ücret.');
      const now = Date.now(), admin = me && me.role !== 'user';
      try { await F.addDoc(F.collection(db, 'callouts'), clean({ ...c, uid: me.uid, by: me.displayName || '', createdAt: now, ...(admin ? { payBy: me.displayName || '', payAt: now } : {}) })); } catch (e) { throw friendly(e); }
    },
    async deleteCallout(id) { try { await F.deleteDoc(ref('callouts', id)); } catch (e) { throw friendly(e); } },
    /* Yönetici acil çağrının karşılığını belirler: 'izin' (fazla mesai bakiyesi) ya da 'ucret'. */
    async setCalloutPay(id, pay) { try { await F.updateDoc(ref('callouts', id), { pay, payBy: me.displayName || '', payAt: Date.now() }); } catch (e) { throw friendly(e); } },
    async saveConfig(cfg) { try { await F.setDoc(ref('app', 'config'), clean({ ...cfg, updatedAt: Date.now() })); } catch (e) { throw friendly(e); } },
    async loadDocumentSettings(key = 'settings') { try { const s = await F.getDoc(ref('documentDrafts', key)); return s.exists() ? s.data() : {}; } catch (e) { throw friendly(e); } },
    async loadDocumentDraft(key) { try { const s = await F.getDoc(ref('documentDrafts', key)); return s.exists() ? s.data() : null; } catch (e) { throw friendly(e); } },
    async saveDocumentDraft(key, draft, settings, settingsKey = 'settings') {
      try {
        const b = F.writeBatch(db), updatedAt = Date.now();
        b.set(ref('documentDrafts', key), clean({ ...draft, updatedAt }));
        b.set(ref('documentDrafts', settingsKey), clean({ ...settings, updatedAt }));
        await b.commit();
      } catch (e) { throw friendly(e); }
    },
    async saveDayPlan(cfg, s) {
      try {
        const b = F.writeBatch(db), updatedAt = Date.now();
        b.set(ref('app', 'config'), clean({ ...cfg, updatedAt }));
        b.set(ref('schedules', s.ym), clean({ ...s, updatedAt, updatedBy: me ? me.displayName : '' }));
        await b.commit();
      } catch (e) { throw friendly(e); }
    },
    /* İzin ve izinle boşalan nöbetler tek işlemde yazılır: ya ikisi de kaydolur ya hiçbiri. */
    async saveLeavePlan(config, schedules) {
      try {
        await F.runTransaction(db, async tx => {
          const current = await tx.get(ref('app', 'config'));
          if ((current.data().updatedAt || 0) !== (config.updatedAt || 0)) throw new Error('Veriler değişti. Tekrar deneyin.');
          for (const ym of Object.keys(schedules)) {
            const s = await tx.get(ref('schedules', ym));
            if (!s.exists() || (s.data().updatedAt || 0) !== (schedules[ym].updatedAt || 0)) throw new Error('Çizelge değişti. Tekrar deneyin.');
          }
          const updatedAt = Date.now();
          tx.set(ref('app', 'config'), clean({ ...config, updatedAt }));
          for (const ym of Object.keys(schedules)) tx.set(ref('schedules', ym), clean({ ...schedules[ym], updatedAt, updatedBy: me ? me.displayName : '' }));
        });
      } catch (e) { throw e.code ? friendly(e) : e; }
    },
    async saveSchedule(s) { try { await F.setDoc(ref('schedules', s.ym), clean({ ...s, updatedAt: Date.now(), updatedBy: me ? me.displayName : '' })); } catch (e) { throw friendly(e); } },
    async deleteSchedule(ym) { try { await F.deleteDoc(ref('schedules', ym)); } catch (e) { throw friendly(e); } },
    async replaceAll({ config, schedules }) {
      try {
        const b = F.writeBatch(db);
        b.set(ref('app', 'config'), clean(config));
        const cur = await F.getDocs(F.collection(db, 'schedules'));
        cur.forEach(d => { if (!schedules[d.id]) b.delete(d.ref); });
        Object.keys(schedules).forEach(k => b.set(ref('schedules', k), clean(schedules[k])));
        await b.commit();
      } catch (e) { throw friendly(e); }
    },

    /* ---- Kullanıcı yönetimi (yalnız yönetici) ---- */
    async listUsers() {
      try {
        const us = await F.getDocs(F.collection(db, 'users'));
        const list = []; us.forEach(d => list.push({ uid: d.id, ...d.data() }));
        const sec = {};
        /* Baş yönetici tüm şifre kayıtlarını, yönetici yalnızca personel hesaplarınınkini okuyabilir. */
        if (me.role === 'super') (await F.getDocs(F.collection(db, 'secrets'))).forEach(d => { sec[d.id] = d.data().password; });
        else await Promise.all(list.filter(u => u.role === 'user').map(async u => { const x = await F.getDoc(ref('secrets', u.uid)); if (x.exists()) sec[u.uid] = x.data().password; }));
        const rank = r => r === 'super' ? 0 : r === 'admin' ? 1 : 2;
        return list.map(u => ({ ...u, password: sec[u.uid] || '' })).sort((a, b) => rank(a.role) - rank(b.role) || a.username.localeCompare(b.username));
      } catch (e) { throw friendly(e); }
    },
    async createUser({ username, password, displayName, personId, role }) {
      try {
        role = role === 'admin' ? 'admin' : 'user';
        if (role === 'admin' && me.role !== 'super') throw Object.assign(new Error('Yönetici hesabını yalnızca baş yönetici açabilir.'), { code: 'x' });
        if (role === 'admin' && !isEmail(username)) throw Object.assign(new Error('Yönetici hesabı e-posta adresiyle açılır.'), { code: 'x' });
        if (role === 'user' && isEmail(username)) throw Object.assign(new Error('Kullanıcı adı e-posta biçiminde olamaz; isim yazın (ör. gulden.genc).'), { code: 'x' });
        const uid = await withSecondary(async sa => (await A.createUserWithEmailAndPassword(sa, emailOf(username), password)).user.uid);
        await F.setDoc(ref('users', uid), { username: loginKey(username), ...(role === 'admin' ? { email: loginKey(username) } : {}), displayName, role, active: true, personId: personId || '', createdAt: Date.now() });
        await F.setDoc(ref('secrets', uid), { password });
      } catch (e) { throw e.code === 'x' ? e : friendly(e); }
    },
    async updateUser(uid, fields) { try { await F.updateDoc(ref('users', uid), clean(fields)); } catch (e) { throw friendly(e); } },
    async setUserPassword(user, newPass) {
      try {
        if (!user.password) throw Object.assign(new Error('Bu kullanıcının kayıtlı şifresi yok; kullanıcıyı silip yeniden oluşturun.'), { code: 'x' });
        await withSecondary(async sa => {
          const c = await A.signInWithEmailAndPassword(sa, emailOf(user.username), user.password);
          await A.updatePassword(c.user, newPass);
        });
        await F.setDoc(ref('secrets', user.uid), { password: newPass });
      } catch (e) { throw e.code === 'x' ? e : friendly(e); }
    },
    async deleteUser(user) {
      try {
        if (user.password) {
          try {
            await withSecondary(async sa => { const c = await A.signInWithEmailAndPassword(sa, emailOf(user.username), user.password); await A.deleteUser(c.user); });
          } catch (e) { /* Hesap zaten silinmiş veya şifre değişmiş olabilir; Firestore kaydı yine de silinir ve erişim kapanır. */ }
        }
        await F.deleteDoc(ref('users', user.uid));
        await F.deleteDoc(ref('secrets', user.uid));
      } catch (e) { throw friendly(e); }
    },
    async changeOwnPassword(oldPass, newPass) {
      try {
        const u = auth.currentUser;
        await A.reauthenticateWithCredential(u, A.EmailAuthProvider.credential(u.email, oldPass));
        await A.updatePassword(u, newPass);
      } catch (e) { throw friendly(e); }
    },

    /* ---- İzin talepleri ---- */
    async createRequest(r) { try { await F.addDoc(F.collection(db, 'requests'), clean({ ...r, uid: me.uid, status: 'pending', createdAt: Date.now() })); } catch (e) { throw friendly(e); } },
    async resolveRequest(id, config, schedules, decision) {
      try {
        await F.runTransaction(db, async tx => {
          const r = await tx.get(ref('requests', id));
          const current = await tx.get(ref('app', 'config'));
          if (!r.exists() || r.data().status !== 'pending') throw new Error('Bu talep daha önce yanıtlandı.');
          if ((current.data().updatedAt || 0) !== (config.updatedAt || 0)) throw new Error('Veriler değişti. Güncel taleple tekrar deneyin.');
          for (const ym of Object.keys(schedules)) {
            const currentSchedule = await tx.get(ref('schedules', ym));
            if (!currentSchedule.exists() || (currentSchedule.data().updatedAt || 0) !== (schedules[ym].updatedAt || 0)) throw new Error('Çizelge değişti. Tekrar deneyin.');
          }
          tx.set(ref('app', 'config'), clean({ ...config, updatedAt: Date.now() }));
          for (const ym of Object.keys(schedules)) tx.set(ref('schedules', ym), clean({ ...schedules[ym], updatedAt: Date.now(), updatedBy: me.displayName }));
          tx.update(ref('requests', id), clean(decision));
        });
      } catch (e) { throw e.code ? friendly(e) : e; }
    },
    /* Müsaitlik istekleri: personel birden çok günü tek seferde gönderir / geri çeker. */
    async createRequests(list) {
      try {
        const b = F.writeBatch(db), at = Date.now();
        list.forEach(r => b.set(F.doc(F.collection(db, 'requests')), clean({ ...r, uid: me.uid, status: 'pending', createdAt: at })));
        await b.commit();
      } catch (e) { throw friendly(e); }
    },
    async deleteRequests(ids) {
      try { const b = F.writeBatch(db); ids.forEach(id => b.delete(ref('requests', id))); await b.commit(); } catch (e) { throw friendly(e); }
    },
    /* Birden çok talebi tek işlemde yanıtla (onayda izin kayıtları config ile birlikte yazılır). */
    async resolveRequests(ids, config, decision) {
      try {
        await F.runTransaction(db, async tx => {
          const docs = await Promise.all(ids.map(id => tx.get(ref('requests', id))));
          const current = config ? await tx.get(ref('app', 'config')) : null;
          if (docs.some(r => !r.exists() || r.data().status !== 'pending')) throw new Error('Taleplerden bazıları daha önce yanıtlandı. Sayfayı yenileyip tekrar deneyin.');
          if (config && (current.data().updatedAt || 0) !== (config.updatedAt || 0)) throw new Error('Veriler değişti. Tekrar deneyin.');
          if (config) tx.set(ref('app', 'config'), clean({ ...config, updatedAt: Date.now() }));
          ids.forEach(id => tx.update(ref('requests', id), clean(decision)));
        });
      } catch (e) { throw e.code ? friendly(e) : e; }
    },
    /* Sonuçlanmış istekleri sil ve bağlı izin kayıtlarını (config) aynı işlemde kaldır. */
    async revokeRequests(ids, config) {
      try {
        await F.runTransaction(db, async tx => {
          const current = config ? await tx.get(ref('app', 'config')) : null;
          if (config && (current.data().updatedAt || 0) !== (config.updatedAt || 0)) throw new Error('Veriler değişti. Tekrar deneyin.');
          if (config) tx.set(ref('app', 'config'), clean({ ...config, updatedAt: Date.now() }));
          ids.forEach(id => tx.delete(ref('requests', id)));
        });
      } catch (e) { throw e.code ? friendly(e) : e; }
    },
    async updateRequest(id, f) {
      try { await F.runTransaction(db, async tx => {
        const r = await tx.get(ref('requests', id));
        if (!r.exists() || r.data().status !== 'pending') throw new Error('Bu talep daha önce yanıtlandı.');
        tx.update(ref('requests', id), clean(f));
      }); } catch (e) { throw e.code ? friendly(e) : e; }
    },
    async deleteRequest(id) { try { await F.deleteDoc(ref('requests', id)); } catch (e) { throw friendly(e); } }
  };
  return store;
}

/* ================= Deneme modu (süreli localStorage) ================= */
export const DEMO_TTL_HOURS = 6;
export const DEMO_ACCOUNTS = [
  { username: 'yonetici@deneme.local', password: 'deneme', displayName: 'Deneme Yönetici', role: 'super', personId: '' },
  { username: 'gulden.genc', password: 'deneme', displayName: 'Gülden Genç', role: 'user', personId: 'p_gulden' },
  { username: 'mehmet.ali.tomar', password: 'deneme', displayName: 'Mehmet Ali Tomar', role: 'user', personId: 'p_mehmet' },
  { username: 'kutay.zengin', password: 'deneme', displayName: 'Kutay Zengin', role: 'user', personId: 'p_kutay' },
  { username: 'omer.faruk.tuncer', password: 'deneme', displayName: 'Ömer Faruk Tuncer', role: 'user', personId: 'p_omer' },
  { username: 'zeynep.elfatkuyu', password: 'deneme', displayName: 'Zeynep Elfatkuyu', role: 'user', personId: 'p_zeynep' },
  { username: 'ismail.sirin', password: 'deneme', displayName: 'İsmail Şirin', role: 'user', personId: 'p_ismail' }
];
function demoSeed() {
  return {
    config: E.defaultConfig(), schedules: { '2026-11': E.sampleNovember() }, requests: [],
    users: DEMO_ACCOUNTS.map((a, i) => ({ uid: 'u' + i, username: loginKey(a.username), email: isEmail(a.username) ? loginKey(a.username) : undefined, password: a.password, displayName: a.displayName, role: a.role, active: true, personId: a.personId }))
  };
}
/* Canlı verinin salt okunur kopyası. Yalnızca getDoc / getDocs kullanılır; bu bağlantıyla hiçbir şey yazılmaz.
   Döner: { db, at } ya da kopya alınamadıysa { reason: 'signed-out' | 'not-admin' | 'error' }. */
async function readLive() {
  let app = null, kill = null;
  try {
    const [{ initializeApp, deleteApp }, A, F] = await Promise.all([
      import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js')
    ]);
    /* Varsayılan ad: gerçek sürümün bu tarayıcıda kayıtlı oturumu bulunur. */
    app = initializeApp(firebaseConfig); kill = deleteApp;
    const auth = A.getAuth(app);
    await auth.authStateReady();
    const u = auth.currentUser;
    if (!u) return { reason: 'signed-out' };
    const fs = F.getFirestore(app), one = (...p) => F.getDoc(F.doc(fs, ...p)), all = async n => { const l = []; (await F.getDocs(F.collection(fs, n))).forEach(d => l.push({ id: d.id, ...d.data() })); return l; };
    const [mine, setup] = await Promise.all([one('users', u.uid), one('meta', 'setup')]);
    const d = mine.exists() ? mine.data() : null;
    if (!d || d.active === false || !(d.role === 'admin' || (setup.exists() && setup.data().adminUid === u.uid))) return { reason: 'not-admin' };
    const [config, schedules, requests, swaps, callouts, users, docs] = await Promise.all([one('app', 'config'), all('schedules'), all('requests'), all('swaps'), all('callouts'), all('users'), one('documentDrafts', 'settings')]);
    if (!config.exists()) return { reason: 'error' };
    const cfg = config.data(), taken = new Set();
    /* Deneme hesapları: tek yönetici + her etkin personel. Gerçek kimlikler (uid) korunur ki talepler sahibine bağlı kalsın; gerçek şifreler okunmaz. */
    const accounts = [{ ...DEMO_ACCOUNTS[0], uid: 'u0', active: true, email: DEMO_ACCOUNTS[0].username }].concat((cfg.people || []).filter(p => p.active !== false).map(p => {
      const x = users.find(k => k.personId === p.id && k.active !== false);
      let name = (x && !isEmail(x.username) && normalizeUsername(x.username)) || normalizeUsername(E.fullName(p)) || p.id;
      while (taken.has(name)) name += '.2';
      taken.add(name);
      return { uid: x ? x.id : 'd_' + p.id, username: name, password: 'deneme', displayName: E.fullName(p), role: 'user', active: true, personId: p.id };
    }));
    return { at: Date.now(), db: clean({ config: cfg, schedules: Object.fromEntries(schedules.map(({ id, ...s }) => [id, s])), requests, swaps, callouts, users: accounts, documentSettings: docs.exists() ? docs.data() : {} }) };
  } catch (e) {
    console.warn('Canlı kopya alınamadı:', e);
    return { reason: 'error' };
  } finally { if (app) try { await kill(app); } catch (e) { /* yok say */ } }
}
const LIVE_KEY = 'nobet-demo-live';
async function openDemo() {
  try {
    const w = JSON.parse(sessionStorage.getItem(LIVE_KEY));
    if (w && w.db) return demoStore(w);
  } catch (e) { /* yok say */ }
  const live = await Promise.race([readLive(), new Promise(r => setTimeout(() => r({ reason: 'error' }), 15000))]);
  return demoStore(live);
}
function demoStore(live) {
  const isLive = !!live.db;
  const KEY = 'nobet-demo-v3', SKEY = 'nobet-demo-session', TTL = DEMO_TTL_HOURS * 3600e3;
  // Eski sürümün süresiz deneme verisini temizle.
  try { localStorage.removeItem('nobet-demo-v1'); localStorage.removeItem('nobet-demo-v2'); } catch (e) { /* yok say */ }
  const save = () => { if (isLive) { try { sessionStorage.setItem(LIVE_KEY, JSON.stringify({ at: live.at, db })); } catch (e) { /* yok say */ } return; } try { localStorage.setItem(KEY, JSON.stringify({ expiresAt: Date.now() + TTL, db })); } catch (e) { /* yok say */ } };
  const load = () => {
    try {
      const w = JSON.parse(localStorage.getItem(KEY));
      if (w && w.db && w.expiresAt > Date.now()) return w.db;
      localStorage.removeItem(KEY);
    } catch (e) { /* yok say */ }
    return null;
  };
  let db = isLive ? live.db : load();
  if (isLive) save();
  if (!db) { db = clean(demoSeed()); save(); }
  const listeners = new Set(), authCbs = new Set();
  const persist = () => { save(); listeners.forEach(f => f()); };
  // Başka sekmedeki değişiklikleri (ör. personel talebi) bu sekmeye yansıt.
  if (!isLive && typeof window !== 'undefined' && window.addEventListener) window.addEventListener('storage', e => {
    if (e.key !== KEY) return;
    db = load() || clean(demoSeed());
    listeners.forEach(f => f());
  });
  const sess = () => { try { return sessionStorage.getItem(SKEY); } catch (e) { return null; } };
  const setSess = v => { try { v ? sessionStorage.setItem(SKEY, v) : sessionStorage.removeItem(SKEY); } catch (e) { /* yok say */ } };
  const meOf = uid => { const u = db && db.users.find(x => x.uid === uid && x.active !== false); return u ? { uid: u.uid, username: u.username, displayName: u.displayName, role: u.role, personId: u.personId, seenAt: u.seenAt || 0 } : null; };
  const fireAuth = () => { const m = sess() ? meOf(sess()) : null; authCbs.forEach(cb => cb(m)); };
  const wait = v => new Promise(r => setTimeout(() => r(v), 120));
  const err = m => Promise.reject(new Error(m));

  return {
    mode: 'demo',
    demo: { live: isLive, at: live.at || 0, reason: live.reason || '' },
    demoAccounts: () => db.users.filter(u => u.active !== false),
    /* Sekmedeki kopyayı at; sayfa yenilenince canlının son hali yeniden okunur. */
    dropLive() { try { sessionStorage.removeItem(LIVE_KEY); } catch (e) { /* yok say */ } },
    async isSetup() { return !!db; },
    async setup({ username, password, displayName, seed }) {
      const cfg = E.defaultConfig();
      if (!seed) { cfg.people = []; cfg.settings.startMonth = ''; }
      if (!isEmail(username)) return err('Yönetici için geçerli bir e-posta adresi girin.');
      db = { config: cfg, schedules: seed ? { '2026-11': E.sampleNovember() } : {}, requests: [], users: [{ uid: 'u0', username: loginKey(username), email: loginKey(username), password, displayName, role: 'super', active: true, personId: '' }] };
      persist();
      await this.login(username, password);
    },
    async resetPassword() { return err('Deneme modunda e-posta gönderilmez.'); },
    async login(username, password) {
      const u = db && db.users.find(x => x.username === loginKey(username));
      if (!u || u.password !== password) return err('Kullanıcı adı veya şifre hatalı.');
      if (u.active === false) return err('Bu hesap devre dışı bırakılmış.');
      setSess(u.uid); await wait(); fireAuth();
    },
    async logout() { setSess(null); fireAuth(); },
    onAuth(cb) { authCbs.add(cb); setTimeout(() => cb(sess() ? meOf(sess()) : null), 0); return () => authCbs.delete(cb); },
    subscribe(cb) {
      const f = () => {
        const m = meOf(sess()), admin = m && m.role !== 'user';
        const schedules = { ...db.schedules }; // personel taslakları da görür
        const requests = (db.requests || []).sort((a, b) => b.createdAt - a.createdAt);
        const swaps = (db.swaps || []).filter(w => admin || (m && (w.fromUid === m.uid || (m.personId && w.toPersonId === m.personId)))).sort((a, b) => b.createdAt - a.createdAt);
        const callouts = (db.callouts || []).filter(c => admin || (m && m.personId && c.personId === m.personId));
        cb(clean({ config: E.normalizeConfig(db.config), schedules, requests, swaps, callouts }));
      };
      listeners.add(f); setTimeout(f, 0);
      return () => listeners.delete(f);
    },
    async saveConfig(cfg) { db.config = clean(cfg); persist(); return wait(); },
    async loadDocumentSettings(key = 'settings') { return clean((key === 'settings' ? db.documentSettings : db.documentDrafts?.[key]) || {}); },
    async loadDocumentDraft(key) { return clean(db.documentDrafts?.[key] || null); },
    async saveDocumentDraft(key, draft, settings, settingsKey = 'settings') {
      db.documentDrafts ||= {};
      db.documentDrafts[key] = clean({ ...draft, updatedAt: Date.now() });
      if (settingsKey === 'settings') db.documentSettings = clean(settings); else db.documentDrafts[settingsKey] = clean(settings);
      persist(); return wait();
    },
    async saveDayPlan(cfg, s) { db.config = clean(cfg); db.schedules[s.ym] = clean({ ...s, updatedAt: Date.now() }); persist(); return wait(); },
    async saveLeavePlan(config, schedules) {
      db.config = clean(config);
      for (const ym of Object.keys(schedules)) db.schedules[ym] = clean({ ...schedules[ym], updatedAt: Date.now() });
      persist(); return wait();
    },
    async saveSchedule(s) { db.schedules[s.ym] = clean({ ...s, updatedAt: Date.now() }); persist(); return wait(); },
    async deleteSchedule(ym) { delete db.schedules[ym]; persist(); return wait(); },
    async replaceAll({ config, schedules }) { db.config = clean(config); db.schedules = clean(schedules); persist(); return wait(); },
    async listUsers() {
      const m = meOf(sess()), rank = r => r === 'super' ? 0 : r === 'admin' ? 1 : 2;
      return clean(db.users).map(u => ({ ...u, password: m.role === 'super' || u.role === 'user' ? u.password : '' })).sort((a, b) => rank(a.role) - rank(b.role));
    },
    async createUser({ username, password, displayName, personId, role }) {
      role = role === 'admin' ? 'admin' : 'user';
      if (role === 'admin' && meOf(sess()).role !== 'super') return err('Yönetici hesabını yalnızca baş yönetici açabilir.');
      if (role === 'admin' && !isEmail(username)) return err('Yönetici hesabı e-posta adresiyle açılır.');
      if (role === 'user' && isEmail(username)) return err('Kullanıcı adı e-posta biçiminde olamaz; isim yazın (ör. gulden.genc).');
      const n = loginKey(username);
      if (db.users.some(u => u.username === n)) return err('Bu kullanıcı adı zaten kullanılıyor.');
      if (String(password).length < 6) return err('Şifre en az 6 karakter olmalı.');
      db.users.push({ uid: 'u' + Date.now(), username: n, password, displayName, role, active: true, personId: personId || '' });
      persist(); return wait();
    },
    async updateUser(uid, fields) { Object.assign(db.users.find(u => u.uid === uid), fields); persist(); return wait(); },
    async setUserPassword(user, p) {
      if (String(p).length < 6) return err('Şifre en az 6 karakter olmalı.');
      db.users.find(u => u.uid === user.uid).password = p; persist(); return wait();
    },
    async deleteUser(user) { db.users = db.users.filter(u => u.uid !== user.uid); persist(); return wait(); },
    async changeOwnPassword(o, n) {
      const u = db.users.find(x => x.uid === sess());
      if (u.password !== o) return err('Mevcut şifre hatalı.');
      if (String(n).length < 6) return err('Şifre en az 6 karakter olmalı.');
      u.password = n; persist(); return wait();
    },
    async createRequest(r) { (db.requests = db.requests || []).push({ ...clean(r), id: 'r' + Date.now(), uid: sess(), status: 'pending', createdAt: Date.now() }); persist(); return wait(); },
    async resolveRequest(id, config, schedules, decision) {
      const r = db.requests.find(r => r.id === id);
      if (!r || r.status !== 'pending') throw new Error('Bu talep daha önce yanıtlandı.');
      db.config = clean(config); Object.assign(db.schedules, clean(schedules)); Object.assign(r, clean(decision));
      persist(); return wait();
    },
    async createRequests(list) {
      const at = Date.now();
      list.forEach((r, i) => (db.requests = db.requests || []).push({ ...clean(r), id: 'r' + at + '_' + i, uid: sess(), status: 'pending', createdAt: at }));
      persist(); return wait();
    },
    async deleteRequests(ids) { db.requests = db.requests.filter(r => !ids.includes(r.id)); persist(); return wait(); },
    async resolveRequests(ids, config, decision) {
      const rs = ids.map(id => db.requests.find(r => r.id === id));
      if (rs.some(r => !r || r.status !== 'pending')) throw new Error('Taleplerden bazıları daha önce yanıtlandı.');
      if (config) db.config = clean(config);
      rs.forEach(r => Object.assign(r, clean(decision)));
      persist(); return wait();
    },
    async revokeRequests(ids, config) {
      if (config) db.config = clean(config);
      db.requests = db.requests.filter(r => !ids.includes(r.id));
      persist(); return wait();
    },
    async updateRequest(id, f) {
      const r = db.requests.find(r => r.id === id);
      if (!r || r.status !== 'pending') throw new Error('Bu talep daha önce yanıtlandı.');
      Object.assign(r, clean(f)); persist(); return wait();
    },
    async deleteRequest(id) { db.requests = db.requests.filter(r => r.id !== id); persist(); return wait(); },
    async markSeen(at) { const u = db.users.find(x => x.uid === sess()); if (u) { u.seenAt = at; save(); } },
    async createSwap(w) { (db.swaps = db.swaps || []).push({ ...clean(w), id: 'w' + Date.now(), fromUid: sess(), status: 'peer', createdAt: Date.now() }); persist(); return wait(); },
    async answerSwap(id, accept, peerNote) {
      const w = (db.swaps || []).find(x => x.id === id);
      if (!w || w.status !== 'peer') throw new Error('Bu takas önerisi artık geçerli değil.');
      Object.assign(w, { status: accept ? 'admin' : 'declined', peerAt: Date.now(), peerNote: peerNote || '' }); persist(); return wait();
    },
    async resolveSwap(id, schedules, decision) {
      const w = (db.swaps || []).find(x => x.id === id);
      if (!w || w.status !== 'admin') throw new Error('Bu takas daha önce yanıtlandı ya da geri çekildi.');
      Object.keys(schedules).forEach(ym => { db.schedules[ym] = clean({ ...schedules[ym], updatedAt: Date.now() }); });
      Object.assign(w, clean(decision)); persist(); return wait();
    },
    async deleteSwap(id) { db.swaps = (db.swaps || []).filter(x => x.id !== id); persist(); return wait(); },
    async createCallout(c) {
      const m = meOf(sess());
      if (!m || (m.role === 'user' && c.personId !== m.personId)) return err('Yalnızca kendi adınıza acil çağrı kaydedebilirsiniz.');
      if (!E.calloutValid(c)) return err('Geçerli bir saat aralığı girin.');
      if (!['izin', 'ucret'].includes(c.pay)) return err('Karşılığını seçin: Fazla mesai ya da Ücret.');
      const now = Date.now(), admin = m.role !== 'user';
      (db.callouts = db.callouts || []).push({ ...clean(c), id: 'c' + now, uid: m.uid, by: m.displayName || '', createdAt: now, ...(admin ? { payBy: m.displayName || '', payAt: now } : {}) }); persist(); return wait();
    },
    async deleteCallout(id) { db.callouts = (db.callouts || []).filter(x => x.id !== id); persist(); return wait(); },
    async setCalloutPay(id, pay) {
      const m = meOf(sess()), x = (db.callouts || []).find(c => c.id === id);
      if (!m || m.role === 'user') return err('Acil çağrının karşılığına yalnızca yönetici karar verir.');
      if (!x || !['izin', 'ucret'].includes(pay)) return err('Kayıt bulunamadı.');
      Object.assign(x, { pay, payBy: m.displayName || '', payAt: Date.now() }); persist(); return wait();
    },
    resetDemo() { setSess(null); db = clean(demoSeed()); save(); fireAuth(); }
  };
}

export async function createStore() {
  const demo = new URLSearchParams(location.search).has('demo');
  return demo ? openDemo() : firebaseStore();
}
