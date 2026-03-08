import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Menu, Home, PenLine, CalendarDays, Upload as UploadIcon, Download, Upload, Users, TrendingUp, ShoppingCart } from 'lucide-react';
import { exportAllData, importAllData } from '@/lib/kpi-storage';
import { toast } from 'sonner';

export function AppMenu() {
  const handleExport = () => {
    const json = exportAllData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agf-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Backup gedownload!');
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const count = importAllData(reader.result as string);
          toast.success(`${count} weken geïmporteerd! Pagina wordt herladen...`);
          setTimeout(() => window.location.reload(), 1000);
        } catch {
          toast.error('Ongeldig backup-bestand.');
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7">
          <Menu className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuItem asChild>
          <Link to="/" className="flex items-center gap-2">
            <Home className="h-3.5 w-3.5" /> Dashboard
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/invoer" className="flex items-center gap-2">
            <PenLine className="h-3.5 w-3.5" /> Gegevens Invoer
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/periodes" className="flex items-center gap-2">
            <CalendarDays className="h-3.5 w-3.5" /> Periodes
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/klanten" className="flex items-center gap-2">
            <Users className="h-3.5 w-3.5" /> Klanten
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/omzet" className="flex items-center gap-2">
            <TrendingUp className="h-3.5 w-3.5" /> Omzet
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/besteding" className="flex items-center gap-2">
            <ShoppingCart className="h-3.5 w-3.5" /> Besteding
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/import" className="flex items-center gap-2">
            <UploadIcon className="h-3.5 w-3.5" /> Import
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleExport} className="flex items-center gap-2">
          <Download className="h-3.5 w-3.5" /> Backup downloaden
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleImport} className="flex items-center gap-2">
          <Upload className="h-3.5 w-3.5" /> Backup inladen
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
