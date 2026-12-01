/* Fazla Çalışma Puantaj Cetveli.
   Kurumun Excel cetveliyle aynı düzen: personel satırları × ayın günleri, satır toplamı ve genel toplam.
   Hücreler yalnızca "Ücret" karşılığı seçilmiş acil çağrılardan doldurulur; saatler takvim günlerine bölünür
   (22:00 → 08:00 çağrıda ilk güne 2, ertesi güne 8 saat). Önizlemede düzenlenebilir, toplamlar kendiliğinden
   güncellenir ve Excel'e düzenlenmiş hali aktarılır. */
import * as E from './engine.js';
import { zip } from './xlsx.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = s => { const n = parseFloat(String(s ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
export const fmtPt = n => !n ? '' : Number.isInteger(n) ? String(n) : (Math.round(n * 100) / 100).toString().replace('.', ',');
export const PT_NOTES = [
  '1) Yukarıdaki puantajda gösterilen günlerde ilgililerin görevlendirilmelerine uygun olarak hak ettikleri fazla çalışma ücretlerine esas görevlere göre işlendiği tasdik olunur.',
  '2) Fazla çalışma ücretleri 27/08/2025 tarihli ve 31999 sayılı Resmi Gazetede yayımlanan "Hizmet Kollarına Yönelik Mali ve Sosyal Haklara İlişkin 2026 ve 2027 Yıllarını Kapsayan 8. Dönem Toplu Sözleşme"nin 7\'nci Bölüm Madde 2 nci Maddesine göre (ayda toplam 60 saate kadar yapılan fiili fazla çalışmalar karşılığında yılı merkezi yönetim bütçe kanununda belirtilen fazla çalışma ücretinin beş katı tutarında fazla çalışma ücreti ödenir) ödenir.'
];

/* Kişi → gün (0 tabanlı) → saat. Yalnızca "Ücret" karşılığı seçilmiş geçerli acil çağrılar. */
export function puantajHours(callouts, ym, personIds) {
  const out = new Map(personIds.map(id => [id, new Array(E.daysIn(ym)).fill(0)]));
  (callouts || []).filter(c => E.calloutValid(c) && E.calloutPay(c) === 'ucret' && out.has(c.personId)).forEach(c => {
    E.calloutDayHours(c).forEach(({ date, hours }) => {
      if (date.slice(0, 7) !== ym) return;
      const row = out.get(c.personId), d = +date.slice(8, 10) - 1;
      row[d] = Math.round((row[d] + hours) * 100) / 100;
    });
  });
  return out;
}

