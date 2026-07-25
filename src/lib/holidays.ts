import { EventItem, newEventId } from './events-types';

/** Compute Western Easter Sunday for a given year (Gauss algorithm). */
export function easterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=March, 4=April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d.getTime());
  r.setUTCDate(r.getUTCDate() + n);
  return r;
}

function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Returns NL public-holiday dates for a specific year (Pasen, Hemelvaart, Pinksteren, etc.). */
export function nlHolidayDatesForYear(year: number) {
  const easter = easterSunday(year);
  return {
    goedeVrijdag: isoDate(addDays(easter, -2)),
    paasZondag: isoDate(easter),
    paasMaandag: isoDate(addDays(easter, 1)),
    koningsdag: `${year}-04-27`,
    bevrijdingsdag: `${year}-05-05`,
    hemelvaart: isoDate(addDays(easter, 39)),
    pinksterZondag: isoDate(addDays(easter, 49)),
    pinksterMaandag: isoDate(addDays(easter, 50)),
    kerstAvond: `${year}-12-24`,
    eersteKerstdag: `${year}-12-25`,
    tweedeKerstdag: `${year}-12-26`,
    oudjaar: `${year}-12-31`,
    nieuwjaar: `${year}-01-01`,
  };
}

/**
 * Generate a preset set of yearly events for a specific reference year.
 * Note: for moving holidays (Pasen etc.) we still store them yearly per reference year,
 * because dates shift. `recurrence: 'once'` for those. Fixed dates use `yearly`.
 */
export function buildYearlyHolidayEvents(refYear: number): EventItem[] {
  const h = nlHolidayDatesForYear(refYear);
  const mk = (
    label: string,
    icon: EventItem['icon'],
    date: string,
    bg: string,
    fg = '#ffffff',
    recurrence: EventItem['recurrence'] = 'once',
  ): EventItem => ({
    id: newEventId(),
    label,
    icon,
    bgColor: bg,
    textColor: fg,
    scope: { kind: 'day', from: date },
    recurrence,
  });

  return [
    mk('Nieuwjaar',        'Sparkles',      h.nieuwjaar,       '#facc15', '#000000', 'yearly'),
    mk('Goede Vrijdag',    'Church',        h.goedeVrijdag,    '#6b7280'),
    mk('Pasen',            'Egg',           h.paasZondag,      '#f472b6'),
    mk('2e Paasdag',       'Egg',           h.paasMaandag,     '#f472b6'),
    mk('Koningsdag',       'Flag',          h.koningsdag,      '#f97316', '#ffffff', 'yearly'),
    mk('Bevrijdingsdag',   'Star',          h.bevrijdingsdag,  '#dc2626', '#ffffff', 'yearly'),
    mk('Hemelvaart',       'Church',        h.hemelvaart,      '#0ea5e9'),
    mk('Pinksteren',       'Flame',         h.pinksterZondag,  '#ef4444'),
    mk('2e Pinksterdag',   'Flame',         h.pinksterMaandag, '#ef4444'),
    mk('Kerstavond',       'TreePine',      h.kerstAvond,      '#16a34a', '#ffffff', 'yearly'),
    mk('1e Kerstdag',      'Gift',          h.eersteKerstdag,  '#16a34a', '#ffffff', 'yearly'),
    mk('2e Kerstdag',      'Gift',          h.tweedeKerstdag,  '#16a34a', '#ffffff', 'yearly'),
    mk('Oudjaar',          'PartyPopper',   h.oudjaar,         '#facc15', '#000000', 'yearly'),
  ];
}