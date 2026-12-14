import { ArticleMeta, ArticleMetaFile, ArticleInfo, Bestelgroep, DEFAULT_TAGS } from './article-meta-types';
import { get as idbGet, set as idbSet, del as idbDel, keys as idbKeys, createStore } from 'idb-keyval';

const META_STORE = createStore('kpi-articles-db', 'meta');
const DB_NAME = 'kpi-articles-db';
const DB_VERSION = 7;

let _cache: ArticleMetaFile | null = null;
let _initialized = false;

function invalidate() { _cache = null; }

function readFile(): ArticleMetaFile {
  if (_cache) return _cache;
  _cache = { meta: {}, tags: [...DEFAULT_TAGS] };
  return _cache;
}

/** Ensure the 'meta' object store exists in the shared database. */
async function ensureMetaStore(): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      // Bestaande stores nooit wissen: ze bevatten gebruikersdata. Alleen aanmaken als ontbreekt.
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      if (!db.objectStoreNames.contains('oos')) {
        db.createObjectStore('oos', { keyPath: 'key' });
      }
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('De database wordt nog gebruikt door een oudere verbinding.'));
  });
}

/** One-time migration from localStorage 'kpi-article-meta' to IndexedDB. */
async function migrateLegacyLocalStorage(): Promise<void> {
  try {
    const raw = localStorage.getItem('kpi-article-meta');
    if (!raw) return;
    const parsed = JSON.parse(raw) as ArticleMetaFile;
    await idbSet('meta-file', {
      meta: parsed.meta || {},
      tags: parsed.tags && parsed.tags.length ? parsed.tags : [...DEFAULT_TAGS],
    }, META_STORE);
    localStorage.removeItem('kpi-article-meta');
    console.log('Migratie article-meta naar IndexedDB voltooid');
  } catch (e) {
    console.error('Migratie article-meta naar IDB mislukt', e);
  }
}

/** Async init: load article meta from IndexedDB into memory cache.
 *  Must be awaited before the app renders so sync getters work. */
export async function initArticleMetaStorage(): Promise<void> {
  if (_initialized) return;
  try {
    await ensureMetaStore();
    await migrateLegacyLocalStorage();

    const stored = await idbGet<ArticleMetaFile>('meta-file', META_STORE);
    if (stored) {
      _cache = {
        meta: stored.meta || {},
        tags: stored.tags && stored.tags.length ? stored.tags : [...DEFAULT_TAGS],
      };
    } else {
      _cache = { meta: {}, tags: [...DEFAULT_TAGS] };
    }
  } catch (e) {
    console.error('IDB init article-meta mislukt', e);
    _cache = { meta: {}, tags: [...DEFAULT_TAGS] };
  }
  _initialized = true;
}

function writeFile(file: ArticleMetaFile) {
  // Create a shallow copy of both the object and its key records so that React detects
  // reference changes and triggers immediate live updates across subscribers
  _cache = {
    meta: { ...file.meta },
    tags: [...file.tags]
  };
  // Persist to IDB in background (fire-and-forget)
  idbSet('meta-file', _cache, META_STORE).catch(e => console.error('IDB save meta mislukt', e));
  // Notify listeners (other tabs/components)
  window.dispatchEvent(new CustomEvent('article-meta-changed'));
}

export function getArticleMetaFile(): ArticleMetaFile {
  return readFile();
}

export function getAllMeta(): Record<string, ArticleMeta> {
  return readFile().meta;
}

export function getMeta(artikelNr: string): ArticleMeta | undefined {
  return readFile().meta[artikelNr];
}

/** Statische artikelinfo (merk/omschrijving/inhoud/isWeighed) van één artikel.
 *  Geeft undefined als er nog geen info bekend is. */
export function getArticleInfo(artikelNr: string): ArticleInfo | undefined {
  const m = readFile().meta[artikelNr];
  if (!m) return undefined;
  const info: ArticleInfo = {};
  if (m.merk) info.merk = m.merk;
  if (m.omschrijving) info.omschrijving = m.omschrijving;
  if (m.inhoud) info.inhoud = m.inhoud;
  if (typeof m.isWeighed === 'boolean') info.isWeighed = m.isWeighed;
  return Object.keys(info).length ? info : undefined;
}

