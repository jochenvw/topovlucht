(function (root) {
  "use strict";
  const WIDTH = 1000, HEIGHT = 900;
  const BOUNDS = { west: 5.98, east: 7.24, south: 52.57, north: 53.25 };
  function project(lon, lat) {
    return { x: (lon - BOUNDS.west) / (BOUNDS.east - BOUNDS.west) * WIDTH,
      y: (BOUNDS.north - lat) / (BOUNDS.north - BOUNDS.south) * HEIGHT };
  }
  const towns = [
    ["Roden", 6.4286, 53.1376], ["Assen", 6.5624, 52.9928],
    ["Zuidlaren", 6.6822, 53.0946], ["Meppel", 6.1944, 52.6958],
    ["Beilen", 6.5135, 52.8607], ["Westerbork", 6.6072, 52.8506],
    ["Borger", 6.7931, 52.9247], ["Hoogeveen", 6.4767, 52.7260],
    ["Emmen", 6.8976, 52.7858], ["Klazienaveen", 6.9875, 52.7247],
    ["Coevorden", 6.7406, 52.6611], ["Schoonebeek", 6.8847, 52.6625]
  ].map(([name, lon, lat]) => ({ name, type: "town", ...project(lon, lat) }));
  const canal = [
    [6.1944, 52.6958], [6.207, 52.712], [6.222, 52.731], [6.237, 52.744],
    [6.256, 52.769], [6.280, 52.795], [6.308, 52.825], [6.337, 52.851],
    [6.366, 52.876], [6.394, 52.902], [6.423, 52.928], [6.449, 52.950],
    [6.478, 52.968], [6.509, 52.983], [6.536, 52.990], [6.5624, 52.9928]
  ].map(([lon, lat]) => project(lon, lat));
  const water = { name: "Drentsche Hoofdvaart", type: "water", ...project(6.366, 52.876) };
  const regions = [
    ["Groningen", 6.72, 53.205], ["Friesland", 6.10, 53.035],
    ["Overijssel", 6.42, 52.605], ["Duitsland", 7.16, 52.80]
  ].map(([name, lon, lat]) => ({ name, type: "region", ...project(lon, lat) }));
  function inRing(point, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.y > point.y) !== (b.y > point.y) &&
          point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }
  function inProvince(point, province) {
    return province.polygons.some(polygon => inRing(point, polygon[0]) &&
      !polygon.slice(1).some(hole => inRing(point, hole)));
  }
  function projectProvinces(data) {
    return data.map(p => ({ name: p.name,
      polygons: p.polygons.map(poly => poly.map(ring => ring.map(([lon, lat]) => project(lon, lat)))) }));
  }
  function regionAt(point, provinces) {
    const province = provinces.find(p => inProvince(point, p));
    if (province) return province.name;
    // Inside this inland viewport, land east of the Dutch boundary is Germany.
    return point.x > project(6.7, 52.9).x ? "Duitsland" : null;
  }
  function segmentDistance(point, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const t = Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
  }
  function distanceToCanal(point) {
    return Math.min(...canal.slice(1).map((b, i) => segmentDistance(point, canal[i], b)));
  }
  function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function missions(mode, random = Math.random) {
    return shuffle(mode === "worksheet" ? [...towns, water, ...regions] : towns, random);
  }
  function reward(seconds) {
    return 100 + Math.max(0, Math.round(100 - seconds * 2.5));
  }
  function penalize(score, amount) { return Math.max(0, score - amount); }
  function angleDelta(from, to) {
    return Math.atan2(Math.sin(to - from), Math.cos(to - from));
  }
  function advanceFlight(flight, input, dt, aircraft) {
    const isJet = aircraft === "jet";
    let dx = input.x || 0, dy = input.y || 0;
    if (input.pointer) {
      dx = input.pointer.x - flight.x;
      dy = input.pointer.y - flight.y;
      if (Math.hypot(dx, dy) < 10) { dx = 0; dy = 0; }
    }
    const magnitude = Math.hypot(dx, dy);
    if (magnitude) {
      const target = Math.atan2(dy, dx);
      const delta = angleDelta(flight.heading, target);
      flight.heading += Math.max(-dt * (isJet ? 3.8 : 9), Math.min(dt * (isJet ? 3.8 : 9), delta));
    }
    // Slow the jet on final approach so its turn radius cannot trap it around a dot.
    const approach = isJet && input.pointer ? Math.max(.18, Math.min(1, magnitude / 100)) : 1;
    const speed = magnitude ? (isJet ? 108 : 65) * approach : 0;
    const response = 1 - Math.exp(-dt * (isJet ? 4 : 9));
    flight.vx += ((isJet ? Math.cos(flight.heading) : dx / (magnitude || 1)) * speed - flight.vx) * response;
    flight.vy += ((isJet ? Math.sin(flight.heading) : dy / (magnitude || 1)) * speed - flight.vy) * response;
    const previous = { x: flight.x, y: flight.y };
    flight.x = Math.max(18, Math.min(WIDTH - 18, flight.x + flight.vx * dt));
    flight.y = Math.max(18, Math.min(HEIGHT - 18, flight.y + flight.vy * dt));
    return previous;
  }
  function reached(target, point, previous, provinces) {
    if (target.type === "town") return segmentDistance(target, previous, point) <= 16;
    if (target.type === "water") return distanceToCanal(point) <= 10;
    return regionAt(point, provinces) === target.name;
  }
  function camera(w, h, flight, follow) {
    const scale = follow ? Math.max(w / 670, h / 680) : Math.min(w / WIDTH, h / HEIGHT);
    const offset = (pixels, size, pos) => follow
      ? Math.min(0, Math.max(pixels - size * scale, pixels / 2 - pos * scale))
      : (pixels - size * scale) / 2;
    return { scale, ox: offset(w, WIDTH, flight.x), oy: offset(h, HEIGHT, flight.y) };
  }
  const api = { camera, WIDTH, HEIGHT, BOUNDS, project, towns, canal, water, regions, inRing, inProvince,
    projectProvinces, regionAt, segmentDistance, distanceToCanal, shuffle, missions,
    reward, penalize, advanceFlight, reached };
  root.Topo = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(globalThis);
