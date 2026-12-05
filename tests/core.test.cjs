const { test } = require("node:test");
const assert = require("node:assert/strict");
const T = require("../src/core.js");
require("../src/outlines.js");

const world = T.world(require("../src/provinces/drenthe/province.json"), globalThis.OUTLINES);
const at = (lon, lat) => world.project([lon, lat]);
const named = name => [...world.towns, world.water, ...world.regions].find(t => t.name === name);
const fly = (flight, input, seconds, type) => {
  for (let i = 0; i < seconds * 60; i++) T.advanceFlight(flight, input, 1 / 60, type, world);
  return flight;
};

test("every province directory registers a playable, self-consistent definition", () => {
  const fs = require("node:fs"), path = require("node:path"), dir = path.join(__dirname, "../src/provinces");
  for (const id of fs.readdirSync(dir)) {
    const def = require(path.join(dir, id, "province.json"));
    const outlineFile = path.join(dir, id, "outlines.json");
    if (fs.existsSync(outlineFile)) def.outlines = require(outlineFile);
    const w = T.world(def, globalThis.OUTLINES);
    assert.equal(def.id, id);
    assert.equal(w.width, world.width, `${def.name} should use the shared horizontal flight scale`);
    assert.equal(T.camera(900, 600, w.start, true, w).scale,
      T.camera(900, 600, world.start, true, world).scale, `${def.name} should use the shared camera scale`);
    assert.ok(w.home, `${def.name} needs an outline in outlines.js`);
    for (const p of [w.start, ...w.pumps, ...w.patrol]) {
      assert.ok(T.inArea(p, w.home), `${def.name} does not contain ${JSON.stringify(p)}`);
    }
    for (const p of w.towns) assert.ok(w.regionAt(p), `${p.name} needs an area outline`);
    for (const r of w.regions) assert.equal(w.regionAt(r), r.name, r.name);
    for (const set of def.sets) assert.ok(w.missions(set.id).length, set.id);
    for (const layer of ["aerial", "roads"]) {
      assert.ok(["webp", "svg"].some(ext => fs.existsSync(path.join(dir, id, `${layer}.${ext}`))), `${id}/${layer} map`);
    }
  }
});

test("Spain and Central Europe use detailed offline raster maps", () => {
  const fs = require("node:fs"), path = require("node:path");
  const dimensions = image => {
    let offset = 12;
    while (offset + 8 <= image.length) {
      const chunk = image.toString("ascii", offset, offset + 4);
      const start = offset + 8, size = image.readUInt32LE(offset + 4);
      if (chunk === "VP8X") return [1 + image.readUIntLE(start + 4, 3), 1 + image.readUIntLE(start + 7, 3)];
      if (chunk === "VP8L") return [
        1 + ((image[start + 1] | image[start + 2] << 8) & 0x3fff),
        1 + ((image[start + 2] >> 6 | image[start + 3] << 2 | image[start + 4] << 10) & 0x3fff),
      ];
      if (chunk === "VP8 " && image[start + 3] === 0x9d && image[start + 4] === 0x01 && image[start + 5] === 0x2a) {
        return [image.readUInt16LE(start + 6) & 0x3fff, image.readUInt16LE(start + 8) & 0x3fff];
      }
      offset = start + size + (size & 1);
    }
    return [];
  };
  for (const [id, height] of [["central-europe", 2287], ["spain", 1960]]) {
    for (const layer of ["aerial", "roads"]) {
      const file = path.join(__dirname, `../src/provinces/${id}/${layer}.webp`);
      const image = fs.readFileSync(file);
      assert.equal(image.toString("ascii", 0, 4), "RIFF", `${id}/${layer} is WebP`);
      assert.equal(image.toString("ascii", 8, 12), "WEBP", `${id}/${layer} is WebP`);
      assert.ok(image.length > 100_000, `${id}/${layer} contains detailed map data`);
      assert.deepEqual(dimensions(image), [2400, height], `${id}/${layer} resolution`);
    }
  }
});

