import { WeatherDay, WeatherMap } from './weather-types';

const STORAGE_KEY = 'kpi-weather';

let _cache: WeatherMap | null = null;

function read(): WeatherMap {
  if (_cache) return _cache;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    _cache = raw ? (JSON.parse(raw) as WeatherMap) : {};
  } catch {
    _cache = {};
  }
  return _cache!;
}

function write(map: WeatherMap) {
  _cache = map;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
}

export function getAllWeather(): WeatherMap {
  return { ...read() };
}

export function getWeatherForDate(date: string): WeatherDay | undefined {
  return read()[date];
}

/** Voeg nieuwe weerdata samen met bestaande (overschrijft per datum). */
export function mergeWeather(days: WeatherDay[] | WeatherMap): number {
  const existing = read();
  const incoming: WeatherDay[] = Array.isArray(days)
    ? days
    : Object.values(days);
  let added = 0;
  for (const d of incoming) {
    if (!d?.date) continue;
    if (!existing[d.date]) added++;
    existing[d.date] = d;
  }
  write({ ...existing });
  return added;
}

export function clearAllWeather(): void {
  _cache = {};
  localStorage.removeItem(STORAGE_KEY);
}

/**
 * Compacte encoding voor opslag in het downloadbare JSON-bestand.
 * Tuple per datum: [maxTemp, precipitation, wmoCode]
 */
export function encodeWeather(map: WeatherMap): Record<string, [number, number, number]> {
  const out: Record<string, [number, number, number]> = {};
  for (const [date, d] of Object.entries(map)) {
    out[date] = [d.maxTemp, d.precipitation, d.wmoCode];
  }
  return out;
}

export function decodeWeather(enc: Record<string, [number, number, number] | WeatherDay>): WeatherMap {
  const out: WeatherMap = {};
  for (const [date, v] of Object.entries(enc || {})) {
    if (Array.isArray(v)) {
      out[date] = { date, maxTemp: v[0], precipitation: v[1], wmoCode: v[2] };
    } else if (v && typeof v === 'object') {
      out[date] = { ...v, date };
    }
  }
  return out;
}

export function exportWeatherCompact(): Record<string, [number, number, number]> {
  return encodeWeather(read());
}

export function replaceAllWeather(map: WeatherMap): void {
  write({ ...map });
}