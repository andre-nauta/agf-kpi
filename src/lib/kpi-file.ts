import { WeekData } from './kpi-types';
import {
  saveArticleWeekDataAsync,
  clearAllArticleData,
  getAllArticleData,
} from './article-storage';
import { WeekArticleData } from './article-types';
import { DERV_DAYS } from './derving-types';
import { DAYS } from './kpi-types';
import { replaceAllDervingData, exportDervingData } from './derving-storage';
import {
  clearAllWeather,
  decodeWeather,
  encodeWeather,
  exportWeatherCompact,
  getAllWeather,
  replaceAllWeather,
} from './weather-storage';
import { getAllEvents, replaceAllEvents } from './events-storage';
import { EventItem } from './events-types';
import { getAllArticleActies, clearAllArticleActies, saveArtikelActieOverrideAsync } from './article-actie-storage';
import { getAllOos, clearAllOos, replaceAllOos } from './oos-storage';
import { getArticleMetaFile, importArticleMeta, clearArticleMeta } from './article-meta-storage';
import { syncArticleInfoFromWeeks } from './article-info-migrate';
import { gzipAvailable, gzipString, gunzipToString, isGzip } from './gzip-file';

const STORAGE_KEY = 'kpi-data';
const FILENAME_KEY = 'kpi-filename';

const FILE_VERSION = 9;

// ============ COMPACT ENCODING ============
// Reduces file size by replacing repeated keys (omzet/klanten/maandag/...) with arrays.
// Day order = DAYS (ma..za) and DERV_DAYS (ma..za).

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

function encodeArticleData(articleData: Record<string, any>): Record<string, any[]> {
  const out: Record<string, any[]> = {};
  for (const [k, wk] of Object.entries(articleData || {})) {
    if (!wk) continue;
    const arts = (wk.articles || []).map((a: any) => {
      const dagen = DAYS.map(d => {
        const dd = a.dagen?.[d] || { aantal: 0, omzet: 0 };
        return [dd.aantal || 0, dd.omzet || 0];
      });
      // v9: statische velden (merk/omschrijving/inhoud/isWeighed) staan in
      // articleMeta en niet meer per rij. prijs blijft per week (historisch).
      return [
        a.artikelNr, a.prijs || 0, dagen,
        a.totaalAantal || 0, a.totaalOmzet || 0,
      ];
    });
    out[k] = [wk.year, wk.week, wk.dateRange || '', arts];
  }
  return out;
}

