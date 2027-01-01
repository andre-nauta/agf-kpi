import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Dashboard from "./pages/Dashboard";
import DataEntry from "./pages/DataEntry";
import Import from "./pages/Import";
import Periodes from "./pages/Periodes";
import Klanten from "./pages/Klanten";
import Omzet from "./pages/Omzet";
import Besteding from "./pages/Besteding";
import Jaar from "./pages/Jaar";
import Pasen from "./pages/Pasen";
import Pinksteren from "./pages/Pinksteren";
import Kerst from "./pages/Kerst";
import OudEnNieuw from "./pages/OudEnNieuw";
import Verkoop from "./pages/Verkoop";
import ActieOverzicht from "./pages/ActieOverzicht";
import Sinaasappelsap from "./pages/Sinaasappelsap";
import NonScan from "./pages/NonScan";
import VerkoopStatistieken from "./pages/VerkoopStatistieken";
import VerkoopGroep from "./pages/VerkoopGroep";
import ArtikelenJaar from "./pages/ArtikelenJaar";
import Derving from "./pages/Derving";
import DervingJaar from "./pages/DervingJaar";
import DervingAnalyse from "./pages/DervingAnalyse";
import DervingPeriode from "./pages/DervingPeriode";
import DervingGroep from "./pages/DervingGroep";
import ArtikelenBeheer from "./pages/ArtikelenBeheer";
import ArtikelActies from "./pages/ArtikelActies";
import OosMelden from "./pages/OosMelden";
import OosOverzicht from "./pages/OosOverzicht";
import Weer from "./pages/Weer";
import WeerAnalyse from "./pages/WeerAnalyse";
import Events from "./pages/Events";
import DatabaseBeheer from "./pages/DatabaseBeheer";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/invoer" element={<DataEntry />} />
          <Route path="/import" element={<Import />} />
          <Route path="/periodes" element={<Periodes />} />
          <Route path="/klanten" element={<Klanten />} />
          <Route path="/omzet" element={<Omzet />} />
          <Route path="/besteding" element={<Besteding />} />
          <Route path="/jaar" element={<Jaar />} />
          <Route path="/pasen" element={<Pasen />} />
          <Route path="/pinksteren" element={<Pinksteren />} />
          <Route path="/kerst" element={<Kerst />} />
          <Route path="/oud-en-nieuw" element={<OudEnNieuw />} />
          <Route path="/verkoop" element={<Verkoop />} />
          <Route path="/actie-overzicht" element={<ActieOverzicht />} />
          <Route path="/sinaasappelsap" element={<Sinaasappelsap />} />
          <Route path="/non-scan" element={<NonScan />} />
          <Route path="/verkoop-statistieken" element={<VerkoopStatistieken />} />
          <Route path="/verkoop-groep" element={<VerkoopGroep />} />
          <Route path="/verkoop-jaar" element={<ArtikelenJaar />} />
          <Route path="/derving" element={<Derving />} />
          <Route path="/derving-jaar" element={<DervingJaar />} />
          <Route path="/derving-analyse" element={<DervingAnalyse />} />
          <Route path="/derving-periode" element={<DervingPeriode />} />
          <Route path="/derving-groep" element={<DervingGroep />} />
          <Route path="/artikelen-beheer" element={<ArtikelenBeheer />} />
          <Route path="/artikel-acties" element={<ArtikelActies />} />
          <Route path="/oos" element={<OosMelden />} />
          <Route path="/oos-overzicht" element={<OosOverzicht />} />
          <Route path="/weer" element={<Weer />} />
          <Route path="/weer-analyse" element={<WeerAnalyse />} />
          <Route path="/events" element={<Events />} />
          <Route path="/database" element={<DatabaseBeheer />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
