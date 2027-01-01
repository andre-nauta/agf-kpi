import { describe, expect, it } from 'vitest';
import { bouwKerstDagen, bouwOnDagen, buildKerstRefRows, buildOnRows, type WeekLookup } from '@/lib/oud-en-nieuw';
import { getEmptyWeekData, type Day, type WeekData } from '@/lib/kpi-types';

function makeLookup(values: Record<string, number>): WeekLookup {
  const weeks = new Map<string, WeekData>();
  for (const [key, omzet] of Object.entries(values)) {
    const [jaar, week, day] = key.split('|');
    const weekKey = `${jaar}|${week}`;
    const data = weeks.get(weekKey) ?? getEmptyWeekData(Number(jaar), Number(week));
    data.days[day as Day] = { omzet, klanten: omzet / 10 };
    weeks.set(weekKey, data);
  }
  return (jaar, week) => weeks.get(`${jaar}|${week}`);
}

describe('O&N-dagen', () => {
  it('gebruikt de vier openingsdagen en het juiste ISO-jaar rond de jaarwissel', () => {
    expect(bouwOnDagen(2025).map(d => [d.datum, d.jaar, d.week])).toEqual([
      ['2025-12-27', 2025, 52],
      ['2025-12-29', 2026, 1],
      ['2025-12-30', 2026, 1],
      ['2025-12-31', 2026, 1],
    ]);
    expect(bouwOnDagen(2026).map(d => [d.datum, d.jaar, d.week])).toEqual([
      ['2026-12-28', 2026, 53],
      ['2026-12-29', 2026, 53],
      ['2026-12-30', 2026, 53],
      ['2026-12-31', 2026, 53],
    ]);
  });

  it('gebruikt zaterdag 30 december als 31 december op zondag valt', () => {
    const dagen = bouwOnDagen(2028);
    expect(dagen.map(d => d.datum)).toEqual([
      '2028-12-27',
      '2028-12-28',
      '2028-12-29',
      '2028-12-30',
    ]);
    expect(dagen[3].label).toBe('Za 30');
    expect(buildOnRows(bouwOnDagen(2027), dagen, () => undefined)[3].label).toBe('Vr 31 dec / Za 30 dec');
  });

  it('toont beide concrete datums in de seizoensvergelijking', () => {
    const lookup = makeLookup({
      '2025|52|zaterdag': 11,
      '2026|1|maandag': 12,
      '2026|1|dinsdag': 13,
      '2026|1|woensdag': 14,
      '2026|53|maandag': 21,
      '2026|53|dinsdag': 22,
      '2026|53|woensdag': 23,
      '2026|53|donderdag': 24,
    });
    const rows = buildOnRows(bouwOnDagen(2025), bouwOnDagen(2026), lookup);
    expect(rows.map(r => r.label)).toEqual([
      'Za 27 dec / Ma 28 dec',
      'Ma 29 dec / Di 29 dec',
      'Di 30 dec / Wo 30 dec',
      'Wo 31 dec / Do 31 dec',
    ]);
    expect(rows.map(r => r.omzet1)).toEqual([11, 12, 13, 14]);
    expect(rows.map(r => r.omzet2)).toEqual([21, 22, 23, 24]);
  });
});