test("the Central Europe worksheet has all nineteen places, countries and waters", () => {
  const def = require("../src/provinces/central-europe/province.json");
  const w = T.world({ ...def, outlines: require("../src/provinces/central-europe/outlines.json") }, globalThis.OUTLINES);
  assert.equal(w.width, world.width);
  for (const type of Object.keys(T.AIRCRAFT)) {
    assert.equal(w.width / T.AIRCRAFT[type].speed, world.width / T.AIRCRAFT[type].speed,
      `${type} should take the same time to cross either map`);
  }
  assert.deepEqual(w.borders.map(({ name }) => name), def.borders);
  for (const name of ["Frankrijk", "Tsjechië", "Duitsland", "Hongarije", "Slowakije", "Oostenrijk",
    "Italië", "Zwitserland", "Liechtenstein", "Kroatië", "Slovenië"]) {
    assert.ok(w.borders.some(p => p.name === name && p.polygons.length), `${name} border`);
  }
  const deck = w.missions("worksheet", () => .5);
  assert.equal(w.clock, 90);
  assert.equal(deck.length, 19);
  assert.equal(new Set(deck.map(t => t.name)).size, 19);
  const longestTrip = Math.max(...[w.start, ...deck].flatMap(a => deck.map(b => T.dist(a, b))));
  assert.ok(longestTrip < T.AIRCRAFT.helicopter.speed * w.clock * .85, "every straight-line trip fits the helicopter timer");
  for (const aircraft of Object.keys(T.AIRCRAFT)) {
    for (const from of [w.start, ...deck]) {
      for (const target of deck) {
        const flight = { ...from, heading: 0, vx: 0, vy: 0 };
        let reached = false;
        for (let i = 0; i < w.clock * 60 && !reached; i++) {
          const previous = T.advanceFlight(flight, { pointer: target }, 1 / 60, aircraft, w);
          reached = w.reached(target, flight, previous);
        }
        assert.ok(reached, `${aircraft} cannot fly from ${from.name ?? "start"} to ${target.name}`);
      }
    }
  }
  for (const name of ["Ljubljana", "Salzburg", "Oostenrijk", "Alpen", "Meer van Genève",
    "Basel", "Zwitserland", "Bled", "Donau", "Genève", "Tirol", "Bern",
    "Liechtenstein", "Innsbruck", "Slovenië", "Rhône", "Zürich", "Wenen", "Rijn"]) {
    assert.ok(deck.some(t => t.name === name), `missing ${name}`);
  }
  const cityAreas = {
    Ljubljana: "Slovenië", Salzburg: "Oostenrijk", Basel: "Zwitserland", Bled: "Alpen",
    "Genève": "Zwitserland", Bern: "Alpen", Innsbruck: "Tirol", "Zürich": "Zwitserland", Wenen: "Oostenrijk",
  };
  for (const [name, expected] of Object.entries(cityAreas)) {
    assert.equal(w.regionAt(w.towns.find(t => t.name === name)), expected, name);
  }
  for (const water of w.waters) {
    assert.ok(w.reached(water, water, water), `${water.name} hint must lie on its route`);
    assert.ok(w.reached(water, water.path[0], water.path[0]), water.name);
  }
});

test("Spain has a nine-city mode and the complete 18-target worksheet", () => {
  const fs = require("node:fs"), path = require("node:path");
  const def = require("../src/provinces/spain/province.json");
  def.outlines = require("../src/provinces/spain/outlines.json");
  const spain = T.world(def, globalThis.OUTLINES);
  const cities = {
    Madrid: [-3.7038, 40.4168], Ibiza: [1.432, 38.9067], Valencia: [-0.3763, 39.4699],
    Lisboa: [-9.1393, 38.7223], Mallorca: [2.6502, 39.5696], Sevilla: [-5.9845, 37.3891],
    Barcelona: [2.1734, 41.3851], "Santiago de Compostela": [-8.5448, 42.8782], Porto: [-8.6291, 41.1579],
  };
  const worksheet = [
    ...Object.keys(cities), "Straat van Gibraltar", "Middellandse Zee", "Portugal", "Andorra", "Sierra Nevada",
    "Spanje", "Atlantische Oceaan", "Pyreneeën", "Taag",
  ];
  assert.equal(spain.home.name, "Spanje");
  assert.deepEqual(spain.towns.map(t => t.name), Object.keys(cities));
  for (const [name, coordinates] of Object.entries(cities)) {
    assert.deepEqual(def.towns.find(([town]) => town === name).slice(1), coordinates, `${name} worksheet location`);
  }
  assert.equal(spain.missions("towns").length, 9);
  assert.equal(spain.missions("worksheet").length, 18);
  assert.deepEqual(new Set(spain.missions("worksheet").map(t => t.name)), new Set(worksheet));
  const cityAreas = {
    Madrid: "Spanje", Ibiza: "Spanje", Valencia: "Spanje", Lisboa: "Taag", Mallorca: "Spanje",
    Sevilla: "Spanje", Barcelona: "Spanje", "Santiago de Compostela": "Spanje", Porto: "Portugal",
  };
  for (const [name, expected] of Object.entries(cityAreas)) {
    assert.equal(spain.regionAt(spain.towns.find(t => t.name === name)), expected, name);
  }
  for (let i = 0; i < spain.towns.length; i++) {
    for (const town of spain.towns.slice(i + 1)) {
      const distance = T.dist(spain.towns[i], town);
      assert.ok(distance <= T.AIRCRAFT.helicopter.range, `${spain.towns[i].name} to ${town.name} fits one helicopter tank`);
      assert.ok(distance / T.AIRCRAFT.helicopter.speed < T.RULES.clock, `${town.name} is reachable before timeout`);
    }
  }
  const longestTrip = Math.max(...[spain.start, ...spain.missions("worksheet")].flatMap(a =>
    spain.missions("worksheet").map(b => T.dist(a, b))));
  assert.ok(longestTrip < T.AIRCRAFT.helicopter.speed * T.RULES.clock * .85, "every straight-line trip fits the helicopter timer");
  assert.ok(fs.existsSync(path.join(__dirname, "../src/provinces/spain/outlines.json")));
});

