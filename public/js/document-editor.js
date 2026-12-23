import * as E from './engine.js';
import { buildDocument, documentDefaults, documentCSS, readBlocks, wordBlob, signatureXlsx, applyDocumentLayout } from './documents.js';
import { overtimeXlsx, updateOvertimeTotal, addOvertimeRow, removeOvertimeRow } from './overtime-form.js';
import { puantajXlsx, updatePuantajTotals } from './puantaj.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels = { signature: 'İmza ve devir teslim çizelgesi', leave: 'Fazla çalışma izin formu', approval: 'Fazla çalışma izin olur yazısı', overtime: 'Fazla çalışma / mesai bildirim formu', puantaj: 'Fazla çalışma puantaj cetveli' };
/* Yalnızca yöneticilerin hazırladığı (tüm personeli kapsayan) belgeler. */
const ADMIN_ONLY = ['approval', 'puantaj'];
/* Personel seçimli toplu belgeler. */
const MULTI = ['approval', 'puantaj'];
/* Kişiye özel belgeler: personel seçimi bunlarda geçerlidir. */
const PERSONAL = ['leave', 'overtime'];
const EXCEL = ['signature', 'overtime', 'puantaj'];
const fields = { org:'Kurum', unit:'Birim (çizelgeler)', branch:'Şube (izin formu)', chief:'Şube müdürü / onaylayan', chiefTitle:'Şube müdürü unvanı', deputy:'Müdür yardımcısı', director:'İl müdürü', directorTitle:'İl müdürü unvanı', time:'Devir saati', divisor:'Bir izin günü karşılığı saat', year:'İznin ait olduğu yıl', number:'Yazı sayısı', service:'Hizmet süresi', registry:'Sicil no', phone:'İletişim', totalDays:'Toplam izin hakkı (gün)', days:'Kullanılacak izin (gün)', remaining:'Kalan izin (gün)', from:'İzine ayrılış tarihi', returnDate:'Göreve başlama tarihi', approvalDate:'Olur tarihi', footer:'Adres / iletişim alt bilgisi', governorate:'Valilik (fazla çalışma formu)', directorate:'Müdürlük (fazla çalışma formu)', otType:'Fazla çalışma karşılığı (İzin / Ücret)', formDate:'Form tarihi', ptUnit:'Birim müdürlüğü (puantaj)', deputyTitle:'Müdür yardımcısı unvanı', ptDate:'Puantaj imza tarihi' };
const commonFields = ['org','unit','branch','chief','chiefTitle','deputy','deputyTitle','director','directorTitle','time','divisor','number','footer','governorate','directorate','ptUnit'];
/* Her belgede gerçekten kullanılan alanlar; diğerleri gizlenir. */
const KIND_FIELDS = {
  signature: ['org','unit','chief','chiefTitle','time'],
  approval: ['org','unit','chief','chiefTitle','deputy','director','directorTitle','divisor','year','approvalDate'],
  leave: ['org','number','branch','service','registry','phone','totalDays','days','remaining','year','from','returnDate','chief','chiefTitle','director','directorTitle','approvalDate','footer'],
  overtime: ['governorate','directorate','chief','chiefTitle','formDate'],
  puantaj: ['org','ptUnit','chief','chiefTitle','deputy','deputyTitle','director','directorTitle','ptDate']
};
/* Acil çağrı seçicisinde bir seferde gösterilen kayıt sayısı ("Devam et" ile bir sayfa daha açılır). */
export const CALLOUT_PAGE = 5;
const hrsText = x => String(Math.round(x * 10) / 10).replace('.', ',') + ' saat';
const callSpan = c => E.fmtDate(c.start.slice(0, 10)) + ' ' + c.start.slice(11) + ' → ' + (c.end.slice(0, 10) === c.start.slice(0, 10) ? '' : E.fmtDate(c.end.slice(0, 10)) + ' ') + c.end.slice(11);
export const documentDraftKey = ({ kind, month, personId }) => kind + '_' + month + (PERSONAL.includes(kind) ? '_' + encodeURIComponent(personId) : '');

