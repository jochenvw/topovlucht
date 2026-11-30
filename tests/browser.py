"""End-to-end tests against the actual offline artifact, using installed Edge."""
import json
import math
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SCREENSHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if SCREENSHOTS:
    SCREENSHOTS.mkdir(parents=True, exist_ok=True)


def screenshot(page, name):
    if SCREENSHOTS:
        page.screenshot(path=str(SCREENSHOTS / f"{name}.png"), full_page=True)


def world_position(page, point):
    rect = page.locator("#map").bounding_box()
    a, e, f = page.evaluate("""() => {
      const c = document.querySelector('#map'), m = c.getContext('2d').getTransform();
      const ratio = c.width / c.clientWidth;
      return [m.a/ratio, m.e/ratio, m.f/ratio];
    }""")
    return (
        rect["x"] + max(6, min(rect["width"] - 6, e + point["x"] * a)),
        rect["y"] + max(6, min(rect["height"] - 6, f + point["y"] * a)),
    )


def instrument(page):
    page.evaluate("""() => {
      const advance = Topo.advanceFlight;
      Topo.advanceFlight = (flight, ...args) => {
        const previous = advance(flight, ...args);
        window.__flight = {...flight};
        return previous;
      };
    }""")


def fly_to(page, point, until_found=None):
    page.locator("#map").scroll_into_view_if_needed()
    rect = page.locator("#map").bounding_box()
    page.mouse.move(rect["width"] / 2, rect["height"] / 2)
    page.mouse.down()
    for _ in range(150):
        page.mouse.move(*world_position(page, point))
        page.clock.run_for(200)
        if until_found is not None:
            found = int(page.locator("#found").inner_text().split(" / ")[0])
            if found >= until_found:
                page.mouse.up()
                return
        else:
            flight = page.evaluate("window.__flight")
            if flight and math.hypot(flight["x"] - point["x"], flight["y"] - point["y"]) < 13:
                page.mouse.up()
                return
    page.mouse.up()
    screenshot(page, "failed-flight")
    details = page.evaluate("""() => ({
      flight: window.__flight, status: document.querySelector('#map-status').textContent,
      found: document.querySelector('#found').textContent,
      mission: document.querySelector('#mission-name').textContent,
      feedback: document.querySelector('#feedback').textContent
    })""")
    raise AssertionError(f"Aircraft did not reach {point}: {details}")


def fly_current_mission(page, number):
    name = page.locator("#mission-name").inner_text()
    target = page.evaluate(
        "name => [...Topo.towns, Topo.water, ...Topo.regions].find(t => t.name === name)",
        name,
    )
    fly_to(page, target, number)
    page.clock.run_for(1700)


