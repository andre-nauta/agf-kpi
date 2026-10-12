import { WeekData } from './kpi-types';
import { getAllKpiData } from './kpi-storage';
import { get as idbGet, set as idbSet, createStore } from 'idb-keyval';
import { saveArticleWeekDataAsync, clearAllArticleData, getAllArticleData } from './article-storage';
import { WeekArticleData } from './article-types';
import { DERV_DAYS } from './derving-types';
import { DAYS } from './kpi-types';
import { replaceAllDervingData, exportDervingData } from './derving-storage';
import { WeekArticleData as WeekArticleDataType } from './article-types';
import { replaceAllWeather, exportWeatherCompact, getAllWeather, decodeWeather, clearAllWeather } from './weather-storage';
import { getAllEvents, replaceAllEvents } from './events-storage';
import { EventItem } from './events-types';
import { getAllArticleActies, clearAllArticleActies, saveArtikelActieOverrideAsync } from './article-actie-storage';
import { getArticleMetaFile, replaceArticleMetaFile, exportArticleMeta, importArticleMeta, initArticleMetaStorage } from './article-meta-storage';
import { getTemperatureColors, saveTemperatureColors, getTemperatureColor, getContrastColor, DEFAULT_TEMPERATURE_COLORS, EXTRAPOLATED_TEMPS } from './weather-colors-storage';
import { clearAllArticleMeta } from './article-meta-storage';
import { DEFAULT_TAGS } from './article-meta-types';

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
      return [
        a.artikelNr, a.merk || '', a.omschrijving || '', a.inhoud || '',
        a.isWeighed ? 1 : 0, a.prijs || 0, dagen,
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
        const dagen: any = {};
        DAYS.forEach((d, i) => {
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
      out[k] = { year, week, dateRange, articles,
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

const DB_NAME = 'kpi-main-db';
const SETTINGS_STORE_NAME = 'settings';
const SETTINGS_FILENAME_KEY = 'filename';

let _cache: Record<string, WeekData> | null = null;
let _filename: string | null = null;
let _initialized = false;
function invalidate() { _cache = null; }

// Maak een custom store voor de settings (idb-keyval v6+ vereist dit)
const settingsStore = createStore(DB_NAME, SETTINGS_STORE_NAME);

/** Open de database met versie 2: zorgt ervoor dat de settings-store 'settings' bestaat. */
async function ensureSettingsStore(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(SETTINGS_STORE_NAME)) {
        db.createObjectStore(SETTINGS_STORE_NAME);
      }
    };
    request.onsuccess = () => {
      request.result.close();
      resolve();
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('De database wordt nog gebruikt door een oudere verbinding.'));
  });
}

/** Async init: laadt filename uit IndexedDB in geheugen, met eenmalige migratie. */
export async function initFileSettingsStorage(): Promise<void> {
  if (_initialized) return;
  try {
    await ensureSettingsStore();
    // Migratie: haal filename uit localStorage als deze bestaat
    const legacy = localStorage.getItem(SETTINGS_FILENAME_KEY);
    if (legacy) {
      await idbSet(SETTINGS_FILENAME_KEY, legacy, settingsStore);
      localStorage.removeItem(SETTINGS_FILENAME_KEY);
    }
    const fromIdb = await idbGet<string>(SETTINGS_FILENAME_KEY, settingsStore);
    if (fromIdb) {
      _filename = fromIdb;
    } else {
      _filename = null;
    }
  } catch (e) {
    console.error('File settings IDB init mislukt', e);
    _filename = null;
  }
  _initialized = true;
}

/** Haal de huidige bestandsnaam op (uit cache of IndexedDB). */
export function getLoadedFilename(): string | null {
  return _filename;
}

/** Sla de huidige bestandsnaam op in IndexedDB. */
async function setLoadedFilename(filename: string): Promise<void> {
  _filename = filename;
  try {
    await idbSet(SETTINGS_FILENAME_KEY, filename, settingsStore);
  } catch (e) {
    console.error('IDB save filename mislukt', e);
  }
}

