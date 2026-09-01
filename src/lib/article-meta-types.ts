export const BESTELGROEPEN = [
  'AGF DC',
  'Maaltijden DC',
  'Heemskerk',
  'Fruity Pack',
  'Extern',
] as const;
export type Bestelgroep = typeof BESTELGROEPEN[number];

export const DEFAULT_TAGS = [
  'Fruit',
  'Appels',
  'Verspakket',
  'Rungis',
  'Heezen',
  'Panklaar',
] as const;

export interface ArticleMeta {
  artikelNr: string;
  bestelgroep?: Bestelgroep | null;
  tags?: string[];
  /** Custom productnaam, overschrijft de PDF-omschrijving in tabellen */
  naamOverride?: string;
  /** Handmatige override voor actie-status: true = altijd actie, false = nooit actie, undefined = auto-detectie */
  isActie?: boolean;
}

export interface ArticleMetaFile {
  /** key = artikelNr */
  meta: Record<string, ArticleMeta>;
  /** Volledige lijst beschikbare tags (incl. eigen toegevoegde) */
  tags: string[];
}