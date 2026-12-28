import { LogoBanner } from './LogoBanner';
import { NavBar } from './NavBar';

export function Header() {
  return (
    <header className="border-b bg-card" data-pdf-ignore="true">
      <LogoBanner />
      <div className="container mx-auto max-w-6xl px-4 py-2">
        <NavBar />
      </div>
    </header>
  );
}