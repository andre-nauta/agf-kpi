import { DAYS, Day, WeekData, getEmptyWeekData } from './kpi-types';
import { saveWeekData } from './kpi-storage';

/**
 * Parse pasted Excel data (tab-separated).
 * Each row = 1 week, containing 6 pairs: omzet klanten (for Ma-Za).
 * Omzet like "8,8" means €8800 (×1000). "x" = 0.
 */
export function parseExcelData(
  text: string,
  year: number,
  startWeek: number
): { weeks: WeekData[]; errors: string[] } {
  const errors: string[] = [];
  const weeks: WeekData[] = [];

  const lines = text
    .split('\n')
    .map(l => l.trim())
    .filter(l => l.length > 0);

  let weekNum = startWeek;

  for (let i = 0; i < lines.length; i++) {
    // Split by tab, but also handle multiple spaces
    const cells = lines[i].split(/\t+/).map(c => c.trim()).filter(c => c.length > 0);

    if (cells.length < 12) {
      // Try splitting by multiple whitespace as fallback
      const altCells = lines[i].split(/\s+/).map(c => c.trim()).filter(c => c.length > 0);
      if (altCells.length >= 12) {
        cells.length = 0;
        cells.push(...altCells);
      } else {
        errors.push(`Regel ${i + 1}: Verwacht 12+ waarden (6 dagen × 2, optioneel weekomzet), maar ${cells.length} gevonden.`);
        continue;
      }
    }

    const weekData = getEmptyWeekData(year, weekNum);

    for (let d = 0; d < 6; d++) {
      const omzetRaw = cells[d * 2];
      const klantenRaw = cells[d * 2 + 1];

      if (omzetRaw?.toLowerCase() === 'x' || klantenRaw?.toLowerCase() === 'x') {
        weekData.days[DAYS[d]] = { omzet: 0, klanten: 0 };
        continue;
      }

      // Parse omzet: "8,8" → 8800, "7,2" → 7200
      const omzetStr = omzetRaw?.replace(',', '.') || '0';
      const omzet = parseFloat(omzetStr) * 1000;

      const klanten = parseInt(klantenRaw || '0', 10);

      if (isNaN(omzet)) {
        errors.push(`Regel ${i + 1}, ${DAYS[d]}: ongeldige omzet "${omzetRaw}"`);
      }
      if (isNaN(klanten)) {
        errors.push(`Regel ${i + 1}, ${DAYS[d]}: ongeldig klanten "${klantenRaw}"`);
      }

      weekData.days[DAYS[d]] = {
        omzet: isNaN(omzet) ? 0 : omzet,
        klanten: isNaN(klanten) ? 0 : klanten,
      };
    }

    // Optional 13th value: weekOmzet (×1000)
    if (cells.length >= 13 && cells[12]?.toLowerCase() !== 'x') {
      const weekOmzetStr = cells[12]?.replace(',', '.') || '0';
      const weekOmzet = parseFloat(weekOmzetStr) * 1000;
      if (!isNaN(weekOmzet) && weekOmzet > 0) {
        weekData.weekOmzet = weekOmzet;
      }
    }

    // Optional 14th value: dervingEuro
    if (cells.length >= 14 && cells[13]?.toLowerCase() !== 'x') {
      const dervingEuro = parseInt(cells[13] || '0', 10);
      if (!isNaN(dervingEuro) && dervingEuro > 0) {
        weekData.dervingEuro = dervingEuro;
      }
    }

    // Optional 15th value: dervingPercentage
    if (cells.length >= 15 && cells[14]?.toLowerCase() !== 'x') {
      const dervingPctStr = cells[14]?.replace(',', '.') || '0';
      const dervingPct = parseFloat(dervingPctStr);
      if (!isNaN(dervingPct) && dervingPct > 0) {
        weekData.dervingPercentage = dervingPct;
      }
    }

    weeks.push(weekData);
    weekNum++;
  }

  return { weeks, errors };
}

export function saveImportedWeeks(weeks: WeekData[]): number {
  for (const week of weeks) {
    saveWeekData(week);
  }
  return weeks.length;
}
