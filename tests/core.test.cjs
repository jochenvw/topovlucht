const { test } = require("node:test");
const assert = require("node:assert/strict");
const T = require("../src/core.js");
require("../src/map-data.js");
const provinces = T.projectProvinces(globalThis.PROVINCES);

test("the worksheet deck has twelve towns and all five other learning targets", () => {
  const deck = T.missions("worksheet", () => .5);
  assert.equal(deck.length, 17);
  assert.equal(new Set(deck.map(t => t.name)).size, 17);
  assert.equal(T.missions("towns").length, 12);
  for (const name of ["Drentsche Hoofdvaart", "Groningen", "Friesland", "Overijssel", "Duitsland"]) {
    assert.ok(deck.some(t => t.name === name));
  }
  assert.notDeepEqual(T.missions("towns", () => 0), T.towns);
});

test("all worksheet towns are in Drenthe and region hint beacons are in the right region", () => {
  for (const town of T.towns) assert.equal(T.regionAt(town, provinces), "Drenthe", town.name);
  for (const region of T.regions) assert.equal(T.regionAt(region, provinces), region.name, region.name);
});

test("north and east project in the expected directions", () => {
  const roden = T.towns.find(t => t.name === "Roden");
  const coevorden = T.towns.find(t => t.name === "Coevorden");
  assert.ok(roden.y < coevorden.y);
  assert.ok(roden.x < coevorden.x);
});

test("town arrival detects a fly-over rather than requiring the final frame to land inside", () => {
  const assen = T.towns.find(t => t.name === "Assen");
  assert.ok(T.reached(assen, { x: assen.x + 30, y: assen.y }, { x: assen.x - 30, y: assen.y }, provinces));
  assert.ok(!T.reached(assen, { x: assen.x + 30, y: assen.y + 20 }, { x: assen.x - 30, y: assen.y + 20 }, provinces));
});

test("any canal segment counts, not just its hint marker", () => {
  const segment = T.canal[3], previous = { x: segment.x - 1, y: segment.y - 1 };
  assert.ok(T.reached(T.water, segment, previous, provinces));
  assert.ok(!T.reached(T.water, T.project(6.99, 52.9), previous, provinces));
});

test("regions require the correct geographic area, not proximity to a label", () => {
  const groningen = T.regions.find(r => r.name === "Groningen");
  assert.ok(T.reached(groningen, T.project(6.80, 53.20), T.project(6.80, 53.19), provinces));
  assert.ok(!T.reached(groningen, T.towns[1], T.towns[1], provinces));
});

test("holes are excluded from province hit testing", () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  const hole = [{ x: 4, y: 4 }, { x: 6, y: 4 }, { x: 6, y: 6 }, { x: 4, y: 6 }];
  const province = { polygons: [[square, hole]] };
  assert.ok(T.inProvince({ x: 2, y: 2 }, province));
  assert.ok(!T.inProvince({ x: 5, y: 5 }, province));
});

test("speed bonuses reward fast arrivals and never become negative", () => {
  assert.equal(T.reward(0), 200);
  assert.equal(T.reward(10), 175);
  assert.equal(T.reward(90), 100);
  assert.equal(T.penalize(10, 25), 0);
  assert.equal(T.penalize(100, 25), 75);
});

test("both aircraft move with controls, stop after release, and stay within the map", () => {
  for (const aircraft of ["helicopter", "jet"]) {
    const flight = { x: 500, y: 450, vx: 0, vy: 0, heading: 0 };
    for (let i = 0; i < 60; i++) T.advanceFlight(flight, { x: 1 }, 1 / 60, aircraft);
    assert.ok(aircraft === "jet" ? flight.x > 610 : flight.x > 550 && flight.x < 565, aircraft);
    for (let i = 0; i < 240; i++) T.advanceFlight(flight, {}, 1 / 60, aircraft);
    assert.ok(Math.abs(flight.vx) < .001, aircraft);
    for (let i = 0; i < 1200; i++) T.advanceFlight(flight, { x: 1, y: 1 }, 1 / 60, aircraft);
    assert.ok(flight.x <= T.WIDTH - 18 && flight.y <= T.HEIGHT - 18, aircraft);
  }
});

test("diagonal helicopter flight is normalized and pointer steering does not teleport", () => {
  const straight = { x: 300, y: 300, vx: 0, vy: 0, heading: 0 };
  const diagonal = { ...straight }, pointer = { ...straight };
  for (let i = 0; i < 60; i++) {
    T.advanceFlight(straight, { x: 1 }, 1 / 60, "helicopter");
    T.advanceFlight(diagonal, { x: 1, y: 1 }, 1 / 60, "helicopter");
  }
  assert.ok(Math.abs(Math.hypot(diagonal.x - 300, diagonal.y - 300) - (straight.x - 300)) < .001);
  T.advanceFlight(pointer, { pointer: { x: 900, y: 800 } }, 1 / 60, "helicopter");
  assert.ok(Math.hypot(pointer.x - 300, pointer.y - 300) < 3);
});

test("the jet can reach nearby pointer targets rather than orbiting them indefinitely", () => {
  for (const point of [{ x: 520, y: 450 }, { x: 470, y: 450 }, { x: 500, y: 497 }]) {
    const flight = { x: 500, y: 450, vx: 178, vy: 0, heading: 0 };
    let closest = Infinity;
    for (let i = 0; i < 1200; i++) {
      T.advanceFlight(flight, { pointer: point }, 1 / 60, "jet");
      closest = Math.min(closest, Math.hypot(flight.x - point.x, flight.y - point.y));
    }
    assert.ok(closest <= 16, `Closest approach was ${closest} for ${JSON.stringify(point)}`);
  }
  const flight = { x: 589.90, y: 238.67, vx: -26.59, vy: 58.03, heading: 78.128 };
  const point = T.towns.find(t => t.name === "Zuidlaren");
  let closest = Infinity;
  for (let i = 0; i < 1200; i++) {
    T.advanceFlight(flight, { pointer: point }, 1 / 60, "jet");
    closest = Math.min(closest, Math.hypot(flight.x - point.x, flight.y - point.y));
  }
  assert.ok(closest <= 16, `Jet was stuck in an orbit ${closest} units from Zuidlaren`);
});
