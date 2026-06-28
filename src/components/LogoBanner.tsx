import boonsLogo from '@/assets/boons-markt-logo.png';
import { AppMenu } from './AppMenu';

export function LogoBanner() {
  return (
    <div className="container mx-auto px-4 py-1.5 flex items-center justify-between">
      <div className="flex items-center gap-2">
        <img src={boonsLogo} alt="Boon's Markt" className="h-7 w-auto" />
        <span className="text-sm font-medium tracking-tight text-foreground">Barendrecht</span>
      </div>
      <AppMenu />
    </div>
  );
}