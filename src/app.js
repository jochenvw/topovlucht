// Hangar, cockpit and podium: DOM, input and the game loop.
(() => {
  "use strict";
  const T = Topo, { AIRCRAFT, CHALLENGES, LAYERS, RULES } = T;
  const $ = id => document.getElementById(id);
  const canvas = $("map"), ctx = canvas.getContext("2d"), terrain = document.createElement("canvas");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nl = n => n.toLocaleString("nl-NL");
  const clock = s => [s / 60, s % 60].map(n => String(Math.floor(n)).padStart(2, "0")).join(":");
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const listing = items => items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} en ${items.at(-1)}`;
  const ICONS = { radar: "📡", fuel: "⛽", drone: "🛸", helicopter: "🚁", jet: "✈️" };
  const PALETTE = ["bg", "surface", "text", "text-muted", "accent", "success", "warning",
    "plum", "ocean", "sky", "mint", "sun", "amber", "beacon", "paper"];
  // Mission help per target type; the label above it is the target's own kind (PLAATS, RIVIER, LAND...).
  const HELP = {
    town: "Vlieg over de juiste rode stip.",
    water: "Raak het water ergens. Elk punt telt.",
    region: "Vlieg erin. Het hele gebied telt.",
  };
  // Plural for the "Je zoekt ..." summary; unknown kinds fall back to the singular.
  const KINDS = {
    PLAATS: "plaatsen", EILAND: "eilanden", KANAAL: "kanalen", RIVIER: "rivieren", MEER: "meren", WATER: "wateren",
    ZEESTRAAT: "zeestraten", ZEE: "zeeën", OCEAAN: "oceanen", LAND: "landen", PROVINCIE: "provincies",
    GEBERGTE: "gebergten", GEBIED: "gebieden",
  };
  const GROUPS = ["Nederland", "Europa"];
  const SCALE_KM = [1, 2, 5, 10, 20, 50, 100, 200, 500];
  const LANDINGS = {
    done: ["MISSIE VOLBRACHT", "Goed gevlogen"],
    time: ["TIJD IS OM", "Tijd om te landen"],
    fuel: ["BRANDSTOF OP", "Noodlanding"],
  };
  const FUEL_ALARMS = [
    ["⛽ Halve tank. Weet je waar de pompen staan?", ""],
    ["⛽ Bijna leeg! Volg de pijl naar een pomp.", "error"],
    ["🚨 TANK BIJNA OP! Tank nu, anders stort je neer!", "error"],
  ];
  const STATUS = { hangar: "KLAAR VOOR VERTREK", flying: "IN DE LUCHT", paused: "VLUCHT GEPAUZEERD" };
  const FLIGHT_KEYS = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d"]);

  let world, game = null, flight, phase = "hangar", aircraft = "helicopter";
  let colors = {}, view = {}, layer = 0, overview = false, santa = false, zoom = RULES.zoom.findIndex(z => z.scale === 1);
  let pointer = null, pointerEvent = null, last = 0, toastUntil = 0, wheelAt = 0, audio;
  const keys = new Set(), boards = {};

  // Challenges come from the running flight, or from the hangar checkboxes as a preview.
  const chosen = () => CHALLENGES.filter(c => $(`challenge-${c}`).checked);
  const has = challenge => (game?.challenges ?? chosen()).includes(challenge);
  const held = (...names) => names.some(n => keys.has(n));
  const parked = () => ({ ...world.start, vx: 0, vy: 0, heading: -Math.PI / 2 });
  const imagery = () => document.querySelector(`img[data-province="${world.id}"][data-layer="${LAYERS[layer].id}"]`);
  const frameCamera = () => Object.assign(view, T.camera(view.w, view.h, flight, phase !== "hangar" && !overview, world, view.bottomInset, RULES.zoom[zoom].scale));
  const percent = bonus => `+${Math.round(bonus * 100)}%`;
  // The zoom bonus counts only for a mission flown zoomed in from start to finish (#22).
  const zoomBonus = () => RULES.zoom[game?.zoomLow ?? zoom].bonus;

  // —— Podium: top five per area, stored on this device ——
  // Every flight covers all targets, like the former "worksheet" mode, so its podium stays valid.
  const boardKey = () => `topovlucht:podium:${world.id}:worksheet:v2`;
  const valid = r => typeof r?.name === "string" && Number.isFinite(r.score) && Object.hasOwn(AIRCRAFT, r.aircraft);
  const sameName = name => r => r.name.toLocaleLowerCase("nl") === name.toLocaleLowerCase("nl");
  const li = (text, className = "") => Object.assign(document.createElement("li"), { textContent: text, className });
  const entry = ({ name, aircraft, challenges, score }) =>
    [name, `${ICONS[aircraft]} ${challenges.map(c => ICONS[c]).join("")}`.trim(), `${nl(score)} punten`].join(" · ");

  function board(key = boardKey()) {
    try {
      boards[key] ??= JSON.parse(localStorage.getItem(key) ?? "[]").filter(valid).slice(0, 5)
        .map(r => ({ ...r, challenges: [r.challenges].flat().filter(c => CHALLENGES.includes(c)) }));
    } catch { boards[key] = []; }
    return boards[key];
  }
  function record() {
    const key = boardKey(), mine = sameName(game.pilot), best = board(key).find(mine)?.score ?? 0;
    if (game.score <= best) return { best };
    const { pilot: name, score, aircraft, challenges } = game;
    boards[key] = [...board(key).filter(r => !mine(r)), { name, score, aircraft, challenges }]
      .sort((a, b) => b.score - a.score).slice(0, 5);
    try { localStorage.setItem(key, JSON.stringify(boards[key])); } catch { /* Private mode: keep this session's podium. */ }
    return { best, rank: boards[key].findIndex(mine) };
  }
  function renderBoards() {
    const rows = board();
    for (const id of ["hangar-board", "result-board"]) {
      $(id).replaceChildren(...(rows.length ? rows.map(r => li(entry(r))) : [li("Het podium is nog leeg. Verover de eerste plek!", "empty-board")]));
    }
  }

  // —— Province, hangar and phases ——
  function loadProvince(id) {
    $("province").value = id;
    world = T.world(T.provinces[id]);
    const seconds = world.clock ?? RULES.clock;
    $("province-title").textContent = world.name;
    $("province-tag").textContent = world.name.toUpperCase();
    $("province-prefix").textContent = world.tag;
    $("mission-time").textContent = clock(seconds);
    document.querySelector(".start-note").textContent =
      `⏱ Je hebt ${seconds} seconden per plek. Gevonden? Dan krijg je weer ${seconds} seconden!`;
    const targets = [...world.towns, ...world.waters, ...world.regions], kinds = [...new Set(targets.map(t => t.kind))];
    $("target-count").textContent = plural(targets.length, "opdracht", "opdrachten");
    $("targets-note").textContent = `Je zoekt ${listing(kinds.map(kind => {
      const n = targets.filter(t => t.kind === kind).length;
      return plural(n, kind.toLowerCase(), KINDS[kind] ?? kind.toLowerCase());
    }))}.`;
    $("border-legend").textContent = world.borderLabel;
    $("about-area").textContent = world.name;
    showLayer();
    hangar();
    describe();
  }
  function describe() {
    $("bonus-preview").textContent = `×${nl(T.multiplier(chosen()))}`;
    renderBoards();
  }
  function pick() {
    for (const button of document.querySelectorAll("[data-aircraft]")) {
      const selected = button.dataset.aircraft === aircraft;
      button.classList.toggle("selected", selected);
      button.setAttribute("aria-pressed", selected);
    }
    const { code, name } = AIRCRAFT[aircraft];
    $("aircraft-label").textContent = `${code} · ${name.toUpperCase()}`;
  }
  function setPhase(next) {
    phase = next;
    document.body.dataset.playing = next !== "hangar";
    document.body.classList.toggle("modal-flight", next === "paused" || next === "landed");
    if (next !== "flying") document.body.dataset.fuel = "";
    $("setup").hidden = $("idle-note").hidden = next !== "hangar";
    $("mission-panel").hidden = next === "hangar";
    $("pause-overlay").hidden = next !== "paused";
    $("result-overlay").hidden = next !== "landed";
    if (STATUS[next]) $("map-status").textContent = STATUS[next];
    keys.clear();
    pointer = null;
    resize();
  }
  function setOverview(on) {
    overview = on;
    if (on && game) game.zoomLow = 0;
    zoomControls();
    $("overview").textContent = on ? "Terug naar toestel" : "Overzicht";
    $("overview").setAttribute("aria-pressed", on);
    pointer = null;
    resize();
  }
  function hangar() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    const returning = game;
    game = null;
    flight = parked();
    $("flight-toast").classList.remove("visible");
    setOverview(false);
    setPhase("hangar");
    renderBoards();
    if (returning) $("start").focus({ preventScroll: true });
  }
  function start() {
    const pilot = $("pilot").value.trim() || `Vliegvos ${100 + Math.floor(Math.random() * 900)}`;
    const challenges = chosen();
    $("pilot").value = pilot;
    flight = parked();
    game = {
      pilot, aircraft, challenges, bonus: T.multiplier(challenges),
      queue: world.missions(), index: 0, score: 0, errors: 0, hints: 0,
      clock: 0, total: 0, landing: 0, hinted: false, fuel: 1, alarm: 0, siren: 0,
      tanker: null, calls: $("tanker-help").checked ? RULES.tanker.calls : 0,
      found: new Set(), trail: [], crumbs: 0, occupied: new Set(), region: world.name,
      drone: { ...world.patrol[0], leg: 1 % world.patrol.length, rest: RULES.drone.rest, hunting: false },
    };
    last = performance.now();
    setOverview(false);
    setPhase("flying");
    $("multiplier").textContent = `×${nl(game.bonus)}`;
    $("multiplier").hidden = game.bonus === 1;
    $("fuel-gauge").hidden = !has("fuel");
    $("tanker").hidden = !has("fuel") || !game.calls;
    tankerButton();
    feedback("Rustig opstijgen. Jij kunt dit!");
    brief();
    canvas.focus({ preventScroll: true });
  }
  function pause(paused, leaving = false) {
    const airborne = phase === "flying" || phase === "paused";
    if (!airborne || (phase === "paused") === paused && !leaving) return;
    setPhase(paused ? "paused" : "flying");
    last = performance.now();
    $("pause-title").textContent = leaving ? "Terug naar de hangar?" : "Vlucht gepauzeerd";
    $("pause-text").textContent = leaving ? "Je huidige vlucht wordt niet bewaard." : "De tijd staat stil. Klaar om verder te vliegen?";
    $("leave-flight").hidden = !leaving;
    (paused ? $("resume") : canvas).focus({ preventScroll: true });
  }
  function land(reason) {
    const [banner, cheer] = LANDINGS[reason], { queue, index, errors, hints, bonus, score } = game;
    const { best, rank = -1 } = record(), top = Math.max(best, score);
    setPhase("landed");
    $("map-status").textContent = $("result-banner").textContent = banner;
    $("result-title").textContent = `${cheer}, ${game.pilot}!`;
    $("result-summary").textContent = reason === "done"
      ? `Alle ${queue.length} plekken gevonden in ${clock(game.total)}.`
      : `${index} van de ${queue.length} plekken gevonden. Probeer het nog eens vanaf de start!`;
    $("result-score").textContent = nl(score);
    $("result-detail").textContent = [plural(errors, "verkeerde plek", "verkeerde plekken"), plural(hints, "keer gespiekt", "keer gespiekt"),
      bonus > 1 && `×${nl(bonus)} uitdagingsbonus`].filter(Boolean).join(" · ");
    $("result-best").textContent = rank >= 0 ? `🏆 Plek ${rank + 1} op het podium!`
      : top ? `Jouw record: ${nl(top)} punten.` : "Nieuwe vlucht, nieuwe kans!";
    renderBoards();
    $("again").focus({ preventScroll: true });
  }

  // —— Cockpit read-outs ——
  const say = (el, text, kind = "") => { el.textContent = text; el.dataset.kind = kind; };
  const feedback = (text, kind) => say($("feedback"), text, kind);
  function toast(text, kind) {
    say($("flight-toast"), text, kind);
    $("flight-toast").classList.add("visible");
    toastUntil = performance.now() + 2300;
  }
  function hud() {
    const { score, index, queue } = game;
    $("score").textContent = nl(score);
    $("found").textContent = `${index} / ${queue.length}`;
    $("progress").style.width = `${index / queue.length * 100}%`;
    $("route-dots").replaceChildren(...queue.map((_, i) =>
      Object.assign(document.createElement("i"), { className: i < index ? "visited" : "" })));
  }
  function gauges() {
    const left = Math.max(0, Math.ceil((world.clock ?? RULES.clock) - game.clock));
    $("mission-time").textContent = clock(left);
    $("mission-time").classList.toggle("urgent", left <= 10);
    $("fuel-level").style.width = `${game.fuel * 100}%`;
    $("fuel-gauge").classList.toggle("low", game.alarm > 1);
  }
  function brief() {
    world.defer(game.queue, game.index, flight);
    const target = game.queue[game.index];
    $("mission-count").textContent = `OPDRACHT ${game.index + 1} / ${game.queue.length}`;
    $("mission-type").textContent = target.kind;
    $("mission-verb").textContent = "Vlieg naar";
    $("mission-name").textContent = target.name;
    // Only when every remaining mission is a region the pilot is already inside.
    $("mission-help").textContent = world.inside(target, flight) ? "Je bent er al! Vlieg eruit en kom weer terug." : HELP[target.type];
    $("hint").disabled = false;
    $("hint").innerHTML = `Even spieken <span>−${RULES.hint} punten</span>`;
    Object.assign(game, {
      clock: 0, hinted: false, region: world.regionAt(flight), zoomLow: zoom,
      occupied: new Set(world.towns.filter(t => T.dist(t, flight) < 28).map(t => t.name)),
    });
    hud();
    gauges();
    zoomControls();
  }
  function zoomControls() {
    const { bonus } = RULES.zoom[zoom], earned = zoomBonus();
    $("zoom-in").disabled = zoom === RULES.zoom.length - 1;
    $("zoom-out").disabled = !zoom;
    $("zoom-bonus").textContent = bonus ? percent(bonus) : "🔍";
    $("zoom-bonus").dataset.state = !bonus ? "" : bonus > earned ? "pending" : "active";
    $("zoom-bonus").title = !bonus ? "" : bonus > earned ? "Blijf ingezoomd: telt vanaf de volgende plek" : "Extra punten omdat je ingezoomd vliegt";
  }
  function setZoom(step) {
    const next = T.clamp(zoom + step, 0, RULES.zoom.length - 1), had = zoomBonus();
    if (phase !== "flying" || next === zoom) return;
    zoom = next;
    game.zoomLow = Math.min(game.zoomLow, zoom);
    const { bonus } = RULES.zoom[zoom];
    if (step > 0 && bonus) toast(`🔍 Ingezoomd! Blijf zo: vanaf de volgende plek ${percent(bonus)} punten.`);
    else if (step < 0 && had > zoomBonus()) toast("🔍 Uitgezoomd: deze plek geen zoombonus.");
    if (overview) setOverview(false);
    zoomControls();
    resize();
    canvas.focus({ preventScroll: true });
  }

  // —— Flight events ——
  function lose(amount) {
    const lost = Math.min(game.score, amount);
    game.score -= lost;
    hud();
    return lost;
  }
  function hit(target) {
    const extra = zoomBonus(), points = Math.round(T.reward(game.clock) * game.bonus * (1 + extra));
    game.score += points;
    game.found.add(target.name);
    game.index++;
    game.landing = 1.5;
    flight.vx = flight.vy = 0;
    pointer = null;
    keys.clear();
    $("hint").disabled = true;
    feedback(`Goed zo! ${target.name} gevonden. +${points} punten${extra ? ` (🔍 ${percent(extra)})` : ""}.`, "success");
    toast(`${target.name} ✓  +${points}`);
    hud();
  }
  function wrong(name) {
    game.errors++;
    const lost = lose(RULES.penalty);
    feedback(`Dat is ${name}. Zoek ${game.queue[game.index].name}! −${lost} punten.`, "error");
    toast(`Dat is ${name} · probeer verder!`, "error");
  }
  function tagged() {
    const lost = lose(RULES.drone.steal);
    const text = lost ? `🛸 De drone pikt ${lost} punten! Vlieg weg!` : "🛸 De drone tikt je aan! Vlieg weg!";
    feedback(text, "error");
    toast(text, "error");
  }
  // Burns fuel by distance flown; any pump fills the tank. Returns false when empty.
  function tank(previous) {
    game.fuel = Math.max(0, game.fuel - T.dist(previous, flight) / AIRCRAFT[game.aircraft].range);
    if (world.pumps.some(p => T.dist(p, flight) < RULES.pump)) {
      if (game.alarm) toast("⛽ Getankt! Je tank is weer vol.");
      Object.assign(game, { fuel: 1, alarm: 0 });
    }
    const level = RULES.fuelAlarms.filter(at => game.fuel < at).length;
    if (level > game.alarm) {
      game.alarm = level;
      const [alarm, kind] = FUEL_ALARMS[level - 1];
      const text = level > 1 && game.calls && !game.tanker ? `${alarm} Of druk op R voor het tankvliegtuig.` : alarm;
      toast(text, kind);
      feedback(text, kind);
      if (level > 1) beep(level);
    }
    document.body.dataset.fuel = ["", "", "low", "critical"][game.alarm];
    return game.fuel > 0;
  }
  function tankerButton() {
    const { calls, tanker } = game;
    $("tanker").disabled = !calls || !!tanker;
    $("tanker").innerHTML = tanker ? "🛩 Tankvliegtuig komt eraan…"
      : calls ? `🛩 Tankvliegtuig <kbd>R</kbd> <span>−${RULES.tanker.cost} punten · nog ${calls}×</span>`
      : "🛩 Geen tankvliegtuig meer";
  }
  function callTanker() {
    if (phase !== "flying" || !has("fuel") || !game.calls || game.tanker) return;
    game.calls--;
    game.tanker = T.launchTanker(flight, world);
    const lost = lose(RULES.tanker.cost);
    feedback(`🛩 Het tankvliegtuig vliegt naar je toe! −${lost} punten.`);
    toast("🛩 Het tankvliegtuig komt eraan!");
    tankerButton();
    canvas.focus({ preventScroll: true });
  }
  function refuelled() {
    Object.assign(game, { fuel: 1, alarm: 0, tanker: null });
    feedback("⛽ Bijgetankt in de lucht! Je tank is weer vol.", "success");
    toast("⛽ Bijgetankt in de lucht!");
    tankerButton();
  }
  // A short two-tone warble, generated on the fly so the game stays offline.
  function beep(level) {
    try {
      audio ??= new AudioContext();
      const t = audio.currentTime, gain = audio.createGain(), osc = audio.createOscillator();
      osc.type = "square";
      [880, 660, 880, 660].slice(0, level === 3 ? 4 : 2).forEach((f, i) => osc.frequency.setValueAtTime(f, t + i * .12));
      gain.gain.setValueAtTime(.06, t);
      gain.gain.exponentialRampToValueAtTime(.001, t + (level === 3 ? .5 : .26));
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + .5);
    } catch { /* No audio: the visual alarm still shows. */ }
  }
  const nearestPump = () => world.pumps.reduce((a, b) => T.dist(a, flight) < T.dist(b, flight) ? a : b);

  function update(dt) {
    if (phase !== "flying") return;
    if (pointer) pointer = toWorld(pointerEvent);
    if (game.landing) {
      game.landing = Math.max(0, game.landing - dt);
      if (game.landing) return;
      return game.index < game.queue.length ? brief() : land("done");
    }
    game.clock += dt;
    game.total += dt;
    gauges();
    if (game.clock >= (world.clock ?? RULES.clock)) return land("time");
    dt = Math.min(dt, .05);
    const input = { x: held("arrowright", "d") - held("arrowleft", "a"), y: held("arrowdown", "s") - held("arrowup", "w"), pointer };
    const previous = T.advanceFlight(flight, input, dt, game.aircraft, world);
    if (game.tanker && T.advanceTanker(game.tanker, flight, dt)) refuelled();
    if (has("fuel") && !tank(previous)) return land("fuel");
    if (game.alarm === 3 && (game.siren -= dt) <= 0) {
      game.siren = 1.2;
      beep(3);
    }
    if (has("drone") && T.advanceDrone(game.drone, flight, dt, world)) tagged();
    const target = game.queue[game.index];
    if (world.reached(target, flight, previous)) return hit(target);
    if (target.type === "town") {
      for (const town of world.towns) {
        if (T.dist(town, flight) > 28) game.occupied.delete(town.name);
        else if (!game.occupied.has(town.name) && T.toSegment(town, previous, flight) <= RULES.reach) {
          game.occupied.add(town.name);
          wrong(town.name);
        }
      }
    } else if (target.type === "region") {
      // Crossing other areas on the way is unavoidable, so name them instead of penalising.
      const region = world.regionAt(flight);
      if (region && region !== world.name && region !== game.region) toast(`Je vliegt boven ${region}`);
      game.region = region;
    }
    const { trail } = game;
    if (!trail.length || T.dist(trail.at(-1), flight) > 14) trail.push({ x: flight.x, y: flight.y, n: game.crumbs++ });
    if (trail.length > 28) trail.shift();
  }

  // —— Drawing ——
  function readColors() {
    const css = getComputedStyle(document.documentElement);
    colors = Object.fromEntries(PALETTE.map(n => [n, css.getPropertyValue(`--cp-${n}`).trim()]));
    // Aircraft keep dark ink and a pale rim even when the interface inverts.
    const dark = document.documentElement.dataset.theme === "dark";
    Object.assign(colors, { ink: dark ? colors.surface : colors.text, rim: dark ? colors.text : colors.surface });
  }
  function paintTerrain() {
    readColors();
    const image = imagery();
    terrain.width = image?.naturalWidth || world.width * 2.4;
    terrain.height = image?.naturalHeight || world.height * 2.4;
    T.draw.terrain(terrain.getContext("2d"), world, image, colors, LAYERS[layer]);
  }
  function resize() {
    const rect = canvas.getBoundingClientRect(), { width: w, height: h } = rect, dpr = Math.min(devicePixelRatio || 1, 2);
    const mobileFlight = phase !== "hangar" && !overview && matchMedia("(max-width: 760px)").matches;
    const dashboardTop = $("mission-panel").getBoundingClientRect().top - rect.top;
    const bottomInset = mobileFlight ? h - Math.max(1, Math.min(h, dashboardTop)) : 0;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    view = { dpr, w, h, bottomInset };
    frameCamera();
    const km = SCALE_KM.findLast(k => k / world.km * view.scale <= 80) ?? SCALE_KM[0];
    document.querySelector(".scale span").style.width = `${km / world.km * view.scale}px`;
    $("scale-label").textContent = `${km} km`;
  }
  function draw(now) {
    const D = T.draw, { dpr, scale, ox, oy } = frameCamera(), spin = phase === "flying" && !calm ? now : 0;
    const target = game?.queue[game.index], radar = has("radar");
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    ctx.drawImage(terrain, 0, 0, world.width, world.height);
    if (game) D.trail(ctx, game.trail, colors);
    if (has("fuel") || has("drone")) world.pumps.forEach(p => D.pump(ctx, p, scale, colors));
    if (game?.hinted && target) D.hint(ctx, world, target, calm ? 1 : .8 + Math.sin(now / 200) * .2, colors);
    for (const town of world.towns) {
      const found = !!game?.found.has(town.name), d = T.dist(town, flight);
      const alpha = radar && !found ? T.clamp((RULES.radar - d) / 20, 0, 1) : 1;
      if (alpha) D.town(ctx, town, { found, near: phase !== "hangar" && d < 60, alpha }, colors);
    }
    if (radar) D.radar(ctx, flight, RULES.radar, colors);
    if (game?.alarm > 1 && phase === "flying") D.pumpArrow(ctx, flight, nearestPump(), scale, colors, game.alarm === 3 ? now : 0);
    if (pointer && phase === "flying") D.crosshair(ctx, pointer, colors);
    if (has("drone")) D.drone(ctx, game?.drone ?? { ...world.patrol[0], rest: 0 }, scale, colors, now);
    if (game?.tanker) D.tanker(ctx, game.tanker, scale, colors);
    D.aircraft(ctx, aircraft, flight, scale, colors, spin, phase === "flying" ? Math.hypot(flight.vx, flight.vy) / AIRCRAFT.jet.speed : 0, santa);
    if (santa) D.snow(ctx, view, spin);
  }
  function frame(now) {
    update(Math.max(0, (now - last) / 1000));
    last = now;
    draw(now);
    if (now > toastUntil) $("flight-toast").classList.remove("visible");
    requestAnimationFrame(frame);
  }

  // —— Input ——
  function toWorld({ clientX, clientY }) {
    const r = canvas.getBoundingClientRect();
    return {
      x: T.clamp((clientX - r.left - view.ox) / view.scale, 18, world.width - 18),
      y: T.clamp((clientY - r.top - view.oy) / view.scale, 18, world.height - 18),
    };
  }
  addEventListener("keydown", e => {
    if (e.ctrlKey || e.metaKey || e.altKey || $("about").open) return;
    const key = e.key.toLowerCase(), control = e.target.closest?.("button, select, input, a, label");
    if (key === "p" || key === "escape" || key === " " && !control) {
      if (phase !== "flying" && phase !== "paused") return;
      e.preventDefault();
      if (!e.repeat) pause(phase === "flying");
    } else if (["+", "=", "-"].includes(key) && phase === "flying") {
      e.preventDefault();
      if (!e.repeat) setZoom(key === "-" ? -1 : 1);
    } else if (key === "r" && phase === "flying") {
      e.preventDefault();
      if (!e.repeat) callTanker();
    } else if (FLIGHT_KEYS.has(key) && phase === "flying" && !control) {
      e.preventDefault();
      keys.add(key);
      pointer = null;
    }
  });
  addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
  addEventListener("blur", () => pause(true));
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(true); });
  canvas.addEventListener("pointerdown", e => {
    if (phase !== "flying" || e.button > 0) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    pointerEvent = e;
    pointer = toWorld(e);
    keys.clear();
    e.preventDefault();
  });
  canvas.addEventListener("pointermove", e => { if (pointer) pointerEvent = e; });
  canvas.addEventListener("wheel", e => {
    if (phase !== "flying" || !e.deltaY) return;
    e.preventDefault();
    if (e.timeStamp - wheelAt < 300) return;
    wheelAt = e.timeStamp;
    setZoom(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, () => { pointer = null; });

  function useHint() {
    if (phase !== "flying" || game.landing || game.hinted) return;
    game.hinted = true;
    game.hints++;
    setOverview(true);
    const lost = lose(RULES.hint);
    $("hint").disabled = true;
    $("hint").innerHTML = "Plek gemarkeerd <span>✓</span>";
    feedback(`Kijk naar de oplichtende plek op de kaart. −${lost} punten.`);
    canvas.focus({ preventScroll: true });
  }
  // The button names the map you see now (#24); clicking it shows the next one.
  function showLayer() {
    const { name } = LAYERS[layer], next = LAYERS[(layer + 1) % LAYERS.length].name;
    $("map-layer").textContent = `🗺 ${name}`;
    $("map-layer").title = `Nu: ${name}. Klik voor ${next}.`;
    const links = credits => (credits ?? []).flatMap(({ text, href }, i) => [i ? " · " : "",
      Object.assign(document.createElement("a"), { textContent: text, href, target: "_blank", rel: "noopener" })]);
    $("map-credit").replaceChildren(...links(world.credits?.[LAYERS[layer].id]));
    $("map-credit").hidden = !$("map-credit").childElementCount;
    $("about-credits").replaceChildren(...links(Object.values(world.credits ?? {}).flat()));
    paintTerrain();
  }
  function nextLayer() {
    layer = (layer + 1) % LAYERS.length;
    showLayer();
    if (phase === "flying") canvas.focus({ preventScroll: true });
  }
  function toggleSanta() {
    santa = !santa;
    document.body.dataset.santa = santa;
    $("santa-mode").setAttribute("aria-pressed", santa);
    if (phase === "flying") canvas.focus({ preventScroll: true });
  }
  async function toggleFullscreen() {
    try { await (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()); }
    catch { toast("Volledig scherm lukt hier niet."); }
    canvas.focus();
  }
  function toggleTheme() {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    paintTerrain();
  }

  Object.entries({
    start, again: start, "result-settings": hangar, "leave-flight": hangar,
    pause: () => pause(true), resume: () => pause(false), quit: () => pause(true, true),
    hint: useHint, tanker: callTanker, "zoom-in": () => setZoom(1), "zoom-out": () => setZoom(-1), overview: () => { setOverview(!overview); canvas.focus(); },
    "map-layer": nextLayer, "santa-mode": toggleSanta, fullscreen: toggleFullscreen, theme: toggleTheme,
    "about-button": () => { pause(true); $("about").showModal(); },
  }).forEach(([id, handler]) => { $(id).onclick = handler; });
  document.querySelectorAll("[data-aircraft]").forEach(button => {
    button.onclick = () => { aircraft = button.dataset.aircraft; pick(); };
  });
  for (const c of CHALLENGES) $(`challenge-${c}`).onchange = describe;
  $("province").onchange = e => loadProvince(e.target.value);
  document.querySelector(".brand").onclick = e => {
    e.preventDefault();
    if (phase === "flying" || phase === "paused") pause(true, true);
    else hangar();
  };
  document.addEventListener("fullscreenchange", () => {
    $("fullscreen").textContent = document.fullscreenElement ? "Klein scherm" : "Volledig scherm";
  });
  document.querySelectorAll("img[data-layer]").forEach(img => img.addEventListener("load", paintTerrain));
  $("fullscreen").hidden = !document.fullscreenEnabled;

  // Grouped by country or continent; known groups first, the default area is the first option.
  const playable = Object.values(T.provinces).sort((a, b) => a.name.localeCompare(b.name, "nl"));
  const groups = [...new Set([...GROUPS, ...playable.map(p => p.group)])].filter(g => playable.some(p => p.group === g));
  $("province").replaceChildren(...groups.map(label => {
    const group = Object.assign(document.createElement("optgroup"), { label });
    group.append(...playable.filter(p => p.group === label).map(p => new Option(p.name, p.id)));
    return group;
  }));
  $("tanker-note").textContent = `Tijdens de vlucht ${RULES.tanker.calls}× bijtanken in de lucht. Kost ${RULES.tanker.cost} punten per keer.`;
  loadProvince($("province").options[0].value);
  pick();
  const mapResize = new ResizeObserver(resize);
  mapResize.observe($("map-wrap"));
  mapResize.observe($("mission-panel"));
  requestAnimationFrame(frame);
})();
