/* Fazla Çalışma / Mesai Bildirim Formu.
   Kurumun Excel formuyla aynı düzen: personel bilgileri, tarih-saat aralığı tablosu, toplam süre, beyan ve onay.
   Satırlar seçilen acil çağrı kayıtlarından doldurulur: hem "Fazla mesai" (Fazla Çalışma İzni) hem "Ücret"
   karşılıklı kayıtlar girer; "Fazla Çalışma İzin/ Ücret" sütununda hangisi olduğu yazılır. Nöbetler bu forma girmez.
   Önizlemede düzenlenebilir, Excel'e düzenlenmiş hali aktarılır. */
import * as E from './engine.js';
import { zip } from './xlsx.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const trTitle = s => String(s || '').toLocaleLowerCase('tr').replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toLocaleUpperCase('tr')).replace(/ Ve /g, ' ve ');
export const OT_HEAD = ['Sıra', 'Başlangıç Tarihi ve Saati', 'Bitiş Tarihi ve Saati', 'Görev / Faaliyet Tanımı', 'Fazla Çalışma İzin/ Ücret', 'Toplam Süre (Saat)'];
const OT_WIDTHS = [6, 19, 19, 24, 17, 15];
export const parseHours = v => { const n = parseFloat(String(v ?? '').replace(/\s*saat\s*/i, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
export const fmtHours = n => n.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' Saat';
/* Beyandaki kurum adı: valilik ilinden + müdürlük adı (ör. "Trabzon İl Afet ve Acil Durum Müdürlüğü"). */
const institution = v => [trTitle(String(v.governorate || 'TRABZON VALİLİĞİ').split(/\s+/)[0]), v.directorate || 'İl Afet ve Acil Durum Müdürlüğü'].join(' ').trim();
export const declarationText = v => `Yukarıda başlangıç ve bitiş tarih/saat aralıkları belirtilen sürelerde ${institution(v)} bünyesindeki görev ve hizmetler kapsamında fazla çalışma yapmış bulunmaktayım. Gereğini bilgilerinize arz ederim.`;

const fmtNum = n => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));
/* Tarih + "SS:DD" + saat kaydırması → "g.a.yyyy SS:DD" (yerel saat dilimi etkisiz, UTC ile hesaplanır). */
const stamp = (date, time, plusHours = 0) => {
  const [y, m, d] = date.split('-').map(Number), [hh, mm] = String(time).split(':').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d, hh || 0, mm || 0) + Math.round(plusHours * 60) * 60000);
  return t.getUTCDate() + '.' + (t.getUTCMonth() + 1) + '.' + t.getUTCFullYear() + ' ' + String(t.getUTCHours()).padStart(2, '0') + ':' + String(t.getUTCMinutes()).padStart(2, '0');
};

/* Kişinin aydaki nöbet günleri (aynı gün birden çok görevde ise tek kayıt). */
function shiftDays(cfg, sched, ym, personId) {
  const out = [];
  if (!sched || !personId) return out;
  for (let d = 0; d < E.daysIn(ym); d++) {
    const posts = (cfg.posts || []).filter(p => E.dayList(sched, p.id, d).includes(personId));
    if (posts.length) out.push({ date: E.dateOf(ym, d), posts });
  }
  return out;
}

/* Aylık özet: nöbet sayısı, saat, yasal çalışma süresi ve onun üstü (bakiye hesabıyla aynı kural). */
export function overtimeSummary(cfg, schedules, ym, personId) {
  const p = E.person(cfg, personId), sh = +cfg.settings?.shiftHours || 24;
  const days = shiftDays(cfg, schedules[ym], ym, personId);
  const target = p ? E.requiredHours(cfg, p, ym) : 0, hours = days.length * sh;
  return { shifts: days.length, hours, target, over: Math.round(Math.max(0, hours - target) * 10) / 10, shiftHours: sh, days };
}

/* Yalnızca fazla çalışmaya giren nöbetler: hedef ayın ilk nöbetleriyle dolar, hedefi aşan saatler
   ayın son nöbetlerinden sayılır. Kısmen fazlaya giren nöbette yalnızca nöbetin son saatleri yazılır. */