function decodeArticleData(enc: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(enc || {})) {
    if (Array.isArray(v)) {
      const [year, week, dateRange, arts] = v as any[];
      const articles = (arts || []).map((a: any[]) => {
        // v8 en ouder: [artikelNr, merk, omschrijving, inhoud, isWeighed, prijs, dagen, totaalAantal, totaalOmzet]
        // v9: [artikelNr, prijs, dagen, totaalAantal, totaalOmzet] (statische velden in articleMeta)
        const legacy = a.length >= 9;
        const dagenIdx = legacy ? 6 : 2;
        const dagen: any = {};
        DAYS.forEach((d, i) => {
          const dd = a[dagenIdx]?.[i] || [0, 0];
          dagen[d] = { aantal: dd[0] || 0, omzet: dd[1] || 0 };
        });
        if (legacy) {
          return {
            artikelNr: a[0], merk: a[1] || '', omschrijving: a[2] || '', inhoud: a[3] || '',
            isWeighed: !!a[4], prijs: a[5] || 0, dagen,
            totaalAantal: a[7] || 0, totaalOmzet: a[8] || 0,
          };
        }
        return {
          artikelNr: a[0], prijs: a[1] || 0, dagen,
          totaalAantal: a[3] || 0, totaalOmzet: a[4] || 0,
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

const SLIM_DERVING_KEYS = [
  'artikelNr', 'dagen', 'dervingStuks',
  'omzetStuks', 'dervingPercentage', 'totaalDervingExclBtw',
] as const;

/** Strip legacy fields (merk, omschrijving, inhoud, prijzen, classificatie) from
 *  derving articles. These are now joined on artikelNr from articleData at render time. */
function migrateDervingData(dervingData: any): any {
  if (!dervingData || typeof dervingData !== 'object') return dervingData;
  for (const wkKey of Object.keys(dervingData)) {
    const wk = dervingData[wkKey];
    if (!wk || !Array.isArray(wk.articles)) continue;
    wk.articles = wk.articles.map((a: any) => {
      const slim: any = {};
      for (const k of SLIM_DERVING_KEYS) if (k in a) slim[k] = a[k];
      return slim;
    });
  }
  return dervingData;
}

/** Get the currently loaded filename */
export function getLoadedFilename(): string | null {
  return localStorage.getItem(FILENAME_KEY);
}

/** Check if a data file is currently loaded */
export function hasLoadedFile(): boolean {
  return !!localStorage.getItem(FILENAME_KEY);
}

/** Open a data file (.json of .json.gz) from disk and load into storage */
export function openFile(): Promise<{ filename: string; weekCount: number }> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,.json.gz,.gz';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) { reject(new Error('Geen bestand geselecteerd')); return; }
      const reader = new FileReader();
      reader.onload = async () => {
        // Herken gzip aan het magic number (1f 8b), niet aan de bestandsnaam:
        // zo werken zowel .json.gz als gewone .json, hoe het bestand ook heet.
        const bytes = new Uint8Array(reader.result as ArrayBuffer);
        let text: string;
        try {
          text = isGzip(bytes) ? await gunzipToString(bytes) : new TextDecoder().decode(bytes);
        } catch (err: any) {
          reject(new Error('Kan bestand niet decomprimeren: ' + (err?.message || 'onbekende fout')));
          return;
        }
        let parsed: any;
        try {
          parsed = JSON.parse(text);
        } catch (err: any) {
          reject(new Error('Ongeldig JSON-bestand: ' + (err?.message || 'kan niet parsen')));
          return;
        }
        try {
          // Support old (just weekData), v2 (with articles), v3 (with derving)
          if (parsed.weekData && (parsed.articleData || parsed.dervingData)) {
            // Auto-detect compact format (v>=5) and decode
            const isCompact = (parsed.v || 0) >= 5;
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

            // Sla artikeldata per week op in IndexedDB (geen 5MB quota).
            if (articleData) {
              for (const key of Object.keys(articleData)) {
                const wk = articleData[key] as WeekArticleData;
                if (wk && typeof wk.year === 'number' && typeof wk.week === 'number') {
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
            if (parsed.articleMeta) {
              importArticleMeta(JSON.stringify(parsed.articleMeta));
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
            // OOS-registraties (optioneel). Ontbreekt in oudere bestanden ⇒ leeg,
            // zodat elk toestel exact de data uit het bestand heeft.
            if (Array.isArray(parsed.oosData)) {
              await replaceAllOos(parsed.oosData);
            } else {
              await clearAllOos();
            }
            // Normalisatie (stap 4/6): vul meta aan vanuit de zojuist geladen weekdata.
            // Belangrijk voor oudere bestanden (v8) zonder artikelinfo in articleMeta;
            // bij v9 zijn de rigen al slank en levert dit een no-op op.
            try { syncArticleInfoFromWeeks(articleData as Record<string, WeekArticleData> | null); } catch {}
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
      reader.readAsArrayBuffer(file);
    };
    input.click();
  });
}

function getDefaultName() {
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `agf-data-${dateStr}-${hours}${minutes}.json`;
}

/** Zet een bestandsnaam om naar de gzip-variant (.json.gz). */
function toGzipName(name: string): string {
  return name.replace(/\.json(\.gz)?$/i, '') + '.json.gz';
}

/** Zet een bestandsnaam om naar de gewone JSON-variant (.json). */
function toPlainJsonName(name: string): string {
  return name.replace(/\.json(\.gz)?$/i, '') + '.json';
}

/**
 * Save current data to a downloadable file.
 * Standaard wordt gzip gebruikt (.json.gz, circa 85-90% kleiner).
 * Met { gzip: false } krijg je een gewoon leesbaar .json-bestand.
 * Browsers zonder CompressionStream vallen automatisch terug op .json.
 */
export async function saveFile(filename?: string, opts?: { gzip?: boolean }): Promise<void> {
  const weekData = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  const articleMeta = getArticleMetaFile();

  // Artikel- en dervingsdata staan nu in IndexedDB / in-memory cache.
  const allArticleData = getAllArticleData();
  // Lees dervingdata uit de in-memory cache van derving-storage via export.
  let dervingData: Record<string, any> = {};
  try { dervingData = JSON.parse(exportDervingData()); } catch {}

  const allActies = getAllArticleActies();
  const allOos = getAllOos();

  const combined: any = {
    v: FILE_VERSION,
    weekData: encodeWeekData(weekData),
    articleData: encodeArticleData(allArticleData),
    dervingData: encodeDervingData(dervingData),
    weatherData: exportWeatherCompact(),
    actieData: Object.keys(allActies).length > 0 ? allActies : undefined,
    oosData: allOos.length > 0 ? allOos : undefined,
  };
  if (articleMeta.meta) combined.articleMeta = articleMeta;
  const events = getAllEvents();
  if (events.length > 0) combined.events = events;

  let name = filename || localStorage.getItem(FILENAME_KEY) || getDefaultName();
  const json = JSON.stringify(combined);

  let blob: Blob;
  if (opts?.gzip !== false && gzipAvailable()) {
    const gz = await gzipString(json);
    blob = new Blob([gz], { type: 'application/gzip' });
    name = toGzipName(name);
  } else {
    blob = new Blob([json], { type: 'application/json' });
    name = toPlainJsonName(name);
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Save as new file (prompts different name). Standaard gzip (.json.gz). */
export async function saveFileAs(): Promise<void> {
  await saveFile(getDefaultName());
}

/** Save als gewoon leesbaar JSON-bestand (zonder gzip). */
export async function saveFilePlainAs(): Promise<void> {
  await saveFile(getDefaultName(), { gzip: false });
}

/** Close the current file (clear data) */
export function closeFile(): void {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(FILENAME_KEY);
  // Wis IDB data
  clearAllArticleData();
  clearAllArticleActies();
  clearAllOos();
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
  clearAllOos();
  replaceAllDervingData({});
  clearAllWeather();
  replaceAllEvents([]);
}
