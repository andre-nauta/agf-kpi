import { WeekData } from './kpi-types';
import {
  saveArticleWeekDataAsync,
  clearAllArticleData,
  getAllArticleData,
} from './article-storage';
import { WeekArticleData, SALE_DAYS } from './article-types';
import { DERV_DAYS } from './derving-types';
import { DAYS } from './kpi-types';
import { replaceAllDervingData, exportDervingData } from './derving-storage';
import {
  clearAllWeather,
  decodeWeather,
  encodeWeatherCompact,
  getAllWeather,
  replaceAllWeather,
} from './weather-storage';
import { getAllEvents, replaceAllEvents } from './events-storage';
import { EventItem } from './events-types';
import { getAllArticleActies, clearAllArticleActies, saveArtikelActieOverrideAsync } from './article-actie-storage';
import { getArticleMetaFile, importArticleMeta, clearArticleMeta, upsertArticleMasterDataFromRows } from './article-meta-storage';
import { stripWeekData } from './article-enrichment';

const STORAGE_KEY = 'kpi-data';
const FILENAME_KEY = 'kpi-filename';

const FILE_VERSION = 9;

// ============ COMPACT ENCODING ============

function encodeWeekData(weekData: Record<string, any>): Record<string, any[]> {
  const out: Record<string, any[]> = {};
  for (const [k, w] of Object.entries(weekData || {})) {
    if (!w) continue;
    const days = DAYS.map(d => {
      const dd = w.days?.[d] || { omzet: 0, klanten: 0 };
      return [dd.omzet || 0, dd.klanten || 0];
    });
    out[k] = [w.year, w.week, days, w.weekOmzet || 0, w.dervingEuro || 0, w.dervingPercentage || 0];
  }
  return out;
}

function decodeWeekData(enc: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(enc || {})) {
    if (Array.isArray(v)) {
      const [year, week, days, weekOmzet, dervEuro, dervPct] = v as any[];
      const dayObj: any = {};
      DAYS.forEach((d, i) => {
        const dd = days?.[i] || [0, 0];
        dayObj[d] = { omzet: dd[0] || 0, klanten: dd[1] || 0 };
      });
      const wd: any = { year, week, days: dayObj };
      if (weekOmzet) wd.weekOmzet = weekOmzet;
      if (dervEuro) wd.dervingEuro = dervEuro;
      if (dervPct) wd.dervingPercentage = dervPct;
      out[k] = wd;
    } else {
      out[k] = v; // legacy already-decoded
    }
  }
  return out;
}

/** Compact encode: [artikelNr, prijs, dagen] — geen master data, geen totals */
function encodeArticleData(articleData: Record<string, any>): Record<string, any[]> {
  const out: Record<string, any[]> = {};
  for (const [k, wk] of Object.entries(articleData || {})) {
    if (!wk) continue;
    const arts = (wk.articles || []).map((a: any) => {
      const dagen = SALE_DAYS.map(d => {
        const dd = a.dagen?.[d] || { aantal: 0, omzet: 0 };
        return [dd.aantal || 0, dd.omzet || 0];
      });
      return [a.artikelNr, a.prijs || 0, dagen];
    });
    out[k] = [wk.year, wk.week, wk.dateRange || '', arts];
  }
  return out;
}

/**
 * Compact decode: ondersteunt zowel v9 (3-element: [artikelNr, prijs, dagen])
 * als v8 (9-element: [artikelNr, merk, omschrijving, inhoud, isWeighed, prijs, dagen, totaalAantal, totaalOmzet]).
 * Oude velden blijven beschikbaar voor migratie/verrijkking.
 */
function decodeArticleData(enc: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(enc || {})) {
    if (Array.isArray(v)) {
      const [year, week, dateRange, arts] = v as any[];
      const articles = (arts || []).map((a: any[]) => {
        // v9: [artikelNr, prijs, dagen]
        if (a.length === 3) {
          const dagen: any = {};
          SALE_DAYS.forEach((d, i) => {
            const dd = a[2]?.[i] || [0, 0];
            dagen[d] = { aantal: dd[0] || 0, omzet: dd[1] || 0 };
          });
          return { artikelNr: a[0], prijs: a[1] || 0, dagen };
        }
        // v8: [artikelNr, merk, omschrijving, inhoud, isWeighed, prijs, dagen, totaalAantal, totaalOmzet]
        const dagen: any = {};
        SALE_DAYS.forEach((d, i) => {
          const dd = a[6]?.[i] || [0, 0];
          dagen[d] = { aantal: dd[0] || 0, omzet: dd[1] || 0 };
        });
        return {
          artikelNr: a[0], merk: a[1] || '', omschrijving: a[2] || '', inhoud: a[3] || '',
          isWeighed: !!a[4], prijs: a[5] || 0, dagen,
          totaalAantal: a[7] || 0, totaalOmzet: a[8] || 0,
        };
      });
      out[k] = { year, week, dateRange, articles };
    } else {
      out[k] = v;
    }
  }
  return out;
}

