import { getIsoYearWeek, getDateFromWeekAndDay } from './weather-service';

const STORAGE_KEY = 'kpi-data';

export interface RepairReport {
  renamed: number;
  droppedDuplicate: number;
  inspected: number;
  details: Array<{ from: string; to: string; action: 'renamed' | 'dropped-duplicate' }>;
}

/**
 * Repareert week-entries waarvan het (year, week) label niet overeenkomt met de
 * canonieke ISO-week van de maandag van die week. Typisch voor entries als
 * 2025-W53..W65 die feitelijk 2026-W01..W13 horen te zijn.
 *
 * - Renamed: bad key → canonical key (canonical bestond nog niet).
 * - DroppedDuplicate: canonical bestond al → bad entry wordt verwijderd.
 */
export function repairWeekLabels(): RepairReport {
  const report: RepairReport = { renamed: 0, droppedDuplicate: 0, inspected: 0, details: [] };
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return report;
  let all: Record<string, any>;
  try { all = JSON.parse(raw); } catch { return report; }

  for (const key of Object.keys(all)) {
    const wk = all[key];
    if (!wk || typeof wk.year !== 'number' || typeof wk.week !== 'number') continue;
    report.inspected++;

    // Bereken canonieke ISO jaar/week op basis van de maandag van deze week.
    const monday = getDateFromWeekAndDay(wk.year, wk.week, 'maandag');
    const iso = getIsoYearWeek(monday);
    if (iso.year === wk.year && iso.week === wk.week) continue; // klopt al

    const canonicalKey = `${iso.year}-W${String(iso.week).padStart(2, '0')}`;
    if (canonicalKey === key) continue;

    if (all[canonicalKey]) {
      // Canonical bestaat al → drop de foutieve entry.
      delete all[key];
      report.droppedDuplicate++;
      report.details.push({ from: key, to: canonicalKey, action: 'dropped-duplicate' });
    } else {
      // Hernoem: zet year/week in payload bij en plaats onder nieuwe sleutel.
      const updated = { ...wk, year: iso.year, week: iso.week };
      delete all[key];
      all[canonicalKey] = updated;
      report.renamed++;
      report.details.push({ from: key, to: canonicalKey, action: 'renamed' });
    }
  }

  if (report.renamed || report.droppedDuplicate) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  }
  return report;
}

/** Preview zonder schrijven: hoeveel entries zijn verkeerd gelabeld? */
export function countMislabeledWeeks(): number {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return 0;
  let all: Record<string, any>;
  try { all = JSON.parse(raw); } catch { return 0; }
  let n = 0;
  for (const key of Object.keys(all)) {
    const wk = all[key];
    if (!wk || typeof wk.year !== 'number' || typeof wk.week !== 'number') continue;
    const monday = getDateFromWeekAndDay(wk.year, wk.week, 'maandag');
    const iso = getIsoYearWeek(monday);
    if (iso.year !== wk.year || iso.week !== wk.week) n++;
  }
  return n;
}