// Shared drafts contain text and a small set of document elements, never executable HTML.
export function cleanDocumentHTML(html, doc = document) {
  const source = doc.createElement('template'); source.innerHTML = html;
  const allowed = new Set(['SECTION','H2','P','TABLE','THEAD','TBODY','TR','TH','TD','DIV','BR','B','STRONG','EM','I','SPAN','U']);
  const copy = node => {
    if (node.nodeType === 3) return doc.createTextNode(node.textContent);
    if (node.nodeType !== 1 || ['SCRIPT','STYLE','IFRAME','OBJECT','SVG'].includes(node.tagName)) return doc.createTextNode('');
    const el = doc.createElement(allowed.has(node.tagName) ? node.tagName.toLowerCase() : 'span');
    const cls = [...node.classList].filter(c => ['doc-page','doc-sign','doc-sign-right','doc-sign-left','doc-sign-center','doc-footer','doc-signature','doc-ot-info','doc-overtime','doc-ot-total','doc-ot-sign','doc-puantaj','doc-pt-meta','doc-pt-mark','doc-pt-name','doc-pt-total','doc-pt-grand','doc-pt-sign'].includes(c));
    if (cls.length) el.className = cls.join(' ');
    if (node.tagName === 'TR' && node.hasAttribute('data-person-id')) el.dataset.personId = node.dataset.personId;
    if (['TD','TH'].includes(node.tagName) && /^\d+(\.\d+)?%$/.test(node.style.width)) el.style.width = node.style.width;
    if (['TD','TH'].includes(node.tagName) && /^[1-9]\d?$/.test(node.getAttribute('colspan') || '')) el.setAttribute('colspan', node.getAttribute('colspan'));
    if (['TD','TH'].includes(node.tagName) && /^[1-9]$/.test(node.getAttribute('rowspan') || '')) el.setAttribute('rowspan', node.getAttribute('rowspan'));
    node.childNodes.forEach(n => el.appendChild(copy(n))); return el;
  };
  const result = doc.createElement('div'); source.content.childNodes.forEach(n => result.appendChild(copy(n)));
  return result.innerHTML;
}

/* admin=false: personel yalnızca kendi adına belge hazırlar; olur yazısı (herkesin fazla çalışması) yöneticilere özeldir.
   Personel taslakları u_<uid>_ önekli anahtarlarda tutulur; ortak kurum/imza bilgilerini yalnızca yöneticiler değiştirir. */