/** Volledige artikelinfo (alle 4 velden gevuld): meta eerst, daarna de weekrij
 *  als fallback (legacy data), daarna lege defaults. */
export function resolveArticleInfo(
  artikelNr: string,
  fallback?: { merk?: string; omschrijving?: string; inhoud?: string; isWeighed?: boolean },
): { merk: string; omschrijving: string; inhoud: string; isWeighed: boolean } {
  const info = getArticleInfo(artikelNr);
  return {
    merk: info?.merk || fallback?.merk || '',
    omschrijving: info?.omschrijving || fallback?.omschrijving || '',
    inhoud: info?.inhoud || fallback?.inhoud || '',
    isWeighed: info?.isWeighed ?? fallback?.isWeighed ?? false,
  };
}

/** Voeg statische artikelinfo toe of werk bij. Alleen gevulde waarden worden
 *  overgenomen (per veld: laatste aanroep wint; bel met de nieuwste week eerst).
 *  Bestaande bestelgroep/tags/naamOverride blijven onaangetast. */
export function upsertArticleInfo(artikelNr: string, info: ArticleInfo): void {
  if (!artikelNr) return;
  const file = readFile();
  const cur: ArticleMeta = file.meta[artikelNr] || { artikelNr };
  let changed = false;
  if (info.merk && info.merk !== cur.merk) { cur.merk = info.merk; changed = true; }
  if (info.omschrijving && info.omschrijving !== cur.omschrijving) { cur.omschrijving = info.omschrijving; changed = true; }
  if (info.inhoud && info.inhoud !== cur.inhoud) { cur.inhoud = info.inhoud; changed = true; }
  if (typeof info.isWeighed === 'boolean' && info.isWeighed !== cur.isWeighed) { cur.isWeighed = info.isWeighed; changed = true; }
  if (!changed) return;
  file.meta[artikelNr] = cur;
  writeFile(file);
}

/** Zelfde regels als upsertArticleInfo, maar voor een hele lijst artikelen in
 *  één schrijfactie (één IDB-write, één event). Alleen gevulde waarden worden
 *  overgenomen; bestelgroep/tags/naamOverride blijven onaangetast. */
export function upsertArticleInfoBulk(entries: Array<{ artikelNr: string; info: ArticleInfo }>): void {
  if (!entries.length) return;
  const file = readFile();
  let changed = false;
  for (const { artikelNr, info } of entries) {
    if (!artikelNr) continue;
    const cur: ArticleMeta = file.meta[artikelNr] || { artikelNr };
    let c = false;
    if (info.merk && info.merk !== cur.merk) { cur.merk = info.merk; c = true; }
    if (info.omschrijving && info.omschrijving !== cur.omschrijving) { cur.omschrijving = info.omschrijving; c = true; }
    if (info.inhoud && info.inhoud !== cur.inhoud) { cur.inhoud = info.inhoud; c = true; }
    if (typeof info.isWeighed === 'boolean' && info.isWeighed !== cur.isWeighed) { cur.isWeighed = info.isWeighed; c = true; }
    if (c) { file.meta[artikelNr] = cur; changed = true; }
  }
  if (changed) writeFile(file);
}

export function setBestelgroep(artikelNr: string, bg: Bestelgroep | null) {
  const file = readFile();
  const cur = file.meta[artikelNr] || { artikelNr };
  cur.bestelgroep = bg ?? null;
  file.meta[artikelNr] = cur;
  writeFile(file);
}

export function setTags(artikelNr: string, tags: string[]) {
  const file = readFile();
  const cur = file.meta[artikelNr] || { artikelNr };
  cur.tags = Array.from(new Set(tags));
  file.meta[artikelNr] = cur;
  writeFile(file);
}

export function setNaamOverride(artikelNr: string, naam: string | null) {
  const file = readFile();
  const cur = file.meta[artikelNr] || { artikelNr };
  if (naam && naam.trim()) cur.naamOverride = naam.trim();
  else delete cur.naamOverride;
  file.meta[artikelNr] = cur;
  writeFile(file);
}

/** Koppel een oud artikelnummer aan zijn opvolger (zelfde product, nieuw
 *  nummer). Met null loskoppelen. Geeft false bij een ketenlus. */
