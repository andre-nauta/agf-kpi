import { describe, expect, it } from 'vitest';
import {
  compareOosRecords,
  computeOosGroepWeekCards,
  computeOosOverzicht,
  computeOosTotaalWeekCard,
  computeOosWeekMatrix,
  computeOosWeekMatrixTotals,
  datumToIsoWeek,
  oosHeatColor,
  oosWeekDays,
  OosWeekInput,
  TOTAAL_GROEP,
  ZONDER_BESTELGROEP,
} from '../lib/oos-overzicht';
import { ArticleMeta, BESTELGROEPEN, bestelgroepKleur } from '../lib/article-meta-types';

const meta: Record<string, ArticleMeta> = {
  '1001': { artikelNr: '1001', omschrijving: 'Appels', bestelgroep: 'AGF DC', tags: ['Fruit'] },
  '1002': { artikelNr: '1002', omschrijving: 'Peren', bestelgroep: 'AGF DC', tags: ['Fruit'] },
  '2001': { artikelNr: '2001', omschrijving: 'Maaltijd', bestelgroep: 'Maaltijden DC' },
  '3001': { artikelNr: '3001', omschrijving: 'Los artikel' },
};

const week = (year: number, weekNr: number, sold: string[], oos: Array<[string, string]>): OosWeekInput => ({
  year,
  week: weekNr,
  articles: sold.map(artikelNr => ({ artikelNr, totaalAantal: 5, omschrijving: meta[artikelNr]?.omschrijving })),
  oos: oos.map(([artikelNr, datum]) => ({ artikelNr, datum })),
});

describe('bestelgroepKleur', () => {
  it('geeft alle OOS-bestelgroepcards een unieke kleur en een fallback voor onbekende groepen', () => {
    const groepen = [...BESTELGROEPEN, ZONDER_BESTELGROEP];
    expect(new Set(groepen.map(bestelgroepKleur)).size).toBe(groepen.length);
    expect(bestelgroepKleur('Onbestaande groep')).toBe(bestelgroepKleur('Onbekend'));
  });
});

describe('datumToIsoWeek', () => {
  it('bepaalt het ISO-weeknummer van een datum, ook over de jaargrens', () => {
    expect(datumToIsoWeek('2026-01-01')).toEqual({ year: 2026, week: 1 });
    expect(datumToIsoWeek('2025-12-29')).toEqual({ year: 2026, week: 1 });
    expect(datumToIsoWeek('2026-03-30')).toEqual({ year: 2026, week: 14 });
    expect(datumToIsoWeek('2027-01-01')).toEqual({ year: 2026, week: 53 });
  });
});

describe('oosWeekDays', () => {
  it('telt maandag tot en met zaterdag (6 dagen)', () => {
    expect(oosWeekDays(2026, 14)).toBe(6);
  });
});

describe('oosHeatColor', () => {
  it('geeft geen kleur bij nul en een roodverloop bij oplopende aantallen', () => {
    expect(oosHeatColor(0, 5)).toBe('');
    const licht = oosHeatColor(1, 5);
    const zwaar = oosHeatColor(5, 5);
    expect(licht).toMatch(/^rgb\(255, \d+, \d+\)$/);
    expect(zwaar).toBe('rgb(255, 65, 65)');
    const parse = (c: string) => Number(c.match(/\d+/g)![1]);
    expect(parse(zwaar)).toBeLessThan(parse(licht));
    expect(oosHeatColor(3, 0)).toBe('rgb(255, 65, 65)');
  });
});

describe('compareOosRecords', () => {
  it('sorteert op status: hele dag, vroeg, middag, avond, dan op artikelnummer', () => {
    const records = [
      { artikelNr: '1002', status: 'avond' as const },
      { artikelNr: '1003', status: 'hele-dag' as const },
      { artikelNr: '1001', status: 'middag' as const },
      { artikelNr: '1004', status: 'vroeg' as const },
      { artikelNr: '1000', status: 'hele-dag' as const },
    ];
    expect(records.sort(compareOosRecords).map(r => r.artikelNr)).toEqual(['1000', '1003', '1004', '1001', '1002']);
  });
});

