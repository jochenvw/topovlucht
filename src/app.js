(() => {
  "use strict";
  const T = globalThis.Topo;
  const $ = id => document.getElementById(id);
  const canvas = $("map"), ctx = canvas.getContext("2d");
  const terrain = document.createElement("canvas"), terrainCtx = terrain.getContext("2d");
  const provinces = T.projectProvinces(globalThis.PROVINCES);
  const drenthe = provinces.find(p => p.name === "Drenthe");
  const keys = new Set(), reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let colors = {}, view = {}, pointer = null, lastFrame = 0, flight, toastUntil = 0;
  let aircraft = "helicopter", state = "setup", queue = [], index = 0, score = 0;
  let missionTime = 0, totalTime = 0, errors = 0, hints = 0, hinted = false;
  let transition = 0, occupied = new Set(), previousRegion = "Drenthe", trail = [], trailClock = 0;
  let completed = new Set(), bestAvailable = true;
  let overview = false, pointerScreen = null;
  let roadStyle = false;
  terrain.width = 2400;
  terrain.height = 2160;
  const time = seconds => `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  const bestKey = () => `topovlucht:drenthe:${aircraft}:${$("mode").value}:v1`;
  const missionLimit = 45;
  const boardKey = () => `topovlucht:podium:${$("mode").value}:v1`;
  let pilot, boards = {};
  function readBoard() {
    const key = boardKey();
    if (!boards[key]) {
      try {
        const rows = JSON.parse(localStorage.getItem(key) || "[]");
        boards[key] = Array.isArray(rows) ? rows.filter(row => row && typeof row.name === "string" &&
          Number.isFinite(row.score) && ["jet", "helicopter"].includes(row.aircraft)).slice(0, 5) : [];
      } catch { boards[key] = []; }
    }
    return boards[key];
  }
  function drawBoards() {
    const rows = readBoard();
    for (const id of ["hangar-board", "result-board"]) {
      const list = $(id);
      list.replaceChildren();
      for (const row of rows) {
        const item = document.createElement("li");
        item.textContent = `${row.name} · ${row.aircraft === "jet" ? "Jet" : "Heli"} · ${row.score} pt`;
        list.append(item);
      }
      if (!rows.length) {
        const item = document.createElement("li");
        item.className = "empty-board";
        item.textContent = "Het podium is nog leeg. Verover de eerste plek!";
        list.append(item);
      }
    }
  }
  function saveFlight() {
    const rows = readBoard();
    const previous = rows.find(row => row.name.toLocaleLowerCase("nl") === pilot.toLocaleLowerCase("nl"));
    if (!score || (previous && previous.score >= score)) return;
    boards[boardKey()] = [...rows.filter(row => row !== previous), { name: pilot, score, aircraft }]
      .sort((a, b) => b.score - a.score).slice(0, 5);
    try { localStorage.setItem(boardKey(), JSON.stringify(boards[boardKey()])); }
    catch { bestAvailable = false; }
  }
  function getBest() {
    try { return Math.max(0, Number(localStorage.getItem(bestKey())) || 0); }
    catch { bestAvailable = false; return 0; }
  }
  function showBest() {
    drawBoards();
    const best = getBest();
    $("best-label").textContent = `TOESTELRECORD · ${aircraft === "jet" ? "JET" : "HELI"}`;
    $("best").textContent = !bestAvailable ? "Opslaan niet beschikbaar in deze browser." :
      best ? `${best.toLocaleString("nl-NL")} punten · ${$("mode").value === "towns" ? "12 plaatsen" : "hele werkblad"}` : "Nog een wereld te ontdekken.";
  }
  function resetFlight() {
    flight = { ...T.project(6.61, 52.975), vx: 0, vy: 0, heading: -Math.PI / 2 };
    trail = [];
    pointer = null;
    keys.clear();
  }
  function aircraftUI() {
    document.querySelectorAll("[data-aircraft]").forEach(button => {
      const selected = button.dataset.aircraft === aircraft;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
    $("aircraft-label").textContent = aircraft === "jet" ? "J02 · STRAALJAGER" : "H01 · HELIKOPTER";
    showBest();
  }
  function feedback(text, kind = "") {
    $("feedback").textContent = text;
    $("feedback").dataset.kind = kind;
  }
  function toast(text, kind = "") {
    $("flight-toast").textContent = text;
    $("flight-toast").dataset.kind = kind;
    $("flight-toast").classList.add("visible");
    toastUntil = performance.now() + 2300;
  }
  function updateStats() {
    $("score").textContent = score.toLocaleString("nl-NL");
    $("found").textContent = `${index} / ${queue.length}`;
    if ($("route-dots").childElementCount !== queue.length) {
      $("route-dots").replaceChildren(...queue.map(() => document.createElement("i")));
    }
    Array.from($("route-dots").children).forEach((dot, i) => dot.classList.toggle("visited", i < index));
    $("progress").style.width = `${index / queue.length * 100}%`;
  }
  function missionUI() {
    const target = queue[index];
    $("mission-count").textContent = `OPDRACHT ${index + 1} / ${queue.length}`;
    $("mission-type").textContent = { town: "PLAATS", water: "WATERWEG", region: target.name === "Duitsland" ? "LAND" : "PROVINCIE" }[target.type];
    $("mission-verb").textContent = target.type === "region" ? "Steek de grens over naar" : "Vlieg naar";
    $("mission-name").textContent = target.name;
    $("mission-help").textContent = {
      town: "Vlieg over de juiste rode stip.",
      water: "Vlieg over het kanaal. Elk punt telt.",
      region: "Vlieg het juiste gebied binnen."
    }[target.type];
    $("mission-time").textContent = time(missionLimit);
    $("mission-time").classList.remove("urgent");
    $("hint").disabled = false;
    $("hint").innerHTML = "Even spieken <span>−25 pt</span>";
    hinted = false;
    missionTime = 0;
    occupied = new Set(T.towns.filter(town => Math.hypot(town.x - flight.x, town.y - flight.y) < 28).map(town => town.name));
    previousRegion = T.regionAt(flight, provinces);
    updateStats();
  }
  function start() {
    pilot = $("pilot").value.trim() || `Vliegvos ${Math.floor(Math.random() * 900) + 100}`;
    $("pilot").value = pilot;
    lastFrame = performance.now();
    queue = T.missions($("mode").value);
    index = score = errors = hints = missionTime = totalTime = transition = 0;
    completed = new Set();
    resetFlight();
    state = "playing";
    document.body.classList.remove("modal-flight");
    setOverview(false);
    $("setup").hidden = true;
    $("mission-panel").hidden = false;
    $("idle-note").hidden = true;
    $("result-overlay").hidden = true;
    $("pause-overlay").hidden = true;
    $("map-status").textContent = "IN DE LUCHT";
    document.body.dataset.playing = "true";
    feedback("Rustig opstijgen. Jij kunt dit!");
    missionUI();
    canvas.focus({ preventScroll: true });
    resize();
  }
  function setPaused(paused) {
    if (!["playing", "paused"].includes(state)) return;
    if (paused) resetPauseText();
    else lastFrame = performance.now();
    state = paused ? "paused" : "playing";
    document.body.classList.toggle("modal-flight", paused);
    $("pause-overlay").hidden = !paused;
    $("map-status").textContent = paused ? "VLUCHT GEPAUZEERD" : "IN DE LUCHT";
    keys.clear();
    pointer = null;
    if (paused) $("resume").focus({ preventScroll: true });
    else canvas.focus({ preventScroll: true });
  }
  function hangar() {
    state = "setup";
    document.body.classList.remove("modal-flight");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    keys.clear();
    pointer = null;
    $("setup").hidden = false;
    $("mission-panel").hidden = true;
    $("idle-note").hidden = false;
    $("pause-overlay").hidden = true;
    $("result-overlay").hidden = true;
    $("flight-toast").classList.remove("visible");
    $("map-status").textContent = "KLAAR VOOR VERTREK";
    document.body.dataset.playing = "false";
    completed.clear();
    hinted = false;
    resetFlight();
    resize();
    showBest();
    $("start").focus({ preventScroll: true });
  }
  function finish(timedOut = false) {
    state = "finished";
    document.body.classList.add("modal-flight");
    keys.clear();
    pointer = null;
    const previousBest = getBest();
    const record = !timedOut && score > previousBest;
    try { if (record) localStorage.setItem(bestKey(), String(score)); }
    catch { bestAvailable = false; }
    saveFlight();
    $("result-banner").textContent = timedOut ? "TIJD IS OM" : "MISSIE VOLBRACHT";
    $("result-title").textContent = timedOut ? `Tijd om te landen, ${pilot}!` : `Goed gevlogen, ${pilot}!`;
    $("result-summary").textContent = timedOut
      ? `${index} van de ${queue.length} plekken gevonden. Probeer het nog eens vanaf de start!`
      : `Alle ${queue.length} plekken gevonden in ${time(totalTime)}.`;
    $("result-score").textContent = score.toLocaleString("nl-NL");
    $("result-detail").textContent = `${errors} ${errors === 1 ? "verkeerde plek" : "verkeerde plekken"} · ${hints} ${hints === 1 ? "hint" : "hints"}`;
    $("result-best").textContent = !bestAvailable ? "Je browser kan dit record niet bewaren." :
      record ? "Een nieuw toestelrecord!" : timedOut ? "Nieuwe vlucht, nieuwe kans!" : `Toestelrecord: ${previousBest.toLocaleString("nl-NL")} punten.`;
    $("result-overlay").hidden = false;
    $("map-status").textContent = $("result-banner").textContent;
    updateStats();
    showBest();
    $("again").focus({ preventScroll: true });
  }
  function hit() {
    const target = queue[index], points = T.reward(missionTime);
    score += points;
    completed.add(target.name);
    index++;
    hinted = false;
    transition = 1.5;
    flight.vx = flight.vy = 0;
    pointer = null;
    keys.clear();
    feedback(`Goed zo! ${target.name} gevonden. +${points} punten.`, "success");
    toast(`${target.name} ✓  +${points}`);
    $("hint").disabled = true;
    updateStats();
  }
  function wrong(name) {
    const deducted = Math.min(25, score);
    score = T.penalize(score, 25);
    errors++;
    feedback(`Dat is ${name}. Zoek ${queue[index].name}! −${deducted} punten.`, "error");
    toast(`Dat is ${name} · probeer verder!`, "error");
    updateStats();
  }
  function update(dt) {
    if (state !== "playing") return;
    if (pointer && pointerScreen) pointer = pointerPosition(pointerScreen);
    if (transition > 0) {
      transition -= dt;
      if (transition <= 0) {
        if (index >= queue.length) finish();
        else missionUI();
      }
      return;
    }
    totalTime += dt;
    missionTime += dt;
    const left = Math.max(0, Math.ceil(missionLimit - missionTime));
    $("mission-time").textContent = time(left);
    $("mission-time").classList.toggle("urgent", left <= 10);
    if (!left) { finish(true); return; }
    dt = Math.min(dt, .05);
    const previous = T.advanceFlight(flight, {
      x: Number(keys.has("arrowright") || keys.has("d")) - Number(keys.has("arrowleft") || keys.has("a")),
      y: Number(keys.has("arrowdown") || keys.has("s")) - Number(keys.has("arrowup") || keys.has("w")),
      pointer
    }, dt, aircraft);
    const target = queue[index];
    if (T.reached(target, flight, previous, provinces)) { hit(); return; }
    if (target.type === "town") {
      for (const town of T.towns) {
        const distance = Math.hypot(town.x - flight.x, town.y - flight.y);
        if (distance > 28) occupied.delete(town.name);
        if (T.segmentDistance(town, previous, flight) <= 16 && !occupied.has(town.name)) {
          occupied.add(town.name);
          wrong(town.name);
        }
      }
    } else if (target.type === "region") {
      const region = T.regionAt(flight, provinces);
      if (region && region !== "Drenthe" && region !== previousRegion) wrong(region);
      previousRegion = region;
    }
    trailClock += dt;
    if (trailClock > .08) {
      trailClock = 0;
      trail.push({ x: flight.x, y: flight.y });
      if (trail.length > 65) trail.shift();
    }
  }
  function readColors() {
    const style = getComputedStyle(document.documentElement);
    for (const name of ["bg", "bg-elevated", "surface", "border", "border-strong", "text", "text-muted", "accent", "success", "link", "warning",
      "plum", "ocean", "sky", "mint", "meadow", "sun", "amber", "beacon", "paper"]) {
      colors[name] = style.getPropertyValue(`--cp-${name}`).trim();
    }
  }
  function provincePath(context, province) {
    context.beginPath();
    for (const polygon of province.polygons) {
      for (const ring of polygon) {
        ring.forEach((p, i) => i ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y));
        context.closePath();
      }
    }
  }
  function line(context, points, color, width = 1) {
    context.beginPath();
    points.forEach((p, i) => i ? context.lineTo(p.x, p.y) : context.moveTo(p.x, p.y));
    context.strokeStyle = color;
    context.lineWidth = width;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.stroke();
  }
  function worldTransform(context) {
    context.setTransform(view.dpr * view.scale, 0, 0, view.dpr * view.scale, view.dpr * view.ox, view.dpr * view.oy);
  }
  function buildTerrain() {
    readColors();
    const c = terrainCtx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = colors.bg;
    c.fillRect(0, 0, terrain.width, terrain.height);
    c.setTransform(terrain.width / T.WIDTH, 0, 0, terrain.height / T.HEIGHT, 0, 0);
    const basemap = $(roadStyle ? "roads" : "aerial");
    if (basemap.complete && basemap.naturalWidth) {
      c.globalAlpha = roadStyle ? 1 : .76;
      c.drawImage(basemap, 0, 0, T.WIDTH, T.HEIGHT);
    }
    c.fillStyle = colors.success;
    c.globalAlpha = .035;
    c.fillRect(0, 0, T.WIDTH, T.HEIGHT);
    for (const p of provinces) {
      provincePath(c, p);
      c.fillStyle = colors.success;
      c.globalAlpha = p.name === "Drenthe" ? .105 : .035;
      c.fill("evenodd");
      c.strokeStyle = colors["text-muted"];
      c.globalAlpha = .28;
      c.lineWidth = 1.3;
      c.setLineDash([5, 5]);
      c.stroke();
      c.setLineDash([]);
    }
    c.globalAlpha = .07;
    for (let x = 0; x <= T.WIDTH; x += 100) line(c, [{ x, y: 0 }, { x, y: T.HEIGHT }], colors["text-muted"], .7);
    for (let y = 0; y <= T.HEIGHT; y += 100) line(c, [{ x: 0, y }, { x: T.WIDTH, y }], colors["text-muted"], .7);
    c.globalAlpha = .65;
    line(c, T.canal, colors.surface, 7);
    line(c, T.canal, colors.sky, 3.2);
    provincePath(c, drenthe);
    c.strokeStyle = colors.plum;
    c.lineWidth = 2.2;
    c.globalAlpha = roadStyle ? .85 : .40;
    if (roadStyle) c.setLineDash([3, 3]);
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
  }
  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    view = { dpr, w: rect.width, h: rect.height, ...T.camera(rect.width, rect.height, flight, state !== "setup" && !overview) };
    document.querySelector(".scale span").style.width = `${T.WIDTH / 85 * 5 * view.scale}px`;
  }
  function circle(x, y, radius, fill, stroke, width = 1) {
    ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }
  const heli = Object.fromEntries(Object.entries({
    hull: "M0 -23 C9 -23 14 -14 14 -4 L13 9 Q12 18 5 21 L3 36 L9 39 L9 42 L1 41 L-9 43 L-9 39 L-3 36 L-5 21 Q-13 18 -13 9 L-14 -4 C-14 -14 -9 -23 0 -23 Z",
    glass: "M-10 -9 Q-9 -19 0 -20 Q9 -19 10 -9 L8 -5 Q0 -8 -8 -5 Z",
    stripe: "M-12 8 Q0 14 12 8 L11 13 Q0 19 -11 13 Z",
    skids: "M-18 -9 Q-20 -7 -19 -2 L-17 16 Q-17 19 -15 20 M18 -9 Q20 -7 19 -2 L17 16 Q17 19 15 20 M-18 1 L18 1 M-17 13 L17 13",
    blade: "M2 -1 L28 -3.2 Q33 -4 35 -2.5 L36 -.5 L29 1.5 L3 2 Z"
  }).map(([name, path]) => [name, new Path2D(path)]));
  const jet = Object.fromEntries(Object.entries({
    hull: "M0 -37 Q5 -33 6 -17 L7 -6 L28 9 Q31 11 31 16 L9 10 L6 18 L14 25 L14 29 L4 26 L3 29 H-3 L-4 26 L-14 29 L-14 25 L-6 18 L-9 10 L-31 16 Q-31 11 -28 9 L-7 -6 L-6 -17 Q-5 -33 0 -37 Z",
    spine: "M0 -35 Q5 -28 5 -11 L4 12 L2 24 H-2 L-4 12 L-5 -11 Q-5 -28 0 -35 Z",
    glass: "M0 -25 Q5 -23 4 -14 Q4 -8 0 -5 Q-4 -8 -4 -14 Q-5 -23 0 -25 Z",
    flashes: "M-28 11 L-8 -3 L-7 1 L-21 12 Z M28 11 L8 -3 L7 1 L21 12 Z M-12 25 L-6 20 L-5 23 L-12 27 Z M12 25 L6 20 L5 23 L12 27 Z",
    plume: "M-3.5 26 Q-4 32 0 42 Q4 32 3.5 26 Z"
  }).map(([name, path]) => [name, new Path2D(path)]));
  function drawCraft(now) {
    // Keep dark ink and a pale rim even when the interface colours invert.
    const darkUI = document.documentElement.dataset.theme === "dark";
    const ink = darkUI ? colors.surface : colors.text;
    const rim = darkUI ? colors.text : colors.surface;
    const size = Math.max(.80, Math.min(1.38, view.scale)) / view.scale;
    ctx.save();
    ctx.translate(flight.x, flight.y);
    ctx.scale(size, size);
    ctx.save();
    ctx.translate(5, 8);
    ctx.rotate(flight.heading + Math.PI / 2);
    ctx.globalAlpha = .26;
    ctx.fillStyle = ink;
    ctx.fill(aircraft === "jet" ? jet.hull : heli.hull);
    ctx.restore();
    ctx.rotate(flight.heading + Math.PI / 2);
    ctx.lineJoin = ctx.lineCap = "round";
    if (aircraft === "jet") drawJet(now, ink, rim);
    else drawHelicopter(now, ink, rim);
    ctx.restore();
  }
  function stroke(path, color, width) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke(path);
  }
  function fill(path, color) { ctx.fillStyle = color; ctx.fill(path); }
  function drawHelicopter(now, ink, rim) {
    stroke(heli.skids, rim, 6);
    stroke(heli.skids, ink, 3);
    stroke(heli.hull, rim, 6);
    fill(heli.hull, colors.amber);
    stroke(heli.hull, ink, 2.8);
    fill(heli.stripe, colors.plum);
    fill(heli.glass, colors.sky);
    stroke(heli.glass, ink, 1.8);
    line(ctx, [{x:-7,y:-12},{x:-4,y:-16}], rim, 2);
    line(ctx, [{x:0,y:-18},{x:0,y:-9}], ink, 1.2);
    circle(0, 38, 4.2, ink, rim, 1.4);
    line(ctx, [{x:-3,y:40},{x:3,y:36}], colors.warning, 2);
    ctx.save();
    ctx.rotate(-.25 + (state === "playing" && !reducedMotion ? now / 165 : 0));
    for (let i = 0; i < 3; i++) {
      stroke(heli.blade, rim, 2.8);
      fill(heli.blade, ink);
      line(ctx, [{x:29,y:-.9},{x:33,y:-1.6}], colors.warning, 2);
      ctx.rotate(2 * Math.PI / 3);
    }
    ctx.restore();
    circle(0, 0, 4.4, rim, ink, 1.8);
    circle(0, 0, 2.1, colors.accent);
  }
  function drawJet(now, ink, rim) {
    const thrust = Math.min(1, Math.hypot(flight.vx, flight.vy) / 160);
    if (state === "playing" && thrust > .12) {
      ctx.save();
      ctx.translate(0, 26);
      ctx.scale(1, .4 + .6 * thrust + (reducedMotion ? 0 : .08 * Math.sin(now / 105)));
      ctx.translate(0, -26);
      stroke(jet.plume, ink, 2);
      fill(jet.plume, colors.warning);
      line(ctx, [{x:0,y:28},{x:0,y:33}], rim, 2);
      ctx.restore();
    }
    stroke(jet.hull, rim, 6);
    fill(jet.hull, colors.ocean);
    stroke(jet.hull, ink, 2.8);
    fill(jet.flashes, colors.sun);
    fill(jet.spine, rim);
    fill(jet.glass, colors.sky);
    stroke(jet.glass, ink, 1.8);
    line(ctx, [{x:-2,y:-16},{x:-1,y:-21}], rim, 1.5);
    line(ctx, [{x:0,y:8},{x:0,y:21}], colors.accent, 3);
    line(ctx, [{x:-2.5,y:26},{x:2.5,y:26}], ink, 3);
  }
  function draw(now) {
    Object.assign(view, T.camera(view.w, view.h, flight, state !== "setup" && !overview));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    worldTransform(ctx);
    ctx.drawImage(terrain, 0, 0, T.WIDTH, T.HEIGHT);
    if (trail.length > 1 && state !== "setup") {
      ctx.globalAlpha = .8;
      const trailColors = [colors.sky, colors.mint, colors.sun, colors.amber];
      let previousDot;
      for (let i = 0, n = 0; i < trail.length; i++) {
        const p = trail[i];
        if (previousDot && Math.hypot(previousDot.x - p.x, previousDot.y - p.y) < 14) continue;
        circle(p.x, p.y, 1 + 1.6 * i / trail.length, trailColors[n++ % 4], colors.ocean, .65);
        previousDot = p;
      }
      ctx.globalAlpha = 1;
    }
    const target = queue[index];
    if (hinted && target && state !== "setup") {
      const pulse = reducedMotion ? 1 : .8 + Math.sin(now / 200) * .2;
      ctx.globalAlpha = .12 * pulse;
      if (target.type === "region") {
        const p = provinces.find(p => p.name === target.name);
        if (p) { provincePath(ctx, p); ctx.fillStyle = colors.accent; ctx.fill("evenodd"); }
      }
      if (target.type === "water") line(ctx, T.canal, colors.accent, 22);
      circle(target.x, target.y, 30, colors.accent);
      ctx.globalAlpha = .7;
      circle(target.x, target.y, 36 + pulse * 8, null, colors.accent, 2);
      ctx.globalAlpha = 1;
      ctx.font = '600 14px "Segoe UI", sans-serif';
      ctx.textAlign = "center";
      const width = ctx.measureText(target.name).width + 20;
      ctx.fillStyle = colors.surface;
      ctx.fillRect(target.x - width / 2, target.y - 64, width, 25);
      ctx.fillStyle = colors.accent;
      ctx.fillText(target.name, target.x, target.y - 47);
    }
    for (const town of T.towns) {
      const near = state !== "setup" && Math.hypot(town.x - flight.x, town.y - flight.y) < 60;
      const found = completed.has(town.name);
      const color = found ? colors.mint : colors.beacon;
      ctx.globalAlpha = near ? .15 : .06;
      circle(town.x, town.y, near ? 22 : 14, color);
      ctx.globalAlpha = 1;
      circle(town.x, town.y, near ? 8 : 6, color, colors.paper, 2.5);
      if (found) line(ctx, [{x:town.x-3,y:town.y},{x:town.x-1,y:town.y+2},{x:town.x+3,y:town.y-2}], colors.ocean, 1.5);
    }
    if (pointer && state === "playing") {
      ctx.globalAlpha = .55;
      circle(pointer.x, pointer.y, 10, null, colors.accent, 1.5);
      line(ctx, [{ x: pointer.x - 15, y: pointer.y }, { x: pointer.x + 15, y: pointer.y }], colors.accent);
      line(ctx, [{ x: pointer.x, y: pointer.y - 15 }, { x: pointer.x, y: pointer.y + 15 }], colors.accent);
      ctx.globalAlpha = 1;
    }
    drawCraft(state === "paused" ? 0 : now);
  }
  function frame(now) {
    const dt = lastFrame ? Math.max(0, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    update(dt);
    draw(now);
    if (now > toastUntil) $("flight-toast").classList.remove("visible");
    requestAnimationFrame(frame);
  }
  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(18, Math.min(T.WIDTH - 18, (event.clientX - rect.left - view.ox) / view.scale)),
      y: Math.max(18, Math.min(T.HEIGHT - 18, (event.clientY - rect.top - view.oy) / view.scale))
    };
  }
  const flightKeys = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"]);
  document.addEventListener("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || $("about").open) return;
    const key = event.key.toLowerCase();
    const interactive = event.target.closest("button, select, input, a");
    if ((key === "p" || key === "escape" || (key === " " && !interactive)) && ["playing", "paused"].includes(state)) {
      event.preventDefault();
      if (!event.repeat) setPaused(state === "playing");
    } else if (flightKeys.has(key) && state === "playing" && !interactive) {
      event.preventDefault();
      keys.add(key);
      pointer = null;
    }
  });
  document.addEventListener("keyup", event => keys.delete(event.key.toLowerCase()));
  canvas.addEventListener("pointerdown", event => {
    if (state !== "playing" || event.button > 0) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointerScreen = event;
    pointer = pointerPosition(event);
    keys.clear();
    event.preventDefault();
  });
  canvas.addEventListener("pointermove", event => { if (pointer && state === "playing") pointerScreen = event; });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(event, () => { pointer = null; });
  window.addEventListener("blur", () => { if (state === "playing") setPaused(true); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && state === "playing") setPaused(true); });
  document.querySelectorAll("[data-aircraft]").forEach(button => button.addEventListener("click", () => {
    aircraft = button.dataset.aircraft;
    aircraftUI();
  }));
  $("mode").addEventListener("change", () => {
    $("mode-description").textContent = $("mode").value === "towns"
      ? "Van Roden tot Schoonebeek. Vind alle rode stippen."
      : "12 plaatsen, de Drentsche Hoofdvaart, 3 buurprovincies en Duitsland.";
    showBest();
  });
  $("start").addEventListener("click", start);
  $("again").addEventListener("click", start);
  $("result-settings").addEventListener("click", hangar);
  $("pause").addEventListener("click", () => setPaused(true));
  $("resume").addEventListener("click", () => setPaused(false));
  $("quit").addEventListener("click", () => {
    if (state === "playing") setPaused(true);
    $("pause-overlay").querySelector("h2").textContent = "Terug naar de hangar?";
    $("pause-overlay").querySelector("p").textContent = "Je huidige vlucht wordt niet bewaard.";
    $("leave-flight").hidden = false;
  });
  const leave = document.createElement("button");
  leave.id = "leave-flight";
  leave.className = "text-button";
  leave.textContent = "Ja, stop deze vlucht";
  leave.hidden = true;
  leave.addEventListener("click", hangar);
  $("resume").after(leave);
  function resetPauseText() {
    $("pause-overlay").querySelector("h2").textContent = "Vlucht gepauzeerd";
    $("pause-overlay").querySelector("p").textContent = "De tijd staat stil. Klaar om verder te vliegen?";
    leave.hidden = true;
  }
  $("resume").addEventListener("click", resetPauseText);
  $("start").addEventListener("click", resetPauseText);
  $("hint").addEventListener("click", () => {
    if (state !== "playing" || transition > 0 || hinted) return;
    hints++;
    hinted = true;
    setOverview(true);
    const deducted = Math.min(score, 25);
    score = T.penalize(score, 25);
    $("hint").disabled = true;
    $("hint").innerHTML = "Plek gemarkeerd <span>✓</span>";
    feedback(`Kijk naar de oplichtende plek op de kaart. −${deducted} punten.`);
    updateStats();
    canvas.focus({ preventScroll: true });
  });
  function setOverview(on) {
    overview = on;
    $("overview").textContent = on ? "Terug naar toestel" : "Overzicht";
    $("overview").setAttribute("aria-pressed", String(on));
    pointer = null;
    resize();
  }
  $("overview").onclick = () => { setOverview(!overview); canvas.focus(); };
  $("road-style").onclick = () => {
    roadStyle = !roadStyle;
    $("road-style").setAttribute("aria-pressed", String(roadStyle));
    $("road-credit").hidden = !roadStyle;
    buildTerrain();
    if (state === "playing") canvas.focus({ preventScroll: true });
  };
  $("fullscreen").hidden = !document.fullscreenEnabled;
  $("fullscreen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { toast("Je vliegt al in het hele venster."); }
    canvas.focus();
  };
  document.addEventListener("fullscreenchange", () => {
    $("fullscreen").textContent = document.fullscreenElement ? "Venster" : "Volledig scherm";
  });
  $("theme").addEventListener("click", () => {
    document.documentElement.dataset.theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    buildTerrain();
  });
  $("about-button").addEventListener("click", () => {
    if (state === "playing") setPaused(true);
    $("about").showModal();
  });
  document.querySelector(".brand").addEventListener("click", event => {
    event.preventDefault();
    if (state === "playing" || state === "paused") $("quit").click();
    else hangar();
  });
  new ResizeObserver(resize).observe($("map-wrap"));
  resetFlight();
  aircraftUI();
  $("aerial").addEventListener("load", buildTerrain);
  $("roads").addEventListener("load", buildTerrain);
  buildTerrain();
  resize();
  requestAnimationFrame(frame);
})();