export function setOpvolgdDoor(artikelNr: string, opvolger: string | null): boolean {
  const file = readFile();
  const cur = file.meta[artikelNr] || { artikelNr };
  if (opvolger && opvolger !== artikelNr) {
    // Lus-controle: volg de keten vanaf de opvolger; die mag niet terugkomen bij artikelNr.
    let nxt: string | undefined = opvolger;
    for (let i = 0; i < 10 && nxt; i++) {
      if (nxt === artikelNr) return false;
      nxt = file.meta[nxt]?.opvolgdDoor;
    }
    cur.opvolgdDoor = opvolger;
  } else {
    delete cur.opvolgdDoor;
  }
  file.meta[artikelNr] = cur;
  writeFile(file);
  return true;
}

export function bulkSetBestelgroep(artikelNrs: string[], bg: Bestelgroep | null) {
  const file = readFile();
  for (const nr of artikelNrs) {
    const cur = file.meta[nr] || { artikelNr: nr };
    cur.bestelgroep = bg ?? null;
    file.meta[nr] = cur;
  }
  writeFile(file);
}

export function bulkAddTag(artikelNrs: string[], tag: string) {
  const file = readFile();
  for (const nr of artikelNrs) {
    const cur = file.meta[nr] || { artikelNr: nr };
    const t = new Set(cur.tags || []);
    t.add(tag);
    cur.tags = Array.from(t);
    file.meta[nr] = cur;
  }
  writeFile(file);
}

export function bulkRemoveTag(artikelNrs: string[], tag: string) {
  const file = readFile();
  for (const nr of artikelNrs) {
    const cur = file.meta[nr];
    if (!cur || !cur.tags) continue;
    cur.tags = cur.tags.filter(t => t !== tag);
    file.meta[nr] = cur;
  }
  writeFile(file);
}

export function getAllTags(): string[] {
  return readFile().tags;
}

export function addTag(tag: string) {
  const t = tag.trim();
  if (!t) return;
  const file = readFile();
  if (!file.tags.includes(t)) {
    file.tags.push(t);
    file.tags.sort((a, b) => a.localeCompare(b));
    writeFile(file);
  }
}

export function deleteTag(tag: string) {
  const file = readFile();
  file.tags = file.tags.filter(t => t !== tag);
  for (const nr of Object.keys(file.meta)) {
    const m = file.meta[nr];
    if (m.tags) m.tags = m.tags.filter(t => t !== tag);
  }
  writeFile(file);
}

export function renameTag(oldTag: string, newTag: string) {
  const oldT = oldTag.trim();
  const newT = newTag.trim();
  if (!oldT || !newT || oldT === newT) return;
  const file = readFile();

  // Update in global tags list
  file.tags = file.tags.map(t => t === oldT ? newT : t);
  file.tags = Array.from(new Set(file.tags));
  file.tags.sort((a, b) => a.localeCompare(b));

  // Update inside all article meta entries
  for (const nr of Object.keys(file.meta)) {
    const m = file.meta[nr];
    if (m.tags) {
      m.tags = m.tags.map(t => t === oldT ? newT : t);
      m.tags = Array.from(new Set(m.tags));
    }
  }
  writeFile(file);
}

/** Display naam: meta.naamOverride > fallback */
export function displayName(artikelNr: string, fallback: string): string {
  const m = readFile().meta[artikelNr];
  return m?.naamOverride || fallback;
}

export function exportArticleMeta(): string {
  return JSON.stringify(readFile());
}

export function importArticleMeta(json: string) {
  try {
    const parsed = JSON.parse(json) as ArticleMetaFile;
    if (parsed && typeof parsed === 'object') {
      writeFile({
        meta: parsed.meta || {},
        tags: parsed.tags && parsed.tags.length ? parsed.tags : [...DEFAULT_TAGS],
      });
    }
  } catch {
    // ignore
  }
}

/** Wis alle article-meta data (cache + IDB). */
export function clearArticleMeta(): void {
  _cache = { meta: {}, tags: [...DEFAULT_TAGS] };
  idbDel('meta-file', META_STORE).catch(e => console.error('IDB clear meta mislukt', e));
  window.dispatchEvent(new CustomEvent('article-meta-changed'));
}