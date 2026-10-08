import boonsLogo from '@/assets/boons-markt-logo.png';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { CloudCog, PenLine } from 'lucide-react';
import { toast } from 'sonner';
import { AppMenu } from './AppMenu';
import { refreshRecentWeather } from '@/lib/weather-service';
import { mergeWeather } from '@/lib/weather-storage';

export function LogoBanner() {
  const [syncing, setSyncing] = useState(false);

  const handleWeatherSync = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      const weather = await refreshRecentWeather();
      mergeWeather(weather);
      toast.success(`Weerdata bijgewerkt (${Object.keys(weather).length} dagen).`);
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