describe('kerstdagen', () => {
  it('gebruikt de vier koopdagen voor kerst met de juiste ISO-week per jaar', () => {
    expect(bouwKerstDagen(2025).map(d => [d.datum, d.jaar, d.week, d.label])).toEqual([
      ['2025-12-20', 2025, 51, 'Za 20'],
      ['2025-12-22', 2025, 52, 'Ma 22'],
      ['2025-12-23', 2025, 52, 'Di 23'],
      ['2025-12-24', 2025, 52, 'Wo 24'],
    ]);
    expect(bouwKerstDagen(2026).map(d => [d.datum, d.jaar, d.week, d.label])).toEqual([
      ['2026-12-21', 2026, 52, 'Ma 21'],
      ['2026-12-22', 2026, 52, 'Di 22'],
      ['2026-12-23', 2026, 52, 'Wo 23'],
      ['2026-12-24', 2026, 52, 'Do 24'],
    ]);
  });

  it('valt in 2027 in ISO-week 51 in plaats van week 52', () => {
    expect(bouwKerstDagen(2027).map(d => [d.datum, d.week, d.label])).toEqual([
      ['2027-12-21', 51, 'Di 21'],
      ['2027-12-22', 51, 'Wo 22'],
      ['2027-12-23', 51, 'Do 23'],
      ['2027-12-24', 51, 'Vr 24'],
    ]);
  });

  it('slaat zondag 24 december over en bevat nooit 25 of 26 december', () => {
    const dagen = bouwKerstDagen(2028);
    expect(dagen.map(d => [d.datum, d.week, d.label])).toEqual([
      ['2028-12-20', 51, 'Wo 20'],
      ['2028-12-21', 51, 'Do 21'],
      ['2028-12-22', 51, 'Vr 22'],
      ['2028-12-23', 51, 'Za 23'],
    ]);
    for (const jaar of [2025, 2026, 2027, 2028, 2029, 2030]) {
      const datums = bouwKerstDagen(jaar).map(d => d.datum);
      expect(datums).toHaveLength(4);
      expect(datums.some(datum => datum.endsWith('-12-25') || datum.endsWith('-12-26'))).toBe(false);
      expect(datums.every(datum => new Date(`${datum}T00:00:00Z`).getUTCDay() !== 0)).toBe(true);
    }
  });
});

describe('kerstdagen tegenover O&N-dagen', () => {
  it('haalt voor 2026 alle kerantomzetten van exact zeven dagen eerder', () => {
    const lookup = makeLookup({
      '2026|52|maandag': 101,
      '2026|52|dinsdag': 102,
      '2026|52|woensdag': 103,
      '2026|52|donderdag': 104,
      '2026|53|maandag': 201,
      '2026|53|dinsdag': 202,
      '2026|53|woensdag': 203,
      '2026|53|donderdag': 204,
    });
    const rows = buildKerstRefRows(bouwOnDagen(2026), lookup);
    expect(rows.map(r => r.label)).toEqual([
      'Ma 21 dec / Ma 28 dec',
      'Di 22 dec / Di 29 dec',
      'Wo 23 dec / Wo 30 dec',
      'Do 24 dec / Do 31 dec',
    ]);
    expect(rows.map(r => r.omzet1)).toEqual([101, 102, 103, 104]);
    expect(rows.map(r => r.omzet2)).toEqual([201, 202, 203, 204]);
  });

  it('haalt voor 2025 beide vierdaagse reeksen over de ISO-jaargrens', () => {
    const lookup = makeLookup({
      '2025|51|zaterdag': 101,
      '2025|52|maandag': 102,
      '2025|52|dinsdag': 103,
      '2025|52|woensdag': 104,
      '2025|52|zaterdag': 201,
      '2026|1|maandag': 202,
      '2026|1|dinsdag': 203,
      '2026|1|woensdag': 204,
    });
    const rows = buildKerstRefRows(bouwOnDagen(2025), lookup);
    expect(rows.map(r => r.label)).toEqual([
      'Za 20 dec / Za 27 dec',
      'Ma 22 dec / Ma 29 dec',
      'Di 23 dec / Di 30 dec',
      'Wo 24 dec / Wo 31 dec',
    ]);
    expect(rows.map(r => r.omzet1)).toEqual([101, 102, 103, 104]);
    expect(rows.map(r => r.omzet2)).toEqual([201, 202, 203, 204]);
  });

  it('leest bestaande O&N-data die onder het kalenderjaar is opgeslagen', () => {
    const lookup = makeLookup({
      '2025|51|zaterdag': 101,
      '2025|52|maandag': 102,
      '2025|52|dinsdag': 103,
      '2025|52|woensdag': 104,
      '2025|52|zaterdag': 201,
      '2025|1|maandag': 202,
      '2025|1|dinsdag': 203,
      '2025|1|woensdag': 204,
    });
    const rows = buildKerstRefRows(bouwOnDagen(2025), lookup);
    expect(rows.map(r => r.omzet1)).toEqual([101, 102, 103, 104]);
    expect(rows.map(r => r.omzet2)).toEqual([201, 202, 203, 204]);
  });
});
