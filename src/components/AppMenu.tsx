import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuSubContent } from '@/components/ui/dropdown-menu';
import { Menu, PenLine, CalendarDays, Upload as UploadIcon, Download, FolderOpen, FilePlus, FileJson, GitCompareArrows, Egg, Flame, TreePine, PartyPopper, Settings2, Cloud, Thermometer, Sparkles, Tag, Database, Table2, PackageOpen } from 'lucide-react';
import { openFile, saveFileAs, saveFilePlainAs, newFile } from '@/lib/kpi-file';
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

  const handleSaveAs = async () => {
    try {
      await saveFileAs();
      toast.success('Bestand opgeslagen (gecomprimeerd, .json.gz).');
    } catch (err: any) {
      toast.error(err?.message || 'Kan bestand niet opslaan');
    }
  };

  const handleSavePlain = async () => {
    try {
      await saveFilePlainAs();
      toast.success('Bestand opgeslagen als leesbare JSON (.json).');
    } catch (err: any) {
      toast.error(err?.message || 'Kan bestand niet opslaan');
    }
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
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="flex items-center gap-2">
            <Database className="h-3.5 w-3.5" /> Data
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-52">
            <DropdownMenuItem onClick={handleNew} className="flex items-center gap-2">
              <FilePlus className="h-3.5 w-3.5" /> Nieuw bestand
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleOpen} className="flex items-center gap-2">
              <FolderOpen className="h-3.5 w-3.5" /> Bestand openen
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleSaveAs} className="flex items-center gap-2">
              <Download className="h-3.5 w-3.5" /> Opslaan (gecomprimeerd)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={handleSavePlain} className="flex items-center gap-2">
              <FileJson className="h-3.5 w-3.5" /> Opslaan (leesbare JSON)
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
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/database" className="flex items-center gap-2">
                <Table2 className="h-3.5 w-3.5" /> Database overzicht
              </Link>
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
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
        <DropdownMenuItem asChild>
          <Link to="/kerst" className="flex items-center gap-2">
            <TreePine className="h-3.5 w-3.5" /> Kerst
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/oud-en-nieuw" className="flex items-center gap-2">
            <PartyPopper className="h-3.5 w-3.5" /> Oud &amp; Nieuw
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/artikelen-beheer" className="flex items-center gap-2">
            <Settings2 className="h-3.5 w-3.5" /> Artikelen beheer
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/artikel-acties" className="flex items-center gap-2">
            <Tag className="h-3.5 w-3.5" /> Artikel acties
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/oos" className="flex items-center gap-2">
            <PackageOpen className="h-3.5 w-3.5" /> OOS melden
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/events" className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5" /> Events &amp; Notities
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/weer" className="flex items-center gap-2">
            <Cloud className="h-3.5 w-3.5" /> Weerdata
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/weer-analyse" className="flex items-center gap-2">
            <Thermometer className="h-3.5 w-3.5" /> Weer-analyse
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
