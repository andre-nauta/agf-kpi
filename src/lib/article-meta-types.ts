export interface Bestelgroep {
  id: string;
  naam: string;
}

export interface TagNode {
  id: string;
  label: string;
  parentId: string | null;
  children?: TagNode[];
}

export interface ArticleMeta {
  artikelNr: string;
  bestelgroep?: Bestelgroep | null;
  tagIds?: string[];
  naamOverride?: string;
}

export interface ArticleMetaFile {
  meta: Record<string, ArticleMeta>;
  tags: TagNode[];
}

export const BESTELGROEPEN: Bestelgroep[] = [
  { id: 'bg1', naam: 'Groep A' },
  { id: 'bg2', naam: 'Groep B' },
  { id: 'bg3', naam: 'Groep C' },
];
