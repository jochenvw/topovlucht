const { test } = require("node:test");
const assert = require("node:assert/strict");
const T = require("../src/core.js");
const areas = require("../scripts/areas.cjs");

const worlds = Object.fromEntries(areas.load().map(def => [def.id, T.world(def)]));
const world = worlds.drenthe;
const at = (lon, lat) => world.project([lon, lat]);
const targetsOf = w => [...w.towns, ...w.waters, ...w.regions];
const named = (name, w = world) => targetsOf(w).find(t => t.name === name);
// Steers at a target like a pilot holding the pointer on it; true once it counts as reached.
const reaches = (w, from, target, type) => {
  const flight = { ...from, heading: 0, vx: 0, vy: 0 };
  for (let i = 0; i < (w.clock ?? T.RULES.clock) * 60; i++) {
    const previous = T.advanceFlight(flight, { pointer: target }, 1 / 60, type, w);
    if (w.reached(target, flight, previous)) return true;
  }
  return false;
};
const fly = (flight, input, seconds, type) => {
  for (let i = 0; i < seconds * 60; i++) T.advanceFlight(flight, input, 1 / 60, type, world);
  return flight;
};

test("every area is self-contained, consistently scaled and fully playable", () => {
  for (const w of Object.values(worlds)) {
    assert.ok(w.home, `${w.id}: outlines.json needs an outline named "${w.name}"`);
    for (const field of ["tag", "group", "borderLabel"]) assert.ok(w[field], `${w.id}: ${field}`);
    assert.equal(w.width, world.width, `${w.id}: shared width keeps flight times equal`);
    assert.equal(T.camera(900, 600, w.start, true, w).scale, T.camera(900, 600, world.start, true, world).scale, w.id);
    for (const { id } of T.LAYERS) {
      assert.ok(areas.layerFile(w.id, id), `${w.id}: ${id} map`);
      assert.ok(w.credits[id]?.length, `${w.id}: ${id} credits`);
    }
    for (const p of [w.start, ...w.pumps, ...w.patrol]) assert.ok(T.inArea(p, w.home), `${w.id}: ${JSON.stringify(p)} off the map`);
    for (const t of w.towns) assert.ok(w.regionAt(t), `${w.id}: ${t.name} lies in no area`);
    for (const r of w.regions) assert.ok(w.regionsAt(r).includes(r.name), `${w.id}: ${r.name} label lies outside its area`);
    for (const water of w.waters) assert.ok(w.reached(water, water, water), `${w.id}: ${water.name} beacon lies off its path`);
    assert.deepEqual(new Set(w.missions().map(t => t.name)), new Set(targetsOf(w).map(t => t.name)), `${w.id}: every flight covers every target`);
    assert.equal(new Set(targetsOf(w).map(t => t.name)).size, targetsOf(w).length, `${w.id}: duplicate target names`);
  }
});

test("both aircraft reach every target from every other target before the clock runs out", () => {
  for (const w of Object.values(worlds)) {
    const deck = targetsOf(w);
    for (const type of Object.keys(T.AIRCRAFT)) {
      for (const from of [w.start, ...deck]) {
        for (const target of deck) {
          if (from === target || w.inside(target, from)) continue; // Deferred by world.defer.
          assert.ok(reaches(w, from, target, type), `${w.id} ${type}: ${from.name ?? "start"} → ${target.name}`);
        }
      }
    }
  }
});

test("a region you are already inside is moved back unless nothing else is left", () => {
  const spain = worlds.spain, madrid = named("Madrid", spain), [spanje, portugal] = ["Spanje", "Portugal"].map(n => named(n, spain));
  const queue = [madrid, spanje, portugal];
  spain.defer(queue, 1, madrid);
  assert.deepEqual(queue.map(t => t.name), ["Madrid", "Portugal", "Spanje"]);
  const last = [spanje];
  spain.defer(last, 0, madrid);
  assert.deepEqual(last, [spanje]);
});

