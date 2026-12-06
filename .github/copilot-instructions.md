# Topovlucht: agent instructions

A Dutch topography flight game for children aged about 10. The kid flies a helicopter or jet over an unlabelled map and finds towns, waters and regions. Everything ships as one offline file, `speel.html`.

## 1. Architecture

| File | Role | Rule |
|---|---|---|
| `src/core.js` | Pure rules: projection, physics, `world(def)`, scoring, `RULES`, `LAYERS`, `AIRCRAFT` | No DOM. UMD, so `require()` works in Node tests. All game numbers belong here. |
| `src/render.js` | Canvas drawing (`Topo.draw`) | Stateless; it only receives `world`, the layer and colours. It can't be required in Node because it builds `Path2D` objects. |
| `src/app.js` | DOM, hangar, game loop | Reads data and `world` only. **Never branch on `world.id`.** |
| `src/index.html`, `src/styles.css` | Markup and theme | IDs are part of the browser-test contract. |
| `src/provinces/<id>/` | One playable area ("province" is a legacy name for any area) | Self-contained: see §2. |
| `scripts/areas.cjs` | The single loader for area folders | Used by both the build and the tests. |
| `scripts/build.cjs` | Inlines JS, CSS, area JSON and images into `speel.html`; syntax-checks the bundle with `vm.Script` | Zero npm dependencies. |

`speel.html` is a build artifact and is git-ignored. Never commit it; it caused repeated merge conflicts. CI builds it and publishes it to Pages, including `/speel.html` for offline download.

## 2. Extension points (Open/Closed)