function encodeDervingData(dervingData: Record<string, any>): Record<string, any[]> {
  const out: Record<string, any[]> = {};
  for (const [k, wk] of Object.entries(dervingData || {})) {
    if (!wk) continue;
    const arts = (wk.articles || []).map((a: any) => {
      const dagen = DERV_DAYS.map(d => a.dagen?.[d] || 0);
      return [
        a.artikelNr, dagen, a.dervingStuks || 0,
        a.omzetStuks || 0, a.dervingPercentage || 0, a.totaalDervingExclBtw || 0,
      ];
    });
    out[k] = [
      wk.year, wk.week, wk.dateRange || '', arts,
      wk.totaalDervingEuro || 0, wk.totaalOmzetStuks || 0, wk.totaalDervingStuks || 0,
    ];
  }
  return out;
}

function decodeDervingData(enc: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(enc || {})) {
    if (Array.isArray(v)) {
      const [year, week, dateRange, arts, totEuro, totOmzS, totDervS] = v as any[];
      const articles = (arts || []).map((a: any[]) => {
        const dagen: any = {};
        DERV_DAYS.forEach((d, i) => { dagen[d] = a[1]?.[i] || 0; });
        return {
          artikelNr: a[0], dagen,
          dervingStuks: a[2] || 0, omzetStuks: a[3] || 0,
          dervingPercentage: a[4] || 0, totaalDervingExclBtw: a[5] || 0,
        };
      });
      out[k] = {
        year, week, dateRange, articles,
        totaalDervingEuro: totEuro || 0,
        totaalOmzetStuks: totOmzS || 0,
        totaalDervingStuks: totDervS || 0,
      };
    } else {
      out[k] = v;
    }
  }
  return out;
}

/** Get the currently loaded filename */
export function getLoadedFilename(): string | null {
  return localStorage.getItem(FILENAME_KEY);
}

/** Check if a data file is currently loaded */
export function hasLoadedFile(): boolean {
  return !!localStorage.getItem(FILENAME_KEY);
}

