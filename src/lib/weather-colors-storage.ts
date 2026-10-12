"use client";

import { get as idbGet, set as idbSet, del as idbDel, createStore } from 'idb-keyval';

const COLOR_STORAGE_KEY = 'kpi-temperature-colors';

const DB_NAME = 'kpi-main-db';
const STORE_NAME = 'temperature-colors';

// Maak een custom store voor idb-keyval v6+
const temperatureColorsStore = createStore(DB_NAME, STORE_NAME);

export const DEFAULT_TEMPERATURE_COLORS: Record<number, string> = {
  "-10": "#4a2d8c", "-9": "#3d3795", "-8": "#3242a0", "-7": "#2d52b0", "-6": "#2e62c0", "-5": "#336ecc",
  "-4": "#3879d7", "-3": "#3a80de", "-2": "#3a84e1", "-1": "#3d86e1", "0": "#408ae1",
  "1": "#3b97e0", "2": "#28abda", "3": "#18b7ce", "4": "#1fbabf", "5": "#26bcb0",
  "6": "#2ebea1", "7": "#35c192", "8": "#4bc586", "9": "#61ca7b", "10": "#76ce70",
  "11": "#8cd264", "12": "#a2d758", "13": "#b8db4d", "14": "#bfda4b", "15": "#c4da4a",
  "16": "#cbd84a", "17": "#d4d24c", "18": "#ddc84f", "19": "#e2bf51", "20": "#e4b952",
  "21": "#e6b050", "22": "#ec9f47", "23": "#ee9943", "24": "#f08c3c", "25": "#ee8035",
  "26": "#e87530", "27": "#dd682d", "28": "#c75c2a", "29": "#b04525", "30": "#9b322d",
  "31": "#95344a", "32": "#8f3568", "33": "#7e3887", "34": "#6c3ca5", "35": "#5b3fc4"
};

export const EXTRAPOLATED_TEMPS = new Set([34, 35]);

let _cache: Record<number, string> | null = null;
let _initialized = false;

/**
 * Open de database met versie 2: zorgt ervoor dat de store 'temperature-colors' bestaat.
 */
async function ensureStore(): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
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

/** Async init: laadt temperature-colors uit IndexedDB in geheugen, met eenmalige migratie. */
export async function initWeatherColorsStorage(): Promise<void> {
  if (_initialized) return;
  try {
    await ensureStore();
    await migrateLegacyLocalStorage();
    const fromIdb = await idbGet<Record<number, string>>(COLOR_STORAGE_KEY, temperatureColorsStore);
    if (fromIdb) {
      _cache = fromIdb;
    } else {
      _cache = { ...DEFAULT_TEMPERATURE_COLORS };
    }
  } catch (e) {
    console.error('Temperature colors IDB init mislukt', e);
    _cache = { ...DEFAULT_TEMPERATURE_COLORS };
  }
  _initialized = true;
}

/** Eenzame migratie: haal temperature-colors van localStorage naar IndexedDB en verwijder de localStorage-key. */
async function migrateLegacyLocalStorage(): Promise<void> {
  try {
    const raw = localStorage.getItem(COLOR_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    // Ensure keys are numeric
    const colors: Record<number, string> = {};
    Object.entries(parsed).forEach(([key, val]) => {
      colors[Number(key)] = String(val);
    });
    await idbSet(COLOR_STORAGE_KEY, colors, temperatureColorsStore);
    localStorage.removeItem(COLOR_STORAGE_KEY);
    console.log('Migratie temperature-colors naar IndexedDB voltooid');
  } catch (e) {
    console.error('Migratie temperature-colors naar IDB mislukt', e);
  }
}

function getColors(): Record<number, string> {
  if (_cache) return _cache;
  return { ...DEFAULT_TEMPERATURE_COLORS };
}

export function getTemperatureColors(): Record<number, string> {
  return { ...getColors() };
}

export function saveTemperatureColors(colors: Record<number, string>): void {
  _cache = colors;
  idbSet(COLOR_STORAGE_KEY, colors, temperatureColorsStore).catch(e => console.error('IDB save temperature-colors mislukt', e));
}

export function getTemperatureColor(temp: number): string {
  const rounded = Math.round(temp);
  const colors = getTemperatureColors();

  if (rounded <= -10) return colors[-10] || DEFAULT_TEMPERATURE_COLORS[-10];
  if (rounded >= 35) return colors[35] || DEFAULT_TEMPERATURE_COLORS[35];

  return colors[rounded] || DEFAULT_TEMPERATURE_COLORS[rounded] || "#94a3b8";
}

export function getContrastColor(hex: string): string {
  if (!hex || hex.length < 7) return '#1a1a1a';
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 128 ? '#1a1a1a' : '#ffffff';
}

/** Wis alle temperature-colors uit cache + IndexedDB. */
export async function clearAllTemperatureColors(): Promise<void> {
  _cache = { ...DEFAULT_TEMPERATURE_COLORS };
  try {
    await idbDel(COLOR_STORAGE_KEY, temperatureColorsStore);
  } catch (e) {
    console.error('Clear temperature-colors IDB mislukt', e);
  }
}