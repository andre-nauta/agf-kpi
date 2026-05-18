import { dbSet, dbClearAll, dbGet } from './local-db';

const FILENAME_KEY = 'kpi-filename';
const ARTICLE_META_LOCAL_KEY = 'kpi-article-meta';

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

          // Stap 2: Sla KPI week data op
          await dbSet('kpi', 'all_weeks', parsed.weekData);
          
          // Importeer de metadata (productnamen die uit PDF's kwamen)
          if (parsed.articleMetadata) {
            await dbSet('meta', 'metadata', parsed.articleMetadata);
          }

          // Importeer de verkoopcijfers per week
          if (parsed.articleData) {
            for (const [key, week] of Object.entries(parsed.articleData)) {
              await dbSet('articles', key, week);
            }
            const index = Object.keys(parsed.articleData).filter(k => k.includes('-W'));
            await dbSet('articles', 'index', index);
          }

          // Importeer derving
          if (parsed.dervingData) await dbSet('derving', 'all_weeks', parsed.dervingData);
          
          // Importeer artikel_meta (handmatige tags, bestelgroepen, naam overrides)
          if (parsed.articleMeta) {
            await dbSet('meta', 'article_meta', parsed.articleMeta);
            // Ook synchroniseren naar localStorage omdat de storage-lib daar momenteel nog op vertrouwt
            localStorage.setItem(ARTICLE_META_LOCAL_KEY, JSON.stringify(parsed.articleMeta));
          }

          localStorage.setItem(FILENAME_KEY, file.name);
          resolve({ filename: file.name, weekCount: Object.keys(parsed.weekData).length });
        } catch (err) {
          console.error(err);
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
  
  // Haal artikel meta op uit localStorage (meest up-to-date voor handmatige wijzigingen)
  const articleMetaRaw = localStorage.getItem(ARTICLE_META_LOCAL_KEY);
  const articleMeta = articleMetaRaw ? JSON.parse(articleMetaRaw) : {};
  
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
    articleMetadata,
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