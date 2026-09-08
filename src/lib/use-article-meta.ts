import { useState, useEffect, useCallback } from 'react';
import {
  loadArticleMetaFile,
  getAllTags,
  getAllArticles,
  addTagNode,
  deleteTagNode,
  renameTagNode,
  moveTagNode,
  setArticleTagIds,
  updateArticleMeta,
  addArticle,
  removeArticle,
  getArticleMeta,
  getArticleLeafTagIds,
} from './article-meta-storage';
import {
  buildTree,
  getDescendantIds,
  isLeafNode,
  getLeafNodes,
  getLeafDescendantIds,
} from './tag-tree-utils';
import { ArticleMeta, ArticleMetaFile, TagNode, Bestelgroep } from './article-meta-types';

export function useArticleMeta() {
  const [file, setFile] = useState<ArticleMetaFile | null>(null);
  const [loading, setLoading] = useState(true);

  // Load data on mount
  useEffect(() => {
    const loaded = loadArticleMetaFile();
    setFile(loaded);
    setLoading(false);
  }, []);

  const refresh = useCallback(() => {
    const loaded = loadArticleMetaFile();
    setFile(loaded);
  }, []);

  // CRUD operations
  const addTag = useCallback((parentId: string | null, label: string): TagNode | null => {
    if (!file) return null;
    const newNode = addTagNode(file, parentId, label);
    refresh();
    return newNode;
  }, [file, refresh]);

  const deleteTag = useCallback((nodeId: string): void => {
    if (!file) return;
    deleteTagNode(file, nodeId);
    refresh();
  }, [file, refresh]);

  const renameTag = useCallback((nodeId: string, newLabel: string): void => {
    if (!file) return;
    renameTagNode(file, nodeId, newLabel);
    refresh();
  }, [file, refresh]);

  const moveTag = useCallback((nodeId: string, newParentId: string | null): void => {
    if (!file) return;
    moveTagNode(file, nodeId, newParentId);
    refresh();
  }, [file, refresh]);

  const setTags = useCallback((artikelNr: string, tagIds: string[]): void => {
    if (!file) return;
    setArticleTagIds(file, artikelNr, tagIds);
    refresh();
  }, [file, refresh]);

  const updateMeta = useCallback((artikelNr: string, updates: Partial<ArticleMeta>): void => {
    if (!file) return;
    updateArticleMeta(file, artikelNr, updates);
    refresh();
  }, [file, refresh]);

  const addArtikel = useCallback((artikelNr: string): void => {
    if (!file) return;
    addArticle(file, artikelNr);
    refresh();
  }, [file, refresh]);

  const removeArtikel = useCallback((artikelNr: string): void => {
    if (!file) return;
    removeArticle(file, artikelNr);
    refresh();
  }, [file, refresh]);

  // Derived data
  const tags = file ? getAllTags(file) : [];
  const tree = buildTree(tags);
  const articles = file ? getAllArticles(file) : [];
  const leafNodes = getLeafNodes(tags);

  // Get all descendant tag IDs for a set of selected node IDs
  const getSelectedTagIds = useCallback((selectedNodeIds: string[]): string[] => {
    if (!file) return [];
    return getLeafDescendantIds(file.tags, selectedNodeIds);
  }, [file]);

  // Check if an article matches the filter
  const matchesArticleFilter = useCallback((
    article: ArticleMeta,
    filters: {
      searchQuery?: string;
      selectedBestelgroepIds?: string[];
      selectedTagNodeIds?: string[];
    }
  ): boolean => {
    // Search filter
    if (filters.searchQuery) {
      const q = filters.searchQuery.toLowerCase();
      const matchArtikelNr = article.artikelNr.toLowerCase().includes(q);
      const matchNaam = article.naamOverride?.toLowerCase().includes(q);
      if (!matchArtikelNr && !matchNaam) return false;
    }

    // Bestelgroep filter
    if (filters.selectedBestelgroepIds && filters.selectedBestelgroepIds.length > 0) {
      if (!article.bestelgroep || !filters.selectedBestelgroepIds.includes(article.bestelgroep.id)) {
        return false;
      }
    }

    // Tag filter - if no tags selected, show all
    if (filters.selectedTagNodeIds && filters.selectedTagNodeIds.length > 0) {
      const articleTagIds = article.tagIds || [];
      const allSelectedLeafIds = getLeafDescendantIds(tags, filters.selectedTagNodeIds);
      const hasOverlap = articleTagIds.some(id => allSelectedLeafIds.includes(id));
      if (!hasOverlap) return false;
    }

    return true;
  }, [tags]);

  return {
    file,
    loading,
    tags,
    tree,
    articles,
    leafNodes,
    refresh,
    addTag,
    deleteTag,
    renameTag,
    moveTag,
    setTags,
    updateMeta,
    addArtikel,
    removeArtikel,
    getSelectedTagIds,
    matchesArticleFilter,
    getArticleMeta,
    getArticleLeafTagIds,
  };
}