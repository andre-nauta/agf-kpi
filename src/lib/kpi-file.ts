import { WeekData } from './kpi-types';

const STORAGE_KEY = 'kpi-data';
const ARTICLE_INDEX_KEY = 'kpi-article-index';
const ARTICLE_PREFIX = 'kpi-art-';
const DERVING_STORAGE_KEY = 'kpi-derving-data';
const ARTICLE_META_KEY = 'kpi-article-meta';
const FILENAME_KEY = 'kpi-filename';

const SLIM_DERVING_KEYS = [
  'artikelNr', 'dagen', 'dervingStuks',
  'omzetStuks', 'dervingPercentage', 'totaalDervingExclBtw',
] as const;

/** Strip legacy fields from derving articles. */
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
        try {
          const text = reader.result as string;
          let parsed: any;
          try {
            parsed = JSON.parse(text);
          } catch (e) {
            throw new Error('Dit is geen geldig JSON-bestand. Controleer of het bestand niet beschadigd is.');
          }
          
          if (parsed.weekData) {
            // Eerst oude data wissen om ruimte te maken voor de nieuwe import
            closeFile();

            // 1. Basis KPI data
            localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed.weekData));
            
            // 2. Artikel data (Nieuwe stijl: verspreiden over meerdere keys)
            if (parsed.articleData) {
              const keys = Object.keys(parsed.articleData);
              localStorage.setItem(ARTICLE_INDEX_KEY, JSON.stringify(keys));
              keys.forEach(key => {
                // BELANGRIJK: Gebruik JSON.stringify om het object correct op te slaan!
                localStorage.setItem(ARTICLE_PREFIX + key, JSON.stringify(parsed.articleData[key]));
              });
            }

            // 3. Derving data
            if (parsed.dervingData) {
              const migrated = migrateDervingData(parsed.dervingData);
              localStorage.setItem(DERVING_STORAGE_KEY, JSON.stringify(migrated));
            }

            // 4. Meta data (Tags/Groepen)
            if (parsed.articleMeta) {
              localStorage.setItem(ARTICLE_META_KEY, JSON.stringify(parsed.articleMeta));
            }
            
            localStorage.setItem(FILENAME_KEY, file.name);
            const weekCount = Object.keys(parsed.weekData).length;
            resolve({ filename: file.name, weekCount });
          } else if (typeof parsed === 'object' && !Array.isArray(parsed)) {
            // Legacy fallback voor oude platte bestanden
            localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
            localStorage.setItem(FILENAME_KEY, file.name);
            resolve({ filename: file.name, weekCount: Object.keys(parsed).length });
          } else {
            throw new Error('Het bestand heeft een onbekend formaat.');
          }
        } catch (err: any) {
          if (err.name === 'QuotaExceededError' || err.message?.includes('Quota')) {
            reject(new Error('Browsergeheugen vol: Dit bestand is te groot om in te laden. Wis eventueel je browsergeschiedenis/data van deze site.'));
          } else {
            reject(err);
          }
        }
      };
      reader.onerror = () => reject(new Error('Kan bestand niet lezen van schijf.'));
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
  const dervingData = JSON.parse(localStorage.getItem(DERVING_STORAGE_KEY) || '{}');
  const articleMeta = JSON.parse(localStorage.getItem(ARTICLE_META_KEY) || 'null');
  
  const articleIndex = JSON.parse(localStorage.getItem(ARTICLE_INDEX_KEY) || '[]');
  const articleData: Record<string, any> = {};
  articleIndex.forEach((key: string) => {
    const data = localStorage.getItem(ARTICLE_PREFIX + key);
    if (data) articleData[key] = JSON.parse(data);
  });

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

/** Save as new file */
export function saveFileAs(): void {
  saveFile(getDefaultName());
}

/** Close current file (clear data) */
export function closeFile(): void {
  const articleIndex = JSON.parse(localStorage.getItem(ARTICLE_INDEX_KEY) || '[]');
  articleIndex.forEach((key: string) => localStorage.removeItem(ARTICLE_PREFIX + key));
  
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(ARTICLE_INDEX_KEY);
  localStorage.removeItem(DERVING_STORAGE_KEY);
  localStorage.removeItem(ARTICLE_META_KEY);
  localStorage.removeItem(FILENAME_KEY);
}

/** Create a new empty data file */
export function newFile(): void {
  closeFile();
  localStorage.setItem(STORAGE_KEY, '{}');
  localStorage.setItem(FILENAME_KEY, getDefaultName());
}