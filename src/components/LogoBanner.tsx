import boonsLogo from '@/assets/boons-markt-logo.png';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { PenLine } from 'lucide-react';
import { AppMenu } from './AppMenu';

export function LogoBanner() {
  return (
    <div className="container mx-auto px-4 py-1.5 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <img src={boonsLogo} alt="Boon's Markt" className="h-7 w-auto" />
        <span className="text-sm font-medium tracking-tight text-foreground">Barendrecht</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Link to="/invoer" aria-label="Naar gegevens invoer">
          <Button variant="outline" size="icon" className="h-7 w-7" title="Gegevens invoer">
            <PenLine className="h-4 w-4 text-primary" />
          </Button>
        </Link>
        <AppMenu />
      </div>
    </div>
  );
}