test("the worksheet deck has twelve towns and all five other learning targets", () => {
  const deck = world.missions("worksheet", () => .5);
  assert.equal(deck.length, 17);
  assert.equal(new Set(deck.map(t => t.name)).size, 17);
  assert.equal(world.missions("towns").length, 12);
  for (const name of ["Drentsche Hoofdvaart", "Groningen", "Friesland", "Overijssel", "Duitsland"]) {
    assert.ok(deck.some(t => t.name === name));
  }
  assert.notDeepEqual(world.missions("towns", () => 0), world.towns);
});

test("all documented towns are mapped and reachable within a mission", () => {
  const names = ["Roden", "Assen", "Zuidlaren", "Meppel", "Beilen", "Westerbork",
    "Borger", "Hoogeveen", "Emmen", "Klazienaveen", "Coevorden", "Schoonebeek"];
  assert.deepEqual(world.towns.map(t => t.name), names);
  for (const town of world.towns) {
    assert.ok(town.x >= 18 && town.x <= world.width - 18 && town.y >= 18 && town.y <= world.height - 18, town.name);
    for (const type of Object.keys(T.AIRCRAFT)) {
      for (const from of [world.start, ...world.towns]) {
        const flight = { ...from, vx: 0, vy: 0, heading: -Math.PI / 2 };
        let reached = false;
        for (let i = 0; i < T.RULES.clock * 60 && !reached; i++) {
          const previous = T.advanceFlight(flight, { pointer: town }, 1 / 60, type, world);
          reached = world.reached(town, flight, previous);
        }
        assert.ok(reached, `${type}: ${from.name ?? "start"} → ${town.name}`);
      }
    }
  }
});

test("north and east project in the expected directions", () => {
  const roden = named("Roden"), coevorden = named("Coevorden");
  assert.ok(roden.y < coevorden.y && roden.x < coevorden.x);
  assert.ok(Math.abs(5 / world.km - 59) < 2, "5 km is about 59 world units");
});

test("town arrival detects a fly-over rather than requiring the final frame to land inside", () => {
  const assen = named("Assen");
  assert.ok(world.reached(assen, { x: assen.x + 30, y: assen.y }, { x: assen.x - 30, y: assen.y }));
  assert.ok(!world.reached(assen, { x: assen.x + 30, y: assen.y + 20 }, { x: assen.x - 30, y: assen.y + 20 }));
});

test("any canal segment counts, not just its hint marker", () => {
  const segment = world.canal[3];
  assert.ok(world.reached(world.water, segment, segment));
  assert.ok(!world.reached(world.water, at(6.99, 52.9), segment));
});

test("the follow camera keeps the map boundary above a bottom dashboard inset", () => {
  const height = 844, inset = 144, safeHeight = height - inset;
  const camera = T.camera(390, height, { x: 500, y: world.height - 18 }, true, world, inset);
  assert.equal(Math.round(camera.oy + world.height * camera.scale), safeHeight);
});

test("regions require the correct geographic area, not proximity to a label", () => {
  const groningen = named("Groningen");
  assert.ok(world.reached(groningen, at(6.80, 53.20), at(6.80, 53.19)));
  assert.ok(!world.reached(groningen, named("Assen"), named("Assen")));
  assert.equal(world.regionAt(at(7.1, 52.75)), "Duitsland");
});

test("holes are excluded from area hit testing", () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  const hole = [{ x: 4, y: 4 }, { x: 6, y: 4 }, { x: 6, y: 6 }, { x: 4, y: 6 }];
  assert.ok(T.inArea({ x: 2, y: 2 }, { polygons: [[square, hole]] }));
  assert.ok(!T.inArea({ x: 5, y: 5 }, { polygons: [[square, hole]] }));
});

test("speed bonuses reward fast arrivals; each challenge adds half and all three triple", () => {
  assert.deepEqual([0, 10, 90].map(T.reward), [200, 175, 100]);
  assert.deepEqual([[], ["radar"], ["radar", "fuel"], T.CHALLENGES].map(T.multiplier), [1, 1.5, 2, 3]);
});

