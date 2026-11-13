import { describe, it, expect } from 'vitest';
import { deriveArticleInfo } from '../lib/article-info-derive';
import { WeekArticleData } from '../lib/article-types';

const wk = (year: number, week: number, rows: any[]): WeekArticleData =>
  ({ year, week, dateRange: '', articles: rows });

describe('deriveArticleInfo', () => {
  it('kiest per veld de nieuwste week met een gevulde waarde', () => {
    const all = {
      '2026-W01': wk(2026, 1, [
        { artikelNr: '1001', merk: 'Oud merk', omschrijving: '', inhoud: '1 St', isWeighed: false },
      ]),
      '2026-W45': wk(2026, 45, [
        { artikelNr: '1001', merk: '', omschrijving: 'Nieuwe omschrijving', inhoud: '', isWeighed: true },
      ]),
    };
    const info = deriveArticleInfo(all);
    expect(info['1001']).toEqual({
      merk: 'Oud merk',
      omschrijving: 'Nieuwe omschrijving',
      inhoud: '1 St',
      isWeighed: true,
    });
  });

  it('slaagt artikelen zonder enige info over', () => {
    const all = {
      '2026-W01': wk(2026, 1, [
        { artikelNr: '2002', merk: '', omschrijving: '', inhoud: '', isWeighed: undefined },
      ]),
    };
    expect(deriveArticleInfo(all)).toEqual({});
  });

  it('gaat om met lege of ongeldige input', () => {
    expect(deriveArticleInfo({})).toEqual({});
    expect(deriveArticleInfo(null)).toEqual({});
    expect(deriveArticleInfo(undefined)).toEqual({});
  });
});