/** Open a JSON file from disk and load into localStorage */
export function openFile(): Promise<{ filename: string; weekCount: number }> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) { reject(new Error('Geen bestand geselecteerd')); return; }
      const reader = new FileReader();
      reader.onload = async () => {
        const text = reader.result as string;
        let parsed: any;
        try {
          parsed = JSON.parse(text);
        } catch (err: any) {
          reject(new Error('Ongeldig JSON-bestand: ' + (err?.message || 'kan niet parsen')));
          return;
        }
        try {
          // Support old (just weekData), v2 (with articles), v3 (with derving)
          // New v9+ uses 'version' instead of 'v'
          const isCompact = (parsed.v && parsed.v >= 5) || (parsed.version && parsed.version >= 9);
          const version = parsed.v || parsed.version || 1;

          if (parsed.weekData && (parsed.articleData || parsed.dervingData)) {
            const weekData = isCompact ? decodeWeekData(parsed.weekData) : parsed.weekData;
            const articleData = parsed.articleData
              ? (isCompact ? decodeArticleData(parsed.articleData) : parsed.articleData)
              : null;
            const dervingData = parsed.dervingData
              ? (isCompact ? decodeDervingData(parsed.dervingData) : parsed.dervingData)
              : null;
            // weekData blijft klein → localStorage prima
            localStorage.setItem(STORAGE_KEY, JSON.stringify(weekData));

            // Wis bestaande artikeldata (IDB) om stale data te voorkomen.
            await clearAllArticleData();

            // 1. Import articleMeta eerst (bevat nieuwe master data in v9)
            if (parsed.articleMeta) {
              importArticleMeta(JSON.stringify(parsed.articleMeta));
            } else if (version < 6) {
              clearArticleMeta();
            }

            // 2. Verwerk articleWeeks: upsert master data van oude rijen → meta,
            //    vervolgens compacter opslaan (saveArticleWeekDataAsync stript automatisch)
            if (articleData) {
              for (const key of Object.keys(articleData)) {
                const wk = articleData[key] as WeekArticleData;
                if (wk && typeof wk.year === 'number' && typeof wk.week === 'number') {
                  // Upsert master data uit eventuele oude weekrijen (vult alleen ontbrekende velden)
                  upsertArticleMasterDataFromRows(wk.articles);
                  await saveArticleWeekDataAsync(wk);
                }
              }
            }
            if (dervingData) {
              const migrated = migrateDervingData(dervingData);
              await replaceAllDervingData(migrated);
            }
            // Weerdata (optioneel, vanaf v6).
            if (parsed.weatherData) {
              replaceAllWeather(decodeWeather(parsed.weatherData));
            } else {
              clearAllWeather();
            }
            // Events (v7+). Ontbreekt in oudere bestanden ⇒ leeg.
            if (Array.isArray(parsed.events)) {
              replaceAllEvents(parsed.events as EventItem[]);
            } else {
              replaceAllEvents([]);
            }
            // Actie-overrides (v8+). Ontbreekt in oudere bestanden ⇒ leeg.
            if (parsed.actieData && typeof parsed.actieData === 'object') {
              const actiePromises: Promise<void>[] = [];
              for (const [key, value] of Object.entries(parsed.actieData)) {
                if (typeof value === 'string' && ['none', 'week', 'weekend', 'weekend-nieuwsbrief', 'eigen-actie'].includes(value)) {
                  const [yearStr, weekStr, artikelNr] = key.split('-');
                  if (yearStr && weekStr && artikelNr) {
                    actiePromises.push(saveArtikelActieOverrideAsync(artikelNr, parseInt(yearStr), parseInt(weekStr), value as any));
                  }
                }
              }
              await Promise.all(actiePromises);
            } else {
              await clearAllArticleActies();
            }
            localStorage.setItem(FILENAME_KEY, file.name);
            const weekCount = Object.keys(weekData).length;
            resolve({ filename: file.name, weekCount });
          } else if (typeof parsed === 'object' && !Array.isArray(parsed)) {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
            localStorage.setItem(FILENAME_KEY, file.name);
            resolve({ filename: file.name, weekCount: Object.keys(parsed).length });
          } else {
            reject(new Error('Ongeldig formaat'));
          }
        } catch (err: any) {
          const msg = err?.name === 'QuotaExceededError' || /quota/i.test(err?.message || '')
            ? 'Browsergeheugen vol bij laden. Wis je browserdata of gebruik een ander apparaat.'
            : 'Kan bestand niet opslaan: ' + (err?.message || 'onbekende fout');
          reject(new Error(msg));
        }
      };
      reader.onerror = () => reject(new Error('Kan bestand niet lezen'));
      reader.readAsText(file);
    };
    input.click();
  });
}

function getDefaultName() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `agf-data-${dateStr}-${hours}${minutes}.json`
}

/** Save current data to a downloadable JSON file */
export function saveFile(filename?: string): void {
  const weekData = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  const articleMeta = getArticleMetaFile();

  // Artikel- en dervingsdata staan nu in IndexedDB / in-memory cache.
  // Strip zorgt dat zelfs niet-gemigreerde cache-data compact wordt geëxporteerd.
  const allArticleData = getAllArticleData();
  const compactArticleData = stripWeekData(allArticleData);

  // Lees dervingdata uit de in-memory cache van derving-storage via export.
  let dervingData: Record<string, any> = {};
  try { dervingData = JSON.parse(exportDervingData()); } catch {}

  const allActies = getAllArticleActies();

  const combined: any = {
    v: FILE_VERSION,
    version: FILE_VERSION,
    weekData: encodeWeekData(weekData),
    articleData: encodeArticleData(compactArticleData),
    dervingData: encodeDervingData(dervingData),
    weatherData: exportWeatherCompact(),
    actieData: Object.keys(allActies).length > 0 ? allActies : undefined,
  };
  if (articleMeta.meta) combined.articleMeta = articleMeta;
  const events = getAllEvents();
  if (events.length > 0) combined.events = events;
  const name = filename || localStorage.getItem(FILENAME_KEY) || getDefaultName();
  // Compact: één JSON-regel, geen pretty printing
  const blob = new Blob([JSON.stringify(combined)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}


/** Save as new file (prompts different name) */
export function saveFileAs(): void {
  saveFile(getDefaultName());
}

/** Close the current file (clear data) */
export function closeFile(): void {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(FILENAME_KEY);
  // Wis IDB data
  clearAllArticleData();
  clearAllArticleActies();
  clearArticleMeta();
  replaceAllDervingData({});
  clearAllWeather();
  replaceAllEvents([]);
}

/** Create a new empty data file */
export function newFile(): void {
  localStorage.setItem(STORAGE_KEY, '{}');
  localStorage.removeItem(FILENAME_KEY);
  clearArticleMeta();
  clearAllArticleData();
  clearAllArticleActies();
  replaceAllDervingData({});
  clearAllWeather();
  replaceAllEvents([]);
}