/** Check of een bestand is geladen. */
export function hasLoadedFile(): boolean {
  return !!_filename;
}

/** Open een JSON-bestand van disk en laad in IndexedDB. */
export function openFile(): Promise<{ filename: string; weekCount: number }> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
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
            // weekData blijft in geheugen/cache (via _cache), niet meer in localStorage
            // Reset en vul cache met nieuwe weekData
            _cache = weekData || {};
            // Sla artikeldata per week op in IndexedDB (geen 5MB quota).
            if (articleData) {
              for (const key of Object.keys(articleData)) {
                const wk = articleData[key] as WeekArticleDataType;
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
            // Artikel-meta initieren voordat we het laden
            await initArticleMetaStorage();
            if (parsed.articleMeta) {
              replaceArticleMetaFile({
                meta: parsed.articleMeta.meta || parsed.articleMeta,
                tags: parsed.articleMeta.tags || [],
              });
            } else {
              clearAllArticleMeta();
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
            // Actieven de filename opslaan in IndexedDB settings-store
            await setLoadedFilename(file.name);
            const weekCount = Object.keys(weekData || {}).length;
            resolve({ filename: file.name, weekCount });
          } else if (typeof parsed === 'object' && !Array.isArray(parsed)) {
            // Legacy formaat: alleen weekData of andere simpele data
            _cache = parsed || {};
            await setLoadedFilename(file.name);
            resolve({ filename: file.name, weekCount: Object.keys(parsed || {}).length });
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
  return `agf-data-${dateStr}-${hours}${minutes}.json`;
}

/** Sla huidige data op als downloadbaar JSON-bestand. */
export function saveFile(filename?: string): void {
  const weekData = getAllKpiData();
  const articleMeta = getArticleMetaFile();

  // Artikel- en dervingsdata staan nu in IndexedDB / in-memory cache.
  const allArticleData = getAllArticleData();
  // Lees dervingdata uit de in-memory cache van derving-storage via export.
  let dervingData: Record<string, any> = {};
  try { dervingData = JSON.parse(exportDervingData()); } catch {}

  const allActies = getAllArticleActies();

  const combined: any = {
    v: 8,
    weekData: encodeWeekData(weekData),
    articleData: encodeArticleData(allArticleData),
    dervingData: encodeDervingData(dervingData),
    weatherData: exportWeatherCompact(),
    actieData: Object.keys(allActies).length > 0 ? allActies : undefined,
  };
  if (articleMeta) combined.articleMeta = articleMeta;
  const events = getAllEvents();
  if (events.length > 0) combined.events = events;
  const name = filename || getLoadedFilename() || getDefaultName();
  const blob = new Blob([JSON.stringify(combined)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** Save as new file (prompts different name). */
export function saveFileAs(): void {
  saveFile(getDefaultName());
}

/** Close the current file (clear data). */
export function closeFile(): void {
  _filename = null;
  // Wis alle data uit cache + IndexedDB
  clearAllArticleData();
  clearAllArticleActies();
  replaceAllDervingData({});
  clearAllWeather();
  replaceAllEvents([]);
  replaceArticleMetaFile({ meta: {}, tags: [...DEFAULT_TAGS] });
}

/** Create a new empty data file. */
export function newFile(): void {
  _cache = {};
  _filename = getDefaultName();
  // Wis alle IndexedDB data
  clearAllArticleData();
  clearAllArticleActies();
  replaceAllDervingData({});
  clearAllWeather();
  replaceAllEvents([]);
  replaceArticleMetaFile({ meta: {}, tags: [...DEFAULT_TAGS] });
}

/** Haal de huidige bestandsnaam op (alias voor getLoadedFilename). */
export function getFilename(): string | null {
  return getLoadedFilename();
}