import { LogoBanner } from './LogoBanner';
import { NavBar } from './NavBar';
import { AppMenu } from './AppMenu';

export function Header() {
  return (
    <header className="border-b bg-card">
      <LogoBanner />
      <div className="container mx-auto px-4 py-2 flex items-center justify-between">
        <NavBar />
        <AppMenu />
      </div>
    </header>
  );
}