with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1100}, device_scale_factor=1)
    errors = []
    network = []
    def page_error(error):
        errors.append(str(error))
        print(f"BROWSER ERROR: {error}", flush=True)
    page.on("pageerror", page_error)
    page.on("request", lambda request: network.append(request.url) if request.url.startswith("http") else None)
    page.clock.install()
    page.add_init_script("Math.random = () => 0.5")
    page.goto((ROOT / "speel.html").as_uri() + "?scoutTheme=light")
    page.clock.run_for(200)
    assert page.title().startswith("Topovlucht")
    assert page.locator("#setup").is_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    screenshot(page, "desktop-hangar")
    page.locator("#theme").click()
    assert page.locator("html").get_attribute("data-theme") == "dark"
    screenshot(page, "desktop-dark")
    page.locator("#theme").click()
    def map_sample():
        return page.locator("#map").evaluate("""c => Array.from(
          c.getContext('2d').getImageData(c.width/2, c.height/2, 8, 8).data)""")
    aerial_sample = map_sample()
    page.locator("#road-style").click()
    page.clock.run_for(100)
    assert page.locator("#road-credit").is_visible() and map_sample() != aerial_sample
    instrument(page)
    page.locator("#pilot").fill("Bliksemvos")
    page.locator("#start").click()
    page.clock.run_for(500)
    before = page.evaluate("window.__flight")
    mission = page.locator("#mission-name").inner_text()
    assert page.locator("#road-style").get_attribute("aria-pressed") == "true"
    page.locator("#road-style").click()
    assert not page.locator("#road-credit").is_visible()
    assert page.locator("#mission-name").inner_text() == mission
    assert page.locator("#map").bounding_box() == {"x": 0, "y": 0, "width": 1440, "height": 1100}
    fixed_landmark = world_position(page, before)
    assert page.locator("#aerial").evaluate("img => img.complete && img.naturalWidth === 2400")
    page.keyboard.down("ArrowRight")
    page.clock.run_for(1000)
    page.keyboard.up("ArrowRight")
    after = page.evaluate("window.__flight")
    assert after["x"] > before["x"] + 50, (before, after)
    assert world_position(page, before)[0] < fixed_landmark[0] - 50, "Terrain should scroll"
    page.keyboard.press("p")
    timer = page.locator("#mission-time").inner_text()
    position = page.evaluate("window.__flight")
    page.clock.run_for(4000)
    assert page.locator("#pause-overlay").is_visible()
    assert page.locator("#mission-time").inner_text() == timer
    assert page.evaluate("window.__flight") == position
    page.locator("#resume").click()
    fly_current_mission(page, 1)
    first_score = int(page.locator("#score").inner_text().replace(".", ""))
    assert first_score >= 100
    current_name = page.locator("#mission-name").inner_text()
    wrong_town = page.evaluate(
        "name => Topo.towns.find(t => t.name !== name && t.name !== 'Roden')", current_name
    )
    fly_to(page, wrong_town)
    assert page.locator("#feedback").get_attribute("data-kind") == "error"
    wrong_score = int(page.locator("#score").inner_text().replace(".", ""))
    assert wrong_score <= first_score - 25
    page.clock.run_for(3000)
    assert int(page.locator("#score").inner_text().replace(".", "")) == wrong_score, "No repeated penalty while hovering"
    page.locator("#hint").click()
    assert page.locator("#hint").is_disabled()
    assert int(page.locator("#score").inner_text().replace(".", "")) == max(0, wrong_score - 25)
    screenshot(page, "desktop-flight")
    for number in range(2, 13):
        fly_current_mission(page, number)
    assert page.locator("#result-overlay").is_visible()
    assert "Alle 12 plekken" in page.locator("#result-summary").inner_text()
    assert "Bliksemvos" in page.locator("#result-board").inner_text()
    assert page.evaluate("Number(localStorage.getItem('topovlucht:drenthe:helicopter:towns:v1'))") > 0
    screenshot(page, "desktop-results")
    print("PASS helicopter: keyboard, pointer, pauses, penalties, hints, all 12 towns, result and record")

    page.locator("#result-settings").click()
    page.locator('[data-aircraft="jet"]').click()
    page.locator("#mode").select_option("worksheet")
    assert "Nog een wereld" in page.locator("#best").inner_text(), "Records must be separate"
    page.locator("#pilot").fill("Ster")
    page.locator("#start").click()
    page.clock.run_for(200)
    for number in range(1, 18):
        fly_current_mission(page, number)
    assert page.locator("#result-overlay").is_visible()
    assert "Alle 17 plekken" in page.locator("#result-summary").inner_text()
    assert page.evaluate("Number(localStorage.getItem('topovlucht:drenthe:jet:worksheet:v1'))") > 0
    print("PASS jet: all 17 worksheet targets, including waterway and four neighbouring regions")

    page.locator("#result-settings").click()
    page.set_viewport_size({"width": 390, "height": 844})
    page.clock.run_for(200)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    screenshot(page, "mobile-hangar")
    page.locator('[data-aircraft="helicopter"]').click()
    page.locator("#mode").select_option("towns")
    page.locator("#start").click()
    page.clock.run_for(200)
    screenshot(page, "mobile-flight")
    assert page.locator("#mission-name").is_visible()
    assert page.locator("#hint").bounding_box()["height"] >= 44
    page.evaluate("window.dispatchEvent(new Event('blur'))")
    assert page.locator("#pause-overlay").is_visible()
    page.locator("#resume").click()
    page.locator("#map").scroll_into_view_if_needed()
    page.clock.run_for(200)
    before_touch = page.evaluate("window.__flight")
    destination = {"x": before_touch["x"] + 150, "y": before_touch["y"]}
    x, y = world_position(page, destination)
    session = page.context.new_cdp_session(page)
    session.send("Input.dispatchTouchEvent", {
        "type": "touchStart", "touchPoints": [{"x": x, "y": y}],
    })
    page.clock.run_for(800)
    session.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    after_touch = page.evaluate("window.__flight")
    assert after_touch["x"] > before_touch["x"] + 40, "Touch-and-hold must fly"
    fly_current_mission(page, 1)
    assert page.locator("#mission-time").inner_text() == "00:45"
    page.clock.fast_forward(36000)
    assert "urgent" in page.locator("#mission-time").get_attribute("class")
    page.clock.fast_forward(10000)
    assert page.locator("#result-banner").inner_text() == "TIJD IS OM"
    assert "1 van de 12" in page.locator("#result-summary").inner_text()
    board = page.locator("#result-board li").all_inner_texts()
    assert len(board) == 2 and "Bliksemvos" in board[0] and "Ster" in board[1], board
    page.locator("#again").click()
    assert page.locator("#found").inner_text() == "0 / 12"
    assert page.locator("#score").inner_text() == "0"
    assert page.locator("#mission-time").inner_text() == "00:45"
    page.reload()
    assert page.locator("#hangar-board li").all_inner_texts() == board
    page.clock.run_for(250)
    assert not errors, json.dumps(errors)
    assert not network, f"Must work without network: {network}"
    print("PASS mobile layout, touch-and-hold, automatic pause, no JavaScript errors, no network requests")
    browser.close()
