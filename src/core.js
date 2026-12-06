// Pure game rules: geometry, flight physics, the drone, the tanker and scoring. No DOM.
(root => {
  "use strict";

  const AIRCRAFT = {
    helicopter: { name: "Helikopter", code: "H01", speed: 65, turn: 9, grip: 9, range: 1950 },
    jet: { name: "Straaljager", code: "J02", speed: 160, turn: 6.5, grip: 5, range: 2400 },
  };
  const CHALLENGES = ["radar", "fuel", "drone"];
  // Map backgrounds, in button order. Each area ships `<id>.webp` or `<id>.svg` per layer.
  const LAYERS = [
    { id: "aerial", name: "Luchtfoto", alpha: .76 },
    { id: "roads", name: "Wegenkaart", alpha: 1, dashed: true },
    { id: "night", name: "Nacht", alpha: 1 },
  ];
  const RULES = {
    clock: 45, reach: 16, canal: 10, penalty: 25, hint: 25, radar: 80, pump: 22,
    // Score multiplier by number of active challenges.
    bonus: [1, 1.5, 2, 3],
    fuelAlarms: [.5, .25, .1],
    drone: { cruise: 38, chase: 52, sight: 140, reach: 20, rest: 5, steal: 40 },
    // Mid-air refuel (#21): a few calls per flight, each costs points. Faster than the jet.
    tanker: { calls: 2, cost: 50, speed: 300, reach: 20, behind: 180 },
    // Follow-camera zoom (#22), outermost first. Zooming in shows less of the map, so it pays extra.
    zoom: [{ scale: .6, bonus: 0 }, { scale: 1, bonus: 0 }, { scale: 1.5, bonus: .25 }, { scale: 2, bonus: .5 }],
  };

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const toSegment = (p, a, b) => {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
  };
  const toPath = (p, path) => Math.min(...path.slice(1).map((b, i) => toSegment(p, path[i], b)));
  const inRing = (p, ring) => ring.reduce((inside, a, i) => {
    const b = ring.at(i - 1);
    return (a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x ? !inside : inside;
  }, false);
  const inArea = (p, { polygons }) =>
    polygons.some(([outer, ...holes]) => inRing(p, outer) && !holes.some(hole => inRing(p, hole)));

  const shuffle = (items, random = Math.random) => {
    const a = [...items];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const reward = seconds => 100 + Math.max(0, Math.round(100 - seconds * 2.5));
  const multiplier = active => RULES.bonus[active.length];

  // Projects an area definition (src/provinces/<id>/province.json + outlines.json) into world units.
  function world(def) {
    const { west, east, south, north } = def.bounds, [width, height] = def.size;
    const project = ([lon, lat]) => ({ x: (lon - west) / (east - west) * width, y: (north - lat) / (north - south) * height });
    const area = ({ name, polygons }) => ({ name, polygons: polygons.map(poly => poly.map(ring => ring.map(project))) });
    const outlines = def.outlines.map(area);
    const targets = new Set(def.regions.map(([name]) => name));
    // Hand-drawn areas first, then target outlines, then the rest: the first match names a spot.
    const areas = [
      ...(def.areas ?? []).map(area),
      ...def.regions.flatMap(([name]) => outlines.filter(p => p.name === name)),
      ...outlines.filter(p => !targets.has(p.name)),
    ];
    const borders = def.borders ? outlines.filter(p => def.borders.includes(p.name)) : outlines;
    // `abroad` areas are rough fallbacks that only count where no other area matches.
    const abroad = (def.abroad ?? []).map(area);
    const pool = {
      town: def.towns.map(([name, lon, lat, kind = "PLAATS"]) => ({ name, type: "town", kind, ...project([lon, lat]) })),
      water: def.waters.map(({ name, kind = "WATER", beacon, path }) => ({
        name, type: "water", kind, ...project(beacon), path: path.map(project),
      })),
      region: def.regions.map(([name, lon, lat, kind = "GEBIED"]) => ({ name, type: "region", kind, ...project([lon, lat]) })),
    };
    // Areas overlap (Bern lies in Zwitserland and the Alpen), so a spot can have several names.
    const regionsAt = p => {
      const hits = areas.filter(a => inArea(p, a));
      return (hits.length ? hits : abroad.filter(a => inArea(p, a))).map(a => a.name);
    };
    const inside = (target, p) => target.type === "region" && regionsAt(p).includes(target.name);
    return {
      ...def, width, height, viewScale: def.viewScale ?? 1, project, outlines, borders, regionsAt,
      regionAt: p => regionsAt(p)[0] ?? null,
      // Rough `abroad` fallbacks are never drawn.
      areaOf: name => ({ name, polygons: areas.filter(a => a.name === name).flatMap(a => a.polygons) }),
      home: outlines.find(p => p.name === def.name),
      towns: pool.town, waters: pool.water, regions: pool.region,
      start: project(def.start), pumps: def.pumps.map(project), patrol: def.patrol.map(project),
      km: (east - west) * 111.32 * Math.cos((north + south) / 360 * Math.PI) / width,
      missions: random => shuffle([...pool.town, ...pool.water, ...pool.region], random),
      inside,
      // Moves a region the pilot is already inside further back, so no mission starts out solved.
      defer(queue, index, p) {
        if (!inside(queue[index], p)) return;
        const later = queue.findIndex((t, i) => i > index && !inside(t, p));
        if (later > 0) [queue[index], queue[later]] = [queue[later], queue[index]];
      },
      // Regions count on entry, so hovering inside one from the previous mission never scores.
      reached: (target, p, previous) =>
        target.type === "town" ? toSegment(target, previous, p) <= RULES.reach
        : target.type === "water" ? toPath(p, target.path) <= RULES.canal
        : inside(target, p) && !inside(target, previous),
    };
  }

  function advanceFlight(flight, input, dt, type, { width, height }) {
    const { speed, turn, grip } = AIRCRAFT[type], jet = type === "jet";
    let { x: dx = 0, y: dy = 0 } = input;
    if (input.pointer) {
      dx = input.pointer.x - flight.x;
      dy = input.pointer.y - flight.y;
      if (Math.hypot(dx, dy) < 10) dx = dy = 0;
    }
    const magnitude = Math.hypot(dx, dy);
    if (magnitude) {
      const delta = Math.atan2(dy, dx) - flight.heading;
      flight.heading += clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -dt * turn, dt * turn);
    }
    // Slow the jet on final approach so its turn radius cannot trap it around a dot.
    const approach = jet && input.pointer ? clamp(magnitude / 100, .18, 1) : 1;
    const v = magnitude ? speed * approach : 0, k = 1 - Math.exp(-dt * grip);
    const [ux, uy] = jet ? [Math.cos(flight.heading), Math.sin(flight.heading)] : [dx / (magnitude || 1), dy / (magnitude || 1)];
    flight.vx += (ux * v - flight.vx) * k;
    flight.vy += (uy * v - flight.vy) * k;
    const previous = { x: flight.x, y: flight.y };
    flight.x = clamp(flight.x + flight.vx * dt, 18, width - 18);
    flight.y = clamp(flight.y + flight.vy * dt, 18, height - 18);
    return previous;
  }

  // Patrols, chases what comes close, tags once, then rests. Pumps are safe zones.
  function advanceDrone(drone, flight, dt, { patrol, pumps }) {
    const { cruise, chase, sight, reach, rest } = RULES.drone;
    drone.rest = Math.max(0, drone.rest - dt);
    const sheltered = pumps.some(p => dist(p, flight) < RULES.pump * 2);
    drone.hunting = !drone.rest && !sheltered && dist(drone, flight) < sight;
    const goal = drone.hunting ? flight : patrol[drone.leg], gap = dist(drone, goal);
    const step = Math.min(gap, (drone.hunting ? chase : cruise) * dt) / (gap || 1);
    drone.x += (goal.x - drone.x) * step;
    drone.y += (goal.y - drone.y) * step;
    if (!drone.hunting && dist(drone, goal) < 1) drone.leg = (drone.leg + 1) % patrol.length;
    if (!drone.hunting || dist(drone, flight) > reach) return false;
    drone.rest = rest;
    return true;
  }

  // The tanker appears behind the aircraft, inside the map, then flies straight at it.
  function launchTanker(flight, { width, height }) {
    const { behind } = RULES.tanker;
    return {
      x: clamp(flight.x - Math.cos(flight.heading) * behind, 0, width),
      y: clamp(flight.y - Math.sin(flight.heading) * behind, 0, height),
      heading: flight.heading,
    };
  }
  // Returns true once it is close enough to refuel.
  function advanceTanker(tanker, flight, dt) {
    const { speed, reach } = RULES.tanker, gap = dist(tanker, flight);
    if (gap) tanker.heading = Math.atan2(flight.y - tanker.y, flight.x - tanker.x);
    const step = Math.min(gap, speed * dt) / (gap || 1);
    tanker.x += (flight.x - tanker.x) * step;
    tanker.y += (flight.y - tanker.y) * step;
    return dist(tanker, flight) <= reach;
  }

  // Zoomed out, the follow camera never shows less than the whole map and centres it.
  function camera(w, h, flight, follow, { width, height, viewScale = 1 }, bottomInset = 0, zoom = 1) {
    const visibleHeight = Math.max(1, h - bottomInset);
    const fit = Math.min(w / width, (follow ? visibleHeight : h) / height);
    const scale = follow ? Math.max(fit, Math.max(w / 670, visibleHeight / 680) * viewScale * zoom) : fit;
    const offset = (pixels, size, at) => follow && size * scale > pixels
      ? clamp(pixels / 2 - at * scale, pixels - size * scale, 0)
      : (pixels - size * scale) / 2;
    return { scale, ox: offset(w, width, flight.x), oy: offset(follow ? visibleHeight : h, height, flight.y) };
  }

  const Topo = {
    AIRCRAFT, CHALLENGES, LAYERS, RULES, provinces: {},
    register: def => { Topo.provinces[def.id] = def; },
    world, advanceFlight, advanceDrone, launchTanker, advanceTanker, camera, reward, multiplier, shuffle,
    clamp, dist, toSegment, inArea,
  };
  root.Topo = Topo;
  if (typeof module === "object") module.exports = Topo;
})(globalThis);
