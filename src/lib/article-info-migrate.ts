import { getAllArticleData, slimStoredWeekRows } from './article-storage';
import { WeekArticleData } from './article-types';
import { upsertArticleInfoBulk } from './article-meta-storage';
import { deriveArticleInfo } from './article-info-derive';

const MIGRATED_FLAG = 'article-info-migrated';

/** Kopieer de statische artikelinfo uit de huidige weekdata naar meta.
 *  Idempotent. Geeft het aantal artikelen waarvoor info is afgeleid. */
export function syncArticleInfoFromWeeks(source?: Record<string, WeekArticleData> | null): number {
  const derived = deriveArticleInfo(source ?? getAllArticleData());
  const entries = Object.entries(derived).map(([artikelNr, info]) => ({ artikelNr, info }));
  if (!entries.length) return 0;
  upsertArticleInfoBulk(entries);
  return entries.length;
}

/** Eénmalig (per toestel) de bestaande weekdata naar meta kopiëren.
 *  Draait bij app-start, nádat beide caches geladen zijn. Faalt hij,
 *  dan gebeurt er niets en werkt de app gewoon verder. */
export async function migrateArticleInfoToMeta(): Promise<number> {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(MIGRATED_FLAG) === '1') return 0;
    const n = syncArticleInfoFromWeeks();
    if (typeof localStorage !== 'undefined') localStorage.setItem(MIGRATED_FLAG, '1');
    return n;
  } catch (e) {
    console.error('Migratie artikelinfo naar meta mislukt', e);
    return 0;
  }
}

const SLIMMED_FLAG = 'article-info-slimmed';

/** Eenmalig (per toestel) oude weekrijen in IndexedDB slank maken (stap 8).
 *  Draait pas ná de meta-migratie, zodat de artikelinfo al veilig in meta staat. */
export async function slimStoredWeekRowsOnce(): Promise<number> {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(SLIMMED_FLAG) === '1') return 0;
    // Veiligheidsgordel: alléén opschonen als de migratie naar meta is gelukt
    // (vlag gezet), zodat er nooit artikelinfo verloren kan gaan.
    if (typeof localStorage !== 'undefined' && localStorage.getItem(MIGRATED_FLAG) !== '1') return 0;
    const n = await slimStoredWeekRows();
    if (typeof localStorage !== 'undefined') localStorage.setItem(SLIMMED_FLAG, '1');
    return n;
  } catch (e) {
    console.error('Opschonen weekrijen mislukt', e);
    return 0;
  }
}
