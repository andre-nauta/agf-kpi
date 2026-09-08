import { v4 as uuidv4 } from 'uuid';
import { ArticleMeta, ArticleMetaFile, TagNode, Bestelgroep } from './article-meta-types';
import { buildTree, getDescendantIds, isLeafNode } from './tag-tree-utils';

const STORAGE_KEY = 'article-meta';

function getDefaultFile(): ArticleMetaFile {
  return {
    meta: {},
    tags: [],
  };
}

function loadFile(): ArticleMetaFile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Failed to load article meta from localStorage', e);
  }
  return getDefaultFile();
}

function saveFile(file: ArticleMetaFile) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(file));
}

/**
 * Migrate old flat tag format to new nested TagNode format.
 * Old tags: string[] → each becomes a root TagNode with parentId: null
 * Old meta.tags: string[] → converted to tagIds: string[]
 */
function migrateToNestedTags(file: ArticleMetaFile): ArticleMetaFile {
  let changed = false;

  // Migrate tags from string[] to TagNode[]
  if (file.tags && file.tags.length > 0 && typeof file.tags[0] === 'string') {
    const oldTags = file.tags as unknown as string[];
    file.tags = oldTags.map(label => ({
      id: uuidv4(),
      label,
      parentId: null,
    }));
    changed = true;
  }

  // Migrate meta tags from string[] to tagIds: string[]
  Object.keys(file.meta).forEach(artikelNr => {
    const meta = file.meta[artikelNr];
    if (meta && 'tags' in meta && Array.isArray((meta as any).tags)) {
      const oldTags = (meta as any).tags as string[];
      (meta as ArticleMeta).tagIds = oldTags;
      delete (meta as any).tags;
      changed = true;
    }
  });

  if (changed) {
    saveFile(file);
  }

  return file;
}

/** Find a tag node by ID */
export function getTagNode(nodes: TagNode[], id: string): TagNode | undefined {
  return nodes.find(n => n.id === id);
}

/** Get all tags as a flat array */
export function getAllTags(file: ArticleMetaFile): TagNode[] {
  return file.tags;
}

/** Add a new tag node under a parent */
export function addTagNode(file: ArticleMetaFile, parentId: string | null, label: string): TagNode {
  const newNode: TagNode = {
    id: uuidv4(),
    label,
    parentId,
  };
  file.tags.push(newNode);
  saveFile(file);
  return newNode;
}

/** Delete a tag node and all its descendants, unlink from articles */
export function deleteTagNode(file: ArticleMetaFile, nodeId: string): void {
  const descendantIds = getDescendantIds(file.tags, nodeId);
  const idsToDelete = [nodeId, ...descendantIds];

  // Remove tags from all articles
  Object.keys(file.meta).forEach(artikelNr => {
    const meta = file.meta[artikelNr];
    if (meta.tagIds) {
      meta.tagIds = meta.tagIds.filter(id => !idsToDelete.includes(id));
    }
  });

  // Remove nodes from the tree
  file.tags = file.tags.filter(n => !idsToDelete.includes(n.id));
  saveFile(file);
}

/** Rename a tag node */
export function renameTagNode(file: ArticleMetaFile, nodeId: string, newLabel: string): void {
  const node = getTagNode(file.tags, nodeId);
  if (node) {
    node.label = newLabel;
    saveFile(file);
  }
}

/** Move a tag node to a new parent */
export function moveTagNode(file: ArticleMetaFile, nodeId: string, newParentId: string | null): void {
  // Prevent moving a node into its own descendant
  const descendants = getDescendantIds(file.tags, nodeId);
  if (descendants.includes(newParentId)) {
    console.error('Cannot move a node into its own descendant');
    return;
  }

  const node = getTagNode(file.tags, nodeId);
  if (node) {
    node.parentId = newParentId;
    saveFile(file);
  }
}

/** Set tag IDs for an article (leaf-node IDs only) */
export function setArticleTagIds(file: ArticleMetaFile, artikelNr: string, tagIds: string[]): void {
  if (!file.meta[artikelNr]) {
    file.meta[artikelNr] = { artikelNr };
  }
  file.meta[artikelNr].tagIds = tagIds;
  saveFile(file);
}

/** Get article meta */
export function getArticleMeta(file: ArticleMetaFile, artikelNr: string): ArticleMeta | undefined {
  return file.meta[artikelNr];
}

/** Update article meta */
export function updateArticleMeta(file: ArticleMetaFile, artikelNr: string, updates: Partial<ArticleMeta>): void {
  if (!file.meta[artikelNr]) {
    file.meta[artikelNr] = { artikelNr };
  }
  Object.assign(file.meta[artikelNr], updates);
  saveFile(file);
}

/** Add a new article */
export function addArticle(file: ArticleMetaFile, artikelNr: string): void {
  if (!file.meta[artikelNr]) {
    file.meta[artikelNr] = { artikelNr };
    saveFile(file);
  }
}

/** Remove an article */
export function removeArticle(file: ArticleMetaFile, artikelNr: string): void {
  delete file.meta[artikelNr];
  saveFile(file);
}

/** Load file with migration */
export function loadArticleMetaFile(): ArticleMetaFile {
  const file = loadFile();
  return migrateToNestedTags(file);
}

/** Get all articles sorted by artikelNr */
export function getAllArticles(file: ArticleMetaFile): ArticleMeta[] {
  return Object.values(file.meta).sort((a, b) => a.artikelNr.localeCompare(b.artikelNr));
}

/** Get leaf tag IDs for an article */
export function getArticleLeafTagIds(file: ArticleMetaFile, artikelNr: string): string[] {
  const meta = file.meta[artikelNr];
  if (!meta || !meta.tagIds) return [];

  // Filter to only leaf nodes
  return meta.tagIds.filter(id => isLeafNode(file.tags, id));
}