export function buildPuantaj(cfg, ym, v, personIds, callouts = []) {
  const people = (cfg.people || []).filter(p => personIds.includes(p.id)), days = E.daysIn(ym);
  const hours = puantajHours(callouts, ym, people.map(p => p.id));
  let grand = 0;
  const rows = people.map((p, i) => {
    const h = hours.get(p.id), total = h.reduce((a, x) => a + x, 0); grand += total;
    return '<tr><td>' + (i + 1) + '</td><td class="doc-pt-name">' + esc(E.fullName(p)) + '</td>' + h.map(x => '<td>' + fmtPt(x) + '</td>').join('') + '<td class="doc-pt-total">' + fmtPt(total) + '</td></tr>';
  }).join('');
  const blank = '<tr><td></td><td class="doc-pt-name"></td>' + '<td></td>'.repeat(days) + '<td class="doc-pt-total"></td></tr>';
  const date = v.ptDate ? E.fmtDate(v.ptDate) : '… / … / ' + ym.slice(0, 4);
  return '<section class="doc-page">' +
    '<h2>' + esc(v.org || 'TRABZON İL AFET VE ACİL DURUM MÜDÜRLÜĞÜ') + '</h2>' +
    '<table class="doc-pt-meta"><tbody><tr><td>Birim Müdürlüğü : ' + esc(v.ptUnit || '') + '</td><td></td></tr>' +
    '<tr><td class="doc-pt-mark">Puantajın Ait Olduğu Ay/Yıl: ' + esc(E.monthLabel(ym)) + '</td><td>Fazla Çalışma Puantaj Cetveli</td></tr></tbody></table>' +
    '<table class="doc-puantaj"><thead><tr><th rowspan="2" style="width:3%">SIRA NO.</th><th rowspan="2" style="width:15%">ADI ve SOYADI</th><th colspan="' + days + '">B U   A Y   Ç A L I Ş I L A N   G Ü N L E R</th><th rowspan="2" style="width:6%">ÇALIŞMA YAPILAN SAAT TOPLAMI</th></tr>' +
    '<tr>' + Array.from({ length: days }, (_, d) => '<th>' + (d + 1) + '</th>').join('') + '</tr></thead><tbody>' +
    (rows || blank) + blank +
    '<tr><td colspan="2" class="doc-pt-grand">GENEL TOPLAM</td><td colspan="' + days + '"></td><td class="doc-pt-total">' + (grand ? fmtPt(grand) : '0') + '</td></tr></tbody></table>' +
    PT_NOTES.map(t => '<p>' + esc(t) + '</p>').join('') +
    '<table class="doc-pt-sign"><tbody><tr><td>DÜZENLEYEN</td><td>KONTROL EDEN</td><td>ONAYLAYAN</td></tr>' +
    '<tr><td>' + esc(date) + '</td><td>' + esc(date) + '</td><td>' + esc(date) + '</td></tr><tr><td></td><td></td><td></td></tr>' +
    '<tr><td>' + esc(v.chief || '') + '</td><td>' + esc(v.deputy || '') + '</td><td>' + esc(v.director || '') + '</td></tr>' +
    '<tr><td>' + esc(v.chiefTitle || '') + '</td><td>' + esc(v.deputyTitle || '') + '</td><td>' + esc(v.directorTitle || '') + '</td></tr></tbody></table>' +
    '</section>';
}

/* Önizlemede gün hücreleri değişince satır toplamlarını ve genel toplamı yeniler. */
export function updatePuantajTotals(doc) {
  const body = doc.querySelector('table.doc-puantaj tbody');
  if (!body) return;
  let grand = 0;
  [...body.rows].forEach(r => {
    const cells = [...r.cells], last = cells.at(-1);
    if (r.querySelector('.doc-pt-grand')) { const t = grand ? fmtPt(grand) : '0'; if (last.textContent !== t) last.textContent = t; return; }
    const sum = cells.slice(2, -1).reduce((a, c) => a + num(c.textContent), 0); grand += sum;
    const t = fmtPt(Math.round(sum * 100) / 100); if (last.textContent !== t) last.textContent = t;
  });
}

