"use client";

import { WeekArticleData, ArticleRow } from './article-types';
import { dbGet, dbSet } from './local-db';

const INDEX_KEY = 'index';
const META_KEY = 'metadata';

export async function getArticleWeekData(year: number, week: number): Promise<WeekArticleData | null> {
  // Haal de centrale metadata (namen/merken) op
  const meta = await dbGet('meta', META_KEY) || {};
  
  const key = `${year}-W${String(week).padStart(2, '0')}`;
  const slimData = await dbGet('articles', key);
  
  if (!slimData) return null;
  
  // Voeg de namen weer toe aan de cijfers
  const articles: ArticleRow[] = slimData.articles.map((a: any) => ({
    ...a,
    ...(meta[a.artikelNr] || { omschrijving: 'Onbekend', merk: '', inhoud: '', isWeighed: false })
  }));

  return { ...slimData, articles };
}

export async function saveArticleWeekData(data: WeekArticleData): Promise<void> {
  const meta = await dbGet('meta', META_KEY) || {};
  
  // Update de centrale namenlijst met nieuwe artikelen (of updates)
  let metaChanged = false;
  data.articles.forEach(art => {
    if (!meta[art.artikelNr]) {
      meta[art.artikelNr] = {
        omschrijving: art.omschrijving,
        merk: art.merk,
        inhoud: art.inhoud,
        isWeighed: art.isWeighed
      };
      metaChanged = true;
    }
  });
  if (metaChanged) await dbSet('meta', META_KEY, meta);

  // Sla de week-data op ZONDER de tekst-velden
  const slimArticles = data.articles.map(art => ({
    artikelNr: art.artikelNr,
    prijs: art.prijs,
    dagen: art.dagen,
    totaalAantal: art.totaalAantal,
    totaalOmzet: art.totaalOmzet
  }));

  const key = `${data.year}-W${String(data.week).padStart(2, '0')}`;
  await dbSet('articles', key, {
    year: data.year,
    week: data.week,
    dateRange: data.dateRange,
    articles: slimArticles
  });
  
  // Update index
  const index = await dbGet('articles', INDEX_KEY) || [];
  if (!index.includes(key)) {
    index.push(key);
    await dbSet('articles', INDEX_KEY, index);
  }
}

export async function getAvailableArticleWeeks(): Promise<{ year: number; week: number }[]> {
  const index = await dbGet('articles', INDEX_KEY) || [];
  return index.map((key: string) => {
    const [year, weekStr] = key.split('-W');
    return { year: parseInt(year), week: parseInt(weekStr) };
  }).sort((a: any, b: any) => a.year !== b.year ? a.year - b.year : a.week - b.week);
}