describe('computeOosWeekMatrix', () => {
  const dates = ['2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02', '2026-04-03', '2026-04-04'];

  it('zet per artikel de status per dag en sorteert met meeste OOS bovenaan', () => {
    const rows = computeOosWeekMatrix([
      { artikelNr: '1001', datum: '2026-03-30', status: 'hele-dag' },
      { artikelNr: '1001', datum: '2026-03-31', status: 'vroeg' },
      { artikelNr: '1002', datum: '2026-04-02', status: 'avond' },
    ], dates, meta);

    expect(rows.map(r => r.artikelNr)).toEqual(['1001', '1002']);
    expect(rows[0]).toMatchObject({ omschrijving: 'Appels', totaal: 2 });
    expect(rows[0].dagen).toEqual(['hele-dag', 'vroeg', null, null, null, null]);
    expect(rows[1].dagen).toEqual([null, null, null, 'avond', null, null]);
    expect(rows[1].totaal).toBe(1);
  });

  it('neemt de naamOverride en inhoud over uit de meta', () => {
    const metaMetOverride = {
      ...meta,
      '1001': { ...meta['1001'], naamOverride: 'Eigen naam', inhoud: '500 gr' },
    };
    const rows = computeOosWeekMatrix([
      { artikelNr: '1001', datum: '2026-03-30', status: 'middag' },
    ], dates, metaMetOverride);
    expect(rows[0].omschrijving).toBe('Eigen naam');
    expect(rows[0].inhoud).toBe('500 gr');
  });

  it('voegt dubbele registraties per artikel per dag samen tot een cel', () => {
    const rows = computeOosWeekMatrix([
      { artikelNr: '1001', datum: '2026-03-30', status: 'hele-dag' },
      { artikelNr: '1001', datum: '2026-03-30', status: 'avond' },
    ], dates, meta);
    expect(rows[0].totaal).toBe(1);
    expect(rows[0].dagen[0]).toBe('hele-dag');
  });
});

describe('computeOosWeekMatrixTotals', () => {
  const dates = ['2026-03-30', '2026-03-31', '2026-04-01', '2026-04-02', '2026-04-03', '2026-04-04'];

  it('telt OOS per dag en in totaal zonder dubbele artikel-dagen', () => {
    const rows = computeOosWeekMatrix([
      { artikelNr: '1001', datum: '2026-03-30', status: 'hele-dag' },
      { artikelNr: '1001', datum: '2026-03-31', status: 'vroeg' },
      { artikelNr: '1002', datum: '2026-03-30', status: 'middag' },
      { artikelNr: '1002', datum: '2026-03-30', status: 'avond' },
      { artikelNr: '1002', datum: '2026-04-02', status: 'avond' },
    ], dates, meta);

    expect(computeOosWeekMatrixTotals(rows, dates.length)).toEqual({
      perDag: [2, 1, 0, 1, 0, 0],
      totaal: 4,
    });
    expect(computeOosWeekMatrixTotals([], dates.length)).toEqual({
      perDag: [0, 0, 0, 0, 0, 0],
      totaal: 0,
    });
  });
});

