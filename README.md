# Topovlucht

**[Speel Topovlucht online](https://jochenvw.github.io/topovlucht/)** via GitHub Pages. Een push naar `main` test het spel en publiceert een nieuwe versie.

Open **speel.html** in een moderne browser. Geen installatie, server, account of internet nodig.

Elke Pages-publicatie serveert het spel ook onder een URL met de commit-ID, zodat een nieuwe versie een nieuwe cachekey krijgt. `speel.html` blijft zelfstandig en offline speelbaar.

Een Nederlandstalig topografiespel: vlieg met een helikopter of straaljager over een kaart zonder namen. Vind de gevraagde plek, verdien punten en klim op het podium.

## Spelen

- Stuur met de pijltjestoetsen of WASD. Boven is noord.
- Met **Wegenkaart** wissel je vóór of tijdens de vlucht tussen de luchtfoto en een kaart met wegen, water, bos en bebouwing. Beide kaarten werken offline en tonen geen plaatsnamen.
- Zet **🎅 Kerst** vóór of tijdens de vlucht aan voor de kerstman in zijn slee, sneeuw en feestverlichting. De vlieg- en spelregels van je gekozen toestel blijven gelijk.
- Tijdens de vlucht vult de kaart het venster en scrollt het landschap onder je toestel. **Overzicht** toont de hele provincie; **Terug naar toestel** volgt je weer. **Volledig scherm** verbergt ook de browserrand waar de browser dit ondersteunt.
- Houd de muisknop of je vinger op de kaart om naar die plek te vliegen. Loslaten remt af.
- Vlieg over een stip om een plaats te bezoeken. Een verkeerde plaats kost 25 punten; je score wordt nooit negatief.
- Een goede aankomst levert 100 punten plus maximaal 100 snelheidspunten op. De bonus loopt in 40 seconden af.
- **Even spieken** markeert het doel voor 25 punten, eenmaal per opdracht.
- Pauzeer met P, Escape of de pauzeknop. De vlucht pauzeert ook bij het verlaten van het venster.
- Elke bestemming heeft een aftelklok: 45 seconden in Drenthe en Spanje, 90 seconden in Centraal-Europa. Een goede aankomst geeft je opnieuw tijd. Is de tijd op? Je vlucht stopt en je kunt weer vanaf de eerste opdracht beginnen.
- Kies een verzonnen pilotennaam. Het **Pilotenpodium** bewaart op dit apparaat de beste score per bijnaam en toont de top vijf per provincie en oefenmodus, met het toestel en de gekozen uitdagingen. Ook punten vóór een time-out of noodlanding tellen mee. De jet vliegt sneller en kan daardoor een hogere snelheidsbonus verdienen.

### Uitdagingen

Zet in de hangar één of meer uitdagingen aan. Elke uitdaging geeft **+50%** op elke goede aankomst; alle drie samen **×3**.

| Uitdaging | Wat verandert |
|---|---|
| 📡 **Radarpiloot** | Rode stippen verschijnen pas binnen ongeveer 7 km van je toestel. Gevonden plaatsen blijven zichtbaar. |
| ⛽ **Brandstof** | Vliegen kost brandstof per afgelegde afstand; stilhangen kost niets. Vlieg over een pomp om vol te tanken. De jet is twee keer zo snel leeg als de helikopter. Bij een halve tank volgt een melding; bij bijna leeg een pieptoon, een gloeiende kaartrand en een pijl naar de dichtstbijzijnde pomp; bij bijna op een knipperende rode rand en een sirene. Leeg betekent een noodlanding. |
| 🛸 **Drone** | Een paarse drone patrouilleert, achtervolgt je als je dichtbij komt en pikt dan 40 punten. Daarna rust hij 5 seconden. Bij een pomp ben je veilig; de helikopter is net sneller. |

Straffen voor een verkeerde plek, een hint of de drone worden niet vermenigvuldigd.

Drenthe, Centraal-Europa en Spanje zijn speelbaar. De overige provincies staan als *binnenkort* in de keuzelijst; zie [Een provincie toevoegen](#een-provincie-toevoegen).

## Oefenstof

**12 plaatsen:** Roden, Assen, Zuidlaren, Meppel, Beilen, Westerbork, Borger, Hoogeveen, Emmen, Klazienaveen, Coevorden en Schoonebeek.

**Hele werkblad:** bovenstaande plaatsen plus de Drentsche Hoofdvaart, Groningen, Friesland, Overijssel en Duitsland. Bij het kanaal telt elk punt op de getekende lijn; bij een regio telt het binnenvliegen van het juiste gebied. De bonusroute van Assen via Westerbork naar Emmen is geen aparte spelmodus.

**Centraal-Europa:** Ljubljana, Salzburg, Oostenrijk, de Alpen, het Meer van Genève, Basel, Zwitserland, Bled, de Donau, Genève, Tirol, Bern, Liechtenstein, Innsbruck, Slovenië, de Rhône, Zürich, Wenen en de Rijn. De kaartondergrond is schematisch; rivieren en routes volgen globale lijnen.

**Spanje:** Madrid, Ibiza, Valencia, Lisboa, Mallorca, Sevilla, Barcelona, Santiago de Compostela en Porto. Het hele werkblad bevat ook de Straat van Gibraltar, de Middellandse Zee, Portugal, Andorra, Sierra Nevada, Spanje, de Atlantische Oceaan, de Pyreneeën en de Taag.

De Drentse provinciegrenzen zijn vereenvoudigde geografische contouren. Plaatsen gebruiken lengte- en breedtegraden. De Drentse ondergrond toont echte akkers, wegen, meren, bossen en bebouwing. De landsgrenzen van Centraal-Europa en Spanje zijn vereenvoudigd uit Natural Earth. De kaartbeelden van Spanje en Centraal-Europa zijn echte lucht- en satellietbeelden met een afzonderlijke OpenStreetMap-wegenkaart. De pompen en drone zijn verzonnen.

Bron luchtfoto: Samenwerkingsverband Beeldmateriaal, 2025, via de [PDOK WMS](https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&REQUEST=GetCapabilities), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Laag `2025_ortho25`, EPSG:4326, uitsnede 5.98–7.24° O en 52.57–53.25° N; verkleind naar 2400 × 2160 pixels, gecomprimeerd als WebP en gemengd met kaartkleuren. De foto is in `speel.html` ingebouwd.

Bron luchtfoto's Spanje en Centraal-Europa: [IGN/PNOA WMS](https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&REQUEST=GetCapabilities), © IGN / SCNE, PNOA, Copernicus Sentinel-2 en NASA/MODIS, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). PNOA en Sentinel-2 leveren de beelden in Spanje; de wereldachtergrond komt van NASA/MODIS.

Bron wegenkaarten: [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), gegevens © [OpenStreetMap-bijdragers (ODbL)](https://www.openstreetmap.org/copyright). `scripts\import-imagery.py` tekent de naamloze kaart uit openbare vectortegels. Alle kaartbeelden zijn in `speel.html` ingebouwd; er worden tijdens het spelen geen tegels opgehaald.

Bron provinciegeometrie: [DataLab Emmen, nederland_provincies.geojson](https://github.com/DataLabEmmen/public-files/blob/main/nederland_provincies.geojson). Deze bron wordt ook in het spel vermeld. Er worden geen externe kaarttegels, lettertypen of afbeeldingen geladen.
De landsgrenzen van Centraal-Europa, Spanje en buurlanden zijn vereenvoudigd uit [Natural Earth](https://www.naturalearthdata.com/), public domain.

## Ontwikkelen

Node.js 18+ voor de bouw en logische tests; geen npm-pakketten nodig.

```powershell
npm run build
npm test
```

`scripts\build.cjs` voegt alles samen tot het zelfstandige `speel.html`: opmaak, scripts, elke map in `src\provinces\` en de kaartbeelden. Bewerk de bronbestanden en bouw daarna opnieuw.

| Bestand | Rol |
|---|---|
| `src\core.js` | Spelregels zonder DOM: projectie, vliegfysica, drone, scores. Getest met `node --test`. |
| `src\render.js` | Alle canvas-tekeningen: terrein, stippen, pompen, drone, toestellen. |
| `src\app.js` | Hangar, cockpit, podium, invoer en de spellus. |
| `src\outlines.js` | Vereenvoudigde contouren van alle twaalf provincies. |
| `src\provinces\<id>\` | Eén speelgebied: `province.json`, optioneel `outlines.json`, `aerial.webp`/`roads.webp` of schematische SVG-kaartlagen. |

Optionele browsertests gebruiken Python met Playwright en Microsoft Edge:

```powershell
python -m pip install playwright
npm run test:browser
```

### Een provincie toevoegen

1. Maak `src\provinces\<id>\province.json`, met Drenthe als voorbeeld. Velden:
   - `bounds` (graden) en `size` (wereldeenheden, ongeveer 1000 breed in dezelfde verhouding als de kilometers);
   - optioneel `borders` met de namen van landscontouren in `outlines.json`, en `viewScale` om de volgzoom aan te passen;
   - `start`, `towns`, `water` en `regions` als `[naam, lengtegraad, breedtegraad]`;
   - optioneel `outlines.json` met de contouren van het eigen land en omliggende landen, en `areas` met oefengebieden als veelhoeken;
   - `abroad` voor buurlanden, als ruwe veelhoek;
   - `sets` voor de oefenmodi, `pumps` voor de pompen en `patrol` voor de droneroute.
2. Haal de kaartbeelden op met `python scripts\import-imagery.py <id>`. Hiervoor zijn `Pillow` en `mapbox-vector-tile` nodig; schematische SVG-kaartlagen kunnen ook rechtstreeks worden ingebouwd.
3. Bouw het spel en draai de tests met `npm run build` en `npm test`. `npm test` controleert automatisch dat plaatsen, pompen, droneroute en startpunt binnen de provincie liggen, dat regio's kloppen en dat beide kaartbeelden bestaan.

Het speelgebied verschijnt vanzelf in de keuzelijst. Rasterkaartlagen kunnen enkele MB aan `speel.html` toevoegen; schematische SVG-kaartlagen zijn veel kleiner.

Provinciegrenzen hoeven alleen bij een bewuste kaartupdate opnieuw te worden ingelezen:

```powershell
node scripts\import-outlines.cjs C:\pad\naar\nederland_provincies.geojson
npm run build
```