test("both aircraft move with controls, stop after release, and stay within the map", () => {
  for (const type of ["helicopter", "jet"]) {
    const flight = fly({ x: 500, y: 450, vx: 0, vy: 0, heading: 0 }, { x: 1 }, 1, type);
    assert.ok(type === "jet" ? flight.x > 610 : flight.x > 550 && flight.x < 565, type);
    fly(flight, {}, 4, type);
    assert.ok(Math.abs(flight.vx) < .001, type);
    fly(flight, { x: 1, y: 1 }, 20, type);
    assert.ok(flight.x <= world.width - 18 && flight.y <= world.height - 18, type);
  }
});

test("diagonal helicopter flight is normalized and pointer steering does not teleport", () => {
  const straight = fly({ x: 300, y: 300, vx: 0, vy: 0, heading: 0 }, { x: 1 }, 1, "helicopter");
  const diagonal = fly({ x: 300, y: 300, vx: 0, vy: 0, heading: 0 }, { x: 1, y: 1 }, 1, "helicopter");
  assert.ok(Math.abs(Math.hypot(diagonal.x - 300, diagonal.y - 300) - (straight.x - 300)) < .001);
  const pointer = { x: 300, y: 300, vx: 0, vy: 0, heading: 0 };
  T.advanceFlight(pointer, { pointer: { x: 900, y: 800 } }, 1 / 60, "helicopter", world);
  assert.ok(Math.hypot(pointer.x - 300, pointer.y - 300) < 3);
});

test("the jet turns in a radius of about 2 km, the helicopter turns on the spot", () => {
  const radius = type => T.AIRCRAFT[type].speed / T.AIRCRAFT[type].turn * world.km;
  assert.ok(radius("jet") < 2.2, `jet radius ${radius("jet").toFixed(1)} km`);
  const jet = fly({ x: 500, y: 450, vx: 160, vy: 0, heading: 0 }, { x: -1 }, 1, "jet");
  assert.ok(jet.vx < 0, "a jet can reverse course within a second");
});

test("the jet can reach nearby pointer targets rather than orbiting them indefinitely", () => {
  const starts = [
    [{ x: 500, y: 450, vx: 160, vy: 0, heading: 0 }, { x: 520, y: 450 }],
    [{ x: 500, y: 450, vx: 160, vy: 0, heading: 0 }, { x: 470, y: 450 }],
    [{ x: 500, y: 450, vx: 160, vy: 0, heading: 0 }, { x: 500, y: 497 }],
    [{ x: 589.90, y: 238.67, vx: -26.59, vy: 58.03, heading: 78.128 }, named("Zuidlaren")],
  ];
  for (const [flight, point] of starts) {
    let closest = Infinity;
    for (let i = 0; i < 1200; i++) {
      T.advanceFlight(flight, { pointer: point }, 1 / 60, "jet", world);
      closest = Math.min(closest, T.dist(flight, point));
    }
    assert.ok(closest <= 16, `Closest approach was ${closest} for ${JSON.stringify(point)}`);
  }
});

test("the drone patrols, chases what comes close, tags once, then rests", () => {
  const route = { patrol: [{ x: 0, y: 0 }, { x: 100, y: 0 }], pumps: [{ x: 900, y: 900 }] };
  const drone = { x: 0, y: 0, leg: 1, rest: 0, hunting: false };
  const far = { x: 500, y: 500 };
  for (let i = 0; i < 300; i++) assert.equal(T.advanceDrone(drone, far, 1 / 60, route), false);
  assert.ok(!drone.hunting && drone.leg === 0, "turns around at the end of its patrol leg");

  const near = { x: drone.x + 60, y: drone.y };
  let tags = 0;
  for (let i = 0; i < 600; i++) tags += T.advanceDrone(drone, near, 1 / 60, route);
  assert.equal(tags, 2, "one tag, then a rest, then one more over ten seconds");
});

test("the drone leaves pilots alone at a pump, and a fleeing helicopter escapes it", () => {
  const pump = { x: 200, y: 200 }, route = { patrol: [{ x: 160, y: 200 }], pumps: [pump] };
  const drone = { x: 160, y: 200, leg: 0, rest: 0, hunting: false };
  for (let i = 0; i < 300; i++) assert.equal(T.advanceDrone(drone, pump, 1 / 60, route), false);

  const chased = { x: 300, y: 300, leg: 0, rest: 0, hunting: false };
  const heli = { x: 360, y: 300, vx: 0, vy: 0, heading: 0 }, open = { patrol: [{ x: 0, y: 0 }], pumps: [] };
  let caught = false;
  for (let i = 0; i < 240; i++) {
    T.advanceFlight(heli, { x: 1 }, 1 / 60, "helicopter", world);
    caught ||= T.advanceDrone(chased, heli, 1 / 60, open);
  }
  assert.ok(!caught && T.dist(chased, heli) > T.RULES.drone.reach);
});

const RULES = () => T.RULES;
