# Topovlucht

**[Speel Topovlucht online](https://jochenvw.github.io/topovlucht/)**. Wil je offline spelen? Download [speel.html](https://jochenvw.github.io/topovlucht/speel.html) en open het in een moderne browser: installeren, internet of een account is niet nodig.

Topovlucht is een Nederlandstalig topografiespel. Vlieg met een helikopter of straaljager over een kaart zonder plaatsnamen en land bij de gevraagde bestemming om punten te verdienen.

Elke Pages-publicatie serveert het spel ook onder een URL met de commit-ID, zodat een nieuwe versie een nieuwe cachekey krijgt.

## Spelen

- Vlieg met de pijltjestoetsen of WASD. Houd de muisknop of vinger op de kaart om daarheen te vliegen; loslaten remt af.
- De kaartknop (**🗺 Luchtfoto**) wisselt tussen de kaartlagen: luchtfoto, wegenkaart en nacht. 's Nachts zie je alleen de lichtjes van steden en dorpen: grote steden vind je snel, de rest is lastiger. **Overzicht** toont de hele provincie; **Terug naar toestel** volgt je vlucht. Volledig scherm is beschikbaar waar je browser het ondersteunt.
- Met **🎅 Kerst** zet je de slee, sneeuw en feestverlichting aan.
- Vlieg over een stip om een plaats te bezoeken. Een goede aankomst levert 100 punten plus maximaal 100 snelheidspunten op; over een verkeerde stip vliegen kost 25 punten. Je score wordt niet negatief.
- Een land, zee of gebied telt zodra je erin vliegt. Overvliegen van andere gebieden is gratis; je ziet alleen waar je bent. Ben je er al, dan vraagt het spel eerst een ander doel.
- **Even spieken** markeert het doel en kost 25 punten. Pauzeer met P, Escape of de pauzeknop.
- **Zoomen** met + en −, het muiswiel of de knoppen op de kaart. Vlieg je een hele opdracht ingezoomd, dan krijg je extra punten: +25% of +50%.
- De klok geeft 45 seconden in Drenthe en Spanje, 90 seconden in Centraal-Europa; elke goede aankomst geeft nieuwe tijd. Bij time-out stopt de vlucht.
- Elke vlucht vraagt alle plaatsen, wateren en gebieden van de kaart in willekeurige volgorde. Onder de kaartkeuze staat wat je gaat zoeken.
- Het podium bewaart op dit apparaat je beste score per naam en kaart en toont de top vijf.

### Uitdagingen

Schakel in de hangar één of meer uitdagingen in voor extra punten per goede aankomst: één uitdaging ×1,5, twee ×2, alle drie ×3. Het bonusgetal naast **Uitdagingen** verandert mee; de waarden staan in `RULES.bonus` in `src\core.js`.

| Uitdaging | Effect |
|---|---|
| 📡 **Radarpiloot** | Plaatsen verschijnen pas dichtbij; bezochte plaatsen blijven zichtbaar. |
| ⛽ **Brandstof** | Vliegen verbruikt brandstof. Tank bij een pomp; zonder brandstof volgt een noodlanding. Bijna leeg? Druk op **R** (of de knop 🛩 Tankvliegtuig): het tankvliegtuig vliegt naar je toe en tankt je in de lucht bij. Dat kost 50 punten en kan twee keer per vlucht. Liever zonder? Zet "Tankvliegtuig mag helpen" uit in de hangar. |
| 🛸 **Drone** | Een drone achtervolgt je en kan punten afpakken. Bij een pomp ben je veilig. |

Speelbaar: Drenthe (Nederland), Centraal-Europa en Spanje (Europa).

## Oefenstof en kaartbronnen

- **Drenthe:** 12 plaatsen, de Drentsche Hoofdvaart, 3 buurprovincies en Duitsland.
- **Centraal-Europa:** plaatsen, landen, gebergten, meren en rivieren.
- **Spanje:** steden, eilanden, landen, zeeën, gebergten, de Taag en de Straat van Gibraltar.

De Drentse luchtfoto is van Samenwerkingsverband Beeldmateriaal (2025), via de [PDOK WMS](https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&REQUEST=GetCapabilities), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). De luchtbeelden van Spanje en Centraal-Europa zijn van [IGN/PNOA](https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&REQUEST=GetCapabilities), © IGN / SCNE, PNOA, Copernicus Sentinel-2 en NASA/MODIS, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

De wegenkaarten zijn van [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), gegevens © [OpenStreetMap-bijdragers (ODbL)](https://www.openstreetmap.org/copyright). Provinciegrenzen: [DataLab Emmen](https://github.com/DataLabEmmen/public-files/blob/main/nederland_provincies.geojson). Landsgrenzen: [Natural Earth](https://www.naturalearthdata.com/), public domain. De nachtkaarten zijn [NASA Black Marble 2016](https://earthobservatory.nasa.gov/features/NightLights) via [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api), public domain. Kaarten zijn ingebouwd in `speel.html`, en elk gebied toont zijn eigen bronvermelding op de kaart; er worden tijdens het spelen geen externe tegels, lettertypen of afbeeldingen geladen.

## Ontwikkelen

Voor bouwen en logische tests is Node.js 18+ nodig. Er zijn geen npm-pakketten nodig.

```powershell
npm run build
npm test
```

`scripts\build.cjs` voegt bronbestanden en kaartbeelden samen tot het zelfstandige `speel.html` en controleert de JavaScript-syntaxis. `speel.html` is een bouwresultaat en staat niet in git: bewerk bestanden in `src\` en bouw opnieuw.

GitHub Actions draait bij elke pull request de logische tests, de build en de browsertests (Chromium). Alleen `main` wordt gepubliceerd.

Browsertests vereisen Python en Playwright, en gebruiken standaard Microsoft Edge (`BROWSER_CHANNEL=chromium` voor Playwright-Chromium). Geef een map mee om screenshots te bewaren:

```powershell
python -m pip install playwright
npm run build
python tests\browser.py screenshots
```

### Een speelgebied toevoegen

Een speelgebied staat volledig in één map, `src\provinces\<id>\`. De app-code kent geen gebiedsnamen.

| Bestand | Inhoud |
|---|---|
| `province.json` | `id` (= mapnaam), `name`, `tag`, `group` (kopje in de keuzelijst), `borderLabel`, `credits` per kaartlaag, `imagery` (bronnen voor het importscript), `bounds`, `size` (breedte 1000), `start`, `towns`, `waters` en `regions` met een optioneel `kind` (bijv. EILAND, RIVIER, LAND, GEBERGTE), `pumps` en `patrol`. Optioneel: `areas`, `abroad`, `borders`, `clock`, `viewScale`. |
| `outlines.json` | Contouren; één heet zoals het gebied zelf (de speelgrens), andere zijn buurgebieden. |
| `aerial.webp`/`.svg`, `roads.webp`/`.svg`, `night.webp`/`.svg` | Eén afbeelding per kaartlaag uit `LAYERS` in `src\core.js`. Raster maken: `python scripts\import-imagery.py <id> [aerial roads night]` (zonder lagen: allemaal; Pillow en mapbox-vector-tile nodig). |

Voer daarna `npm run build` en `npm test` uit. De tests controleren elk gebied automatisch: elke stad ligt in een gebied, elk label in zijn eigen gebied, elk water-baken op zijn pad, en beide toestellen halen elk doel binnen de tijd.

Werk provinciegrenzen alleen bij als de kaart bewust wordt bijgewerkt:

```powershell
node scripts\import-outlines.cjs C:\pad\naar\nederland_provincies.geojson  # schrijft src\provinces\drenthe\outlines.json
npm run build
```
