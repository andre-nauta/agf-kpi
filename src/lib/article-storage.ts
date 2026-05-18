"use client";

import { WeekArticleData } from './article-types';

const STORAGE_PREFIX = 'kpi-art-';
const INDEX_KEY = 'kpi-article-index';

// In-memory cache
let _cache: Record<string, WeekArticleData> = {};
let _indexCache: string[] | null = null;

function getIndex(): string[] {
  if (_indexCache) return _indexCache;
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    _indexCache = raw ? JSON.parse(raw) : [];
    return _indexCache || [];
  } catch {
    return [];
  }
}

function saveIndex(index: string[]) {
  _indexCache = index;
  localStorage.setItem(INDEX_KEY, JSON.stringify(index));
}

function makeKey(year: number, week: number) {
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export function getArticleWeekData(year: number, week: number): WeekArticleData | null {
  const key = makeKey(year, week);
  if (_cache[key]) return _cache[key];
  
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + key);
    if (raw) {
      const data = JSON.parse(raw);
      _cache[key] = data;
      return data;
    }
  } catch (e) {
    console.error("Fout bij laden artikeldata", e);
  }
  return null;
}

export function saveArticleWeekData(data: WeekArticleData): void {
  const key = makeKey(data.year, data.week);
  const storageKey = STORAGE_PREFIX + key;
  
  // Update cache
  _cache[key] = data;
  
  try {
    localStorage.setItem(storageKey, JSON.stringify(data));
    
    // Update index
    const index = getIndex();
    if (!index.includes(key)) {
      index.push(key);
      saveIndex(index);
    }
  } catch (e: any) {
    if (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED') {
      throw new Error('Browsergeheugen vol: Verwijder aub oude weken via het menu of wis je browserdata om nieuwe PDF\'s te kunnen opslaan.');
    }
    throw new Error('Kon data niet opslaan op schijf: ' + e.message);
  }
}

export function deleteArticleWeekData(year: number, week: number): void {
  const key = makeKey(year, week);
  delete _cache[key];
  localStorage.removeItem(STORAGE_PREFIX + key);
  
  const index = getIndex().filter(k => k !== key);
  saveIndex(index);
}

export function getAvailableArticleWeeks(): { year: number; week: number }[] {
  return getIndex()
    .map(key => {
      const [year, weekStr] = key.split('-W');
      return { year: parseInt(year), week: parseInt(weekStr) };
    })
    .sort((a, b) => a.year !== b.year ? a.year - b.year : a.week - b.week);
}

/** 
 * Migratie van oude 'all-in-one' opslag naar nieuwe aparte keys 
 * Dit voorkomt dat gebruikers hun oude data verliezen.
 */
export function migrateLegacyStorage() {
  const legacyRaw = localStorage.getItem('kpi-article-data');
  if (!legacyRaw) return;

  try {
    const legacyData = JSON.parse(legacyRaw);
    Object.entries(legacyData).forEach(([key, data]) => {
      localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(data));
    });
    
    const index = Object.keys(legacyData);
    saveIndex(index);
    
    // Verwijder oude grote key
    localStorage.removeItem('kpi-article-data');
    console.log("Migratie artikelopslag voltooid");
  } catch (e) {
    console.error("Migratie mislukt", e);
  }
}

// Voer migratie uit bij import
if (typeof window !== 'undefined') {
  migrateLegacyStorage();
}