describe('computeOosGroepWeekCards', () => {
  it('telt unieke verkochte artikelen, artikelen met OOS en meerdere keren OOS', () => {
    const wk = week(2026, 14, ['1001', '1002', '2001'], [
      ['1001', '2026-03-30'],
      ['1002', '2026-03-30'],
      ['1002', '2026-03-31'],
      ['1002', '2026-04-01'],
    ]);

    const cards = computeOosGroepWeekCards(wk, meta, '');
    expect(cards.map(c => c.bestelgroep)).toEqual([
      'AGF DC', 'Maaltijden DC', 'Heemskerk', 'Fruity Pack', 'Extern',
    ]);

    const agf = cards[0];
    expect(agf).toMatchObject({ verkochteArtikelen: 2, meerdereKeerOos: 1, artikelenMetOos: 2, oosDagen: 4 });
    expect(agf.percentage).toBeCloseTo(100);
    expect(agf.legeVakkenPercentage).toBeCloseTo((4 / (2 * 6)) * 100);

    const maaltijden = cards[1];
    expect(maaltijden).toMatchObject({ verkochteArtikelen: 1, meerdereKeerOos: 0, artikelenMetOos: 0, oosDagen: 0 });
    expect(maaltijden.percentage).toBe(0);
    expect(maaltijden.legeVakkenPercentage).toBe(0);

    expect(cards[2]).toMatchObject({ bestelgroep: 'Heemskerk', verkochteArtikelen: 0, artikelenMetOos: 0 });
  });

  it('telt dubbele registraties op dezelfde dag eenmalig en volgt het tagfilter', () => {
    const wk = week(2026, 14, ['1001', '1002', '2001'], [
      ['1001', '2026-03-30'],
      ['1001', '2026-03-30'],
      ['2001', '2026-03-30'],
    ]);

    const cards = computeOosGroepWeekCards(wk, meta, '');
    expect(cards[0].artikelenMetOos).toBe(1);
    expect(cards[1].artikelenMetOos).toBe(1);

    const fruit = computeOosGroepWeekCards(wk, meta, 'Fruit');
    expect(fruit[0]).toMatchObject({ verkochteArtikelen: 2, artikelenMetOos: 1 });
    expect(fruit[1]).toMatchObject({ verkochteArtikelen: 0, artikelenMetOos: 0 });
  });

  it('telt dubbele verkooprijen eenmalig en berekent het percentage over unieke artikelen', () => {
    const wk = week(2026, 14, ['1001', '1002'], [
      ['1001', '2026-03-30'],
      ['1001', '2026-03-30'],
    ]);
    wk.articles.push({ artikelNr: '1001', totaalAantal: 2 });

    const card = computeOosGroepWeekCards(wk, meta, '')[0];
    expect(card).toMatchObject({
      verkochteArtikelen: 2,
      artikelenMetOos: 1,
      meerdereKeerOos: 0,
      percentage: 50,
    });
  });

  it('berekent lege-vakkenpercentage als OOS-dagen gedeeld door verkoopmomenten (6 per artikel)', () => {
    const wk = week(2026, 14, ['1001', '1002', '2001'], [
      ['1001', '2026-03-30'],
      ['1001', '2026-03-31'],
      ['2001', '2026-03-30'],
    ]);

    const cards = computeOosGroepWeekCards(wk, meta, '');
    expect(cards[0].oosDagen).toBe(2);
    expect(cards[0].legeVakkenPercentage).toBeCloseTo((2 / 12) * 100);
    expect(cards[1].oosDagen).toBe(1);
    expect(cards[1].legeVakkenPercentage).toBeCloseTo((1 / 6) * 100);
  });

  it('geeft 0% lege vakken als een groep geen verkochte artikelen heeft maar wel OOS', () => {
    const wk = week(2026, 14, [], [['2001', '2026-03-30']]);
    const cards = computeOosGroepWeekCards(wk, meta, '');
    expect(cards[1]).toMatchObject({ verkochteArtikelen: 0, oosDagen: 1, legeVakkenPercentage: 0 });
  });

  it('geeft geen aparte card voor artikelen zonder bestelgroep', () => {
    const wk = week(2026, 14, ['3001'], [['3001', '2026-03-30'], ['3001', '2026-03-31']]);
    const cards = computeOosGroepWeekCards(wk, meta, '');
    expect(cards).toHaveLength(5);
    expect(cards.some(c => c.bestelgroep === ZONDER_BESTELGROEP)).toBe(false);
  });

  it('geeft 0% als een groep geen verkochte artikelen heeft maar wel OOS', () => {
    const wk = week(2026, 14, [], [['2001', '2026-03-30']]);
    const cards = computeOosGroepWeekCards(wk, meta, '');
    expect(cards[1]).toMatchObject({ verkochteArtikelen: 0, artikelenMetOos: 1, percentage: 0 });
  });
});