/* ---------- Excel çıktısı (kurum cetveliyle aynı yerleşim: yatay A4, Times New Roman) ---------- */
const colName = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
export function puantajXlsx(blocks) {
  const tables = blocks.filter(b => b.type === 'table'), heads = blocks.filter(b => b.type === 'heading'), paras = blocks.filter(b => b.type === 'paragraph');
  const find = cls => tables.find(t => (t.cls || '').includes(cls)) || { rows: [] };
  const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
  const meta = find('doc-pt-meta').rows, grid = find('doc-puantaj').rows, sign = find('doc-pt-sign').rows;
  const dayNums = (grid[1] || []).map(clean), days = dayNums.length || 31;
  const body = grid.slice(2);
  const people = body.filter(r => r.length === days + 3), totalRow = body.find(r => r.length === 3);

  // Sütunlar: A boşluk, B sıra, C ad, D.. günler, sonra toplam.
  const B = 1, C = 2, D0 = 3, T = D0 + days, last = T;
  const cells = new Map(), heights = {}, merges = [];
  const put = (r, c, value, st = {}) => cells.set(r + ',' + c, { value, st });
  const merge = (r1, c1, r2, c2) => merges.push(colName(c1) + r1 + ':' + colName(c2) + r2);
  const xfs = [], xfIndex = new Map();
  const style = st => {
    const key = [st.size || 12, st.bold ? 1 : 0, st.fill ? 1 : 0, st.h || '', st.v || 'center', st.wrap ? 1 : 0, st.border ? 1 : 0].join('|');
    if (!xfIndex.has(key)) { xfIndex.set(key, xfs.length + 1); xfs.push(key); }
    return xfIndex.get(key);
  };
  const FONT_SIZES = [12, 10, 11, 7, 14];

  let r = 1;
  put(r, B, clean(heads[0]?.text) || 'TRABZON İL AFET VE ACİL DURUM MÜDÜRLÜĞÜ', { h: 'center' }); merge(r, B, r, last); heights[r] = 15.75;
  r++; put(r, B, clean(meta[0]?.[0]) || 'Birim Müdürlüğü :', { h: 'left' }); merge(r, B, r, D0 + 3); heights[r] = 15;
  r++; put(r, B, clean(meta[1]?.[0]), { h: 'left' }); merge(r, B, r, C);
  put(r, D0, clean(meta[1]?.[1]) || 'Fazla Çalışma Puantaj Cetveli', { h: 'center' }); merge(r, D0, r, last); heights[r] = 15;
  const h1 = ++r, h2 = ++r;
  heights[h1] = 20.25; heights[h2] = 25.5;
  const hb = { border: 1, h: 'center', wrap: 1 };
  put(h1, B, 'SIRA NO.', { ...hb, size: 10 }); put(h2, B, '', hb); merge(h1, B, h2, B);
  put(h1, C, 'ADI ve SOYADI', { ...hb, size: 10, h: 'left' }); put(h2, C, '', hb); merge(h1, C, h2, C);
  put(h1, D0, clean(grid[0]?.[2]) || 'BU AY ÇALIŞILAN GÜNLER', { ...hb, size: 11 });
  for (let d = 1; d < days; d++) put(h1, D0 + d, '', hb);
  merge(h1, D0, h1, T - 1);
  dayNums.forEach((n, d) => put(h2, D0 + d, /^\d+$/.test(n) ? +n : n, hb));
  put(h1, T, clean(grid[0]?.[3]) || 'ÇALIŞMA YAPILAN SAAT TOPLAMI', { ...hb, size: 7 }); put(h2, T, '', hb); merge(h1, T, h2, T);

  const firstRow = r + 1;
  const rowsOut = people.length ? people : [new Array(days + 3).fill('')];
  rowsOut.forEach(cellsIn => {
    r++; heights[r] = 25.5;
    const sira = clean(cellsIn[0]);
    put(r, B, /^\d+$/.test(sira) ? +sira : sira, { border: 1, h: 'center', size: 14 });
    put(r, C, clean(cellsIn[1]), { border: 1, h: 'left', size: 14 });
    for (let d = 0; d < days; d++) { const x = clean(cellsIn[2 + d]); put(r, D0 + d, x === '' ? '' : (Number.isFinite(num(x)) && /^[\d.,]+$/.test(x) ? num(x) : x), { border: 1, h: 'center' }); }
    const hasName = clean(cellsIn[1]) !== '';
    put(r, T, hasName ? { formula: `SUM(${colName(D0)}${r}:${colName(T - 1)}${r})`, value: cellsIn.slice(2, -1).reduce((a, x) => a + num(x), 0) } : '', { border: 1, h: 'center' });
  });
  const lastPersonRow = r;
  r++; heights[r] = 24.95;
  put(r, B, clean(totalRow?.[0]) || 'GENEL TOPLAM', { border: 1, h: 'center', size: 14 }); put(r, C, '', { border: 1 }); merge(r, B, r, C);
  for (let d = 0; d < days; d++) put(r, D0 + d, '', { border: 1 });
  merge(r, D0, r, T - 1);
  put(r, T, { formula: `SUM(${colName(T)}${firstRow}:${colName(T)}${lastPersonRow})`, value: rowsOut.reduce((a, x) => a + x.slice(2, -1).reduce((s, y) => s + num(y), 0), 0) }, { border: 1, h: 'center' });

  r++;
  paras.forEach(p => { r++; put(r, B, clean(p.text), { h: 'left', wrap: 1 }); merge(r, B, r, last); heights[r] = clean(p.text).length > 180 ? 32.25 : 15.75; });
  r++;
  // İmza blokları: Düzenleyen (C), Kontrol eden (gün 6–15), Onaylayan (gün 19–28).
  const slots = [[C, C], [D0 + 5, D0 + 14], [D0 + 18, D0 + 27]];
  (sign.length ? sign : [['DÜZENLEYEN', 'KONTROL EDEN', 'ONAYLAYAN']]).forEach(cellsIn => {
    r++; heights[r] = 15.75;
    slots.forEach(([c1, c2], i) => { put(r, c1, clean(cellsIn[i]), { h: 'center' }); if (c2 > c1) merge(r, c1, r, c2); });
  });
  const lastRow = r;

  const rowXml = [];
  for (let y = 1; y <= lastRow; y++) {
    let xml = '';
    for (let c = 0; c <= last; c++) {
      const cell = cells.get(y + ',' + c);
      if (!cell) continue;
      const sid = style(cell.st), ref = colName(c) + y, v = cell.value;
      if (v && typeof v === 'object') xml += `<c r="${ref}" s="${sid}"><f>${v.formula}</f><v>${v.value}</v></c>`;
      else if (typeof v === 'number') xml += `<c r="${ref}" s="${sid}"><v>${v}</v></c>`;
      else if (v !== '') xml += `<c r="${ref}" s="${sid}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
      else xml += `<c r="${ref}" s="${sid}"/>`;
    }
    rowXml.push(`<row r="${y}"${heights[y] ? ` ht="${heights[y]}" customHeight="1"` : ''}>${xml}</row>`);
  }
  const fontOf = (size, bold) => { const i = FONT_SIZES.indexOf(size); return (i < 0 ? 0 : i) * 2 + (bold ? 1 : 0); };
  const fonts = FONT_SIZES.flatMap(sz => [`<font><sz val="${sz}"/><name val="Times New Roman"/></font>`, `<font><b/><sz val="${sz}"/><name val="Times New Roman"/></font>`]);
  const xfXml = xfs.map(k => {
    const [size, bold, fill, h, v, wrap, border] = k.split('|');
    return `<xf numFmtId="0" fontId="${fontOf(+size, bold === '1')}" fillId="${fill === '1' ? 2 : 0}" borderId="${border === '1' ? 1 : 0}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment${h ? ` horizontal="${h}"` : ''} vertical="${v}"${wrap === '1' ? ' wrapText="1"' : ''}/></xf>`;
  });
  const styles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<fonts count="${fonts.length}">${fonts.join('')}</fonts>` +
    '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/><bgColor indexed="64"/></patternFill></fill></fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color indexed="64"/></left><right style="thin"><color indexed="64"/></right><top style="thin"><color indexed="64"/></top><bottom style="thin"><color indexed="64"/></bottom><diagonal/></border></borders>' +
    `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${xfs.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xfXml.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const widths = [4, 5.14, 36, ...new Array(days).fill(4.71), 9.71];
  const sheet = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' +
    '<cols>' + widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' +
    `<sheetData>${rowXml.join('')}</sheetData><mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` +
    '<pageMargins left="0.24" right="0.24" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="1"/></worksheet>';
  const sheetName = clean(meta[1]?.[0]).replace(/^.*:\s*/, '').slice(0, 31) || 'Puantaj';
  return zip([
    { name: '[Content_Types].xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: '_rels/.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr/><sheets><sheet name="' + esc(sheetName.replace(/[\\/?*[\]:]/g, ' ')) + '" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>' },
    { name: 'xl/_rels/workbook.xml.rels', text: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'xl/styles.xml', text: styles },
    { name: 'xl/worksheets/sheet1.xml', text: sheet }
  ]);
}
