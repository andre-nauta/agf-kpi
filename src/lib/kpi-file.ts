import { WeekData } from './kpi-types';
import { saveArticleWeekData } from './article-storage';
import { WeekArticleData } from './article-types';

const STORAGE_KEY = 'kpi-data';
const ARTICLE_STORAGE_KEY = 'kpi-article-data';
const DERVING_STORAGE_KEY = 'kpi-derving-data';
const ARTICLE_META_KEY = 'kpi-article-meta';
const FILENAME_KEY = 'kpi-filename';

const SLIM_DERVING_KEYS = [
  'artikelNr', 'dagen', 'dervingStuks',
  'omzetStuks', 'dervingPercentage', 'totaalDervingExclBtw',
] as const;

/** Strip legacy fields (merk, omschrijving, inhoud, prijzen, classificatie) from
 *  derving articles. These are now joined on artikelNr from articleData at render time. */
function migrateDervingData(dervingData: any): any {
  if (!dervingData || typeof dervingData !== 'object') return dervingData;
  for (const wkKey of Object.keys(dervingData)) {
    const wk = dervingData[wkKey];
    if (!wk || !Array.isArray(wk.articles)) continue;
    wk.articles = wk.articles.map((a: any) => {
      const slim: any = {};
      for (const k of SLIM_DERVING_KEYS) if (k in a) slim[k] = a[k];
      return slim;
    });
  }
  return dervingData;
}

/** Get the currently loaded filename */
export function getLoadedFilename(): string | null {
  return localStorage.getItem(FILENAME_KEY);
}

/** Check if a data file is currently loaded */
export function hasLoadedFile(): boolean {
  return !!localStorage.getItem(FILENAME_KEY);
}

/** Open a JSON file from disk and load into localStorage */
export function openFile(): Promise<{ filename: string; weekCount: number }> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) { reject(new Error('Geen bestand geselecteerd')); return; }
      const reader = new FileReader();
      reader.onload = () => {
        const text = reader.result as string;
        let parsed: any;
        try {
          parsed = JSON.parse(text);
        } catch (err: any) {
          reject(new Error('Ongeldig JSON-bestand: ' + (err?.message || 'kan niet parsen')));
          return;
        }
        try {
          // Support old (just weekData), v2 (with articles), v3 (with derving)
          if (parsed.weekData && (parsed.articleData || parsed.dervingData)) {
            // Wis bestaande per-week article keys om stale data te voorkomen
            try {
              const idxRaw = localStorage.getItem('kpi-article-index');
              const idx: string[] = idxRaw ? JSON.parse(idxRaw) : [];
              idx.forEach(k => localStorage.removeItem('kpi-art-' + k));
              localStorage.removeItem('kpi-article-index');
            } catch {}
            localStorage.removeItem(ARTICLE_STORAGE_KEY);

            localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.weekData));

            // Sla articleData per week op — vermijdt 5MB quota op één key
            if (parsed.articleData) {
              for (const key of Object.keys(parsed.articleData)) {
                const wk = parsed.articleData[key] as WeekArticleData;
                if (wk && typeof wk.year === 'number' && typeof wk.week === 'number') {
                  saveArticleWeekData(wk);
                }
              }
            }
            if (parsed.dervingData) {
              const migrated = migrateDervingData(parsed.dervingData);
              localStorage.setItem(DERVING_STORAGE_KEY, JSON.stringify(migrated));
            }
            if (parsed.articleMeta) {
              localStorage.setItem(ARTICLE_META_KEY, JSON.stringify(parsed.articleMeta));
            }
            localStorage.setItem(FILENAME_KEY, file.name);
            const weekCount = Object.keys(parsed.weekData).length;
            resolve({ filename: file.name, weekCount });
          } else if (typeof parsed === 'object' && !Array.isArray(parsed)) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
            localStorage.setItem(FILENAME_KEY, file.name);
            resolve({ filename: file.name, weekCount: Object.keys(parsed).length });
          } else {
            reject(new Error('Ongeldig formaat'));
          }
        } catch (err: any) {
          const msg = err?.name === 'QuotaExceededError' || /quota/i.test(err?.message || '')
            ? 'Browsergeheugen vol bij laden. Wis je browserdata of gebruik een ander apparaat.'
            : 'Kan bestand niet opslaan: ' + (err?.message || 'onbekende fout');
          reject(new Error(msg));
        }
      };
      reader.onerror = () => reject(new Error('Kan bestand niet lezen'));
      reader.readAsText(file);
    };
    input.click();
  });
}

function getDefaultName() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `agf-data-${dateStr}-${hours}${minutes}.json`;
}

/** Save current data to a downloadable JSON file */
export function saveFile(filename?: string): void {
  const weekData = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  const articleData = JSON.parse(localStorage.getItem(ARTICLE_STORAGE_KEY) || '{}');
  const dervingData = JSON.parse(localStorage.getItem(DERVING_STORAGE_KEY) || '{}');
  const articleMeta = JSON.parse(localStorage.getItem(ARTICLE_META_KEY) || 'null');
  const combined: any = { weekData, articleData, dervingData };
  if (articleMeta) combined.articleMeta = articleMeta;
  const name = filename || localStorage.getItem(FILENAME_KEY) || getDefaultName();
  const blob = new Blob([JSON.stringify(combined)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Save as new file (prompts different name) */
export function saveFileAs(): void {
  saveFile(getDefaultName());
}

/** Close the current file (clear data) */
export function closeFile(): void {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(ARTICLE_STORAGE_KEY);
  localStorage.removeItem(DERVING_STORAGE_KEY);
  localStorage.removeItem(ARTICLE_META_KEY);
  localStorage.removeItem(FILENAME_KEY);
}

/** Create a new empty data file */
export function newFile(): void {
  localStorage.setItem(STORAGE_KEY, '{}');
  localStorage.setItem(ARTICLE_STORAGE_KEY, '{}');
  localStorage.setItem(DERVING_STORAGE_KEY, '{}');
  localStorage.removeItem(ARTICLE_META_KEY);
  localStorage.setItem(FILENAME_KEY, getDefaultName());
}