describe('computeOosTotaalWeekCard', () => {
  it('telt alle artikelen bij elkaar, ook zonder bestelgroep', () => {
    const wk = week(2026, 14, ['1001', '1002', '2001', '3001'], [
      ['1001', '2026-03-30'],
      ['1002', '2026-03-30'],
      ['1002', '2026-03-31'],
      ['3001', '2026-04-01'],
    ]);

    const totaal = computeOosTotaalWeekCard(wk, meta, '');
    expect(totaal).toMatchObject({
      bestelgroep: TOTAAL_GROEP,
      verkochteArtikelen: 4,
      artikelenMetOos: 3,
      meerdereKeerOos: 1,
      oosDagen: 4,
    });
    expect(totaal.percentage).toBeCloseTo((3 / 4) * 100);
    expect(totaal.legeVakkenPercentage).toBeCloseTo((4 / (4 * 6)) * 100);
  });

  it('volgt het tagfilter', () => {
    const wk = week(2026, 14, ['1001', '2001'], [['1001', '2026-03-30'], ['2001', '2026-03-30']]);
    const totaal = computeOosTotaalWeekCard(wk, meta, 'Fruit');
    expect(totaal).toMatchObject({ verkochteArtikelen: 1, artikelenMetOos: 1, oosDagen: 1 });
  });

  it('geeft nullen bij een lege week', () => {
    const totaal = computeOosTotaalWeekCard(week(2026, 14, [], []), meta, '');
    expect(totaal).toMatchObject({
      bestelgroep: TOTAAL_GROEP,
      verkochteArtikelen: 0,
      artikelenMetOos: 0,
      oosDagen: 0,
      percentage: 0,
      legeVakkenPercentage: 0,
    });
  });
});