export async function openDocuments({ cfg, schedules, ym, modal, download, toast, store, busy = () => {}, admin = true, me = null, callouts = [] }) {
  const ownId = admin ? '' : me?.personId || '';
  const people = admin ? (cfg.people || []) : (cfg.people || []).filter(p => p.id === ownId);
  const kinds = Object.keys(labels).filter(k => admin || (!ADMIN_ONLY.includes(k) && (!PERSONAL.includes(k) || people.length)));
  const prefix = admin ? '' : 'u_' + (me?.uid || '') + '_';
  let savedSettings;
  try {
    if (admin) savedSettings = await store.loadDocumentSettings();
    else {
      const [common, own] = await Promise.all([store.loadDocumentSettings().catch(() => ({})), store.loadDocumentSettings(prefix + 'settings')]);
      savedSettings = { defaults: common.defaults, lastSelection: own.lastSelection };
    }
  }
  catch (e) { toast('Belge taslakları yüklenemedi: ' + e.message, 'err'); return; }
  /* Boş kaydedilmiş alanlar varsayılanı ezmez (ör. il müdürü adı çıktıda boş kalmasın). */
  const withDefaults = (base, extra) => { const out = { ...base }; Object.entries(extra || {}).forEach(([k, val]) => { if (String(val ?? '').trim() || !String(base[k] ?? '').trim()) out[k] = val; }); return out; };
  const defaults = withDefaults(documentDefaults(cfg, ym), savedSettings.defaults), drafts = new Map();
  const selection = { ...(savedSettings.lastSelection || { kind: admin || !kinds.includes('overtime') ? 'signature' : 'overtime', month:ym, personId:people[0]?.id || '' }) };
  if (!kinds.includes(selection.kind)) selection.kind = kinds[0];
  if (!admin) selection.personId = ownId;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(selection.month)) selection.month = ym;
  modal({ title:'Belgeler · düzenle ve çıktı al', wide:true,
    body:'<div class="document-controls form"><label>Belge<select name="kind">' + kinds.map((k,i)=>`<option value="${k}" ${k === selection.kind ? 'selected' : ''}>${i + 1}. ${labels[k]}</option>`).join('') + '</select></label><label>Ay<input name="month" type="month" value="' + esc(selection.month) + '"></label><label data-doc-person-field' + (admin ? '' : ' hidden') + '>Personel (bireysel formlar)<select name="person">' + people.map(p=>`<option value="${esc(p.id)}" ${p.id === selection.personId ? 'selected' : ''}>${esc(E.fullName(p))}</option>`).join('') + '</select></label></div><details' + (admin ? ' open' : '') + '><summary>Kurum, imza ve izin bilgileri</summary><div class="document-controls form">' + Object.entries(fields).map(([k,l])=>`<label data-field="${k}">${l}<input name="${k}" type="${['from','returnDate','approvalDate','formDate'].includes(k) ? 'date' : ['divisor','totalDays','days','remaining'].includes(k) ? 'number' : k === 'time' ? 'time' : 'text'}" value="${esc(defaults[k])}"></label>`).join('') + '</div></details><p class="muted small" data-doc-help>Önce bilgileri girip önizlemeyi doldurun, ardından yazı ve hücreleri doğrudan düzenleyin. “Taslağı kaydet” bilgileri ve belgenin son halini saklar. Tekrar açıldığında son kaydedilen taslak gelir. ' + (admin ? 'Müdür ve kurum bilgileri yeni belgelere de uygulanır. ' : 'Taslaklarınızı yalnızca siz görürsünüz. ') + 'Bu belgeler izin onayı veya bakiye değişikliği yapmaz.</p><p class="muted small" data-doc-note></p><p role="status" data-doc-status></p><button class="btn" data-doc-refresh>Bilgilerden yeniden doldur</button> <span data-ot-tools hidden><button type="button" class="btn" data-ot-add>Satır ekle</button> <button type="button" class="btn" data-ot-del>Son satırı sil</button></span><div class="document-preview"><iframe sandbox="allow-same-origin allow-modals" title="Düzenlenebilir belge önizlemesi"></iframe></div>',
    foot:'<button class="btn" data-close>Kapat</button><button class="btn primary" data-doc-save>Taslağı kaydet</button><button class="btn" data-doc-download>Word indir</button><button class="btn" data-doc-print>Yazdır / PDF</button>',
    onMount(el) {
      const q = s => el.querySelector(s), frame = q('iframe');
      const picker = document.createElement('fieldset');
      picker.className = 'document-people';
      picker.innerHTML = '<legend>Çizelgede yer alacak personeller</legend><div><button type="button" class="btn sm" data-doc-all>Tümünü seç</button> <button type="button" class="btn sm" data-doc-none>Seçimi temizle</button></div><div class="document-people-list">' + (cfg.people || []).map(p => '<label class="check"><input type="checkbox" data-doc-person value="' + esc(p.id) + '" checked><span>' + esc(E.fullName(p)) + '</span></label>').join('') + '</div><p class="muted small">Yalnızca seçtiğiniz kişiler belgeye eklenir. Seçim taslakla birlikte saklanır.</p>';
      q('details').before(picker);
      /* Fazla çalışma formu: acil çağrı kayıtları. Hiçbiri seçili gelmez; en yeni 5 kayıt görünür,
         "Devam et" 5 kayıt daha açar. "Tümünü seç" yalnızca görünen kayıtları seçer. */
      const calls = document.createElement('fieldset');
      calls.className = 'document-people document-callouts';
      calls.innerHTML = '<legend>Acil çağrı aralıkları</legend><p class="muted small">Forma eklenecek aralıkları seçin (fazla mesai ve ücret). En son kayıtlar üstte.</p><div data-call-tools><button type="button" class="btn sm" data-call-all>Tümünü seç</button> <button type="button" class="btn sm" data-call-none>Seçimi temizle</button></div><div class="document-people-list document-callout-list" data-call-list></div><button type="button" class="btn sm" data-call-more>Devam et</button>';
      picker.before(calls);
      let callShown = CALLOUT_PAGE;
      const calloutIds = () => [...calls.querySelectorAll('[data-call]:checked')].map(c => c.value);
      const renderCalls = (picked = calloutIds()) => {
        const list = E.personCallouts(callouts, q('[name=person]').value);
        const lastPicked = list.reduce((n, c, i) => picked.includes(c.id) ? i + 1 : n, 0);
        callShown = Math.max(callShown, Math.ceil(lastPicked / CALLOUT_PAGE) * CALLOUT_PAGE);
        const shown = list.slice(0, callShown);
        calls.querySelector('[data-call-list]').innerHTML = shown.length ? shown.map(c => '<label class="check"><input type="checkbox" data-call value="' + esc(c.id) + '"' + (picked.includes(c.id) ? ' checked' : '') + '><span>' + esc(callSpan(c)) + ' · <b>' + hrsText(E.calloutHours(c)) + '</b>' + (E.calloutPay(c) ? ' · ' + esc(E.CALLOUT_PAY[E.calloutPay(c)]) : '') + (c.note ? ' · ' + esc(c.note) : '') + '</span></label>').join('')
          : '<p class="muted small">Bu kişinin acil çağrı kaydı yok.</p>';
        const more = calls.querySelector('[data-call-more]'), left = list.length - shown.length;
        more.hidden = left <= 0; more.textContent = 'Devam et (' + Math.min(CALLOUT_PAGE, left) + ' kayıt daha)';
        calls.querySelector('[data-call-tools]').hidden = !shown.length;
      };
      /* Belgeye göre görünür alanlar: kişiyi ilgilendirmeyen kurum/imza bilgileri gizlenir. */
      const layout = kind => {
        const keep = KIND_FIELDS[kind] || Object.keys(fields);
        el.querySelectorAll('[data-field]').forEach(l => { l.hidden = !keep.includes(l.dataset.field); });
        const plain = !admin && kind === 'overtime';
        q('details').hidden = plain;
        q('[data-doc-help]').hidden = plain;
        q('[data-doc-refresh]').hidden = plain;
        calls.hidden = kind !== 'overtime';
      };
      let activeKey = '', generation = 0, loading = false, saving = false, renderedFields = {};
      const getSelection = () => ({ kind:q('[name=kind]').value, month:q('[name=month]').value, personId:q('[name=person]').value });
      const getFields = () => Object.fromEntries(Object.keys(fields).map(k => [k,q(`[name=${k}]`).value]));
      const personIds = () => [...picker.querySelectorAll('[data-doc-person]:checked')].map(c => c.value);
      const documentFields = () => ({...getFields(),personIds:personIds(),calloutIds:calloutIds()});
      const status = text => { q('[data-doc-status]').textContent = text; };
      const controls = () => {
        el.querySelectorAll('input,select,[data-doc-save],[data-doc-download],[data-doc-print],[data-doc-refresh],[data-ot-add],[data-ot-del]').forEach(c => { c.disabled = loading || saving; });
        picker.querySelectorAll('button').forEach(c => { c.disabled = loading || saving; });
        calls.querySelectorAll('button').forEach(c => { c.disabled = loading || saving; });
        q('[name=person]').disabled ||= !admin || !PERSONAL.includes(getSelection().kind);
      };
      const write = html => {
        const doc = frame.contentDocument;
        doc.open(); doc.write('<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>' + esc(labels[getSelection().kind]) + '</title><style>' + documentCSS + '</style></head><body contenteditable="true" spellcheck="false">' + cleanDocumentHTML(html) + '</body></html>'); doc.close();
        const kind = getSelection().kind;
        applyDocumentLayout(doc.body,kind);
        // Yatay cetvel ekranda önizleme genişliğine sığdırılır (yazdırmada gerçek boyut).
        if (kind === 'puantaj') { const page = doc.querySelector('.doc-page'); if (page) { const full = Math.max(page.scrollWidth, page.querySelector('table.doc-puantaj')?.scrollWidth || 0); doc.documentElement.style.setProperty('--fit', String(Math.min(1, (Math.min(doc.documentElement.clientWidth, frame.parentElement?.clientWidth || Infinity) - 32) / full))); } }
        doc.body.addEventListener('input', () => { if (kind === 'overtime') updateOvertimeTotal(doc); if (kind === 'puantaj') updatePuantajTotals(doc); status('Kaydedilmemiş değişiklikler'); });
        doc.body.addEventListener('paste', e => { e.preventDefault(); doc.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });
      };
      const cache = () => { if (activeKey && frame.contentDocument?.body) drafts.set(activeKey, { html:cleanDocumentHTML(frame.contentDocument.body.innerHTML), fields:getFields(), renderedFields, personIds:personIds(), calloutIds:calloutIds() }); };
      const refill = () => {
        const s = getSelection(); renderedFields = getFields();
        write(buildDocument(s.kind,cfg,schedules,s.month,documentFields(),s.personId,callouts));
        status('Kaydedilmemiş değişiklikler');
      };
      const load = async () => {
        const s = getSelection();
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(s.month)) { toast('Geçerli bir ay seçin.', 'err'); return; }
        cache(); const key = prefix + documentDraftKey(s), seq = ++generation;
        loading = true; controls(); status('Taslak yükleniyor…');
        try {
          const draft = drafts.get(key) || await store.loadDocumentDraft(key);
          if (seq !== generation || !el.isConnected) return;
          activeKey = key;
          picker.hidden = !MULTI.includes(s.kind);
          const picked = Array.isArray(draft?.personIds) ? draft.personIds : (cfg.people || []).map(p => p.id);
          picker.querySelectorAll('[data-doc-person]').forEach(c => { c.checked = picked.includes(c.value); });
          const person = E.person(cfg,s.personId);
          const values = draft?.fields ? withDefaults(Object.fromEntries(['director','directorTitle'].map(k => [k, defaults[k]])), draft.fields) : {...defaults, year:s.month.slice(0,4), registry:person?.code || '', phone:person?.phone || ''};
          Object.keys(fields).forEach(k => { q(`[name=${k}]`).value = values[k] ?? ''; });
          renderedFields = draft?.renderedFields || {...getFields()};
          callShown = CALLOUT_PAGE; renderCalls(Array.isArray(draft?.calloutIds) ? draft.calloutIds : []); layout(s.kind);
          write(draft?.html ?? buildDocument(s.kind,cfg,schedules,s.month,documentFields(),s.personId,callouts));
          q('[data-doc-download]').textContent = EXCEL.includes(s.kind) ? 'Excel indir' : 'Word indir';
          q('[data-ot-tools]').hidden = s.kind !== 'overtime';
          q('[data-doc-note]').textContent = s.kind === 'approval' ? 'Gün önerisi: nöbet saati − kişisel mesai hedefi; pozitif sonuç gün karşılığı saate bölünüp aşağı yuvarlanır. Süreleri kontrol edip düzenleyin.' : s.kind === 'overtime' ? overtimeNote(s) : s.kind === 'puantaj' ? puantajNote() : '';
          status(draft ? 'Taslak açıldı' : 'Yeni belge · henüz kaydedilmedi');
        } catch(e) {
          // Keep saving disabled: a failed cloud read must never overwrite an existing draft.
          activeKey = ''; status('Taslak yüklenemedi. Belgeyi kapatıp tekrar açın.'); toast(e.message,'err');
        } finally { if (seq === generation) { loading = false; controls(); q('[data-doc-save]').disabled ||= !activeKey; } }
      };
      /* Fazla çalışma / mesai bildirim formunda yalnızca acil çağrısı olan personel listelenir. */
      const syncPeople = () => {
        const sel = q('[name=person]'), opts = [...sel.options], ot = admin && q('[name=kind]').value === 'overtime';
        const has = o => E.personCallouts(callouts, o.value).length > 0, any = opts.some(has);
        opts.forEach(o => { o.hidden = ot && any && !has(o); });
        if (sel.selectedOptions[0]?.hidden) { const first = opts.find(o => !o.hidden); if (first) sel.value = first.value; }
      };
      ['month','person'].forEach(k => q(`[name=${k}]`).onchange = load);
      q('[name=kind]').onchange = () => { syncPeople(); load(); };
      function overtimeNote(s) {
        const all = E.personCallouts(callouts, s.personId), picked = all.filter(c => calloutIds().includes(c.id));
        if (!all.length) return 'Bu kişinin acil çağrı kaydı yok. Form acil çağrılardan doldurulur; nöbetler bu forma girmez.';
        return (picked.length ? 'Seçilen ' + picked.length + ' acil çağrı (' + hrsText(picked.reduce((a, c) => a + E.calloutHours(c), 0)) + ') forma eklendi.' : 'Forma eklenecek acil çağrıları listeden seçin.') + ' Fazla mesai ve ücret kayıtlarının ikisi de eklenebilir; “Fazla Çalışma İzin/ Ücret” sütununda karşılığı yazılır. Satırları düzenleyebilirsiniz; toplam kendiliğinden güncellenir.';
      }
      function puantajNote() {
        return 'Hücreler “Ücret” karşılığı seçilmiş acil çağrılardan doldurulur: her gün o gün çalışılan saat yazılır (gece yarısını geçen çağrı iki güne bölünür). Satır toplamları ve genel toplam kendiliğinden hesaplanır; hücreleri elle düzenleyebilirsiniz. Fazla mesai (izin) kayıtları bu cetvele girmez.';
      }
      calls.addEventListener('change', e => { if (e.target.matches('[data-call]') && !loading && !saving) { refill(); q('[data-doc-note]').textContent = overtimeNote(getSelection()); } });
      q('[data-call-more]').onclick = () => { callShown += CALLOUT_PAGE; renderCalls(); };
      q('[data-call-all]').onclick = () => { calls.querySelectorAll('[data-call]').forEach(c => { c.checked = true; }); refill(); q('[data-doc-note]').textContent = overtimeNote(getSelection()); };
      q('[data-call-none]').onclick = () => { calls.querySelectorAll('[data-call]').forEach(c => { c.checked = false; }); refill(); q('[data-doc-note]').textContent = overtimeNote(getSelection()); };
      q('[data-ot-add]').onclick = () => { const doc = frame.contentDocument; if (addOvertimeRow(doc)) { updateOvertimeTotal(doc); status('Kaydedilmemiş değişiklikler'); } };
      q('[data-ot-del]').onclick = () => { if (removeOvertimeRow(frame.contentDocument)) status('Kaydedilmemiş değişiklikler'); };
      const updatePeople = () => {
        if (getSelection().kind !== 'approval' || loading || saving) return;
        const doc = frame.contentDocument, current = doc.querySelector('table tbody');
        if (!current) { refill(); return; }
        const old = new Map([...current.rows].map(r => [r.dataset.personId || r.cells[1]?.textContent.trim(),r]));
        const source = doc.createElement('div'), s = getSelection();
        source.innerHTML = buildDocument(s.kind,cfg,schedules,s.month,documentFields(),s.personId,callouts);
        const rows = [...source.querySelector('tbody').rows].map(r => {
          const retained = old.get(r.dataset.personId) || old.get(r.cells[1]?.textContent.trim());
          if (!retained) return r;
          retained.dataset.personId = r.dataset.personId; retained.cells[0].textContent = r.cells[0].textContent; return retained;
        });
        current.replaceChildren(...rows); status('Personel seçimi değişti · henüz kaydedilmedi');
      };
      const peopleChanged = () => { if (loading || saving) return; if (getSelection().kind === 'puantaj') { refill(); status('Personel seçimi değişti · henüz kaydedilmedi'); } else updatePeople(); };
      picker.onchange = peopleChanged;
      q('[data-doc-all]').onclick = () => { picker.querySelectorAll('input').forEach(c => c.checked = true); peopleChanged(); };
      q('[data-doc-none]').onclick = () => { picker.querySelectorAll('input').forEach(c => c.checked = false); peopleChanged(); };
      Object.keys(fields).forEach(k => {
        q(`[name=${k}]`).oninput = () => status('Bilgiler değişti · önizleme yenilenecek');
        q(`[name=${k}]`).onchange = refill;
      });
      q('[data-doc-refresh]').onclick = () => { if (window.confirm('Önizlemedeki elle düzenlemeler girilen bilgilerle yenilensin mi?')) refill(); };
      q('[data-doc-save]').onclick = async () => {
        if (!activeKey || loading || saving) return;
        if (MULTI.includes(getSelection().kind) && !personIds().length) { toast('En az bir personel seçin.','err'); return; }
        if (JSON.stringify(getFields()) !== JSON.stringify(renderedFields)) refill();
        cache(); const s = getSelection(), draft = drafts.get(activeKey), current = getFields();
        const common = Object.fromEntries(commonFields.map(k => [k,current[k]]));
        saving = true; controls(); frame.contentDocument.body.contentEditable = 'false'; status('Taslak kaydediliyor…'); busy(true, 'Taslak kaydediliyor…');
        try {
          if (admin) { await store.saveDocumentDraft(activeKey, { ...draft, selection:s }, { defaults:common, lastSelection:s }); Object.assign(defaults,common); }
          else await store.saveDocumentDraft(activeKey, { ...draft, selection:s }, { lastSelection:s }, prefix + 'settings');
          status('Taslak kaydedildi'); toast('Taslak kaydedildi');
        } catch(e) { status('Kaydedilemedi · değişiklikler bu pencerede duruyor'); toast('Taslak kaydedilemedi: '+e.message,'err'); }
        finally { saving = false; controls(); if (frame.contentDocument?.body) frame.contentDocument.body.contentEditable = 'true'; busy(false); }
      };
      q('[data-doc-download]').onclick = () => {
        if (MULTI.includes(getSelection().kind) && !personIds().length) { toast('En az bir personel seçin.','err'); return; }
        try {
          const s=getSelection(), blocks=readBlocks(frame.contentDocument.body);
          const blob = s.kind==='signature' ? signatureXlsx(blocks) : s.kind==='overtime' ? overtimeXlsx(blocks) : s.kind==='puantaj' ? puantajXlsx(blocks) : wordBlob(blocks,s.kind);
          const base = s.kind==='overtime' ? 'Fazla çalışma formu_' + E.fullName(E.person(cfg,s.personId)) : s.kind==='puantaj' ? 'Fazla Çalışma Puantaj Cetveli' : labels[s.kind];
          download(blob, base+'_'+s.month+(EXCEL.includes(s.kind)?'.xlsx':'.docx'));
        }
        catch(e) { toast('Belge oluşturulamadı: '+e.message,'err'); }
      };
      q('[data-doc-print]').onclick = () => { if (MULTI.includes(getSelection().kind) && !personIds().length) { toast('En az bir personel seçin.','err'); return; } frame.contentWindow.focus(); frame.contentWindow.print(); };
      syncPeople(); load();
    }
  });
}
