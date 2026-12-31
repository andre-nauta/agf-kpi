export const BESTELGROEPEN = [
  'AGF DC',
  'Maaltijden DC',
  'Heemskerk',
  'Fruity Pack',
  'Extern',
] as const;
export type Bestelgroep = typeof BESTELGROEPEN[number];

export const BESTELGROEP_KLEUREN: Record<string, string> = {
  'AGF DC': 'hsl(220 70% 45%)',
  'Maaltijden DC': 'hsl(160 60% 42%)',
  'Heemskerk': 'hsl(35 90% 55%)',
  'Fruity Pack': 'hsl(350 65% 55%)',
  'Extern': 'hsl(280 55% 55%)',
  'Zonder bestelgroep': 'hsl(220 10% 60%)',
  'Onbekend': 'hsl(220 10% 60%)',
};

export function bestelgroepKleur(naam: string): string {
  return BESTELGROEP_KLEUREN[naam] || BESTELGROEP_KLEUREN['Onbekend'];
}

export const DEFAULT_TAGS = [
  'Fruit',
  'Appels',
  'Verspakket',
  'Rungis',
  'Heezen',
  'Panklaar',
] as const;

/**
 * Statische artikelgegevens, per artikelNr 1x bewaard in de meta store
 * (genormaliseerd uit de weekdata; stap 2 van de normalisatie).
 * Lege/onbekende velden blijven weg, zodat oudere weken als fallback kunnen dienen.
 */
export interface ArticleInfo {
  merk?: string;
  omschrijving?: string;
  inhoud?: string;
  isWeighed?: boolean;
}

export interface ArticleMeta extends ArticleInfo {
  artikelNr: string;
  bestelgroep?: Bestelgroep | null;
  tags?: string[];
  /** Custom productnaam, overschrijft de PDF-omschrijving in tabellen */
  naamOverride?: string;
  /** Dit artikelnummer is opgegaan in dit (nieuwere) nummer: zelfde product. */
  opvolgdDoor?: string;
}

export interface ArticleMetaFile {
  /** key = artikelNr */
  meta: Record<string, ArticleMeta>;
  /** Volledige lijst beschikbare tags (incl. eigen toegevoegde) */
  tags: string[];
}