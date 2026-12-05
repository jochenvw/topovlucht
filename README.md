# Topovlucht

**[Speel Topovlucht online](https://jochenvw.github.io/topovlucht/)**. Een push naar `main` test het spel en publiceert een nieuwe versie. Je kunt ook `speel.html` openen in een moderne browser: installeren, internet of een account is niet nodig.

Topovlucht is een Nederlandstalig topografiespel. Vlieg met een helikopter of straaljager over een kaart zonder plaatsnamen en land bij de gevraagde bestemming om punten te verdienen.

## Spelen

- Vlieg met de pijltjestoetsen of WASD. Houd de muisknop of vinger op de kaart om daarheen te vliegen; loslaten remt af.
- Wissel met **Wegenkaart** tussen luchtfoto en wegenkaart. Gebruik **Overzicht** om de hele provincie te zien en **Terug naar toestel** om je vlucht te volgen.
- Vlieg over een stip om een plaats te bezoeken. Een goede aankomst levert 100 punten plus maximaal 100 snelheidspunten op; een verkeerde plek kost 25 punten. Je score wordt niet negatief.
- **Even spieken** markeert het doel en kost 25 punten. Pauzeer met P, Escape of de pauzeknop.
- Elke bestemming heeft een tijdslimiet. Bij een time-out stopt je vlucht; je kunt opnieuw beginnen.
- Kies een pilotennaam: het podium bewaart op dit apparaat je beste score per naam, gebied en oefenmodus.

### Uitdagingen

Schakel in de hangar één of meer uitdagingen in. Elke uitdaging geeft 50% extra punten per goede aankomst; met alle drie krijg je driemaal zoveel.

| Uitdaging | Effect |
|---|---|
| 📡 **Radarpiloot** | Plaatsen verschijnen pas dichtbij; bezochte plaatsen blijven zichtbaar. |
| ⛽ **Brandstof** | Vliegen verbruikt brandstof. Tank bij een pomp; zonder brandstof volgt een noodlanding. |
| 🛸 **Drone** | Een drone achtervolgt je en kan punten afpakken. Bij een pomp ben je veilig. |

Drenthe, Centraal-Europa en Spanje zijn speelbaar. Andere provincies staan als *binnenkort* in de keuzelijst.

## Oefenstof

- **Drenthe:** 12 plaatsen; het hele werkblad bevat ook provincies, buurlanden en de Drentsche Hoofdvaart.
- **Centraal-Europa:** plaatsen, landen, gebergten, meren en rivieren.
- **Spanje:** steden en eilanden; het hele werkblad bevat ook landen, zeeën, gebergten en rivieren.

De Drentse ondergrond gebruikt een luchtfoto en wegenkaart. Centraal-Europa en Spanje gebruiken schematische kaartlagen; provincie- en landsgrenzen zijn vereenvoudigd. Pompen en drone zijn verzonnen.

## Kaartbronnen

- **Luchtfoto Drenthe:** Samenwerkingsverband Beeldmateriaal, 2025, via de [PDOK WMS](https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&REQUEST=GetCapabilities), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Laag `2025_ortho25`, EPSG:4326, uitsnede 5.98–7.24° O en 52.57–53.25° N; verkleind naar 2400 × 2160 pixels, gecomprimeerd als WebP en gemengd met kaartkleuren.
- **Drentse wegenkaart:** [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), gegevens © [OpenStreetMap-bijdragers (ODbL)](https://www.openstreetmap.org/copyright).
- **Provinciegrenzen:** [DataLab Emmen](https://github.com/DataLabEmmen/public-files/blob/main/nederland_provincies.geojson).
- **Landsgrenzen:** [Natural Earth](https://www.naturalearthdata.com/), public domain.

Kaarten zijn ingebouwd in `speel.html`; tijdens het spelen worden geen externe kaarttegels, lettertypen of afbeeldingen geladen.

## Ontwikkelen

Voor bouwen en logische tests is Node.js 18+ nodig. Er zijn geen npm-pakketten nodig.

```powershell
npm run build
npm test
```

`scripts\build.cjs` voegt bronbestanden en kaartbeelden samen tot het zelfstandige `speel.html`. Bewerk bestanden in `src\` en bouw daarna opnieuw.

Optionele browsertests vereisen Python, Playwright en Microsoft Edge:

```powershell
python -m pip install playwright
npm run test:browser
```

### Een speelgebied toevoegen

1. Maak `src\provinces\<id>\province.json` naar het voorbeeld van een bestaand gebied. Definieer onder meer de kaartgrenzen, afmetingen, startpositie, doelen en oefenmodi. Optioneel kun je eigen `outlines.json`, oefengebieden, pompen en een dronepatrouille toevoegen.
2. Voeg `aerial`- en `roads`-kaartlagen toe als WebP of SVG. Voor rasterkaarten kun je `python scripts\import-imagery.py <id>` gebruiken; hiervoor zijn Pillow en mapbox-vector-tile nodig.
3. Voer `npm run build` en `npm test` uit. Het gebied verschijnt daarna automatisch in de keuzelijst.

Werk provinciegrenzen alleen bij als de kaart bewust wordt bijgewerkt:

```powershell
node scripts\import-outlines.cjs C:\pad\naar\nederland_provincies.geojson
npm run build
```
