// Canvas painting: terrain, markers, aircraft, the drone and the tanker. Stateless; colours come from CSS.
(T => {
  "use strict";
  const art = paths => Object.fromEntries(Object.entries(paths).map(([k, d]) => [k, new Path2D(d)]));
  const HELI = art({
    hull: "M0 -23 C9 -23 14 -14 14 -4 L13 9 Q12 18 5 21 L3 36 L9 39 L9 42 L1 41 L-9 43 L-9 39 L-3 36 L-5 21 Q-13 18 -13 9 L-14 -4 C-14 -14 -9 -23 0 -23 Z",
    glass: "M-10 -9 Q-9 -19 0 -20 Q9 -19 10 -9 L8 -5 Q0 -8 -8 -5 Z",
    stripe: "M-12 8 Q0 14 12 8 L11 13 Q0 19 -11 13 Z",
    skids: "M-18 -9 Q-20 -7 -19 -2 L-17 16 Q-17 19 -15 20 M18 -9 Q20 -7 19 -2 L17 16 Q17 19 15 20 M-18 1 L18 1 M-17 13 L17 13",
    blade: "M2 -1 L28 -3.2 Q33 -4 35 -2.5 L36 -.5 L29 1.5 L3 2 Z",
  });
  const JET = art({
    hull: "M0 -37 Q5 -33 6 -17 L7 -6 L28 9 Q31 11 31 16 L9 10 L6 18 L14 25 L14 29 L4 26 L3 29 H-3 L-4 26 L-14 29 L-14 25 L-6 18 L-9 10 L-31 16 Q-31 11 -28 9 L-7 -6 L-6 -17 Q-5 -33 0 -37 Z",
    spine: "M0 -35 Q5 -28 5 -11 L4 12 L2 24 H-2 L-4 12 L-5 -11 Q-5 -28 0 -35 Z",
    glass: "M0 -25 Q5 -23 4 -14 Q4 -8 0 -5 Q-4 -8 -4 -14 Q-5 -23 0 -25 Z",
    flashes: "M-28 11 L-8 -3 L-7 1 L-21 12 Z M28 11 L8 -3 L7 1 L21 12 Z M-12 25 L-6 20 L-5 23 L-12 27 Z M12 25 L6 20 L5 23 L12 27 Z",
    plume: "M-3.5 26 Q-4 32 0 42 Q4 32 3.5 26 Z",
  });
  const SLEIGH = art({
    hull: "M-15 -5 Q-17 18 -11 29 Q0 37 11 29 Q17 18 15 -5 Z",
    hat: "M-9 5 Q-7 -8 2 -12 L10 2 Z",
  });
  const TANKER = art({
    hull: "M0 -34 Q5 -32 5 -20 L5 -6 L36 8 L36 14 L5 7 L4 22 L14 29 L14 33 L0 30 L-14 33 L-14 29 L-4 22 L-5 7 L-36 14 L-36 8 L-5 -6 L-5 -20 Q-5 -32 0 -34 Z",
    stripe: "M-5 -6 L-36 8 L-36 11 L-5 1 Z M5 -6 L36 8 L36 11 L5 1 Z",
  });

  const fill = (c, path, color) => { c.fillStyle = color; c.fill(path); };
  const stroke = (c, path, color, width) => { c.strokeStyle = color; c.lineWidth = width; c.stroke(path); };
  function line(c, points, color, width = 1) {
    c.beginPath();
    points.forEach(({ x, y }, i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    Object.assign(c, { strokeStyle: color, lineWidth: width, lineJoin: "round", lineCap: "round" });
    c.stroke();
  }
  function dot(c, { x, y }, r, color, edge, width = 1) {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (color) { c.fillStyle = color; c.fill(); }
    if (edge) { c.strokeStyle = edge; c.lineWidth = width; c.stroke(); }
  }
  function outline(c, { polygons }) {
    c.beginPath();
    for (const ring of polygons.flat()) {
      ring.forEach(({ x, y }, i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
      c.closePath();
    }
  }
  // Draws at a readable on-screen size regardless of map zoom.
  function sprite(c, at, scale, paint) {
    const size = T.clamp(scale, .8, 1.38) / scale;
    c.save();
    c.translate(at.x, at.y);
    c.scale(size, size);
    paint();
    c.restore();
  }

  function terrain(c, world, image, colors, layer) {
    const { width, height, outlines, borders = outlines, home } = world, faint = colors["text-muted"];
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = colors.bg;
    c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(c.canvas.width / width, 0, 0, c.canvas.height / height, 0, 0);
    if (image?.naturalWidth) {
      c.globalAlpha = layer.alpha;
      c.drawImage(image, 0, 0, width, height);
    }
    c.globalAlpha = .035;
    c.fillStyle = colors.success;
    c.fillRect(0, 0, width, height);
    for (const p of outlines) {
      outline(c, p);
      c.globalAlpha = p === home ? .105 : .035;
      c.fill("evenodd");
    }
    for (const p of borders) {
      outline(c, p);
      c.globalAlpha = .65;
      c.strokeStyle = colors.ink;
      c.lineWidth = width / c.canvas.clientWidth * 2.4;
      c.stroke();
      c.globalAlpha = .95;
      c.strokeStyle = colors.paper;
      c.lineWidth = width / c.canvas.clientWidth * 1.1;
      c.stroke();
    }
    c.setLineDash([]);
    c.globalAlpha = .07;
    for (let x = 0; x <= width; x += width / 10) line(c, [{ x, y: 0 }, { x, y: height }], faint, .7);
    for (let y = 0; y <= height; y += height / 9) line(c, [{ x: 0, y }, { x: width, y }], faint, .7);
    c.globalAlpha = .65;
    for (const water of world.waters) {
      line(c, water.path, colors.surface, 7);
      line(c, water.path, colors.sky, 3.2);
    }
    outline(c, home);
    c.globalAlpha = layer.dashed ? .85 : .4;
    c.setLineDash(layer.dashed ? [3, 3] : []);
    c.strokeStyle = colors.plum;
    c.lineWidth = 2.2;
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
  }

  function town(c, at, { found, near, alpha }, colors) {
    const color = found ? colors.mint : colors.beacon;
    c.globalAlpha = alpha * (near ? .15 : .06);
    dot(c, at, near ? 22 : 14, color);
    c.globalAlpha = alpha;
    dot(c, at, near ? 8 : 6, color, colors.paper, 2.5);
    if (found) line(c, [{ x: at.x - 3, y: at.y }, { x: at.x - 1, y: at.y + 2 }, { x: at.x + 3, y: at.y - 2 }], colors.ocean, 1.5);
    c.globalAlpha = 1;
  }

  function hint(c, world, target, pulse, colors) {
    const area = target.type === "region" && world.areaOf(target.name);
    c.globalAlpha = .12 * pulse;
    c.fillStyle = colors.accent;
    if (area) { outline(c, area); c.fill("evenodd"); }
    if (target.type === "water") line(c, target.path, colors.accent, 22);
    dot(c, target, 30, colors.accent);
    c.globalAlpha = .7;
    dot(c, target, 36 + pulse * 8, null, colors.accent, 2);
    c.globalAlpha = 1;
    c.font = '600 14px "Segoe UI", sans-serif';
    c.textAlign = "center";
    const w = c.measureText(target.name).width + 20;
    c.fillStyle = colors.surface;
    c.fillRect(target.x - w / 2, target.y - 64, w, 25);
    c.fillStyle = colors.accent;
    c.fillText(target.name, target.x, target.y - 47);
  }

  function trail(c, points, colors) {
    const palette = [colors.sky, colors.mint, colors.sun, colors.amber];
    let last, n = 0;
    c.globalAlpha = .8;
    points.forEach((p, i) => {
      if (last && T.dist(last, p) < 14) return;
      dot(c, p, 1 + 1.6 * i / points.length, palette[n++ % palette.length], colors.ocean, .65);
      last = p;
    });
    c.globalAlpha = 1;
  }

  function crosshair(c, { x, y }, colors) {
    c.globalAlpha = .55;
    dot(c, { x, y }, 10, null, colors.accent, 1.5);
    line(c, [{ x: x - 15, y }, { x: x + 15, y }], colors.accent);
    line(c, [{ x, y: y - 15 }, { x, y: y + 15 }], colors.accent);
    c.globalAlpha = 1;
  }

  function radar(c, at, r, colors) {
    c.globalAlpha = .55;
    c.setLineDash([4, 6]);
    dot(c, at, r, null, colors.sky, 1.5);
    c.setLineDash([]);
    c.globalAlpha = 1;
  }

  function pump(c, at, scale, colors) {
    c.globalAlpha = .18;
    dot(c, at, T.RULES.pump, colors.sun);
    c.globalAlpha = 1;
    sprite(c, at, scale, () => {
      dot(c, { x: 0, y: 0 }, 13, colors.sun, colors.ink, 2.5);
      Object.assign(c, { font: "15px sans-serif", textAlign: "center", textBaseline: "middle" });
      c.fillText("⛽", 0, 1);
      c.textBaseline = "alphabetic";
    });
  }

  function drone(c, d, scale, colors, now) {
    sprite(c, d, scale, () => {
      c.globalAlpha = d.rest && Math.floor(now / 120) % 2 ? .45 : 1;
      for (const [x, y] of [[-11, -11], [11, -11], [11, 11], [-11, 11]]) {
        line(c, [{ x: 0, y: 0 }, { x, y }], colors.ink, 3);
        dot(c, { x, y }, 6.5, colors.mint, colors.ink, 1.6);
      }
      dot(c, { x: 0, y: 0 }, 9, colors.plum, colors.rim, 2.2);
      dot(c, { x: -3.5, y: -1 }, 2, colors.sun);
      dot(c, { x: 3.5, y: -1 }, 2, colors.sun);
      if (d.hunting && Math.floor(now / 150) % 2) dot(c, { x: 0, y: 5 }, 2, colors.beacon);
      c.globalAlpha = 1;
    });
  }

  function helicopter(c, colors, spin) {
    stroke(c, HELI.skids, colors.rim, 6);
    stroke(c, HELI.skids, colors.ink, 3);
    stroke(c, HELI.hull, colors.rim, 6);
    fill(c, HELI.hull, colors.amber);
    stroke(c, HELI.hull, colors.ink, 2.8);
    fill(c, HELI.stripe, colors.plum);
    fill(c, HELI.glass, colors.sky);
    stroke(c, HELI.glass, colors.ink, 1.8);
    line(c, [{ x: -7, y: -12 }, { x: -4, y: -16 }], colors.rim, 2);
    line(c, [{ x: 0, y: -18 }, { x: 0, y: -9 }], colors.ink, 1.2);
    dot(c, { x: 0, y: 38 }, 4.2, colors.ink, colors.rim, 1.4);
    line(c, [{ x: -3, y: 40 }, { x: 3, y: 36 }], colors.warning, 2);
    c.save();
    c.rotate(-.25 + spin / 165);
    for (let i = 0; i < 3; i++) {
      stroke(c, HELI.blade, colors.rim, 2.8);
      fill(c, HELI.blade, colors.ink);
      line(c, [{ x: 29, y: -.9 }, { x: 33, y: -1.6 }], colors.warning, 2);
      c.rotate(2 * Math.PI / 3);
    }
    c.restore();
    dot(c, { x: 0, y: 0 }, 4.4, colors.rim, colors.ink, 1.8);
    dot(c, { x: 0, y: 0 }, 2.1, colors.accent);
  }

  function jet(c, colors, spin, thrust) {
    if (thrust > .12) {
      c.save();
      c.translate(0, 26);
      c.scale(1, .4 + .6 * thrust + .08 * Math.sin(spin / 105));
      c.translate(0, -26);
      stroke(c, JET.plume, colors.ink, 2);
      fill(c, JET.plume, colors.warning);
      line(c, [{ x: 0, y: 28 }, { x: 0, y: 33 }], colors.rim, 2);
      c.restore();
    }
    stroke(c, JET.hull, colors.rim, 6);
    fill(c, JET.hull, colors.ocean);
    stroke(c, JET.hull, colors.ink, 2.8);
    fill(c, JET.flashes, colors.sun);
    fill(c, JET.spine, colors.rim);
    fill(c, JET.glass, colors.sky);
    stroke(c, JET.glass, colors.ink, 1.8);
    line(c, [{ x: -2, y: -16 }, { x: -1, y: -21 }], colors.rim, 1.5);
    line(c, [{ x: 0, y: 8 }, { x: 0, y: 21 }], colors.accent, 3);
    line(c, [{ x: -2.5, y: 26 }, { x: 2.5, y: 26 }], colors.ink, 3);
  }

  function sleigh(c, colors) {
    line(c, [{ x: -13, y: -3 }, { x: -7, y: -33 }], "#d9a441", 2);
    line(c, [{ x: 13, y: -3 }, { x: 7, y: -33 }], "#d9a441", 2);
    line(c, [{ x: -9, y: -45 }, { x: -15, y: -53 }, { x: -18, y: -59 }], "#70472e", 2.5);
    line(c, [{ x: 9, y: -45 }, { x: 15, y: -53 }, { x: 18, y: -59 }], "#70472e", 2.5);
    line(c, [{ x: -15, y: -53 }, { x: -20, y: -53 }], "#70472e", 2.5);
    line(c, [{ x: 15, y: -53 }, { x: 20, y: -53 }], "#70472e", 2.5);
    dot(c, { x: 0, y: -37 }, 10, "#9a633d", colors.ink, 2);
    dot(c, { x: 0, y: -47 }, 6, "#b67a49", colors.ink, 1.5);
    dot(c, { x: 0, y: -52 }, 3, "#f22d42", colors.rim, 1);
    line(c, [{ x: -19, y: -5 }, { x: -19, y: 29 }, { x: -13, y: 35 }], "#e9bd50", 3);
    line(c, [{ x: 19, y: -5 }, { x: 19, y: 29 }, { x: 13, y: 35 }], "#e9bd50", 3);
    stroke(c, SLEIGH.hull, colors.ink, 3);
    fill(c, SLEIGH.hull, "#b71f38");
    line(c, [{ x: -12, y: 22 }, { x: 12, y: 22 }], "#e9bd50", 3);
    dot(c, { x: 0, y: 10 }, 10, "#fff5e3", colors.ink, 1.5);
    fill(c, SLEIGH.hat, "#d7243d");
    line(c, [{ x: -9, y: 5 }, { x: 10, y: 2 }], "#fff5e3", 3);
    dot(c, { x: 2, y: -12 }, 3, "#fff5e3");
  }

  function snow(c, { dpr, w, h }, spin) {
    c.save();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalAlpha = .7;
    for (let i = 0; i < 55; i++) {
      const x = (i * 137 + 23) % w, y = (i * 89 + spin * (.015 + i % 3 * .008)) % h;
      dot(c, { x, y }, 1.5 + i % 3 * .6, "#fff");
    }
    c.restore();
  }

  // The refuelling plane, nose towards the pilot, trailing its fuel hose.
  function tanker(c, t, scale, colors) {
    sprite(c, t, scale, () => {
      c.rotate(t.heading + Math.PI / 2);
      c.lineJoin = c.lineCap = "round";
      line(c, [{ x: 0, y: 30 }, { x: 2, y: 44 }, { x: 0, y: 52 }], colors.ink, 2.5);
      dot(c, { x: 0, y: 53 }, 3.5, colors.sun, colors.ink, 1.5);
      stroke(c, TANKER.hull, colors.rim, 6);
      fill(c, TANKER.hull, colors.paper);
      fill(c, TANKER.stripe, colors.sun);
      stroke(c, TANKER.hull, colors.ink, 2.4);
      dot(c, { x: 0, y: -24 }, 3, colors.sky, colors.ink, 1.2);
    });
  }

  // `spin` is a timestamp while airborne and 0 when the scene should stand still.
  function aircraft(c, type, flight, scale, colors, spin, thrust, santa) {
    const heading = flight.heading + Math.PI / 2, shape = santa ? SLEIGH : type === "jet" ? JET : HELI;
    sprite(c, flight, scale, () => {
      c.save();
      c.translate(5, 8);
      c.rotate(heading);
      c.globalAlpha = .26;
      fill(c, shape.hull, colors.ink);
      c.restore();
      c.rotate(heading);
      c.lineJoin = c.lineCap = "round";
      if (santa) sleigh(c, colors);
      else if (type === "jet") jet(c, colors, spin, thrust);
      else helicopter(c, colors, spin);
    });
  }

  // A fat arrow orbiting the aircraft, pointing at the nearest pump. `pulse` makes it throb.
  function pumpArrow(c, from, to, scale, colors, pulse) {
    sprite(c, from, scale, () => {
      c.rotate(Math.atan2(to.y - from.y, to.x - from.x));
      c.translate(58 + (pulse ? 5 * Math.sin(pulse / 90) : 0), 0);
      const head = new Path2D("M14 0 L-4 -12 L-4 -5 L-16 -5 L-16 5 L-4 5 L-4 12 Z");
      stroke(c, head, colors.ink, 5);
      fill(c, head, colors.sun);
      stroke(c, head, colors.beacon, 2);
    });
  }

  T.draw = { terrain, town, hint, trail, crosshair, radar, pump, pumpArrow, drone, tanker, aircraft, snow };
})(Topo);
