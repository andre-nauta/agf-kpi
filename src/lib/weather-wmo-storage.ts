"use client";

import {
  Sun,
  CloudSun,
  Cloud,
  CloudFog,
  CloudDrizzle,
  CloudSunRain,
  CloudRain,
  CloudLightning,
  CloudSnow,
  Snowflake
} from 'lucide-react';
import { get as idbGet, set as idbSet, del as idbDel, createStore } from 'idb-keyval';

const WMO_STORAGE_KEY = 'kpi-wmo-customizations';

const DB_NAME = 'kpi-main-db';
const STORE_NAME = 'wmo-customizations';

// Maak een custom store voor idb-keyval v6+
const wmoStore = createStore(DB_NAME, STORE_NAME);

export const AVAILABLE_WEATHER_ICONS = {
  Sun: Sun,
  CloudSun: CloudSun,
  Cloud: Cloud,
  CloudFog: CloudFog,
  CloudDrizzle: CloudDrizzle,
  CloudSunRain: CloudSunRain,
  CloudRain: CloudRain,
  CloudLightning: CloudLightning,
  CloudSnow: CloudSnow,
  Snowflake: Snowflake
};

export type WeatherIconName = keyof typeof AVAILABLE_WEATHER_ICONS;

export interface WmoCustomization {
  code: number;
  description: string;
  icon: WeatherIconName;
}

export const DEFAULT_WMO_DATA: Record<number, { description: string; icon: WeatherIconName }> = {
  0: { description: 'Helder', icon: 'Sun' },
  1: { description: 'Overwegend helder', icon: 'CloudSun' },
  2: { description: 'Gedeeltelijk bewolkt', icon: 'CloudSun' },
  3: { description: 'Bewolkt', icon: 'Cloud' },
  45: { description: 'Mist', icon: 'CloudFog' },
  48: { description: 'IJsmist', icon: 'CloudFog' },
  51: { description: 'Lichte motregen', icon: 'CloudDrizzle' },
  53: { description: 'Matige motregen', icon: 'CloudDrizzle' },
  55: { description: 'Dichte motregen', icon: 'CloudDrizzle' },
  56: { description: 'Lichte ijzelmotregen', icon: 'Snowflake' },
  57: { description: 'Matige ijzelmotregen', icon: 'Snowflake' },
  61: { description: 'Lichte regen', icon: 'CloudSunRain' },
  63: { description: 'Matige regen', icon: 'CloudRain' },
  65: { description: 'Zware regen', icon: 'CloudRain' },
  66: { description: 'Lichte ijzelregen', icon: 'Snowflake' },
  67: { description: 'Matige ijzelregen', icon: 'Snowflake' },
  71: { description: 'Lichte sneeuwval', icon: 'CloudSnow' },
  73: { description: 'Matige sneeuwval', icon: 'CloudSnow' },
  75: { description: 'Zware sneeuwval', icon: 'CloudSnow' },
  77: { description: 'Sneeuwkorrels', icon: 'CloudSnow' },
  80: { description: 'Lichte regenbuien', icon: 'CloudSunRain' },
  81: { description: 'Matige regenbuien', icon: 'CloudRain' },
  82: { description: 'Zware regenbuien', icon: 'CloudRain' },
  85: { description: 'Lichte sneeuwbuien', icon: 'CloudSnow' },
  86: { description: 'Zware sneeuwbuien', icon: 'CloudSnow' },
  95: { description: 'Onweer', icon: 'CloudLightning' },
  96: { description: 'Onweer met hagel', icon: 'Snowflake' },
  99: { description: 'Zwaar onweer met hagel', icon: 'Snowflake' },
};

let _cache: Record<number, { description: string; icon: WeatherIconName }> | null = null;
let _initialized = false;

/**
 * Open de database met versie 2: zorgt ervoor dat de store 'wmo-customizations' bestaat.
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

/** Async init: laadt wmo-customizations uit IndexedDB in geheugen, met eenmalige migratie. */
export async function initWeatherWmoStorage(): Promise<void> {
  if (_initialized) return;
  try {
    await ensureStore();
    await migrateLegacyLocalStorage();
    const fromIdb = await idbGet<Record<number, { description: string; icon: WeatherIconName }>>(WMO_STORAGE_KEY, wmoStore);
    if (fromIdb) {
      _cache = fromIdb;
    } else {
      _cache = { ...DEFAULT_WMO_DATA };
    }
  } catch (e) {
    console.error('Wmo customizations IDB init mislukt', e);
    _cache = { ...DEFAULT_WMO_DATA };
  }
  _initialized = true;
}

/** Eenzame migratie: haal wmo-customizations van localStorage naar IndexedDB en verwijder de localStorage-key. */
async function migrateLegacyLocalStorage(): Promise<void> {
  try {
    const raw = localStorage.getItem(WMO_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<number, { description: string; icon: WeatherIconName }>;
    await idbSet(WMO_STORAGE_KEY, parsed, wmoStore);
    localStorage.removeItem(WMO_STORAGE_KEY);
    console.log('Migratie wmo-customizations naar IndexedDB voltooid');
  } catch (e) {
    console.error('Migratie wmo-customizations naar IDB mislukt', e);
  }
}

function getCustomizations(): Record<number, { description: string; icon: WeatherIconName }> {
  if (_cache) return _cache;
  return { ...DEFAULT_WMO_DATA };
}

export function getWmoCustomizations(): Record<number, { description: string; icon: WeatherIconName }> {
  return { ...getCustomizations() };
}

export function saveWmoCustomizations(data: Record<number, { description: string; icon: WeatherIconName }>) {
  _cache = data;
  idbSet(WMO_STORAGE_KEY, data, STORE_NAME).catch(e => console.error('IDB save wmo-customizations mislukt', e));
}

export function updateWmoCode(code: number, description: string, icon: WeatherIconName) {
  const current = getWmoCustomizations();
  current[code] = { description, icon };
  saveWmoCustomizations(current);
}

export function getWmoDetails(code: number): { description: string; icon: WeatherIconName } {
  const current = getWmoCustomizations();
  return current[code] || { description: `Onbekend (${code})`, icon: 'Cloud' };
}

/** Wis alle wmo-customizations uit cache + IndexedDB. */
export async function clearAllWmoCustomizations(): Promise<void> {
  _cache = { ...DEFAULT_WMO_DATA };
  try {
    await idbDel(WMO_STORAGE_KEY, STORE_NAME);
  } catch (e) {
    console.error('Clear wmo-customizations IDB mislukt', e);
  }
}