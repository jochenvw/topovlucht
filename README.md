# Topovlucht

**[Speel Topovlucht online](https://jochenvw.github.io/topovlucht/)** via GitHub Pages. Een push naar `main` test het spel en publiceert een nieuwe versie.

Open **speel.html** in een moderne browser. Geen installatie, server, account of internet nodig.

Een Nederlandstalig topografiespel: vlieg met een helikopter of straaljager over een kaart zonder namen. Vind de gevraagde plek, verdien punten en verbeter je eigen record.

## Spelen

- Stuur met de pijltjestoetsen of WASD. Boven is noord.
- Met **Wegenkaart** wissel je vóór of tijdens de vlucht tussen de luchtfoto en een kaart met wegen, water, bos en bebouwing. Beide kaarten werken offline en tonen geen plaatsnamen.
- Tijdens de vlucht vult de kaart het venster en scrollt het landschap onder je toestel. **Overzicht** toont de hele provincie; **Terug naar toestel** volgt je weer. **Volledig scherm** verbergt ook de browserrand waar de browser dit ondersteunt.
- Houd de muisknop of je vinger op de kaart om naar die plek te vliegen. Loslaten remt af.
- Vlieg over een stip om een plaats te bezoeken. Een verkeerde plaats kost 25 punten; je score wordt nooit negatief.
- Een goede aankomst levert 100 punten plus maximaal 100 snelheidspunten op. De bonus loopt in 40 seconden af.
- **Even spieken** markeert het doel voor 25 punten, eenmaal per opdracht.
- Pauzeer met P, Escape of de pauzeknop. De vlucht pauzeert ook bij het verlaten van het venster.
- Elke bestemming heeft een aftelklok van 45 seconden. Een goede aankomst geeft je opnieuw 45 seconden. Is de tijd op? Je vlucht stopt en je kunt weer vanaf de eerste opdracht beginnen.
- Kies een verzonnen pilotennaam. Het **Pilotenpodium** bewaart op dit apparaat de beste score per bijnaam en toont de top vijf per oefenmodus. Ook punten vóór een time-out tellen mee. Beide toestellen delen het podium: de jet vliegt sneller en kan daardoor een hogere snelheidsbonus verdienen. De aparte toestelrecords blijven voor voltooide vluchten.

Alleen Drenthe is speelbaar. De overige provincies in de keuzelijst zijn expliciet nog niet beschikbaar.

## Oefenstof

**12 plaatsen:** Roden, Assen, Zuidlaren, Meppel, Beilen, Westerbork, Borger, Hoogeveen, Emmen, Klazienaveen, Coevorden en Schoonebeek.

**Hele werkblad:** bovenstaande plaatsen plus de Drentsche Hoofdvaart, Groningen, Friesland, Overijssel en Duitsland. Bij het kanaal telt elk punt op de getekende lijn; bij een regio telt het binnenvliegen van het juiste gebied. De bonusroute van Assen via Westerbork naar Emmen is geen aparte spelmodus.

De provinciegrenzen zijn echte, vereenvoudigde geografische contouren. De plaatsen gebruiken lengte- en breedtegraden. De ondergrond toont echte akkers, wegen, meren, bossen en bebouwing. Alleen de oefenlijn voor het kanaal is schematisch.

Bron luchtfoto: Samenwerkingsverband Beeldmateriaal, 2025, via de [PDOK WMS](https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&REQUEST=GetCapabilities), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Laag `2025_ortho25`, EPSG:4326, uitsnede 5.98–7.24° O en 52.57–53.25° N; verkleind naar 2400 × 2160 pixels, gecomprimeerd als WebP en gemengd met kaartkleuren. De foto is in `speel.html` ingebouwd.

Bron wegenkaart: [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), gegevens © [OpenStreetMap-bijdragers (ODbL)](https://www.openstreetmap.org/copyright). `scripts\import-roads.py` tekent de naamloze kaart uit openbare vectortegels op zoomniveau 10. De ingebouwde WebP is op dezelfde uitsnede geprojecteerd als de luchtfoto; er worden tijdens het spelen geen tegels opgehaald.

Bron provinciegeometrie: [DataLab Emmen, nederland_provincies.geojson](https://github.com/DataLabEmmen/public-files/blob/main/nederland_provincies.geojson). Deze bron wordt ook in het spel vermeld. Er worden geen externe kaarttegels, lettertypen of afbeeldingen geladen.

## Ontwikkelen

Node.js 18+ voor de bouw en logische tests; geen npm-pakketten nodig.

```powershell
npm run build
npm test
```

`src\index.html`, `src\styles.css`, `src\map-data.js`, `src\core.js` en `src\app.js` worden samengevoegd tot het zelfstandige `speel.html`. Bewerk de bronbestanden en bouw daarna opnieuw.

Optionele browsertests gebruiken Python met Playwright en Microsoft Edge:

```powershell
python -m pip install playwright
npm run test:browser
```

De geografische bron hoeft alleen bij een bewuste kaartupdate opnieuw te worden ingelezen:

```powershell
node scripts\import-map.cjs C:\pad\naar\nederland_provincies.geojson
npm run build
```
