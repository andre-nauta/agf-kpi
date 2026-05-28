import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '@/components/ui/dropdown-menu';
import { Menu, PenLine, CalendarDays, Upload as UploadIcon, Download, FolderOpen, FilePlus, GitCompareArrows, Egg, Flame, ShoppingBasket, BarChart3, LayoutList, AlertTriangle, ListFilter, Settings2, Columns, Activity, SlidersHorizontal } from 'lucide-react';
import { openFile, saveFileAs, newFile } from '@/lib/kpi-file';
import { toast } from 'sonner';

export function AppMenu() {
  const handleOpen = async () => {
    try {
      const { filename, weekCount } = await openFile();
      toast.success(`"${filename}" geopend (${weekCount} weken). Pagina wordt herladen...`);
      setTimeout(() => window.location.reload(), 800);
    } catch (err: any) {
      toast.error(err?.message || 'Kan bestand niet openen');
    }
  };

  const handleSaveAs = () => {
    saveFileAs();
    toast.success('Bestand opgeslagen!');
  };

  const handleNew = () => {
    newFile();
    toast.success('Nieuw bestand aangemaakt. Pagina wordt herladen...');
    setTimeout(() => window.location.reload(), 800);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-7 w-7">
          <Menu className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuItem onClick={handleNew} className="flex items-center gap-2">
          <FilePlus className="h-3.5 w-3.5" /> Nieuw bestand
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleOpen} className="flex items-center gap-2">
          <FolderOpen className="h-3.5 w-3.5" /> Bestand openen
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleSaveAs} className="flex items-center gap-2">
          <Download className="h-3.5 w-3.5" /> Opslaan als…
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/periodes" className="flex items-center gap-2">
            <CalendarDays className="h-3.5 w-3.5" /> Periodes
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/jaar" className="flex items-center gap-2">
            <GitCompareArrows className="h-3.5 w-3.5" /> Jaarvergelijking
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/pasen" className="flex items-center gap-2">
            <Egg className="h-3.5 w-3.5" /> Pasen
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/pinksteren" className="flex items-center gap-2">
            <Flame className="h-3.5 w-3.5" /> Pinksteren
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/verkoop" className="flex items-center gap-2">
            <ShoppingBasket className="h-3.5 w-3.5" /> Verkoop per artikel
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/verkoop-groep" className="flex items-center gap-2">
            <Columns className="h-3.5 w-3.5" /> Verkoop per groep
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/artikelen" className="flex items-center gap-2">
            <LayoutList className="h-3.5 w-3.5" /> Artikelen jaar
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/verkoop-statistieken" className="flex items-center gap-2">
            <BarChart3 className="h-3.5 w-3.5" /> Verkoop Statistieken
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/derving" className="flex items-center gap-2">
            <AlertTriangle className="h-3.5 w-3.5" /> Derving
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/derving-jaar" className="flex items-center gap-2">
            <ListFilter className="h-3.5 w-3.5" /> Derving jaar
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/derving-periode" className="flex items-center gap-2 text-primary font-bold">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Derving per periode
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/derving-analyse" className="flex items-center gap-2">
            <Activity className="h-3.5 w-3.5" /> Derving trend analyse
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/artikelen-beheer" className="flex items-center gap-2">
            <Settings2 className="h-3.5 w-3.5" /> Artikelen beheer
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/invoer" className="flex items-center gap-2">
            <PenLine className="h-3.5 w-3.5" /> Gegevens Invoer
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/import" className="flex items-center gap-2">
            <UploadIcon className="h-3.5 w-3.5" /> Import (Excel)
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}