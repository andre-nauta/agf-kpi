# Events blijven bewaard

## Wat er nu gebeurt
- Events worden opgeslagen in de browser (`localStorage`, key `kpi-events`).
- Bij het inladen van een JSON-databestand worden de events **overschreven** met de inhoud van dat bestand. Bevat het bestand geen events (oudere bestanden), dan wordt de lijst leeggemaakt.
- Events komen alleen in het JSON-bestand terecht als je ná het aanmaken van events opnieuw opslaat.

Gevolg: je maakt events aan, laadt daarna een (ouder) databestand of herstart met dat bestand, en alles is weg.

## Wat we aanpassen
1. **Nooit meer stilzwijgend wissen bij inladen**
   - Bevat het bestand events: die worden ingeladen (zoals nu).
   - Bevat het bestand geen events: bestaande events in de browser blijven staan in plaats van gewist te worden.

2. **Automatisch opslaan van events**
   - Bij elke wijziging op /events (toevoegen, wijzigen, verwijderen) wordt direct weggeschreven naar de browseropslag (gebeurt al) en wordt de "niet-opgeslagen wijzigingen"-status gezet, zodat duidelijk is dat het databestand nog geëxporteerd moet worden.

3. **Back-up van events los van het databestand**
   - Extra knoppen op /events: **Events exporteren** (klein JSON-bestand met alleen events) en **Events importeren** (samenvoegen op basis van id, of vervangen).
   - Zo kun je je events altijd terugzetten, onafhankelijk van het grote databestand.

4. **Duidelijke melding**
   - Korte tekst op /events: events worden lokaal in deze browser bewaard en meegenomen bij "Opslaan" van het databestand.

## Technisch
- `src/lib/kpi-file.ts`: in `loadFile` de `else { replaceAllEvents([]) }`-tak verwijderen; events uit het bestand alleen toepassen als aanwezig. In `saveFile` events altijd meenemen (ook lege array niet nodig, huidige gedrag blijft).
- `src/lib/events-storage.ts`: helpers `exportEventsJson()` en `importEventsJson(text, mode: 'merge' | 'replace')` toevoegen (dedupe op `id`).
- `src/pages/Events.tsx`: twee knoppen in de kaart-header (Exporteren / Importeren via verborgen file-input) + korte hint-regel onder de titel.
- Geen wijziging aan datamodel of aan de bestandsversie.