| To add | Do this | Don't |
|---|---|---|
| A map or area | Add a folder with `province.json`, `outlines.json`, and one image per `LAYERS` id. It then appears automatically under its `group` in the dropdown. | Edit `app.js`, add `id ===` branches, or add "coming soon" entries. |
| A target type label | Set `kind` on the data: waters `{kind:"RIVIER"}`; towns and regions as the 4th element `[name, lon, lat, "EILAND"]`. Add the Dutch plural to `KINDS` in `app.js`. | Hardcode labels in the UI. |
| A map layer (e.g. #25 white map) | Add an entry to `LAYERS` in `core.js` (`id`, `name`, `alpha`, `dashed`), a render function in `scripts/import-imagery.py` (or an `.svg`) for *every* area, and `credits[id]` per area. Run `import-imagery.py <id> <layer>` to render one layer without re-downloading the others. | Use boolean flags such as `roads`. |
| Scoring or balance | Change `RULES` (e.g. `RULES.bonus` is the challenge multiplier per number of challenges). The live `×` badge reads it. | Repeat numbers in HTML or the README. |
| A challenge (#29 fire squad) | **Known seam:** challenges are currently `has("x")` checks spread across `app.js` (tick, draw, HUD). Before adding a 4th, extract a challenge object with hooks such as `{id, tick(game, flight, dt), draw(ctx, …), hud()}` and iterate over it. | Add a 4th scattered `has()` set. |

Area data contract (`province.json`): `id` = folder name, `name`, `tag`, `group`, `borderLabel`, `credits{layerId:[{text,href}]}`, `imagery` (import-script sources only), `bounds`, `size:[1000,h]` (the shared width keeps flight times equal), `start`, `towns`, `waters[{name,kind,beacon,path}]`, `regions`, `pumps` and `patrol`. Every flight asks *all* targets (`world.missions()`); there are no exercise sets. Optional: `areas` (custom polygons, checked first), `abroad` (a coarse fallback used only when nothing else matches), `borders`, `clock` and `viewScale`. In `outlines.json`, the outline that has the area's own name is the playable border.

## 3. Kid UX rules (target: 10-year-olds)

- **Honest numbers.** Every number shown must be what the rules do. Generate the text from `RULES`/data; don't write it by hand.
- **Never punish the unavoidable.** Flying *through* a country on the way to another is free; the game shows a toast "Je vliegt boven X". A region counts when you *enter* it. `world.defer` postpones a region target that the pilot is already inside. Penalties apply only to clear mistakes: landing on a wrong town dot, or a hint.
- **Simple choices.** The hangar has four: name, map, aircraft and challenges. Don't add a selector when one good default works (the old "Alle plaatsen / Hele werkblad" mode was removed; every flight covers the whole map). No disabled or "binnenkort" teasers. Group the map dropdown (`<optgroup>` by `group`). Show what the choice means in generated text, e.g. "Je zoekt 12 plaatsen, 3 provincies, 1 land en 1 kanaal."
- **Fewer words.** Show the effect live (the `×1,5` badge) instead of explaining it in a table.
- **Everything the player sees is Dutch, at a 10-year-old's level.** No English words (not "jet", "hint" or "pt": write straaljager, gespiekt, punten) and no jargon (not "coördinaten"). Use Dutch atlas names for places: Lissabon, Bazel, Genève, Wenen, Taag. Source names in map credits stay as they are. Code and comments stay English. Buttons are at least 44 px high and work by touch.
- **Correct geography.** Check coordinates against real data (Natural Earth, OSM) before adding rivers or borders. Render the paths over the `roads` image and look at the result. Earlier rivers were drawn ~100 km off.

## 4. Testing

- `npm test` (Node, ~5 s) checks generic **invariants over every area** through `scripts/areas.cjs`:
  - Each area is in its own folder, uses the shared width and camera scale, and has a file and credits for every layer.
  - Every town lies in some area, and every region label lies inside its region.
  - Water beacons lie on their path.
  - Every target is reachable from every other target, within the clock, for both aircraft.
- New areas get tested automatically. **Don't write tests that copy JSON data** (lists of names, counts, coordinates); test behaviour and invariants.
- `npm run build`, then `python tests/browser.py [screenshot-dir]`: Playwright end-to-end tests on the real `speel.html`. They use Edge by default (`BROWSER_CHANNEL=chromium` in CI). Run them after any UI, HTML ID or flow change. Advance the fake clock (`page.clock.run_for`) before reading canvas pixels. Call `instrument(page)` again after any `reload()`.
- CI (`.github/workflows/pages.yml`) runs unit tests, the build and browser tests on every PR. Only `main` deploys.

## 5. Working conventions

- Keep it simple: plain JS, no frameworks, no npm dependencies. A minifier isn't worth it, because over 97% of `speel.html` is base64 WebP. Recompressing images is the real lever for size.
- Files use CRLF line endings. Scripted edits must handle `\r\n`.
- Before closing an issue, check:
  - The code style matches.
  - Flight times work for the map size (the reachability test).
  - Every town and region sits on the right spot (render and look).
  - The README is updated.
  - The browser tests pass.
- Pick the smallest change that fits an existing extension point in §2. If none fits, add the seam first (one small refactor), then the feature.

## 6. Readiness for open issues

| Issue | Status / approach |
|---|---|
| #22 zoom with bonus | Done: `RULES.zoom` levels feed `camera(…, zoom)`; the bonus counts only for a mission flown zoomed in from start to finish (`game.zoomLow`, reset in `brief()`; Overzicht/spieken count as zoomed out). |
| #23 study the map before take-off | Add a hangar "bekijk kaart" (view map) state that reuses the follow camera, `RULES.zoom` and the map-layer button; no clock, no score. |
| #24 show the current map on the button | Done: the button shows "🗺 {layer name}". |
| #25 white map | A `LAYERS` entry plus a plain SVG per area. |
| #26 night flight | Done: the `night` layer is NASA Black Marble from GIBS, rendered at native resolution and then smoothly upscaled (small areas like Drenthe would look blocky otherwise). There's no score change; follow-ups such as limited visibility or a night bonus go through `RULES`. |
| #21 mid-air refuel | Done: part of the fuel challenge, not a new one. `RULES.tanker` plus pure `launchTanker`/`advanceTanker` in `core.js`; R key or button, gated by `has("fuel")`. |
| #29 fire squad | Needs the challenge-hook seam first (§2). |
| #27 share homework / request a map | Add an issue template that asks for the place list, waters and regions (the `province.json` shape). |
| #28 banner behind the plane | Cosmetic, in `render.js` `aircraft()`; reuse the Santa-mode pattern. |
| #30 border/river accuracy | Rivers are fixed. Borders are still the simplified Natural Earth outlines; use a higher resolution if needed. |
| #31 bonus math | Done: `RULES.bonus`, shown as a live `×` badge. |
| #32 share highscore | `canvas.toBlob` plus the Web Share API, with a download fallback. Keep it offline-safe. |
