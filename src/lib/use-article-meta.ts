import { useEffect, useState, useCallback } from 'react';
import { getArticleMetaFile } from './article-meta-storage';
import { ArticleMetaFile } from './article-meta-types';

/** Subscribes to article-meta-changed events so any consumer re-renders. */
export function useArticleMetaFile(): ArticleMetaFile {
  const [file, setFile] = useState<ArticleMetaFile>(() => getArticleMetaFile());

  const refresh = useCallback(() => setFile(getArticleMetaFile()), []);

  useEffect(() => {
    const handler = () => refresh();
    window.addEventListener('article-meta-changed', handler);
    window.addEventListener('storage', handler);
    return () => {
      window.removeEventListener('article-meta-changed', handler);
      window.removeEventListener('storage', handler);
    };
  }, [refresh]);

  return file;
}

/** Returns true if article passes the current filters. */
export function matchesArticleFilter(
  artikelNr: string,
  meta: ArticleMetaFile['meta'],
  bestelgroepFilter: string,    // '' = alle, '__none__' = geen bestelgroep
  tagFilter: string,             // '' = alle
): boolean {
  const m = meta[artikelNr];
  if (bestelgroepFilter) {
    if (bestelgroepFilter === '__none__') {
      if (m?.bestelgroep) return false;
    } else {
      if (!m || m.bestelgroep !== bestelgroepFilter) return false;
    }
  }
  if (tagFilter) {
    if (tagFilter === '__none__') {
      if (m?.tags && m.tags.length > 0) return false;
    } else {
      if (!m?.tags?.includes(tagFilter)) return false;
    }
  }
  return true;
}