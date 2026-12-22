// Rappels de paiement pour l'agenda du téléphone (fichier .ics ou lien Google Agenda)
const txt = s => String(s).replace(/[\\;,]/g, c => '\\' + c).replace(/\r?\n/g, ' ');
const compact = d => d.replace(/-/g, '');
const next = d => { const t = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8) + 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; };
// Lignes de 75 octets au plus, comme le demande le format
const wrap = l => { let o = '', n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { o += '\r\n '; n = 1; } o += c; n += b; } return o; };

/** Tous les mois au jour dit ; après le 28, le dernier jour possible des mois courts */
export function rule(e) {
  const d = +e.date.slice(8), by = d <= 28 ? `BYMONTHDAY=${d}` : `BYMONTHDAY=${Array.from({ length: d - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1`;
  return e.count === 1 ? null : `FREQ=MONTHLY;${by}${e.count ? `;COUNT=${e.count}` : ''}`;
}
/** events : [{ id, title, date, count }] ; rappel `days` jours avant, à l'heure `hour` */
export function ics(events, { days = 1, hour = 18 } = {}, now = new Date()) {
  const h = hour - days * 24, trigger = `TRIGGER:${h < 0 ? '-' : ''}PT${Math.abs(h)}H`;
  const at = now.toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mooty Money//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Mooty Money',
    ...events.flatMap(e => ['BEGIN:VEVENT', `UID:${txt(e.id)}@mooty-money`, `DTSTAMP:${at}`, `DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${compact(next(e.date))}`, ...(rule(e) ? [`RRULE:${rule(e)}`] : []),
      `SUMMARY:${txt(e.title)}`, 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', trigger, `DESCRIPTION:${txt(e.title)}`, 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR', ''].map(wrap).join('\r\n');
}
export const google = e => `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${compact(e.date)}/${compact(next(e.date))}`, ...(rule(e) ? { recur: `RRULE:${rule(e)}` } : {}) })}`;