export function overtimeRows(cfg, schedules, ym, personId, v = {}) {
  const { days, over, shiftHours: sh } = overtimeSummary(cfg, schedules, ym, personId), time = v.time || '08:00', rows = [];
  let left = over;
  for (let i = days.length - 1; i >= 0 && left > 1e-9; i--) {
    const h = Math.min(sh, left), { date, posts } = days[i];
    left = Math.round((left - h) * 10) / 10;
    rows.unshift([stamp(date, time, sh - h), stamp(date, time, sh), 'Nöbet (' + posts.map(p => p.name).join(', ') + ')', v.otType || 'İzin', fmtNum(h)]);
  }
  return rows;
}

/* Acil çağrı satırları: [başlangıç, bitiş, tanım, izin/ücret, saat]. */
const PAY_TEXT = { izin: 'Fazla Çalışma İzni', ucret: 'Ücret' };
const isoStamp = s => { const [date, time] = String(s).split('T'); return stamp(date, time); };
export function calloutRows(callouts, v = {}) {
  return (callouts || []).filter(E.calloutValid).slice().sort((a, b) => String(a.start).localeCompare(String(b.start)))
    .map(c => [isoStamp(c.start), isoStamp(c.end), (c.note || '').trim() || 'Acil çağrı', PAY_TEXT[E.calloutPay(c)] || '', fmtNum(E.calloutHours(c))]);
}
const rowKey = r => { const m = /^(\d+)\.(\d+)\.(\d+) (\d\d):(\d\d)$/.exec(r[0]); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') + 'T' + m[4] + ':' + m[5] : r[0]; };

/* callouts: forma eklenecek (seçilen) acil çağrı kayıtları; karşılığı ne olursa olsun hepsi satır olur. */
export function buildOvertime(cfg, schedules, ym, v, personId, callouts = []) {
  const p = E.person(cfg, personId), name = p ? E.fullName(p) : '';
  const data = calloutRows(callouts || [], v).sort((a, b) => rowKey(a).localeCompare(rowKey(b)));
  while (data.length < 3) data.push(['', '', '', '', '']);
  const total = data.reduce((a, r) => a + (parseHours(r[4]) || 0), 0);
  const td = (x, cls = '') => '<td' + (cls ? ' class="' + cls + '"' : '') + '>' + esc(x) + '</td>';
  const rows = data.map((r, i) => '<tr>' + td(i + 1) + r.map(x => td(x)).join('') + '</tr>').join('');
  const date = v.formDate ? E.fmtDate(v.formDate) : '..... / ..... / ' + (v.year || ym.slice(0, 4));
  return '<section class="doc-page">' +
    '<h2>T.C.<br>' + esc(v.governorate || 'TRABZON VALİLİĞİ') + '<br>' + esc(v.directorate || 'İl Afet ve Acil Durum Müdürlüğü') + '</h2>' +
    '<h2>FAZLA ÇALIŞMA / MESAİ BİLDİRİM FORMU</h2>' +
    '<table class="doc-ot-info"><tbody><tr><th colspan="2">PERSONEL BİLGİLERİ:</th></tr><tr><td style="width:30%">Adı ve Soyadı:</td><td>' + esc(name) + '</td></tr><tr><td style="width:30%">Unvanı</td><td>' + esc(p?.title || p?.job || '') + '</td></tr></tbody></table>' +
    '<table class="doc-overtime"><thead><tr><th colspan="6">FAZLA ÇALIŞMA TARİH VE SAAT ARALIĞI DETAYLARI</th></tr><tr>' + OT_HEAD.map((h, i) => '<th style="width:' + OT_WIDTHS[i] + '%">' + esc(h) + '</th>').join('') + '</tr></thead><tbody>' + rows +
    '<tr><td colspan="5" class="doc-ot-total">TOPLAM FAZLA ÇALIŞMA SÜRESİ</td>' + td(fmtHours(total)) + '</tr></tbody></table>' +
    '<p><b>BEYAN VE ONAY</b></p><p>' + esc(declarationText(v)) + '</p>' +
    '<table class="doc-ot-sign"><tbody><tr><td>BEYAN EDEN PERSONEL</td><td>ONAY / UYGUNDUR</td></tr><tr><td>Tarih: ' + esc(date) + '</td><td>Adı Soyadı: ' + esc(v.chief || '') + '</td></tr><tr><td>İmza:</td><td>İmza:</td></tr><tr><td></td><td>' + esc(v.chiefTitle || 'Şube Müdürü') + '</td></tr></tbody></table>' +
    '</section>';
}

/* Önizlemede saat hücreleri değişince toplam satırını günceller; satır ekleme / silme. */
const dataRows = doc => [...(doc.querySelector('table.doc-overtime tbody')?.rows || [])].filter(r => !r.querySelector('.doc-ot-total'));
export function updateOvertimeTotal(doc) {
  const totalRow = doc.querySelector('table.doc-overtime .doc-ot-total')?.parentElement;
  if (!totalRow) return;
  const sum = dataRows(doc).reduce((a, r) => a + (parseHours(r.cells[r.cells.length - 1]?.textContent) || 0), 0);
  const cell = totalRow.cells[totalRow.cells.length - 1], text = fmtHours(sum);
  if (cell && cell.textContent !== text) cell.textContent = text;
}
export function addOvertimeRow(doc) {
  const rows = dataRows(doc), totalRow = doc.querySelector('table.doc-overtime .doc-ot-total')?.parentElement;
  if (!totalRow) return false;
  const tr = doc.createElement('tr');
  for (let i = 0; i < 6; i++) { const c = doc.createElement('td'); c.textContent = i ? '' : String(rows.length + 1); tr.appendChild(c); }
  totalRow.before(tr); return true;
}
export function removeOvertimeRow(doc) {
  const rows = dataRows(doc);
  if (rows.length <= 1) return false;
  rows.at(-1).remove(); updateOvertimeTotal(doc); return true;
}

/* ---------- Excel çıktısı (kurum formuyla aynı yerleşim ve biçim) ---------- */
const COLS = 'ABCDEF';
export function overtimeXlsx(blocks) {
  const tables = blocks.filter(b => b.type === 'table'), heads = blocks.filter(b => b.type === 'heading'), paras = blocks.filter(b => b.type === 'paragraph');
  const find = (cls, i) => tables.find(t => (t.cls || '').includes(cls)) || tables[i] || { rows: [] };
  const info = find('doc-ot-info', 0).rows.filter(r => r.length >= 2), detail = find('doc-overtime', 1).rows, sign = find('doc-ot-sign', 2).rows;
  const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
  const top = String(heads[0]?.text || 'T.C.\nTRABZON VALİLİĞİ\nİl Afet ve Acil Durum Müdürlüğü').split('\n').map(clean).filter(Boolean);
  const data = detail.filter(r => r.length >= 6).slice(1).map(r => r.slice(0, 6).map(clean));

  /* Stil kaydı: yazı tipi / dolgu / hizalama / sayı biçimi / kalın kenar (L=1 R=2 T=4 B=8) birleşimleri. */
  const xfs = [], xfIndex = new Map();
  const style = (font = 0, fill = 0, align = '', fmt = 0, edges = 0) => {
    const key = [font, fill, align, fmt, edges].join('|');
    if (!xfIndex.has(key)) { xfIndex.set(key, xfs.length + 1); xfs.push({ font, fill, align, fmt, edges }); }
    return xfIndex.get(key);
  };
  const cells = new Map(), heights = {}, merges = [];
  let r = 0;
  const put = (row, c, value, st) => cells.set(row + ',' + c, { value, st });
  /* Tüm satır: verilen hücrelere değer, boş hücrelere çerçeve stili. */
  const line = (h, parts, box = false) => {
    r++; if (h) heights[r] = h;
    for (let c = 0; c < 6; c++) put(r, c, '', { box });
    parts.forEach(([c1, c2, value, st]) => {
      for (let c = c1; c <= c2; c++) put(r, c, c === c1 ? value : '', { ...st, box });
      if (c2 > c1) merges.push(COLS[c1] + r + ':' + COLS[c2] + r);
    });
    return r;
  };
  const F = { normal: 0, bold: 1, bold12: 2, bold14: 3, white: 4, small: 5, smallBold: 6, red: 7 };
  const L = { fill: 0, info: 2, red: 3, row: 4, total: 5 };

  line(0, [[0, 5, top[0] || 'T.C.', { font: F.bold, align: 'center' }]]);
  line(15.75, [[0, 5, top[1] || '', { font: F.bold12, align: 'center' }]]);
  line(15.75, [[0, 5, top.slice(2).join(' '), { font: F.bold12, align: 'center' }]]);
  line(0, []);
  line(18.75, [[0, 5, clean(heads[1]?.text) || 'FAZLA ÇALIŞMA / MESAİ BİLDİRİM FORMU', { font: F.bold14, align: 'center' }]]);
  line(15.75, []);
  const boxStart = r + 1;
  line(15.75, [[0, 5, clean(find('doc-ot-info', 0).rows[0]?.[0]) || 'PERSONEL BİLGİLERİ:', { font: F.bold }]], true);
  (info.length ? info : [['Adı ve Soyadı:', ''], ['Unvanı', '']]).forEach(([k, v]) =>
    line(21.95, [[0, 1, clean(k), { font: F.smallBold, fill: L.info, align: 'left' }], [2, 5, clean(v), { font: F.small, align: 'left' }]], true));
  line(15.75, [[0, 5, ' ' + (clean(detail[0]?.[0]) || 'FAZLA ÇALIŞMA TARİH VE SAAT ARALIĞI DETAYLARI'), { font: F.red }]], true);
  const head = detail.find(r => r.length >= 6) || OT_HEAD;
  line(27.95, head.slice(0, 6).map((h, c) => [c, c, clean(h), { font: F.white, fill: L.red, align: 'center', wrap: 1 }]), true);
  const firstData = r + 1;
  (data.length ? data : [['1', '', '', '', '', '']]).forEach(row => {
    const hours = parseHours(row[5]);
    line(21.95, row.map((v, c) => [c, c, c === 0 && /^\d+$/.test(v) ? +v : c === 5 && hours != null ? hours : v,
      { font: F.small, fill: L.row, align: c === 3 ? 'left' : 'center', fmt: c === 5 ? 1 : 0, wrap: c === 3 ? 1 : 0 }]), true);
  });
  const lastData = r, total = detail.find(r => r.length === 2);
  line(24.95, [[0, 4, clean(total?.[0]) || 'TOPLAM FAZLA ÇALIŞMA SÜRESİ', { font: F.smallBold, fill: L.total, align: 'right' }],
    [5, 5, { formula: `SUM(F${firstData}:F${lastData})`, value: data.reduce((a, row) => a + (parseHours(row[5]) || 0), 0) }, { font: F.smallBold, fill: L.total, align: 'center', fmt: 2 }]], true);
  const boxEnd = r;
  line(0, []);
  line(0, [[0, 5, clean(paras[0]?.text) || 'BEYAN VE ONAY', { font: F.bold }]]);
  const decl = String(paras[1]?.text ?? '').trim();
  line(30, [[0, 5, decl, { font: F.small, align: 'left', valign: 'top', wrap: 1 }]]);
  line(30, []); merges.push('A' + (r - 1) + ':F' + r); merges.splice(merges.indexOf('A' + (r - 1) + ':F' + (r - 1)), 1);
  line(0, []);
  const s = (i, j) => clean(sign[i]?.[j]);
  line(0, [[0, 1, s(0, 0) || 'BEYAN EDEN PERSONEL', { font: F.smallBold, align: 'center' }], [3, 5, s(0, 1) || 'ONAY / UYGUNDUR', { font: F.smallBold, align: 'center' }]]);
  line(0, [[0, 1, s(1, 0), { align: 'center' }], [3, 5, s(1, 1), { align: 'center' }]]);
  line(0, [[0, 1, s(2, 0) || 'İmza:', { align: 'left' }], [3, 5, s(2, 1) || 'İmza:', { align: 'center' }]]);
  line(0, [[3, 5, s(3, 1), { font: F.bold, align: 'center' }]]);
  line(0, []); line(0, []); line(0, []);
  line(15.75, []);
  const lastRow = r;

  /* Kenarlar: dış çerçeve ve kutulu satırlar (başlık, bilgi, tablo) kalın çizgili. */
  const rowXml = [];
  for (let y = 1; y <= lastRow; y++) {
    let xml = '';
    for (let c = 0; c < 6; c++) {
      const cell = cells.get(y + ',' + c), st = cell.st;
      let edges = (c === 0 ? 1 : 0) | (c === 5 ? 2 : 0) | (y === 1 ? 4 : 0) | (y === lastRow ? 8 : 0);
      if (st.box && y >= boxStart && y <= boxEnd) edges |= 15;
      if (y === boxStart - 1) edges |= 8;
      const sid = style(st.font || 0, st.fill || 0, [st.align || '', st.valign || 'center', st.wrap ? 1 : 0].join(':'), st.fmt || 0, edges);
      const ref = COLS[c] + y, v = cell.value;
      if (v && typeof v === 'object') xml += `<c r="${ref}" s="${sid}"><f>${v.formula}</f><v>${v.value}</v></c>`;
      else if (typeof v === 'number') xml += `<c r="${ref}" s="${sid}"><v>${v}</v></c>`;
      else if (v !== '') xml += `<c r="${ref}" s="${sid}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
      else xml += `<c r="${ref}" s="${sid}"/>`;
    }
    rowXml.push(`<row r="${y}"${heights[y] ? ` ht="${heights[y]}" customHeight="1"` : ''}>${xml}</row>`);
  }
  const fonts = ['<sz val="11"/><name val="Calibri"/>', '<b/><sz val="11"/><name val="Calibri"/>', '<b/><sz val="12"/><name val="Calibri"/>', '<b/><sz val="14"/><name val="Calibri"/>',
    '<b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/>', '<sz val="10.5"/><color rgb="FF000000"/><name val="Calibri"/>', '<b/><sz val="10.5"/><color rgb="FF000000"/><name val="Calibri"/>', '<b/><sz val="11"/><color rgb="FFA61C1C"/><name val="Calibri"/>'];
  const fills = ['F8F9FA', 'A61C1C', 'F2F4F7', 'E9ECEF'].map(c => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/><bgColor rgb="FF${c}"/></patternFill></fill>`);
  const side = (name, on) => on ? `<${name} style="medium"><color indexed="64"/></${name}>` : `<${name}/>`;
  const borders = Array.from({ length: 16 }, (_, m) => '<border>' + side('left', m & 1) + side('right', m & 2) + side('top', m & 4) + side('bottom', m & 8) + '<diagonal/></border>');
  const xfXml = xfs.map(x => { const [h, v, w] = x.align.split(':'); return `<xf numFmtId="${[0, 164, 165][x.fmt]}" fontId="${x.font}" fillId="${x.fill}" borderId="${x.edges}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${h ? ` horizontal="${h}"` : ''} vertical="${v}"${w === '1' ? ' wrapText="1"' : ''}/></xf>`; });
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.0"/><numFmt numFmtId="165" formatCode="#,##0.0&quot; Saat&quot;"/></numFmts>' +
    `<fonts count="${fonts.length}">${fonts.map(f => '<font>' + f + '</font>').join('')}</fonts><fills count="${fills.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fills.join('')}</fills>` +
    `<borders count="16">${borders.join('')}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xfXml.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    '<cols>' + [8, 24, 24, 35, 25.43, 19.43].map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' +
    `<sheetData>${rowXml.join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` +
    '<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/></worksheet>';
  return zip([
    { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr/><sheets><sheet name="Fazla Çalışma Formu" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'xl/styles.xml', text: styles },
    { name: 'xl/worksheets/sheet1.xml', text: sheet }
  ]);
}