test("regions count on entry, and overlapping areas both count", () => {
  const groningen = named("Groningen");
  assert.ok(world.reached(groningen, at(6.80, 53.10), at(6.80, 53.05)), "crossing into Groningen");
  assert.ok(!world.reached(groningen, at(6.80, 53.20), at(6.80, 53.19)), "already inside");
  const europe = worlds["central-europe"], bern = named("Bern", europe);
  assert.ok(["Zwitserland", "Alpen"].every(n => europe.regionsAt(bern).includes(n)));
  assert.equal(world.regionAt(at(7.1, 52.75)), "Duitsland", "the rough abroad box fills gaps");
  assert.notEqual(world.regionAt(named("Emmen")), "Duitsland", "but never overrides a province");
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

test("any point of a waterway counts, not just its hint marker", () => {
  const [canal] = world.waters, segment = canal.path[3];
  assert.ok(world.reached(canal, segment, segment));
  assert.ok(!world.reached(canal, at(6.99, 52.9), segment));
});

test("the follow camera keeps the map boundary above a bottom dashboard inset", () => {
  const height = 844, inset = 144, safeHeight = height - inset;
  const camera = T.camera(390, height, { x: 500, y: world.height - 18 }, true, world, inset);
  assert.equal(Math.round(camera.oy + world.height * camera.scale), safeHeight);
});

test("zooming in shows less of the map; zoomed out the whole map stays centred in view", () => {
  const flight = { x: 100, y: 100 }, [w, h] = [1000, 700];
  const base = T.camera(w, h, flight, true, world).scale;
  assert.equal(T.camera(w, h, flight, true, world, 0, 2).scale, base * 2);
  const out = T.camera(w, h, flight, true, world, 0, .01);
  assert.equal(out.scale, Math.min(w / world.width, h / world.height));
  assert.ok(out.ox >= 0 && out.oy >= 0 && out.ox + world.width * out.scale <= w + 1e-9 && out.oy + world.height * out.scale <= h + 1e-9);
  for (const [i, { scale, bonus }] of T.RULES.zoom.entries()) {
    assert.ok(scale > 1 || !bonus, "only zooming in earns a bonus");
    if (i) assert.ok(scale > T.RULES.zoom[i - 1].scale && bonus >= T.RULES.zoom[i - 1].bonus, "levels run from out to in");
  }
});

test("holes are excluded from area hit testing", () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  const hole = [{ x: 4, y: 4 }, { x: 6, y: 4 }, { x: 6, y: 6 }, { x: 4, y: 6 }];
  assert.ok(T.inArea({ x: 2, y: 2 }, { polygons: [[square, hole]] }));
  assert.ok(!T.inArea({ x: 5, y: 5 }, { polygons: [[square, hole]] }));
});

test("speed bonuses reward fast arrivals; the challenge bonus follows the rules table", () => {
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

test("a tanker called at the last fuel alarm reaches either aircraft before the tank is empty", () => {
  const last = Math.min(...T.RULES.fuelAlarms);
  for (const type of Object.keys(T.AIRCRAFT)) {
    const flight = { x: world.width / 4, y: world.height / 2, vx: 0, vy: 0, heading: 0 };
    fly(flight, { x: 1 }, 2, type);
    assert.ok(Math.hypot(flight.vx, flight.vy) > T.AIRCRAFT[type].speed * .9, "at full speed when calling");
    const tanker = T.launchTanker(flight, world);
    let flown = 0, refuelled = false;
    while (!refuelled && flown < last * T.AIRCRAFT[type].range) {
      const previous = T.advanceFlight(flight, { x: 1 }, 1 / 60, type, world);
      flown += T.dist(previous, flight);
      refuelled = T.advanceTanker(tanker, flight, 1 / 60);
    }
    assert.ok(refuelled, `${type} ran dry after ${Math.round(flown)} units`);
  }
});

