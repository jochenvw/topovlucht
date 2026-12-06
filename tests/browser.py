"""End-to-end tests against the offline artifact. Uses installed Microsoft Edge; set BROWSER_CHANNEL=chromium in CI."""
import json
import math
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
WORLD = "Topo.world(Topo.provinces.drenthe)"
RED = lambda rgba: rgba[0] > 150 and rgba[1] < 90 and rgba[2] < 100


def screenshot(page, name):
    if SHOTS:
        SHOTS.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(SHOTS / f"{name}.png"), full_page=True)


def world(page, expression):
    return page.evaluate(f"() => {{ const w = {WORLD}; return {expression}; }}")


def target(page, name):
    return page.evaluate(f"name => [...{WORLD}.towns, ...{WORLD}.waters, ...{WORLD}.regions].find(t => t.name === name)", name)


def screen(page, point):
    """Page coordinates of a world point, clamped to the visible map."""
    rect = page.locator("#map").bounding_box()
    a, e, f = page.evaluate("""() => {
      const c = document.querySelector('#map'), m = c.getContext('2d').getTransform(), r = c.width / c.clientWidth;
      return [m.a / r, m.e / r, m.f / r];
    }""")
    return (rect["x"] + max(6, min(rect["width"] - 6, e + point["x"] * a)),
            rect["y"] + max(6, min(rect["height"] - 6, f + point["y"] * a)))


def pixel(page, point):
    return page.evaluate("""p => {
      const x = document.querySelector('#map').getContext('2d'), m = x.getTransform();
      return Array.from(x.getImageData(Math.round(m.a * p.x + m.e), Math.round(m.d * p.y + m.f), 1, 1).data);
    }""", point)


def instrument(page):
    page.evaluate("""() => {
      const advance = Topo.advanceFlight;
      Topo.advanceFlight = (flight, ...rest) => { const p = advance(flight, ...rest); window.__flight = { ...flight }; return p; };
    }""")


def found(page):
    return int(page.locator("#found").inner_text().split(" / ")[0])


def score(page):
    return int(page.locator("#score").inner_text().replace(".", ""))


def fly_to(page, point, until_found=None, steps=150):
    page.locator("#map").scroll_into_view_if_needed()
    rect = page.locator("#map").bounding_box()
    page.mouse.move(rect["x"] + rect["width"] / 2, rect["y"] + rect["height"] / 2)
    page.mouse.down()
    for _ in range(steps):
        page.mouse.move(*screen(page, point))
        page.clock.run_for(200)
        flight = page.evaluate("window.__flight")
        done = found(page) >= until_found if until_found is not None else \
            flight and math.hypot(flight["x"] - point["x"], flight["y"] - point["y"]) < 13
        if done or page.locator("#result-overlay").is_visible():
            page.mouse.up()
            return
    page.mouse.up()
    screenshot(page, "failed-flight")
    raise AssertionError(f"Did not reach {point}: {page.evaluate('window.__flight')} {page.locator('#feedback').inner_text()}")


def fly_mission(page, number):
    fly_to(page, target(page, page.locator("#mission-name").inner_text()), number)
    page.clock.run_for(1700)


def board(page):
    return page.evaluate("() => JSON.parse(localStorage.getItem('topovlucht:podium:drenthe:worksheet:v2'))")


def to_hangar(page, aircraft="helicopter", challenges=(), pilot="Piloot"):
    if not page.locator("#setup").is_visible():
        page.locator("#result-settings").click()
    page.locator(f'[data-aircraft="{aircraft}"]').click()
    for c in ("radar", "fuel", "drone"):
        page.locator(f"#challenge-{c}").set_checked(c in challenges)
    page.locator("#pilot").fill(pilot)


