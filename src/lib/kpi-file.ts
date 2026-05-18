"use client";

const LOADED_FILENAME_KEY = 'kpi-loaded-filename';

export function getLoadedFilename(): string | null {
  try {
    return localStorage.getItem(LOADED_FILENAME_KEY);
  } catch {
    return null;
  }
}

function setLoadedFilename(name: string | null) {
  if (name) {
    localStorage.setItem(LOADED_FILENAME_KEY, name);
  } else {
    localStorage.removeItem(LOADED_FILENAME_KEY);
  }
}

export async function openFile(): Promise<{ filename: string; weekCount: number }> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) {
        reject(new Error('Geen bestand geselecteerd'));
        return;
      }

      try {
        const text = await file.text();
        const data = JSON.parse(text);
        await importAllData(data);
        setLoadedFilename(file.name);
        resolve({ filename: file.name, weekCount: countWeeks(data) });
      } catch {
        reject(new Error('Kan JSON-bestand niet lezen'));
      }
    };
    input.click();
  });
}

export async function saveFileAs(): Promise<void> {
  const data = await exportAllData();
  const filename = getLoadedFilename() || `agf-data-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function newFile(): Promise<void> {
  await clearAllData();
  setLoadedFilename(null);
}

/* ── interne helpers ── */

function countWeeks(data: any): number {
  const seen = new Set<string>();
  for (const key of Object.keys(data.kpi || {})) seen.add(key);
  for (const key of Object.keys(data.articles || {})) seen.add(key);
  for (const key of Object.keys(data.derving || {})) seen.add(key);
  return seen.size;
}

async function importAllData(data: any) {
  const { dbSet } = await import('./local-db');

  // KPI-weken
  if (data.kpi && typeof data.kpi === 'object') {
    await dbSet('kpi', 'all_weeks', data.kpi);
  }

  // Artikelen (index + data)
  if (data.articleIndex) {
    await dbSet('articles', 'index', data.articleIndex);
  }
  if (data.articles && typeof data.articles === 'object') {
    for (const [key, value] of Object.entries(data.articles)) {
      await dbSet('articles', key, value);
    }
  }

  // Metagegevens (artikelnamen)
  if (data.meta && typeof data.meta === 'object') {
    await dbSet('meta', 'metadata', data.meta);
  }

  // Derving (localStorage)
  if (data.derving) {
    localStorage.setItem('kpi-derving-data', JSON.stringify(data.derving));
  }

  // Artikelen meta (localStorage – bestelgroep / tags)
  if (data.articleMeta) {
    localStorage.setItem('kpi-article-meta', JSON.stringify(data.articleMeta));
  }
}

async function exportAllData(): Promise<Record<string, any>> {
  const { dbGet } = await import('./local-db');
  const result: Record<string, any> = {};

  // KPI
  const kpiAll = await dbGet('kpi', 'all_weeks');
  if (kpiAll) result.kpi = kpiAll;

  // Artikelen data per week
  const articleIndex = await dbGet('articles', 'index');
  if (articleIndex) {
    result.articleIndex = articleIndex;
    const articles: Record<string, any> = {};
    for (const key of articleIndex) {
      const data = await dbGet('articles', key);
      if (data) articles[key] = data;
    }
    if (Object.keys(articles).length > 0) result.articles = articles;
  }

  // Meta (artikelnamen / inhoud)
  const meta = await dbGet('meta', 'metadata');
  if (meta) result.meta = meta;

  // Derving (localStorage)
  const dervingRaw = localStorage.getItem('kpi-derving-data');
  if (dervingRaw) result.derving = JSON.parse(dervingRaw);

  // Artikelen meta (bestelgroep / tags)
  const artMetaRaw = localStorage.getItem('kpi-article-meta');
  if (artMetaRaw) result.articleMeta = JSON.parse(artMetaRaw);

  return result;
}

async function clearAllData() {
  const { dbClearAll } = await import('./local-db');
  await dbClearAll();
  localStorage.removeItem('kpi-derving-data');
  localStorage.removeItem('kpi-article-meta');
}