"use client";

import { get as idbGet, set as idbSet, del as idbDel, keys as idbKeys, createStore } from 'idb-keyval';
import { ActieType } from './article-types';

export const ARTICLE_ACTIES_KEY = 'agf_article_acties';

const actieStore = createStore('kpi-articles-db', 'acties');

let _cache: Record<string, ActieType> = {};
let _initialized = false;

export function makeActieKey(year: number, week: number, artikelNr: string): string {
  return `${year}-${week}-${artikelNr}`;
}

export async function initArticleActies(): Promise<void> {
  if (_initialized) return;
  try {
    const keys = (await idbKeys(actieStore)) as string[];
    for (const k of keys) {
      const v = await idbGet<ActieType>(k, actieStore);
      if (v) _cache[k] = v;
    }
  } catch (e) {
    console.error('IDB init acties mislukt', e);
  }
  _initialized = true;
}

export function getArtikelActieOverride(artikelNr: string, year: number, week: number): ActieType | undefined {
  return _cache[makeActieKey(year, week, artikelNr)];
}

export function saveArtikelActieOverride(artikelNr: string, year: number, week: number, type: ActieType): void {
  const key = makeActieKey(year, week, artikelNr);
  _cache[key] = type;
  idbSet(key, type, actieStore).catch(e => console.error('IDB save acties mislukt', e));
}

export async function saveArtikelActieOverrideAsync(artikelNr: string, year: number, week: number, type: ActieType): Promise<void> {
  const key = makeActieKey(year, week, artikelNr);
  _cache[key] = type;
  await idbSet(key, type, actieStore);
}

export function clearArtikelActieOverride(artikelNr: string, year: number, week: number): void {
  const key = makeActieKey(year, week, artikelNr);
  delete _cache[key];
  idbDel(key, actieStore).catch(e => console.error('IDB delete acties mislukt', e));
}

export async function clearAllArticleActies(): Promise<void> {
  _cache = {};
  try {
    const ks = (await idbKeys(actieStore)) as string[];
    await Promise.all(ks.map(k => idbDel(k, actieStore)));
  } catch (e) {
    console.error('Clear IDB acties mislukt', e);
  }
}

export function getAllArticleActies(): Record<string, ActieType> {
  return { ..._cache };
}