with sync_playwright() as p:
    browser = p.chromium.launch(channel=os.environ.get("BROWSER_CHANNEL", "msedge"), headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1100}, device_scale_factor=1)
    errors, network = [], []
    page.on("pageerror", lambda error: (errors.append(str(error)), print(f"BROWSER ERROR: {error}", flush=True)))
    page.on("request", lambda r: network.append(r.url) if r.url.startswith("http") else None)
    page.clock.install()
    page.add_init_script("Math.random = () => 0.5")
    page.goto((ROOT / "speel.html").as_uri() + "?scoutTheme=light")
    page.clock.run_for(200)

    # —— Hangar ——
    assert page.title().startswith("Topovlucht") and page.locator("#setup").is_visible()
    assert page.locator("#province-title").inner_text() == "Drenthe"
    assert page.locator("#province").input_value() == "drenthe"
    assert page.locator("#province optgroup").evaluate_all("gs => gs.map(g => [g.label, ...[...g.children].map(o => o.text)])") == [
        ["Nederland", "Drenthe"], ["Europa", "Centraal-Europa", "Spanje"],
    ], "Grouped, sorted, and no greyed-out teasers"
    assert page.locator("#province option[disabled]").count() == 0
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator("#province").select_option("central-europe")
    assert page.locator("#province-title").inner_text() == "Centraal-Europa"
    assert page.locator("#province-prefix").inner_text() == "EU"
    assert page.locator("#border-legend").inner_text() == "Landsgrens"
    assert page.locator("#target-count").inner_text() == "19 opdrachten"
    assert page.locator("#targets-note").inner_text() == "Je zoekt 9 plaatsen, 1 meer, 3 rivieren, 4 landen, 1 gebied en 1 gebergte."
    assert page.locator("#mission-time").inner_text() == "01:30"
    assert "90 seconden per plek" in page.locator(".start-note").inner_text()
    assert "Natural Earth" in page.locator("#map-credit").inner_text(), "Each area credits its own sources"
    page.locator("#map-layer").click()
    assert page.locator("#map-layer").inner_text().endswith("Wegenkaart")
    assert "OpenStreetMap" in page.locator("#map-credit").inner_text()
    page.locator("#province").select_option("drenthe")
    assert page.locator("#mission-time").inner_text() == "00:45"
    assert "45 seconden per plek" in page.locator(".start-note").inner_text()
    assert "OpenStreetMap" in page.locator("#map-credit").inner_text(), "The chosen layer survives switching areas"
    page.locator("#map-layer").click()
    assert page.locator("#map-layer").inner_text().endswith("Nacht")
    assert "NASA" in page.locator("#map-credit").inner_text()
    page.locator("#map-layer").click()
    assert "PDOK" in page.locator("#map-credit").inner_text()
    page.locator("#province").select_option("central-europe")
    page.locator("#province").select_option("drenthe")
    screenshot(page, "desktop-hangar")
    page.locator("#theme").click()
    assert page.locator("html").get_attribute("data-theme") == "dark"
    screenshot(page, "desktop-dark")
    page.locator("#theme").click()

    # Santa mode is cosmetic, reversible, and available in the hangar and in flight.
    page.evaluate("""() => {
      const aircraft = Topo.draw.aircraft, snow = Topo.draw.snow, town = Topo.draw.town;
      Topo.draw.aircraft = (...args) => { window.__santa = args.at(-1); return aircraft(...args); };
      Topo.draw.snow = (...args) => { window.__snow = (window.__snow || 0) + 1; return snow(...args); };
      Topo.draw.town = (...args) => { (window.__towns ??= new Set()).add(args[1].name); return town(...args); };
    }""")
    toggle = page.locator("#santa-mode")
    assert toggle.is_visible() and toggle.get_attribute("aria-pressed") == "false"
    toggle.click()
    page.clock.run_for(100)
    assert toggle.get_attribute("aria-pressed") == "true"
    assert page.locator("body").get_attribute("data-santa") == "true"
    assert page.evaluate("window.__santa && window.__snow > 0")
    assert set(page.evaluate("Array.from(window.__towns)")) == set(world(page, "w.towns.map(t => t.name)"))
    screenshot(page, "desktop-santa")
    toggle.click()
    page.clock.run_for(100)
    snow_count = page.evaluate("window.__snow")
    assert not page.evaluate("window.__santa")
    page.clock.run_for(100)
    assert page.evaluate("window.__snow") == snow_count
    page.locator("#province").select_option("spain")
    assert page.locator("#province-title").inner_text() == "Spanje"
    assert page.locator("#province-prefix").inner_text() == "ES"
    assert page.locator("#province-tag").inner_text() == "SPANJE"
    assert page.locator("#target-count").inner_text() == "18 opdrachten"
    assert page.locator("#mode").count() == 0, "No exercise picker: every flight covers the whole map"
    note = page.locator("#targets-note").inner_text()
    assert "7 plaatsen" in note and "2 eilanden" in note and "3 landen" in note and "1 rivier" in note, note
    page.locator("#province").select_option("drenthe")

    meppel = target(page, "Meppel")
    page.clock.run_for(100)
    assert RED(pixel(page, meppel)), "Dots are visible without radar"
    page.locator("#challenge-radar").check()
    page.clock.run_for(100)
    assert page.locator("#bonus-preview").inner_text() == "×1,5"
    assert not RED(pixel(page, meppel)), "Radar hides distant dots"
    page.locator("#challenge-fuel").check()
    page.locator("#challenge-drone").check()
    assert page.locator("#bonus-preview").inner_text() == "×3"
    screenshot(page, "desktop-challenges")
    for c in ("radar", "fuel", "drone"):
        page.locator(f"#challenge-{c}").uncheck()
    assert page.locator("#bonus-preview").inner_text() == "×1"
    page.clock.run_for(100)
    pump = world(page, "w.pumps[0]")
    bare = pixel(page, pump)
    page.locator("#challenge-drone").check()
    page.clock.run_for(100)
    assert pixel(page, pump) != bare, "Pumps are the drone's safe zones, so they show with the drone alone"
    page.locator("#challenge-drone").uncheck()

    sample = lambda: page.locator("#map").evaluate("c => Array.from(c.getContext('2d').getImageData(c.width/2, c.height/2, 8, 8).data)")
    aerial = sample()
    page.locator("#map-layer").click()
    page.clock.run_for(100)
    assert "OpenStreetMap" in page.locator("#map-credit").inner_text() and sample() != aerial
    brightness = lambda: page.locator("#map").evaluate("""c => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
        return sum / (d.length / 4) / 3;
    }""")
    day = brightness()
    page.locator("#map-layer").click()
    page.clock.run_for(100)
    assert page.locator("#map-layer").inner_text().endswith("Nacht") and brightness() < day / 2, "The night map is dark"
    print("PASS hangar: province list, theme, radar preview, multiplier preview, road map, night map")

    # —— Classic helicopter flight ——
    instrument(page)
    page.locator("#pilot").fill("Bliksemvos")
    page.locator("#start").click()
    page.clock.run_for(500)
    before = page.evaluate("window.__flight")
    mission = page.locator("#mission-name").inner_text()
    toggle.click()
    page.clock.run_for(100)
    assert page.evaluate("window.__santa") and page.locator("#mission-name").inner_text() == mission
    toggle.click()
    page.clock.run_for(100)
    assert not page.evaluate("window.__santa") and toggle.get_attribute("aria-pressed") == "false"
    assert page.locator("#map").bounding_box() == {"x": 0, "y": 0, "width": 1440, "height": 1100}
    assert page.locator("#multiplier").is_hidden() and page.locator("#fuel-gauge").is_hidden()
    mission = page.locator("#mission-name").inner_text()
    page.locator("#map-layer").click()
    assert "PDOK" in page.locator("#map-credit").inner_text() and page.locator("#mission-name").inner_text() == mission
    landmark = screen(page, before)
    page.keyboard.down("ArrowRight")
    page.clock.run_for(1000)
    page.keyboard.up("ArrowRight")
    after = page.evaluate("window.__flight")
    assert after["x"] > before["x"] + 50, (before, after)
    assert screen(page, before)[0] < landmark[0] - 50, "Terrain scrolls under the aircraft"
    page.keyboard.press("p")
    timer, position = page.locator("#mission-time").inner_text(), page.evaluate("window.__flight")
    page.clock.run_for(4000)
    assert page.locator("#pause-overlay").is_visible() and page.locator("#mission-time").inner_text() == timer
    assert page.evaluate("window.__flight") == position
    page.locator("#resume").click()
    toggle.click()
    page.clock.run_for(100)
    assert page.evaluate("window.__santa")
    fly_mission(page, 1)
    toggle.click()
    first = score(page)
    assert 100 <= first <= 200
    wrong = world(page, f"w.towns.find(t => t.name !== {json.dumps(page.locator('#mission-name').inner_text())} && t.name !== 'Roden')")
    fly_to(page, wrong)
    assert page.locator("#feedback").get_attribute("data-kind") == "error"
    penalised = score(page)
    assert penalised <= first - 25
    page.clock.run_for(3000)
    assert score(page) == penalised, "No repeated penalty while hovering"
    page.locator("#hint").click()
    assert page.locator("#hint").is_disabled() and score(page) == max(0, penalised - 25)
    screenshot(page, "desktop-flight")
    for n in range(2, 18):
        fly_mission(page, n)
    assert page.locator("#result-banner").inner_text() == "MISSIE VOLBRACHT"
    assert "Alle 17 plekken" in page.locator("#result-summary").inner_text()
    assert "Plek 1 op het podium" in page.locator("#result-best").inner_text()
    assert "Bliksemvos · 🚁 ·" in page.locator("#result-board").inner_text()
    assert board(page)[0]["name"] == "Bliksemvos"
    screenshot(page, "desktop-results")
    print("PASS helicopter: keyboard, pointer, scrolling, pause, penalties, hint, all 17 targets, podium")

    # —— Jet through every target ——
    to_hangar(page, "jet", pilot="Ster")
    assert "Bliksemvos" in page.locator("#hangar-board").inner_text(), "One podium per map"
    assert not page.locator("#tanker-help").is_visible(), "The tanker option belongs to Brandstof"
    page.locator("#start").click()
    page.clock.run_for(200)
    for n in range(1, 18):
        fly_mission(page, n)
    assert "Alle 17 plekken" in page.locator("#result-summary").inner_text()
    assert {r["aircraft"] for r in board(page)} == {"helicopter", "jet"}
    print("PASS jet: all 17 targets, including waterway and four neighbouring regions")

    # —— All three challenges ——
    to_hangar(page, challenges=("radar", "fuel", "drone"), pilot="Radar Rik")
    page.locator("#start").click()
    page.clock.run_for(200)
    assert page.locator("#multiplier").inner_text() == "×3" and page.locator("#fuel-gauge").is_visible()
    for _ in range(60):  # Hover at the start: the drone patrols past, rests, then comes for us.
        page.clock.run_for(250)
        if "drone" in page.locator("#feedback").inner_text():
            break
    assert "drone" in page.locator("#feedback").inner_text(), page.locator("#feedback").inner_text()
    fly_to(page, target(page, page.locator("#mission-name").inner_text()), 1)
    assert score(page) >= 300, f"All challenges triple the reward: {score(page)}"
    page.clock.run_for(1700)
    used = float(page.locator("#fuel-level").evaluate("b => parseFloat(b.style.width)"))
    assert used < 100, "Flying burns fuel"
    pump = world(page, "w.pumps.reduce((a, b) => Math.hypot(a.x - window.__flight.x, a.y - window.__flight.y) < Math.hypot(b.x - window.__flight.x, b.y - window.__flight.y) ? a : b)")
    fly_to(page, pump)
    assert page.locator("#fuel-level").evaluate("b => b.style.width") == "100%", "A pump fills the tank"
    screenshot(page, "desktop-challenge-flight")
    page.clock.fast_forward(46000)
    assert page.locator("#result-banner").inner_text() == "TIJD IS OM"
    assert "Radar Rik · 🚁 📡⛽🛸" in page.locator("#result-board").inner_text()
    print("PASS challenges: ×3 multiplier, drone tags, fuel burns, pump refills, podium badges")

    # —— Mid-air refuel (#21) ——
    to_hangar(page, "jet", challenges=("fuel",), pilot="Tankpiloot")
    assert page.locator("#tanker-help").is_checked(), "The tanker helps unless switched off"
    page.locator("#start").click()
    page.clock.run_for(200)
    assert "nog 2×" in page.locator("#tanker").inner_text()
    fly_to(page, world(page, "w.project([6.61, 53.17])"))
    level = lambda: float(page.locator("#fuel-level").evaluate("b => parseFloat(b.style.width)"))
    assert level() < 100, "Flying burns fuel"
    before = score(page)
    page.keyboard.press("r")
    page.clock.run_for(300)
    assert score(page) == before - min(before, 50), "Calling the tanker costs points"
    assert page.locator("#tanker").is_disabled(), "One tanker at a time"
    screenshot(page, "desktop-tanker")
    page.clock.run_for(3000)
    assert level() > 99 and "Bijgetankt" in page.locator("#feedback").inner_text(), "The tanker fills the tank"
    assert "nog 1×" in page.locator("#tanker").inner_text()
    page.locator("#tanker").click()
    page.clock.run_for(3000)
    assert page.locator("#tanker").is_disabled() and "Geen" in page.locator("#tanker").inner_text()
    page.keyboard.press("r")
    page.clock.run_for(300)
    assert "Bijgetankt" in page.locator("#feedback").inner_text(), "No third tanker"
    page.clock.fast_forward(46000)
    print("PASS tanker: R calls it, costs points, refuels in the air, two per flight")

    # —— Zoom (#22) ——
    to_hangar(page, pilot="Zoomer")
    page.locator("#start").click()
    page.clock.run_for(200)
    km = lambda: int(page.locator("#scale-label").inner_text().split()[0])
    zoom_state = lambda: page.locator("#zoom-bonus").get_attribute("data-state")
    normal = km()
    page.keyboard.press("+")
    page.keyboard.press("+")
    page.clock.run_for(100)
    assert km() < normal and page.locator("#zoom-in").is_disabled(), "Zoomed in to the last level"
    assert zoom_state() == "pending", "Zooming in halfway counts from the next place"
    fly_mission(page, 1)
    assert "🔍" not in page.locator("#feedback").inner_text()
    assert zoom_state() == "active" and page.locator("#zoom-bonus").inner_text() == "+50%"
    screenshot(page, "desktop-zoom")
    fly_mission(page, 2)
    assert "(🔍 +50%)" in page.locator("#feedback").inner_text(), page.locator("#feedback").inner_text()
    page.mouse.move(*screen(page, page.evaluate("window.__flight")))
    page.mouse.wheel(0, 200)
    page.clock.run_for(100)
    assert page.locator("#zoom-bonus").inner_text() == "+25%" and "Uitgezoomd" in page.locator("#flight-toast").inner_text()
    page.keyboard.press("-")
    page.keyboard.press("-")
    assert page.locator("#zoom-out").is_disabled() and km() > normal
    page.locator("#zoom-in").click()
    page.clock.run_for(100)
    assert km() == normal and page.locator("#zoom-bonus").inner_text() == "🔍"
    page.locator("#quit").click()
    page.locator("#leave-flight").click()  # Leave without a podium entry.
    print("PASS zoom: keys, wheel and buttons; bonus only for a whole mission flown zoomed in")

    # —— Running dry ——
    to_hangar(page, "jet", challenges=("fuel",), pilot="Dorstig")
    page.locator("#tanker-help").uncheck()  # Plain fuel: pumps only.
    page.locator("#start").click()
    page.clock.run_for(200)
    assert page.locator("#tanker").is_hidden()
    page.keyboard.press("r")
    assert "tankvliegtuig" not in page.locator("#feedback").inner_text()
    north, home = world(page, "w.project([6.61, 53.17])"), world(page, "w.start")
    page.evaluate("""() => {
      window.__alarms = [];
      new MutationObserver(() => __alarms.push(document.body.dataset.fuel))
        .observe(document.body, { attributes: true, attributeFilter: ["data-fuel"] });
    }""")
    for leg in range(30):
        fly_to(page, north if leg % 2 == 0 else home)
        if page.locator("#result-overlay").is_visible():
            break
    alarms = set(page.evaluate("window.__alarms"))
    assert page.locator("#result-banner").inner_text() == "BRANDSTOF OP"
    assert {"low", "critical"} <= alarms, f"The alarm escalates before the tank runs dry: {alarms}"
    assert page.evaluate("document.body.dataset.fuel") == "", "The alarm stops after landing"
    print("PASS fuel: tanker switched off, escalating alarms, then an empty tank ends the flight")

    # —— Mobile ——
    to_hangar(page, pilot="Bliksemvos")
    page.set_viewport_size({"width": 390, "height": 844})
    page.clock.run_for(200)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    screenshot(page, "mobile-hangar")
    page.locator("#start").click()
    page.clock.run_for(200)
    page.set_viewport_size({"width": 320, "height": 700})
    page.locator("#santa-mode").click()
    page.locator("#map-layer").click()
    page.clock.run_for(200)
    assert page.locator("#santa-mode").get_attribute("aria-pressed") == "true"
    tools, credit = page.locator(".cockpit-tools").bounding_box(), page.locator("#map-credit").bounding_box()
    assert tools["y"] + tools["height"] <= credit["y"]
    assert credit["y"] + credit["height"] <= page.locator(".scale").bounding_box()["y"]
    page.locator("#map-layer").click()
    page.locator("#map-layer").click()
    page.locator("#santa-mode").click()
    page.set_viewport_size({"width": 390, "height": 844})
    page.clock.run_for(200)
    screenshot(page, "mobile-flight")
    assert page.locator("#mission-name").is_visible() and page.locator("#hint").bounding_box()["height"] >= 44
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    assert page.locator("#pause-overlay").is_visible()
    page.locator("#resume").click()
    page.clock.run_for(200)
    start = page.evaluate("window.__flight")
    x, y = screen(page, {"x": start["x"] + 150, "y": start["y"]})
    session = page.context.new_cdp_session(page)
    session.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
    page.clock.run_for(800)
    session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    assert page.evaluate("window.__flight")["x"] > start["x"] + 40, "Touch-and-hold flies"
    fly_mission(page, 1)
    assert page.locator("#mission-time").inner_text() == "00:45"
    page.clock.fast_forward(36000)
    assert "urgent" in page.locator("#mission-time").get_attribute("class")
    page.clock.fast_forward(10000)
    assert page.locator("#result-banner").inner_text() == "TIJD IS OM"
    assert "1 van de 17" in page.locator("#result-summary").inner_text()
    podium = page.locator("#result-board li").all_inner_texts()
    assert [r.split(" · ")[0] for r in podium] == ["Ster", "Bliksemvos", "Radar Rik"] and any("Radar Rik" in r and "📡⛽🛸" in r for r in podium), podium
    page.locator("#again").click()
    assert (page.locator("#found").inner_text(), page.locator("#score").inner_text()) == ("0 / 17", "0")
    page.reload()
    page.clock.run_for(200)
    assert page.locator("#hangar-board li").all_inner_texts() == podium, "The podium survives a reload"
    instrument(page)
    page.set_viewport_size({"width": 320, "height": 700})
    page.locator("#start").click()
    page.clock.run_for(200)
    southern_town = world(page, "w.towns.reduce((a, b) => a.y > b.y ? a : b)")
    fly_to(page, southern_town, steps=80)
    town_y, dashboard_y = screen(page, southern_town)[1], page.locator("#mission-panel").bounding_box()["y"]
    assert town_y < dashboard_y, f"{southern_town['name']} should remain visible above the dashboard"
    assert not errors, json.dumps(errors)
    assert not network, f"Works without network: {network}"
    print("PASS mobile: layout, touch-and-hold, auto-pause, timeout, restart, persistent podium, offline")
    browser.close()
