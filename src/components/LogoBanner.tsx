import boonsLogo from '@/assets/boons-markt-logo.png';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { CloudCog, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { AppMenu } from './AppMenu';
import { refreshRecentWeather } from '@/lib/weather-service';
import { mergeWeather } from '@/lib/weather-storage';
import { AVAILABLE_WEATHER_ICONS, getWmoDetails } from '@/lib/weather-wmo-storage';
import type { WeatherMap } from '@/lib/weather-types';

const DAY_NAMES = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];

function formatWeatherDate(date: string) {
  const parsed = new Date(`${date}T12:00:00Z`);
  return `${DAY_NAMES[parsed.getUTCDay()]} ${parsed.getUTCDate()}/${parsed.getUTCMonth() + 1}`;
}

function WeatherSyncToast({ weather }: { weather: WeatherMap }) {
  const days = Object.values(weather).sort((a, b) => a.date.localeCompare(b.date));
  const forecastStart = days.length - 3;

  return (
    <div className="w-[min(92vw,25rem)] rounded-lg border bg-card p-3 text-card-foreground shadow-lg">
      <div className="mb-2 flex items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Weerdata bijgewerkt</p>
          <p className="text-xs text-muted-foreground">3 dagen terug, vandaag en 3 dagen vooruit</p>
        </div>
        <span className="rounded-full bg-muted px-2 py-1 text-[10px] font-medium text-muted-foreground">7 dagen</span>
      </div>
      <div className="flex flex-col gap-1">
        {days.map((day, index) => {
          const details = getWmoDetails(day.wmoCode);
          const Icon = AVAILABLE_WEATHER_ICONS[details.icon];
          const isForecast = index >= forecastStart;
          return (
            <div key={day.date} className="grid grid-cols-[3.5rem_1.5rem_1fr_auto] items-center gap-2 rounded-md bg-muted/40 px-2 py-1 text-xs">
              <span className="font-medium capitalize">{formatWeatherDate(day.date)}</span>
              <Icon aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
              <span className="truncate text-muted-foreground">{details.description}</span>
              <span className="font-medium tabular-nums">{Number.isFinite(day.maxTemp) ? `${day.maxTemp.toFixed(1)}°C` : '—'} · {Number.isFinite(day.precipitation) ? `${day.precipitation.toFixed(1)} mm` : '—'}</span>
              {isForecast && <span className="col-span-4 -mt-0.5 text-[10px] font-medium text-muted-foreground">Verwachting</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function LogoBanner() {
  const [syncing, setSyncing] = useState(false);

  const handleWeatherSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const weather = await refreshRecentWeather();
      mergeWeather(weather);
      toast.custom(() => <WeatherSyncToast weather={weather} />, { duration: 12000 });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Weerdata bijwerken mislukt.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="container mx-auto flex items-center justify-between px-4 py-1.5">
      <div className="flex items-center gap-2">
        <img src={boonsLogo} alt="Boon's Markt" className="h-7 w-auto" />
        <span className="text-sm font-medium tracking-tight text-foreground">Barendrecht</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Link to="/invoer" aria-label="Naar gegevens invoer">
          <Button variant="ghost" size="icon" className="h-7 w-7" title="Gegevens invoer">
            <PenLine className="h-4 w-4" />
          </Button>
        </Link>
        <Button
          variant="ghost"
          size="icon"
          className="h-7 w-7"
          title="Weerdata synchroniseren"
          aria-label="Weerdata synchroniseren"
          onClick={handleWeatherSync}
          disabled={syncing}
        >
          <CloudCog className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
        </Button>
        <AppMenu />
      </div>
    </div>
  );
}
