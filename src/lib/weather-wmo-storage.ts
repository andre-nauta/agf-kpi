"use client";

import { 
  Sun, 
  CloudSun, 
  Cloud, 
  CloudFog, 
  CloudDrizzle, 
  CloudSunRain,
  CloudRain, 
  CloudShowerHeavy,
  CloudRainWind,
  CloudSnow, 
  CloudLightning, 
  CloudHail, 
  Snowflake, 
  Wind,
  Umbrella,
  HelpCircle
} from 'lucide-react';

const WMO_STORAGE_KEY = 'kpi-wmo-customizations';

export const AVAILABLE_WEATHER_ICONS = {
  Sun: Sun,
  CloudSun: CloudSun,
  Cloud: Cloud,
  CloudFog: CloudFog,
  CloudDrizzle: CloudDrizzle,
  CloudSunRain: CloudSunRain,
  CloudRain: CloudRain,
  CloudShowerHeavy: CloudShowerHeavy,
  CloudRainWind: CloudRainWind,
  CloudSnow: CloudSnow,
  CloudLightning: CloudLightning,
  CloudHail: CloudHail,
  Snowflake: Snowflake,
  Wind: Wind,
  Umbrella: Umbrella,
  HelpCircle: HelpCircle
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
  65: { description: 'Zware regen', icon: 'CloudShowerHeavy' },
  66: { description: 'Lichte ijzelregen', icon: 'Snowflake' },
  67: { description: 'Matige ijzelregen', icon: 'Snowflake' },
  71: { description: 'Lichte sneeuwval', icon: 'CloudSnow' },
  73: { description: 'Matige sneeuwval', icon: 'CloudSnow' },
  75: { description: 'Zware sneeuwval', icon: 'CloudSnow' },
  77: { description: 'Sneeuwkorrels', icon: 'CloudSnow' },
  80: { description: 'Lichte regenbuien', icon: 'CloudSunRain' },
  81: { description: 'Matige regenbuien', icon: 'CloudRain' },
  82: { description: 'Zware regenbuien', icon: 'CloudShowerHeavy' },
  85: { description: 'Lichte sneeuwbuien', icon: 'CloudSnow' },
  86: { description: 'Zware sneeuwbuien', icon: 'CloudSnow' },
  95: { description: 'Onweer', icon: 'CloudLightning' },
  96: { description: 'Onweer met hagel', icon: 'CloudHail' },
  99: { description: 'Zwaar onweer met hagel', icon: 'CloudHail' },
};

export function getWmoCustomizations(): Record<number, { description: string; icon: WeatherIconName }> {
  if (typeof window === 'undefined') return DEFAULT_WMO_DATA;
  try {
    const stored = localStorage.getItem(WMO_STORAGE_KEY);
    if (!stored) return DEFAULT_WMO_DATA;
    return JSON.parse(stored);
  } catch {
    return DEFAULT_WMO_DATA;
  }
}

export function saveWmoCustomizations(data: Record<number, { description: string; icon: WeatherIconName }>) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(WMO_STORAGE_KEY, JSON.stringify(data));
}

export function updateWmoCode(code: number, description: string, icon: WeatherIconName) {
  const current = getWmoCustomizations();
  current[code] = { description, icon };
  saveWmoCustomizations(current);
}

export function getWmoDetails(code: number): { description: string; icon: WeatherIconName } {
  const current = getWmoCustomizations();
  return current[code] || { description: `Onbekend (${code})`, icon: 'HelpCircle' };
}