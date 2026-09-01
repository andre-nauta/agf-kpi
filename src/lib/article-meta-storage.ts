import { ArticleMeta, ArticleMetaFile, Bestelgroep, DEFAULT_TAGS } from './article-meta-types';

const STORAGE_KEY = 'kpi-article-meta';

let _cache: ArticleMetaFile | null = null;
function invalidate() { _cache = null; }

function readFile(): ArticleMetaFile {
  if (_cache) return _cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) { _cache = { meta: {}, tags: [...DEFAULT_TAGS] }; return _cache; }
    const parsed = JSON.parse(raw) as ArticleMetaFile;
    if (!parsed.meta) parsed.meta = {};
    if (!parsed.tags || parsed.tags.length === 0) parsed.tags = [...DEFAULT_TAGS];
    _cache = parsed;
    return _cache;
  } catch {
    _cache = { meta: {}, tags: [...DEFAULT_TAGS] };
    return _cache;
  }
}

function writeFile(file: ArticleMetaFile) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(file));
  // Create a shallow copy of both the object and its key records so that React detects 
  // reference changes and triggers immediate live updates across subscribers
  _cache = {
    meta: { ...file.meta },
    tags: [...file.tags]
  };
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

export function setIsActie(artikelNr: string, value: boolean | null) {
  const file = readFile();
  const cur = file.meta[artikelNr] || { artikelNr };
  cur.isActie = value;
  file.meta[artikelNr] = cur;
  writeFile(file);
}

export function bulkSetIsActie(artikelNrs: string[], value: boolean) {
  const file = readFile();
  for (const nr of artikelNrs) {
    const cur = file.meta[nr] || { artikelNr: nr };
    cur.isActie = value;
    file.meta[nr] = cur;
  }
  writeFile(file);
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
  return localStorage.getItem(STORAGE_KEY) || JSON.stringify({ meta: {}, tags: [...DEFAULT_TAGS] });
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