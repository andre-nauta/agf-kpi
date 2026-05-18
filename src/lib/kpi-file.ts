import { dbSet, dbClearAll, dbGet } from './local-db';
import { saveArticleWeekData } from './article-storage';

const FILENAME_KEY = 'kpi-filename';

export function getLoadedFilename(): string | null {
  return localStorage.getItem(FILENAME_KEY);
}

export async function openFile(): Promise<{ filename: string; weekCount: number }> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(reader.result as string);
          if (!parsed.weekData) throw new Error('Geen geldige data');

          // Stap 1: Wis de database en localStorage
          await dbClearAll();
          localStorage.clear();

          // Stap 2: Sla alles op in IndexedDB
          await dbSet('kpi', 'all_weeks', parsed.weekData);
          
          // Importeer de metadata als die aanwezig is
          if (parsed.articleMetadata) {
            await dbSet('meta', 'metadata', parsed.articleMetadata);
          }

          // Importeer de artikelen (deze zijn nu al slim in nieuwe bestanden)
          if (parsed.articleData) {
            for (const [key, week] of Object.entries(parsed.articleData)) {
              await dbSet('articles', key, week);
            }
            // Herstel de index
            const index = Object.keys(parsed.articleData);
            await dbSet('articles', 'index', index);
          }

          if (parsed.dervingData) await dbSet('derving', 'all_weeks', parsed.dervingData);
          if (parsed.articleMeta) await dbSet('meta', 'article_meta', parsed.articleMeta);

          localStorage.setItem(FILENAME_KEY, file.name);
          resolve({ filename: file.name, weekCount: Object.keys(parsed.weekData).length });
        } catch (err) {
          reject(new Error('Kon bestand niet inladen. Is het bestand beschadigd?'));
        }
      };
      reader.readAsText(file);
    };
    input.click();
  });
}

export async function saveFile(): Promise<void> {
  const weekData = await dbGet('kpi', 'all_weeks') || {};
  const dervingData = await dbGet('derving', 'all_weeks') || {};
  const articleMeta = await dbGet('meta', 'article_meta') || {};
  const articleMetadata = await dbGet('meta', 'metadata') || {};
  
  const index = await dbGet('articles', 'index') || [];
  const articleData: Record<string, any> = {};
  
  for (const key of index) {
    const slim = await dbGet('articles', key);
    if (slim) articleData[key] = slim;
  }

  const combined = { 
    weekData, 
    articleData, 
    articleMetadata, // Sla de centrale lijst apart op
    dervingData, 
    articleMeta 
  };
  
  const blob = new Blob([JSON.stringify(combined)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = localStorage.getItem(FILENAME_KEY) || 'agf-data.json';
  a.click();
}

export async function saveFileAs(): Promise<void> {
  await saveFile();
}

export async function newFile(): Promise<void> {
  await dbClearAll();
  localStorage.clear();
  localStorage.setItem(FILENAME_KEY, 'agf-data-nieuw.json');
}