describe('computeOosOverzicht', () => {
  it('berekent OOS-dagen en percentage per week op basis van verkochte artikelen', () => {
    const weeks = [
      week(2026, 14, ['1001', '1002', '2001'], [['1001', '2026-03-30'], ['1001', '2026-03-31'], ['2001', '2026-04-01']]),
      week(2026, 15, ['1001', '1002'], []),
    ];

    const result = computeOosOverzicht(weeks, meta, { bestelgroep: '', tag: '' });

    expect(result.perWeek).toHaveLength(2);
    expect(result.perWeek[0]).toMatchObject({
      oosDagen: 3,
      oosArtikelen: 2,
      verkochteArtikelen: 3,
      artikelDagen: 18,
    });
    expect(result.perWeek[0].percentage).toBeCloseTo((3 / 18) * 100);
    expect(result.perWeek[1].percentage).toBe(0);
    expect(result.totaal.oosDagen).toBe(3);
    expect(result.totaal.artikelDagen).toBe(30);
    expect(result.totaal.wekenMetOos).toBe(1);
    expect(result.totaal.percentage).toBeCloseTo((3 / 30) * 100);
  });

  it('telt dubbele registraties van hetzelfde artikel op dezelfde dag eenmalig', () => {
    const weeks = [week(2026, 14, ['1001'], [['1001', '2026-03-30'], ['1001', '2026-03-30']])];
    const result = computeOosOverzicht(weeks, meta, { bestelgroep: '', tag: '' });
    expect(result.perWeek[0].oosDagen).toBe(1);
  });

  it('negeert artikelen zonder verkoop in de noemer', () => {
    const wk = week(2026, 14, ['1001'], []);
    wk.articles.push({ artikelNr: '1002', totaalAantal: 0 });
    const result = computeOosOverzicht([wk], meta, { bestelgroep: '', tag: '' });
    expect(result.perWeek[0].verkochteArtikelen).toBe(1);
    expect(result.perWeek[0].artikelDagen).toBe(6);
  });

  it('filtert op bestelgroep en tags voor week- en artikelcijfers', () => {
    const weeks = [
      week(2026, 14, ['1001', '1002', '2001'], [['1001', '2026-03-30'], ['2001', '2026-03-30']]),
    ];

    const opGroep = computeOosOverzicht(weeks, meta, { bestelgroep: 'AGF DC', tag: '' });
    expect(opGroep.perWeek[0].oosDagen).toBe(1);
    expect(opGroep.perWeek[0].verkochteArtikelen).toBe(2);
    expect(opGroep.perArticle.map(a => a.artikelNr)).toEqual(['1001']);

    const opTag = computeOosOverzicht(weeks, meta, { bestelgroep: '', tag: 'Fruit' });
    expect(opTag.perWeek[0].oosDagen).toBe(1);
    expect(opTag.perWeek[0].verkochteArtikelen).toBe(2);
  });

  it('groepsciijfers negeren het bestelgroepfilter maar volgen het tagfilter', () => {
    const weeks = [
      week(2026, 14, ['1001', '2001'], [['1001', '2026-03-30'], ['2001', '2026-03-30']]),
    ];

    const result = computeOosOverzicht(weeks, meta, { bestelgroep: 'AGF DC', tag: '' });
    expect(result.perGroup.map(g => g.bestelgroep).sort()).toEqual(['AGF DC', 'Maaltijden DC']);
    expect(result.perGroup.find(g => g.bestelgroep === 'AGF DC')).toMatchObject({ oosDagen: 1, artikelDagen: 6 });

    const metTag = computeOosOverzicht(weeks, meta, { bestelgroep: '', tag: 'Fruit' });
    expect(metTag.perGroup.map(g => g.bestelgroep)).toEqual(['AGF DC']);
  });

  it('zet artikelen zonder bestelgroep in een eigen groep', () => {
    const weeks = [week(2026, 14, ['3001'], [['3001', '2026-03-30']])];
    const result = computeOosOverzicht(weeks, meta, { bestelgroep: '', tag: '' });
    expect(result.perGroup[0].bestelgroep).toBe(ZONDER_BESTELGROEP);
  });

  it('sumeert artikelstatistieken over weken en sorteert op OOS-dagen', () => {
    const weeks = [
      week(2026, 14, ['1001', '1002'], [['1001', '2026-03-30'], ['1002', '2026-03-30']]),
      week(2026, 15, ['1001', '1002'], [['1001', '2026-04-06'], ['1001', '2026-04-07']]),
    ];

    const result = computeOosOverzicht(weeks, meta, { bestelgroep: '', tag: '' });
    expect(result.perArticle.map(a => a.artikelNr)).toEqual(['1001', '1002']);
    const appels = result.perArticle[0];
    expect(appels).toMatchObject({ oosDagen: 3, wekenMetOos: 2, wekenMetVerkoop: 2, artikelDagen: 12 });
    expect(appels.percentage).toBeCloseTo((3 / 12) * 100);
    expect(appels.omschrijving).toBe('Appels');
    expect(appels.bestelgroep).toBe('AGF DC');
  });

  it('neemt artikelen op die alleen OOS waren maar niet verkocht', () => {
    const weeks = [week(2026, 14, ['1001'], [['2001', '2026-03-30']])];
    const result = computeOosOverzicht(weeks, meta, { bestelgroep: '', tag: '' });
    expect(result.perArticle).toHaveLength(1);
    expect(result.perArticle[0]).toMatchObject({ artikelNr: '2001', oosDagen: 1, artikelDagen: 0, percentage: 0 });
  });

  it('geeft 0% bij een lege noemer', () => {
    const weeks = [week(2026, 14, [], [['1001', '2026-03-30']])];
    const result = computeOosOverzicht(weeks, meta, { bestelgroep: '', tag: '' });
    expect(result.perWeek[0].percentage).toBe(0);
    expect(result.totaal.percentage).toBe(0);
  });
});
