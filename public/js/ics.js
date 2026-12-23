/* Takvim dosyası (.ics, RFC 5545): kişinin yayınlanmış nöbetleri telefon/bilgisayar takvimine aktarılır.
   Nöbet 08:00'de başlar (Türkiye saati, UTC+3, yaz saati yok). Her nöbetin bir önceki akşamı 20:00'de
   hatırlatma (VALARM) vardır; böylece sunucu gerekmeden telefonun takvimi bildirim gösterir.
   UID sabit olduğundan dosya yeniden içe aktarıldığında takvimler aynı etkinliği günceller. */
import * as E from './engine.js';

const START_UTC_HOUR = 5;          /* 08:00 Türkiye = 05:00 UTC */
const esc = s => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const utcStamp = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
/* Satırlar 75 bayttan uzunsa katlanır (devam satırı boşlukla başlar). UTF-8 karakterleri bölünmez. */
function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts = []; let cur = '', size = 0, limit = 75;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > limit) { parts.push(cur); cur = ''; size = 0; limit = 74; }
    cur += ch; size += n;
  }
  parts.push(cur);
  return parts.join('\r\n ');
}
function shiftStart(date) {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d, START_UTC_HOUR);
}

/* opts: { from: 'YYYY-MM-DD' (bu tarihten önceki nöbetler atlanır), now: ms, reminder: true } */
export function buildIcs(cfg, schedules, pid, opts = {}) {
  const p = E.person(cfg, pid), hrs = +((cfg.settings || {}).shiftHours) || 24, now = opts.now || Date.now();
  const org = ((cfg.settings || {}).org || '').trim();
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Nobet Cizelgesi//TR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:' + esc('Nöbetlerim' + (p ? ' · ' + E.fullName(p) : '')), 'X-WR-TIMEZONE:Europe/Istanbul'];
  const shifts = E.personShifts(cfg, schedules, pid, opts.from || '');
  shifts.forEach(({ date, postId }) => {
    const pst = E.post(cfg, postId), start = shiftStart(date), name = pst ? pst.name : 'Nöbet';
    const hol = E.holidayOn(cfg, date);
    lines.push('BEGIN:VEVENT',
      'UID:' + date + '-' + postId + '-' + pid + '@nobet-cizelgesi',
      'DTSTAMP:' + utcStamp(now),
      'DTSTART:' + utcStamp(start),
      'DTEND:' + utcStamp(start + hrs * 36e5),
      'SUMMARY:' + esc('Nöbet · ' + name),
      'DESCRIPTION:' + esc(E.fmtDateLong(date) + ' 08:00 → ' + E.fmtDate(E.addDays(date, 1)) + ' 08:00' + (hol ? '\n' + hol.name : '') + (org ? '\n' + org : '')),
      'TRANSP:OPAQUE', 'STATUS:CONFIRMED');
    if (opts.reminder !== false) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Yarın nöbetiniz var · ' + name), 'TRIGGER:-PT12H', 'END:VALARM');
    lines.push('END:VEVENT');
  });
  /* İcap günleri (08:00–17:00): yalnızca verilen (yayınlanmış) çizelgelerin aylarında. */
  const icap = E.onCallDates(cfg, pid).filter(date => schedules[E.ymOf(date)] && date >= (opts.from || ''));
  icap.forEach(date => {
    const start = shiftStart(date);
    lines.push('BEGIN:VEVENT', 'UID:' + date + '-icap-' + pid + '@nobet-cizelgesi', 'DTSTAMP:' + utcStamp(now),
      'DTSTART:' + utcStamp(start), 'DTEND:' + utcStamp(start + 9 * 36e5), 'SUMMARY:' + esc('İcapçı'),
      'DESCRIPTION:' + esc(E.fmtDateLong(date) + ' 08:00–17:00' + (org ? '\n' + org : '')), 'TRANSP:OPAQUE', 'STATUS:CONFIRMED');
    if (opts.reminder !== false) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc('Yarın icapçısınız'), 'TRIGGER:-PT12H', 'END:VALARM');
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return { text: lines.map(fold).join('\r\n') + '\r\n', count: shifts.length + icap.length, icap: icap.length };
}
