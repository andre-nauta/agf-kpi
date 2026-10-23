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

  // Nieuw: vaste gegevens uit de verkoop-PDF
  merk?: string;
  omschrijving?: string;
  inhoud?: string;
  isWeighed?: boolean;

  // Bestond al
  bestelgroep?: Bestelgroep | null;
  tags?: string[];
  /** Custom productnaam, overschrijft de PDF-omschrijving in tabellen */
  naamOverride?: string;
}

export interface ArticleMetaFile {
  /** key = artikelNr */
  meta: Record<string, ArticleMeta>;
  /** Volledige lijst beschikbare tags (incl. eigen toegevoegde) */
  tags: string[];
}
