# Verkoop statistieken uitbreiden met groeps- en temperatuurinzicht

Doel: op `/verkoop-statistieken` niet alleen totalen per week/dag zien, maar zichtbaar maken welke bestelgroepen en tags door het jaar groeien of dalen, en hoe temperatuur de verkoop per groep beinvloedt. Bestaande filters (bestelgroep, tag, actie), de weer-barcode en de compacte heat-tabellen blijven werken zoals nu.

## Nieuwe secties op de pagina

1. **Jaarverloop per bestelgroep (gestapelde grafiek)**
   Per week van het gekozen jaar de omzet (en schakelbaar stuks/gewicht) opgesplitst per bestelgroep. Twee weergaven via een toggle:
   - Absoluut (gestapelde kolommen) — volume-ontwikkeling.
   - Aandeel 100% (gestapeld op percentage) — laat zien of een groep relatief groter of kleiner wordt.

2. **Groei-ranking bestelgroepen en tags**
   Compacte tabel: per groep/tag de omzet in de laatste N weken (instelbaar: 4/8/13 weken) versus dezelfde periode ervanvoor, met verschil in euro's en index/percentage, plus een mini-sparkline van het jaarverloop. Kleurcodering rood/groen zoals elders in de app. Tabs voor "Bestelgroep" en "Tag".

3. **Seizoenspatroon (heat-map groep x week)**
   Compacte 12px-rij heat-map in dezelfde stijl als de bestaande tabellen: rijen = bestelgroep (of tag), kolommen = weeknummer, waarde = omzet-index t.o.v. het eigen jaargemiddelde van die groep. Zo zie je direct de seizoenspieken per groep (bijv. fruit in de zomer).

4. **Temperatuur-effect per groep**
   - Scatterplot: elk punt is een week (of dag), x = gemiddelde max-temperatuur, y = omzet/stuks van de geselecteerde groep; met een eenvoudige trendlijn (lineaire regressie) en de correlatiecoefficient.
   - Temperatuur-buckets (<5, 5-10, 10-15, 15-20, 20-25, >25 graden): staafdiagram met gemiddelde omzet per week per bucket, gekleurd met de bestaande temperatuurkleuren.
   - Gevoeligheidstabel: per bestelgroep de correlatie met temperatuur + gemiddelde omzet in koude vs. warme weken, gesorteerd op sterkste effect. Dit maakt in een oogopslag duidelijk welke groepen weersgevoelig zijn.

5. **Dagpatroon per groep**
   Kleine grafiek met de verdeling van de verkoop over ma t/m za per bestelgroep (aandeel per dag), zodat verschillen in dagritme tussen groepen zichtbaar worden.

## Interactie en consistentie

- Alle nieuwe secties respecteren de bestaande filterbalk (bestelgroep, tag, actie-artikelen) en de jaarkeuze; als een bestelgroep is geselecteerd, worden de groepsgrafieken automatisch een tag-uitsplitsing binnen die groep.
- Eenheid-toggle (Omzet / Stuks / Gewicht) bovenaan de nieuwe analyse-sectie, standaard Omzet.
- Zondag blijft uitgesloten; nulwaarden worden niet als datapunt getekend.
- Tekst/labels in het Nederlands, opmaak volgens de bestaande regels (omzet in duizenden met 1 decimaal, indices met 1 decimaal).
- Alles blijft mobiel werkbaar: grafieken in ResponsiveContainer, tabellen horizontaal scrollbaar.

## Technische aanpak

- Nieuwe rekenlogica in een helper `src/lib/verkoop-stats.ts`: per jaar eenmalig alle weken uit `getArticleWeekData` doorlopen en artikelen aggregeren naar bestelgroep/tag (via `article-meta-storage`), met memoisatie op (jaar, filters, eenheid) om de pagina snel te houden.
- Weerkoppeling via `getDateFromWeekAndDay` + `getWeatherForDate`, gemiddelde max-temperatuur per week; weken zonder weerdata worden overgeslagen in de temperatuuranalyses.
- Correlatie via een kleine Pearson-implementatie in dezelfde helper (geen nieuwe dependency).
- Grafieken met de al aanwezige recharts- en chart-componenten; heat-map hergebruikt het bestaande compacte tabelpatroon uit `VerkoopStatistieken.tsx`.
- Nieuwe presentatiecomponenten onder `src/components/verkoop-stats/` om `VerkoopStatistieken.tsx` leesbaar te houden.
- Geen wijziging aan opslagformaten of parsers.
