"use client";

import { WeekArticleData, ArticleRow } from './article-types';
import { dbGet, dbSet } from './local-db';

const INDEX_KEY = 'index';
const META_KEY = 'metadata';

export async function getArticleWeekData(year: number, week: number): Promise<WeekArticleData | null> {
  // Haal de centrale metadata (namen/merken) op uit IndexedDB
  const meta = await dbGet('meta', META_KEY) || {};
  
  const key = `${year}-W${String(week).padStart(2, '0')}`;
  const slimData = await dbGet('articles', key);
  
  if (!slimData) return null;
  
  // Voeg de namen weer toe aan de cijfers door te mappen op artikelNr
  const articles: ArticleRow[] = slimData.articles.map((a: any) => {
    const articleMeta = meta[a.artikelNr] || {};
    return {
      ...a,
      omschrijving: articleMeta.omschrijving || `Artikel ${a.artikelNr}`,
      merk: articleMeta.merk || '',
      inhoud: articleMeta.inhoud || '',
      isWeighed: articleMeta.isWeighed || false
    };
  });

  return { ...slimData, articles };
}

export async function saveArticleWeekData(data: WeekArticleData): Promise<void> {
  const meta = await dbGet('meta', META_KEY) || {};
  
  // Update de centrale namenlijst met nieuwe artikelen (of updates)
  let metaChanged = false;
  data.articles.forEach(art => {
    // Sla omschrijving op als deze nog niet bestaat of is veranderd
    if (!meta[art.artikelNr] || (art.omschrijving && meta[art.artikelNr].omschrijving !== art.omschrijving)) {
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

  // Sla de week-data op ZONDER de tekst-velden om ruimte te besparen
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
  
  // Update index van beschikbare weken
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