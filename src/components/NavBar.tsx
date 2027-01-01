import { Link, useLocation } from 'react-router-dom';
import {
  Home,
  CalendarDays,
  FileText,
  BarChart3,
  ShoppingBasket,
  AlertTriangle,
  ChevronDown,
  TrendingUp,
  Users,
  ShoppingCart,
  Columns,
  LayoutList,
  ListFilter,
  SlidersHorizontal,
  Activity,
  Megaphone,
  Citrus,
  ScanLine,
  PackageOpen,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getLoadedFilename } from '@/lib/kpi-file';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '@/components/ui/dropdown-menu';

type SubItem = { label: string; path: string; icon: any };

const cijfersItems: SubItem[] = [
  { label: 'Omzet', path: '/omzet', icon: TrendingUp },
  { label: 'Klanten', path: '/klanten', icon: Users },
  { label: 'Besteding', path: '/besteding', icon: ShoppingCart },
];

const verkoopItems: SubItem[] = [
  { label: 'Verkoop per artikel', path: '/verkoop', icon: ShoppingBasket },
  { label: 'Verkoop per groep', path: '/verkoop-groep', icon: Columns },
  { label: 'Verkoop jaar', path: '/verkoop-jaar', icon: LayoutList },
  { label: 'Non-scan', path: '/non-scan', icon: ScanLine },
  { label: 'Actie overzicht', path: '/actie-overzicht', icon: Megaphone },
  { label: 'Sinaasappelsap', path: '/sinaasappelsap', icon: Citrus },
  { label: 'Verkoop Statistieken', path: '/verkoop-statistieken', icon: BarChart3 },
  { label: 'OOS overzicht', path: '/oos-overzicht', icon: PackageOpen },
];

const dervingItems: SubItem[] = [
  { label: 'Derving', path: '/derving', icon: AlertTriangle },
  { label: 'Derving per groep', path: '/derving-groep', icon: Columns },
  { label: 'Derving jaar', path: '/derving-jaar', icon: ListFilter },
  { label: 'Derving per periode', path: '/derving-periode', icon: SlidersHorizontal },
  { label: 'Derving trend analyse', path: '/derving-analyse', icon: Activity },
];

const linkClasses = (active: boolean) =>
  cn(
    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
    active
      ? 'bg-primary text-primary-foreground'
      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
  );

function NavDropdown({
  label,
  icon: Icon,
  items,
}: {
  label: string;
  icon: any;
  items: SubItem[];
}) {
  const { pathname } = useLocation();
  const active = items.some((i) => i.path === pathname);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={linkClasses(active)}>
        <Icon className="h-3.5 w-3.5" />
        <span>{label}</span>
        <ChevronDown className="h-3 w-3 opacity-70" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-52">
        {items.map(({ label, path, icon: ItemIcon }) => (
          <DropdownMenuItem key={path} asChild>
            <Link
              to={path}
              className={cn(
                'flex items-center gap-2',
                pathname === path && 'bg-muted font-medium'
              )}
            >
              <ItemIcon className="h-3.5 w-3.5" />
              <span>{label}</span>
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NavBar() {
  const { pathname } = useLocation();
  const filename = getLoadedFilename();

  return (
    <div className="flex items-center gap-2">
      <nav className="flex items-center gap-1">
        <Link to="/" className={linkClasses(pathname === '/')}>
          <Home className="h-3.5 w-3.5" />
          <span>Home</span>
        </Link>
        <NavDropdown label="Cijfers" icon={BarChart3} items={cijfersItems} />
        <NavDropdown label="Verkoop" icon={ShoppingBasket} items={verkoopItems} />
        <NavDropdown label="Derving" icon={AlertTriangle} items={dervingItems} />
      </nav>
      {filename && (
        <span className="hidden sm:inline-flex items-center gap-1 text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
          <FileText className="h-2.5 w-2.5" />
          {filename}
        </span>
      )}
    </div>
  );
}

export function PeriodesLink() {
  const { pathname } = useLocation();
  return (
    <Link to="/periodes" className={linkClasses(pathname === '/periodes')}>
      <CalendarDays className="h-3.5 w-3.5" />
      <span>Periodes</span>
    </Link>
  );
}
