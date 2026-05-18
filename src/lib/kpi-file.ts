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