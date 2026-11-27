"use strict";
// Glam Slam — a JPanic arcade game. Climb the rig, dodge the drums and lightning, rescue Prince Glitter.
const W = 448, H = 512;
const GRAV = 800, WALK = 80, CLIMB = 55, JUMP = 232, SPRING = 470, FLOOR_Y = 488;

// ---------- Stages: 5 themes × 10 generated layouts (fixed seeds, so every player gets the same levels) ----------
const STAGE_THEMES = [
  { id: "soundcheck", name: "Soundcheck", beams: ["accent", "violet"] },
  { id: "lightrig",   name: "Light Rig",  beams: ["blue", "gold"] },
  { id: "backstage",  name: "Backstage",  beams: ["pink", "violet"] },
  { id: "tourlot",    name: "Tour Lot",   beams: ["gold", "accent"] },
  { id: "busdepot",   name: "Bus Depot",  beams: ["violet", "blue"] },
];
const LAYOUTS_PER_THEME = 10;

function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function levelInfo(n) {
  const ti = (n - 1) % STAGE_THEMES.length;
  const k = Math.floor((n - 1) / STAGE_THEMES.length) % LAYOUTS_PER_THEME;
  const loop = Math.floor((n - 1) / (STAGE_THEMES.length * LAYOUTS_PER_THEME));
  return { ti, k, loop };
}

function genLayout(ti, k) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const L = tryLayout(ti, k, 7919 + ti * 1009 + k * 131 + attempt * 17);
    if (L) return L;
  }
  throw new Error("layout generation failed " + ti + "/" + k);
}

function tryLayout(ti, k, seed) {
  const th = STAGE_THEMES[ti].id, R = mulberry32(seed);
  const rnd = (a, b) => a + R() * (b - a), chance = p => R() < p;
  const t = k / (LAYOUTS_PER_THEME - 1);
  const N = 4 + (k >= 3 ? 1 : 0) + (k >= 7 ? 1 : 0);   // rows above the floor
  const TOPROW = 136, g = (FLOOR_Y - TOPROW) / N;
  const rowY = i => Math.round(FLOOR_Y - i * g);
  const bossLeft = (k + ti) % 2 === 0;
  const holes = Array.from({ length: N + 1 }, () => []);
  const keep = Array.from({ length: N + 1 }, () => []);          // x ranges that must stay solid
  const clear = (i, a, b, m = 14) => !holes[i].some(([x, y]) => b > x - m && a < y + m) && !keep[i].some(([x, y]) => b > x && a < y);
  const solidAt = (i, x, m) => x - m >= 0 && x + m <= W && !holes[i].some(([a, b]) => x + m > a && x - m < b);
  const movers = [], springs = [], ladders = [], items = [];
  const speedT = 1 + t * 0.6;

  // goal + boss positions
  const goal = bossLeft ? { x: W - 122, y: rowY(N) - 72, w: 100 } : { x: 22, y: rowY(N) - 72, w: 100 };
  const goalLadderX = bossLeft ? goal.x + 62 : goal.x + 38;
  keep[N].push([goalLadderX - 30, goalLadderX + 30]);
  const bossPlat = bossLeft ? { x: 0, y: rowY(N) - 58, w: 150 } : { x: W - 150, y: rowY(N) - 58, w: 150 };

  // open row ends (drums fall off the end and zigzag down); row N opens on the boss side
  for (let i = 1; i <= N; i++) {
    const openLeft = ((N - i) % 2 === 0) === bossLeft;
    const ew = rnd(34, 60);
    holes[i].push(openLeft ? [-20, ew] : [W - ew, W + 20]);
  }

  // theme features
  let floorMinX = 0, startX = 24;
  if (th === "tourlot") {
    const pa = rnd(96, 130), pw = rnd(150, 160 + 60 * t);
    holes[0].push([pa, pa + pw]);
    movers.push({ kind: "truck", axis: "x", x: pa - 14, y: FLOOR_Y - 26, w: 76, min: pa - 14, max: pa + pw - 62, speed: 42 * speedT });
    floorMinX = pa + pw + 16; startX = 28;
    if (N >= 4) { // a crane bridge on one middle row
      const r = 1 + Math.floor(R() * (N - 1)), hw = rnd(80, 100 + 30 * t), ha = rnd(110, W - 110 - hw);
      if (clear(r, ha, ha + hw)) { holes[r].push([ha, ha + hw]); movers.push({ kind: "lift", axis: "x", x: ha, y: rowY(r), w: 56, min: ha, max: ha + hw - 56, speed: 28 * speedT }); }
    }
  }
  if (th === "busdepot") {
    const rows = [], want = 1 + (k >= 3 ? 1 : 0) + (k >= 7 ? 1 : 0);
    while (rows.length < want) { const r = 1 + Math.floor(R() * (N - 1)); if (!rows.includes(r)) rows.push(r); }
    for (const r of rows) {
      const hw = rnd(110, 130 + 30 * t), ha = rnd(70, W - 70 - hw);
      if (!clear(r, ha, ha + hw)) continue;
      holes[r].push([ha, ha + hw]);
      movers.push({ kind: "bus", axis: "x", x: ha, y: rowY(r), w: 84, min: ha, max: ha + hw - 84, speed: 34 * speedT });
    }
  }
  const vliftPairs = new Set();
  if (th === "lightrig") {
    for (let i = 1; i < N; i++) if (chance(0.4 + 0.35 * t)) {
      for (let tries = 0; tries < 12; tries++) {
        const x0 = rnd(70, W - 140);
        if (clear(i, x0, x0 + 58) && clear(i + 1, x0, x0 + 58)) {
          holes[i].push([x0, x0 + 58]); holes[i + 1].push([x0, x0 + 58]);
          movers.push({ kind: "lift", axis: "y", x: x0 + 2, y: rowY(i), w: 54, min: rowY(i + 1), max: rowY(i), speed: 30 * speedT, conn: i });
          vliftPairs.add(i); break;
        }
      }
    }
    if (chance(0.5 + 0.4 * t)) { // one sideways lift over a wide gap
      const r = 1 + Math.floor(R() * (N - 1)), hw = rnd(90, 110 + 20 * t), ha = rnd(90, W - 90 - hw);
      if (clear(r, ha, ha + hw)) { holes[r].push([ha, ha + hw]); movers.push({ kind: "lift", axis: "x", x: ha, y: rowY(r), w: 56, min: ha, max: ha + hw - 56, speed: 30 * speedT }); }
    }
  }

  // small jumpable gaps (drums drop through them)
  for (let i = 1; i <= N; i++) {
    const m = chance(0.3 + 0.5 * t) ? 2 : 1;
    for (let j = 0; j < m; j++) for (let tries = 0; tries < 20; tries++) {
      const w = rnd(22, 28 + 9 * t), a = rnd(60, W - 60 - w);
      if (clear(i, a, a + w, 40)) { holes[i].push([a, a + w]); break; }
    }
  }

  // connectors between row i and i+1
  let prevX = startX;
  for (let i = 0; i < N; i++) {
    const want = (k < 3 ? 2 : k < 7 ? 1 + (chance(0.5) ? 1 : 0) : 1) - (vliftPairs.has(i) ? 1 : 0);
    const used = ladders.filter(l => Math.abs(l.bottom - rowY(i)) < 1 || Math.abs(l.top - rowY(i)) < 1 || Math.abs(l.bottom - rowY(i + 1)) < 1).map(l => l.x)
      .concat(springs.filter(s => Math.abs(s.y - rowY(i)) < 1 || Math.abs(s.y - rowY(i + 1)) < 1 || (i > 0 && Math.abs(s.y - rowY(i - 1)) < 1)).map(s => s.x));
    const cands = [];
    for (let x = 20; x <= W - 20; x += 4) {
      if (i === 0 && x < floorMinX + 10) continue;
      if (!solidAt(i, x, 14) || !solidAt(i + 1, x, 14)) continue;
      if (used.some(u => Math.abs(u - x) < 30)) continue;
      if (i + 1 === N && Math.abs(x - goalLadderX) < 30) continue;
      cands.push(x);
    }
    if (cands.length === 0 && want > 0) return null;
    for (let c = 0; c < want && cands.length; c++) {
      // first connector far from where you arrived (zigzag), the others anywhere
      let x;
      if (c === 0) { cands.sort((a, b) => Math.abs(b - prevX) - Math.abs(a - prevX)); x = cands[Math.floor(R() * Math.max(1, cands.length * 0.3))]; }
      else x = cands[Math.floor(R() * cands.length)];
      const springOk = i > 0 && solidAt(i + 1, x, 18) && solidAt(i, x, 18);
      const pSpring = th === "backstage" ? 0.35 : th === "lightrig" ? 0.3 : k >= 2 ? 0.12 : 0;
      if (springOk && chance(pSpring)) springs.push({ x, y: rowY(i), v: Math.sqrt(2 * GRAV * (g + 18)), squash: 0 });
      else ladders.push({ x, top: rowY(i + 1), bottom: rowY(i) });
      for (let j = cands.length - 1; j >= 0; j--) if (Math.abs(cands[j] - x) < 30) cands.splice(j, 1);
      if (c === 0) prevX = x;
    }
  }
  ladders.push({ x: goalLadderX, top: goal.y, bottom: rowY(N) });

  // build platform segments
  const plats = [];
  for (let i = 0; i <= N; i++) {
    const hs = holes[i].map(([a, b]) => [Math.max(0, a), Math.min(W, b)]).sort((a, b) => a[0] - b[0]);
    let x = 0;
    for (const [a, b] of hs) { if (a - x >= 16) plats.push({ x, y: rowY(i), w: a - x }); x = Math.max(x, b); }
    if (W - x >= 16) plats.push({ x, y: rowY(i), w: W - x });
  }
  plats.push(Object.assign({ tag: "boss" }, bossPlat), Object.assign({ tag: "goal" }, goal));

  // conveyors backstage
  if (th === "backstage") for (const p of plats) if (!p.tag && p.y < FLOOR_Y - 1 && p.w >= 80 && chance(0.45 + 0.3 * t)) p.belt = (chance(0.5) ? -1 : 1) * (22 + 18 * t);

  // pickups
  const kinds = (k < 5 ? ["guitar", "guitar"] : ["guitar"]).concat(["star", "mic", "shades"]);
  for (const kind of kinds) for (let tries = 0; tries < 40; tries++) {
    const i = Math.floor(R() * (N + 1)), x = rnd(20, W - 20), y = rowY(i);
    if (!solidAt(i, x, 10) || (i === 0 && x < floorMinX && floorMinX > 0 && x > startX + 60)) continue;
    if (ladders.some(l => Math.abs(l.x - x) < 18 && (l.top === y || l.bottom === y)) || springs.some(s => Math.abs(s.x - x) < 22 && s.y === y)) continue;
    if (items.some(it => Math.abs(it.x - x) < 30 && it.y === y)) continue;
    items.push({ x, y, kind }); break;
  }

  const drumEvery = { soundcheck: 2.8, lightrig: 4.4, backstage: 3.0, tourlot: 3.0, busdepot: 3.2 }[th] - 1.3 * t;
  const boltMax = (th === "lightrig" ? 2 : 1) + Math.round(2 * t);
  return {
    theme: STAGE_THEMES[ti], k, N, rowY, start: [startX, FLOOR_Y], plats, ladders, springs, movers, items,
    boss: { x: bossLeft ? 30 : W - 74, y: bossPlat.y, dir: bossLeft ? 1 : -1, drumEvery: Math.max(1.2, drumEvery) },
    bolts: { max: boltMax, every: 11 - 5 * t, from: th === "lightrig" ? [100, 170, 240, 310] : null },
    drumSpeed: 65 + 25 * t, ladderChance: 0.25 + 0.2 * t,
  };
}

const ITEM_PTS = { star: 300, mic: 500, shades: 800 };

// ---------- State ----------
let stage, plats, ladders, springs, movers, items, drums, bolts, pops;
let player, score = 0, level = 1, lives = 3, bonus = 5000, bonusT = 0;
let state = "title", stateT = 0, bossT = 0, boltT = 0, bossThrow = 0, guitarT = 0;
let hi = 0; try { hi = +localStorage.getItem("jpanic-glamslam-hi") || 0; } catch (e) {}
const keys = {};
let jumpPressed = false;

let loopMul = 1;
const layoutCache = {};
function loadStage() {
  const { ti, k, loop } = levelInfo(level);
  loopMul = 1 + loop * 0.15;
  const key = ti + "/" + k;
  stage = layoutCache[key] || (layoutCache[key] = genLayout(ti, k));
  plats = stage.plats.map(p => Object.assign({}, p));
  ladders = stage.ladders.map(l => Object.assign({}, l));
  const goal = plats.find(p => p.tag === "goal");
  for (const l of ladders) l.toGoal = Math.abs(l.top - goal.y) < 0.6;
  springs = stage.springs.map(sp => Object.assign({}, sp, { squash: 0 }));
  movers = stage.movers.map(m => Object.assign({ dir: 1, dx: 0, dy: 0, wait: 0 }, m, { speed: m.speed * loopMul }));
  items = stage.items.map(it => Object.assign({}, it, { taken: false }));
  drums = []; bolts = []; pops = [];
  player = { x: stage.start[0], y: stage.start[1], vx: 0, vy: 0, face: 1, ground: null, climb: null, walkT: 0, dead: 0 };
  bonus = 5000; bonusT = 0; bossT = 1.2; boltT = stage.bolts.every * 0.6; guitarT = 0; bossThrow = 0;
}
function newGame() { score = 0; level = 1; lives = 3; loadStage(); setState("ready"); }
function setState(s) { state = s; stateT = 0; }
function saveHi() { if (score > hi) hi = score; try { localStorage.setItem("jpanic-glamslam-hi", hi); } catch (e) {} }

// ---------- Helpers ----------
function platAt(x, y, list) { // static platform whose surface is at y and spans x
  for (const p of list || plats) if (Math.abs(p.y - y) < 0.6 && x >= p.x && x <= p.x + p.w) return p;
  return null;
}
function ladderNear(x, feet, mode) {
  for (const l of ladders) {
    if (Math.abs(x - l.x) > 7) continue;
    if (mode === "up" && feet > l.top + 0.5 && feet <= l.bottom + 0.6) return l;
    if (mode === "down" && Math.abs(feet - l.top) < 0.6) return l;
  }
  return null;
}
function pop(x, y, text, col) { pops.push({ x, y, text, col, t: 0 }); }

// ---------- Update ----------
function update(dt) {
  stateT += dt;
  if (state === "ready") { if (stateT > 1.6) setState("play"); return; }
  if (state === "dying") { player.dead += dt; if (stateT > 1.8) { if (--lives < 0) { lives = 0; saveHi(); setState("over"); } else { loadStage(); setState("ready"); } } return; }
  if (state === "clear") { if (stateT > 2.6) { level++; loadStage(); setState("ready"); } return; }
  if (state !== "play") return;

  // bonus timer
  if ((bonusT += dt) > 1.6) { bonusT = 0; bonus = Math.max(0, bonus - 100); if (bonus === 0) return die(); }
  if (guitarT > 0) guitarT -= dt;

  // movers
  for (const m of movers) {
    const ox = m.x, oy = m.y;
    if (m.wait > 0) { m.wait -= dt; m.dx = m.dy = 0; continue; }
    const v = m.speed * m.dir * dt;
    const k = m.axis;
    m[k] += v;
    if (m[k] > m.max) { m[k] = m.max; m.dir = -1; m.wait = 0.8; }
    if (m[k] < m.min) { m[k] = m.min; m.dir = 1; m.wait = 0.8; }
    m.dx = m.x - ox; m.dy = m.y - oy;
  }
  for (const s of springs) s.squash = Math.max(0, s.squash - dt * 4);

  updatePlayer(dt);
  if (state !== "play") return;

  // boss throws drums, spawns bolts
  if ((bossT -= dt) <= 0) {
    bossT = stage.boss.drumEvery / loopMul * (0.8 + Math.random() * 0.4);
    bossThrow = 0.4;
    const bd = stage.boss.dir;
    drums.push({ x: stage.boss.x + (bd > 0 ? 44 : 0), y: stage.boss.y, vx: bd * stage.drumSpeed * loopMul, vy: 0, mode: "roll", rot: 0, jumped: false, lastLadder: null });
  }
  if (bossThrow > 0) bossThrow -= dt;
  if ((boltT -= dt) <= 0) {
    boltT = stage.bolts.every * (0.8 + Math.random() * 0.4);
    if (bolts.length < stage.bolts.max + Math.round((loopMul - 1) / 0.15)) {
      const from = stage.bolts.from;
      const x = from ? from[(Math.random() * from.length) | 0] : stage.boss.x + 22, y = from ? -10 : stage.boss.y - 2;
      bolts.push({ x, y, vy: 0, dir: 1, mode: "fall", ladder: null, flick: Math.random() * 10 });
    }
  }
  for (const d of drums) updateDrum(d, dt);
  drums = drums.filter(d => !d.gone);
  for (const b of bolts) updateBolt(b, dt);
  bolts = bolts.filter(b => !b.gone);
  for (const p of pops) p.t += dt;
  pops = pops.filter(p => p.t < 1);

  collide();
}

function updatePlayer(dt) {
  const p = player, L = keys.left, R = keys.right, U = keys.up, D = keys.down;
  const hasGuitar = guitarT > 0;
  if (p.climb) {
    const l = p.climb;
    p.vx = 0; p.vy = 0;
    if (U) p.y -= CLIMB * dt;
    if (D) p.y += CLIMB * dt;
    p.walkT += (U || D) ? dt : 0;
    if (p.y <= l.top) { p.y = l.top; p.climb = null; p.ground = platAt(p.x, p.y) || null; }
    else if (p.y >= l.bottom) { p.y = l.bottom; p.climb = null; p.ground = platAt(p.x, p.y) || null; }
    return;
  }
  // start climbing
  if (!hasGuitar && p.ground && U) { const l = ladderNear(p.x, p.y, "up"); if (l) { p.climb = l; p.x = l.x; p.ground = null; return; } }
  if (!hasGuitar && p.ground && D) { const l = ladderNear(p.x, p.y, "down"); if (l) { p.climb = l; p.x = l.x; p.y += 1; p.ground = null; return; } }

  // horizontal: full control on ground, keep momentum in the air
  if (p.ground) {
    p.vx = (R ? WALK : 0) - (L ? WALK : 0);
    if (p.vx) p.face = Math.sign(p.vx);
    p.walkT += p.vx ? dt : 0;
    if (jumpPressed) { p.vy = -JUMP; p.ground = null; blip(520, 0.08); }
  }
  jumpPressed = false;

  // ride movers
  if (p.ground && p.ground.mover) { p.x += p.ground.mover.dx; p.y = p.ground.mover.y; }

  const prevFeet = p.y;
  p.x += p.vx * dt;
  p.x = Math.max(6, Math.min(W - 6, p.x));
  if (!p.ground) { p.vy += GRAV * dt; p.y += p.vy * dt; }

  // still supported?
  if (p.ground) {
    const g = p.ground;
    const gx = g.mover ? g.mover.x : g.x, gw = g.mover ? g.mover.w : g.w;
    if (p.x < gx - 2 || p.x > gx + gw + 2) {
      p.ground = null; p.vy = 0;
      for (const m of movers) if (p.x >= m.x - 6 && p.x <= m.x + m.w + 6 && Math.abs(m.y - p.y) <= 5) { p.ground = { mover: m }; p.y = m.y; break; }
      if (!p.ground) for (const s of plats) if (p.x >= s.x - 6 && p.x <= s.x + s.w + 6 && Math.abs(s.y - p.y) <= 5) { p.ground = s; p.y = s.y; break; }
    }
  }
  // landing
  if (!p.ground && p.vy >= 0) {
    let best = null, by = Infinity;
    for (const s of plats) if (p.x >= s.x - 2 && p.x <= s.x + s.w + 2 && prevFeet <= s.y + 0.5 && p.y >= s.y && s.y < by) { best = s; by = s.y; }
    for (const m of movers) {
      const top = m.y, pf = prevFeet - m.dy;
      if (p.x >= m.x - 2 && p.x <= m.x + m.w + 2 && pf <= top + 5 && p.y >= top - 0.5 && top < by) { best = { mover: m }; by = top; }
    }
    if (best) {
      p.y = by; p.vy = 0; p.ground = best;
      // springs
      for (const s of springs) if (!best.mover && Math.abs(s.y - by) < 0.6 && Math.abs(p.x - s.x) < 13) {
        p.vy = -(s.v || SPRING); p.vx = 0; p.x = s.x; p.ground = null; s.squash = 1; blip(760, 0.18); break;
      }
    }
  }
  // walking onto a spring launches you too
  if (p.ground && !p.ground.mover) for (const s of springs) if (Math.abs(s.y - p.y) < 0.6 && Math.abs(p.x - s.x) < 9) {
    p.vy = -(s.v || SPRING); p.vx = 0; p.x = s.x; p.ground = null; s.squash = 1; blip(760, 0.18); break;
  }
  // conveyor belts carry you
  if (p.ground && p.ground.belt && !p.climb) p.x = Math.max(6, Math.min(W - 6, p.x + p.ground.belt * dt));
  // goal
  if (p.ground && p.ground.tag === "goal") { clearStage(); return; }
  // fell into a pit
  if (p.y > H + 30) die();
}

function updateDrum(d, dt) {
  d.rot += d.vx * dt / 7;
  if (d.mode === "ladder") {
    d.y += 70 * dt;
    if (d.y >= d.ladder.bottom) { d.y = d.ladder.bottom; d.mode = "roll"; d.vx = (Math.random() < 0.5 ? -1 : 1) * Math.abs(d.vx || 70); }
    return;
  }
  if (d.mode === "fall") {
    const prev = d.y; d.vy += 600 * dt; d.y += d.vy * dt; d.x += d.vx * 0.25 * dt;
    for (const p of plats) if (d.x >= p.x && d.x <= p.x + p.w && prev <= p.y && d.y >= p.y) { d.y = p.y; d.vy = 0; d.mode = "roll"; d.vx = -d.vx; blip(120, 0.05); break; }
    if (d.y > H + 20) d.gone = true;
    return;
  }
  // rolling
  const px = d.x, under = platAt(d.x, d.y);
  d.x += (d.vx + (under && under.belt ? under.belt : 0)) * dt;
  const onFloor = d.y >= FLOOR_Y - 0.5;
  if (!onFloor && (d.x < 8 || d.x > W - 8)) { d.x = Math.max(8, Math.min(W - 8, d.x)); d.vx = -d.vx; }
  if (onFloor && (d.x < -10 || d.x > W + 10)) { d.gone = true; return; }
  // down a ladder sometimes
  for (const l of ladders) if (l !== d.lastLadder && Math.abs(l.top - d.y) < 0.6 && (px - l.x) * (d.x - l.x) <= 0) {
    d.lastLadder = l;
    if (!l.toGoal && Math.random() < stage.ladderChance) { d.mode = "ladder"; d.ladder = l; d.x = l.x; return; }
  }
  if (!platAt(d.x, d.y)) { d.mode = "fall"; d.vy = 0; d.lastLadder = null; }
}

function updateBolt(b, dt) {
  b.flick += dt * 20;
  const sp = (34 + stage.k * 2) * loopMul;
  if (b.mode === "fall") {
    const prev = b.y; b.vy += 500 * dt; b.y += b.vy * dt;
    for (const p of plats) if (!p.tag && b.x >= p.x && b.x <= p.x + p.w && prev <= p.y && b.y >= p.y) { b.y = p.y; b.mode = "walk"; b.dir = Math.random() < 0.5 ? -1 : 1; break; }
    if (b.y > H + 20) b.gone = true;
    if (b.mode === "fall" && !stage.bolts.from && b.y > stage.boss.y + 4) b.x += 30 * stage.boss.dir * dt; // drift off the boss ledge
    return;
  }
  if (b.mode === "climb") {
    b.y += b.dir * sp * 0.8 * dt;
    if (b.y <= b.ladder.top) { b.y = b.ladder.top; b.mode = "walk"; b.dir = Math.random() < 0.5 ? -1 : 1; }
    else if (b.y >= b.ladder.bottom) { b.y = b.ladder.bottom; b.mode = "walk"; b.dir = Math.random() < 0.5 ? -1 : 1; }
    return;
  }
  const px = b.x;
  b.x += b.dir * sp * dt;
  const here = platAt(px, b.y);
  if (!here || b.x < here.x + 4 || b.x > here.x + here.w - 4 || b.x < 6 || b.x > W - 6) { b.x = px; b.dir = -b.dir; }
  for (const l of ladders) if (l !== b.lastLadder && !l.toGoal && (px - l.x) * (b.x - l.x) <= 0) {
    b.lastLadder = l;
    const playerAbove = player.y < b.y - 10, playerBelow = player.y > b.y + 10;
    if (Math.abs(l.top - b.y) < 0.6 && playerBelow && Math.random() < 0.5) { b.mode = "climb"; b.ladder = l; b.dir = 1; b.x = l.x; }
    else if (Math.abs(l.bottom - b.y) < 0.6 && playerAbove && Math.random() < 0.5) { b.mode = "climb"; b.ladder = l; b.dir = -1; b.x = l.x; }
  }
}

function collide() {
  const p = player, top = p.y - 20, hasGuitar = guitarT > 0;
  // items
  for (const it of items) if (!it.taken && Math.abs(it.x - p.x) < 12 && it.y - 14 < p.y && it.y + 2 > top) {
    it.taken = true;
    if (it.kind === "guitar") { guitarT = 9; blip(880, 0.3); pop(it.x, it.y - 20, "GUITAR!", "gold"); }
    else { score += ITEM_PTS[it.kind]; blip(990, 0.15); pop(it.x, it.y - 20, ITEM_PTS[it.kind], "accent-2"); }
  }
  // drums
  for (const d of drums) {
    const cy = d.y - 7, dx = Math.abs(d.x - p.x);
    if (hasGuitar && Math.abs(d.x - (p.x + p.face * 10)) < 14 && Math.abs(cy - (p.y - 10)) < 16) { d.gone = true; score += 300; pop(d.x, cy, 300, "gold"); blip(200, 0.15); continue; }
    if (dx < 11 && cy + 7 > top + 3 && cy - 7 < p.y - 1) return die();
    if (!d.jumped && !p.ground && !p.climb && dx < 10 && d.y > p.y && d.y - p.y < 36) { d.jumped = true; score += 100; pop(d.x, p.y - 26, 100, "accent-2"); blip(660, 0.06); }
  }
  // bolts
  for (const b of bolts) {
    const cy = b.y - 9;
    if (hasGuitar && Math.abs(b.x - (p.x + p.face * 10)) < 14 && Math.abs(cy - (p.y - 10)) < 16) { b.gone = true; score += 500; pop(b.x, cy, 500, "gold"); blip(300, 0.2); continue; }
    if (Math.abs(b.x - p.x) < 9 && cy + 8 > top + 3 && cy - 8 < p.y - 1) return die();
  }
  if (score > hi) hi = score;
}

function die() { if (state !== "play") return; setState("dying"); player.dead = 0; blip(110, 0.7); }
function clearStage() { setState("clear"); score += bonus; saveHi(); blip(990, 0.5); }

// ---------- Rendering ----------
const cv = document.getElementById("c"), ctx = cv.getContext("2d");
let S = 1;
function resize() {
  S = Math.max(0.5, Math.min((innerWidth - 40) / W, (innerHeight - (isTouch ? 220 : 110)) / H));
  const dpr = devicePixelRatio || 1;
  cv.width = Math.round(W * S * dpr); cv.height = Math.round(H * S * dpr);
  cv.style.width = W * S + "px"; cv.style.height = H * S + "px";
  ctx.setTransform(S * dpr, 0, 0, S * dpr, 0, 0);
  document.documentElement.style.setProperty("--w", W * S + 22 + "px");
}

function drawBackground(t) {
  ctx.fillStyle = C["bg-2"]; ctx.fillRect(0, 0, W, H);
  // stage light beams
  ctx.save();
  for (let i = 0; i < 4; i++) {
    const x = 60 + i * 110, sw = Math.sin(t * 0.6 + i * 1.7) * 60;
    const g = ctx.createLinearGradient(x, 0, x + sw, H);
    g.addColorStop(0, C[stage.theme.beams[i % 2]]); g.addColorStop(1, "transparent");
    ctx.globalAlpha = 0.07; ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(x - 6, 0); ctx.lineTo(x + 6, 0); ctx.lineTo(x + sw + 70, H); ctx.lineTo(x + sw - 70, H); ctx.fill();
  }
  ctx.restore();
}

function drawConveyor(p, t) {
  const x = p.x, y = p.y, w = p.w, h = 8;
  ctx.fillStyle = "#111318"; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = C.pink; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
  const off = ((t * p.belt) % 12 + 12) % 12, dir = Math.sign(p.belt);
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.strokeStyle = C.pink; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.2; ctx.beginPath();
  for (let i = x - 12 + off; i < x + w + 12; i += 12) { ctx.moveTo(i - dir * 3, y + 2); ctx.lineTo(i + dir * 1, y + 4); ctx.lineTo(i - dir * 3, y + 6); }
  ctx.stroke(); ctx.restore();
  for (const rx of [x + 4, x + w - 4]) { ctx.fillStyle = C.muted; ctx.beginPath(); ctx.arc(rx, y + 4, 2.5, 0, 7); ctx.fill(); }
}
function drawTruss(x, y, w) {
  const h = 8;
  ctx.fillStyle = C.bg; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = C.accent; ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5);
  ctx.globalAlpha = 0.55; ctx.beginPath();
  for (let i = x; i < x + w - 4; i += 8) { ctx.moveTo(i, y + h); ctx.lineTo(i + 8, y); }
  ctx.stroke(); ctx.globalAlpha = 1;
}
function drawLadder(l) {
  ctx.strokeStyle = C.muted; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(l.x - 6, l.top); ctx.lineTo(l.x - 6, l.bottom); ctx.moveTo(l.x + 6, l.top); ctx.lineTo(l.x + 6, l.bottom);
  for (let y = l.top + 5; y < l.bottom; y += 7) { ctx.moveTo(l.x - 6, y); ctx.lineTo(l.x + 6, y); }
  ctx.stroke(); ctx.globalAlpha = 1;
}
function drawSpring(s) {
  const h = 9 - s.squash * 5, x = s.x, y = s.y;
  ctx.strokeStyle = C.gold; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = 0; i <= 5; i++) { const yy = y - (h * i) / 5; ctx.lineTo(x + (i % 2 ? 7 : -7), yy); }
  ctx.stroke();
  ctx.fillStyle = C.gold; ctx.fillRect(x - 11, y - h - 3, 22, 3);
}
function drawLift(m) {
  ctx.fillStyle = C.vinyl; ctx.fillRect(m.x, m.y, m.w, 8);
  ctx.strokeStyle = C.blue; ctx.lineWidth = 1.5; ctx.strokeRect(m.x + 0.75, m.y + 0.75, m.w - 1.5, 6.5);
  ctx.fillStyle = C.blue; ctx.fillRect(m.x + 4, m.y + 3, m.w - 8, 2);
  if (m.axis === "y") { ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(m.x + 8, 0); ctx.lineTo(m.x + 8, m.y); ctx.moveTo(m.x + m.w - 8, 0); ctx.lineTo(m.x + m.w - 8, m.y); ctx.stroke(); }
}
function drawTruck(m, t) {
  const x = m.x, y = m.y, w = m.w, face = m.dir;
  // body
  ctx.fillStyle = C.gold; roundRect(x, y, w, 16, 3); ctx.fill();
  // cabin
  const cx = face > 0 ? x + w - 30 : x + 4;
  ctx.fillStyle = C.gold; roundRect(cx, y - 2, 26, 10, 3); ctx.fill();
  ctx.fillStyle = C.vinyl; ctx.globalAlpha = 0.7; roundRect(cx + 4, y + 1, 18, 5, 2); ctx.fill(); ctx.globalAlpha = 1;
  // roll bar + stripe
  ctx.fillStyle = C.vinyl; ctx.fillRect(x + 3, y + 9, w - 6, 2);
  // headlight
  ctx.fillStyle = "#fff8c5"; ctx.fillRect(face > 0 ? x + w - 3 : x, y + 4, 3, 4);
  // big wheels
  for (const wx of [x + 14, x + w - 14]) {
    ctx.fillStyle = C.vinyl; ctx.beginPath(); ctx.arc(wx, y + 18, 8, 0, 7); ctx.fill();
    ctx.fillStyle = C.muted; ctx.beginPath(); ctx.arc(wx, y + 18, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = C.muted; ctx.lineWidth = 1;
    const a = (x / 8) * face;
    ctx.beginPath(); ctx.moveTo(wx + Math.cos(a) * 3, y + 18 + Math.sin(a) * 3); ctx.lineTo(wx + Math.cos(a) * 7, y + 18 + Math.sin(a) * 7); ctx.stroke();
  }
}
function drawBus(m) {
  const x = m.x, y = m.y, w = m.w, face = m.dir;
  ctx.fillStyle = C.violet; roundRect(x, y, w, 20, 4); ctx.fill();
  ctx.fillStyle = C.vinyl; ctx.globalAlpha = 0.75;
  for (let wx = x + 8; wx < x + w - 14; wx += 13) ctx.fillRect(wx, y + 4, 9, 6);
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#fff"; ctx.font = "800 6px system-ui,Segoe UI,sans-serif"; ctx.textAlign = "center"; ctx.fillText("JPLAY TOUR", x + w / 2, y + 17);
  ctx.fillStyle = "#fff8c5"; ctx.fillRect(face > 0 ? x + w - 3 : x, y + 12, 3, 4);
  for (const wx of [x + 15, x + w - 15]) { ctx.fillStyle = C.vinyl; ctx.beginPath(); ctx.arc(wx, y + 21, 5, 0, 7); ctx.fill(); ctx.fillStyle = C.muted; ctx.beginPath(); ctx.arc(wx, y + 21, 2, 0, 7); ctx.fill(); }
}
function drawPit() {
  // road + pit edge marks for the lot stage
  const floor = plats.filter(p => p.y === FLOOR_Y && !p.tag).sort((a, b) => a.x - b.x);
  for (let i = 0; i < floor.length - 1; i++) {
    const a = floor[i].x + floor[i].w, b = floor[i + 1].x;
    ctx.fillStyle = C.danger; ctx.globalAlpha = 0.15; ctx.fillRect(a, FLOOR_Y + 8, b - a, H - FLOOR_Y); ctx.globalAlpha = 1;
    ctx.strokeStyle = C.gold; ctx.setLineDash([6, 6]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(a, FLOOR_Y + 9); ctx.lineTo(b, FLOOR_Y + 9); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawDrum(d) {
  const x = d.x, y = d.y - 7, r = 7;
  ctx.save(); ctx.translate(x, y); ctx.rotate(d.rot);
  ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
  ctx.fillStyle = "#f8fafc"; ctx.beginPath(); ctx.arc(0, 0, r - 2, 0, 7); ctx.fill();
  ctx.fillStyle = C.muted; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.fillRect(Math.cos(a) * (r - 1) - 1, Math.sin(a) * (r - 1) - 1, 2, 2); }
  ctx.fillStyle = C.vinyl; ctx.globalAlpha = 0.25; ctx.beginPath(); ctx.arc(0, 0, 2, 0, 7); ctx.fill();
  ctx.restore();
}
function drawBolt(b) {
  const x = b.x, y = b.y - 9, f = Math.sin(b.flick) * 0.5 + 0.5;
  ctx.save(); ctx.translate(x, y);
  ctx.shadowColor = C.gold; ctx.shadowBlur = 6 + f * 8;
  ctx.fillStyle = f > 0.3 ? C.gold : "#ffffff";
  ctx.beginPath(); ctx.moveTo(2, -10); ctx.lineTo(-6, 1); ctx.lineTo(-1, 1); ctx.lineTo(-3, 10); ctx.lineTo(6, -2); ctx.lineTo(1, -2); ctx.lineTo(4, -10); ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0; ctx.fillStyle = C.vinyl; ctx.fillRect(-2, -3, 1.5, 1.5); ctx.fillRect(1.5, -3, 1.5, 1.5);
  ctx.restore();
}
function drawItem(it, t) {
  if (it.taken) return;
  const x = it.x, y = it.y - 9 + Math.sin(t * 3 + x) * 1.5;
  ctx.save(); ctx.translate(x, y);
  if (it.kind === "guitar") {
    ctx.rotate(-0.6);
    ctx.fillStyle = C.accent; ctx.beginPath(); ctx.ellipse(0, 4, 5, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = C.vinyl; ctx.beginPath(); ctx.arc(0, 3, 1.6, 0, 7); ctx.fill();
    ctx.fillStyle = C.gold; ctx.fillRect(-1, -9, 2, 10); ctx.fillRect(-2, -11, 4, 3);
  } else if (it.kind === "star") {
    ctx.fillStyle = C.gold; ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 2.8 : 6.5; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.fill();
  } else if (it.kind === "mic") {
    ctx.fillStyle = C.muted; ctx.fillRect(-1, -1, 2, 9);
    ctx.fillStyle = C.text; ctx.beginPath(); ctx.arc(0, -3, 3.5, 0, 7); ctx.fill();
  } else if (it.kind === "shades") {
    ctx.fillStyle = C.violet; ctx.beginPath(); ctx.ellipse(-3.5, 0, 3.2, 2.6, 0, 0, 7); ctx.ellipse(3.5, 0, 3.2, 2.6, 0, 0, 7); ctx.fill();
    ctx.fillRect(-1, -1, 2, 1);
  }
  ctx.restore();
}

function drawPlayer(t) {
  const p = player, x = p.x, y = p.y;
  ctx.save(); ctx.translate(x, y);
  if (state === "dying") { ctx.translate(0, -10); ctx.rotate(Math.min(p.dead, 1) * 9); ctx.translate(0, 10); }
  const f = p.climb ? 1 : p.face;
  ctx.scale(f, 1);
  const step = Math.sin(p.walkT * 16);
  const legA = p.ground || p.climb ? step * 3 : 2, legB = p.ground || p.climb ? -step * 3 : -2;
  const powered = guitarT > 0 && state === "play";
  if (powered) { ctx.shadowColor = C.danger; ctx.shadowBlur = 8 + Math.sin(t * 12) * 4; }
  // legs (black skinny jeans) + boots
  ctx.fillStyle = "#1f2937"; ctx.fillRect(-4 + legA * 0.3, -8, 3, 7); ctx.fillRect(1 + legB * 0.3, -8, 3, 7);
  ctx.fillStyle = C.gold; ctx.fillRect(-5 + legA * 0.3, -2, 4, 2); ctx.fillRect(1 + legB * 0.3, -2, 4, 2);
  // jacket
  ctx.fillStyle = C.danger; roundRect(-5, -15, 10, 8, 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.fillRect(-1, -15, 2, 6);
  // head
  ctx.fillStyle = "#f2c9a0"; ctx.fillRect(-3, -20, 7, 5);
  // spiky hair
  ctx.fillStyle = C.gold; ctx.beginPath(); ctx.moveTo(-5, -19); ctx.lineTo(-4, -24); ctx.lineTo(-2, -21); ctx.lineTo(0, -25); ctx.lineTo(2, -21); ctx.lineTo(4, -24); ctx.lineTo(5, -19); ctx.lineTo(3, -20); ctx.lineTo(-3, -20); ctx.fill();
  // shades
  ctx.fillStyle = C.vinyl; ctx.fillRect(0, -19, 5, 2);
  ctx.shadowBlur = 0;
  // guitar: on the back normally, swinging when powered
  if (powered) {
    const swing = Math.sin(t * 18) * 0.9;
    ctx.save(); ctx.translate(3, -12); ctx.rotate(-0.4 + swing);
    ctx.fillStyle = C.gold; ctx.fillRect(0, -1, 12, 2);
    ctx.fillStyle = C.accent; ctx.beginPath(); ctx.ellipse(13, 0, 4.5, 3.5, 0, 0, 7); ctx.fill();
    ctx.restore();
  } else if (!p.climb) {
    ctx.save(); ctx.translate(-4, -12); ctx.rotate(0.9);
    ctx.fillStyle = C.accent; ctx.beginPath(); ctx.ellipse(0, 3, 3, 3.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = C.gold; ctx.fillRect(-0.5, -6, 1.5, 7);
    ctx.restore();
  }
  // arms
  ctx.fillStyle = C.danger;
  if (p.climb) { const a = Math.sin(p.walkT * 14) * 2; ctx.fillRect(-7, -17 + a, 2, 5); ctx.fillRect(5, -17 - a, 2, 5); }
  else ctx.fillRect(4, -14, 2, 5);
  ctx.restore();
}

function drawPrince(t) {
  const g = plats.find(p => p.tag === "goal"), x = stage.boss.dir > 0 ? g.x + g.w - 22 : g.x + 22, y = g.y;
  ctx.save(); ctx.translate(x, y);
  const bob = Math.sin(t * 3) * 0.8;
  // cape
  ctx.fillStyle = C.pink; ctx.beginPath(); ctx.moveTo(-6, -17 + bob); ctx.lineTo(6, -17 + bob); ctx.lineTo(9, -1); ctx.lineTo(-9, -1); ctx.fill();
  // sparkles on cape
  ctx.fillStyle = "#fff"; for (let i = 0; i < 4; i++) { const sx = Math.sin(t * 2 + i * 2) * 6, sy = -12 + i * 3; if (((t * 6 + i) | 0) % 2) ctx.fillRect(sx, sy, 1, 1); }
  // body (silver jumpsuit)
  ctx.fillStyle = "#e5e7eb"; ctx.fillRect(-4, -15 + bob, 8, 14 - bob);
  ctx.fillStyle = C.gold; ctx.fillRect(-4, -9 + bob, 8, 1.5);
  // platform boots
  ctx.fillStyle = C.violet; ctx.fillRect(-5, -3, 4, 3); ctx.fillRect(1, -3, 4, 3);
  // head + big hair
  ctx.fillStyle = C.violet; ctx.beginPath(); ctx.ellipse(0, -21 + bob, 7, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = "#f2c9a0"; ctx.fillRect(-3, -21 + bob, 6, 5);
  // star face paint
  ctx.fillStyle = C.blue; ctx.fillRect(-2, -20 + bob, 1.5, 1.5);
  // crown
  ctx.fillStyle = C.gold; ctx.beginPath(); ctx.moveTo(-4, -26 + bob); ctx.lineTo(-4, -30 + bob); ctx.lineTo(-2, -28 + bob); ctx.lineTo(0, -31 + bob); ctx.lineTo(2, -28 + bob); ctx.lineTo(4, -30 + bob); ctx.lineTo(4, -26 + bob); ctx.fill();
  ctx.restore();
  // speech bubble
  if (state === "play" && ((t * 1.2) | 0) % 2 === 0) {
    ctx.fillStyle = C.text; ctx.font = "800 9px system-ui,Segoe UI,sans-serif"; ctx.textAlign = "center";
    ctx.fillText("HELP!", x - 2, y - 36);
  }
  if (state === "clear") {
    ctx.fillStyle = C.pink; ctx.font = "16px system-ui"; ctx.textAlign = "center";
    ctx.fillText("♥", x - 14, y - 34 - stateT * 8);
  }
}

function drawBoss(t) {
  const b = stage.boss, x = b.x, y = b.y;
  const shake = bossThrow > 0 ? Math.sin(t * 60) * 1.5 : 0;
  ctx.save(); ctx.translate(x + shake, y);
  if (b.dir < 0) { ctx.translate(40, 0); ctx.scale(-1, 1); }
  // amp stack body
  ctx.fillStyle = "#111318"; roundRect(-2, -42, 44, 42, 4); ctx.fill();
  ctx.strokeStyle = C.muted; ctx.lineWidth = 1; ctx.strokeRect(-1.5, -41.5, 43, 41);
  // control panel
  ctx.fillStyle = C.gold; ctx.fillRect(0, -40, 40, 6);
  ctx.fillStyle = C.vinyl; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(6 + i * 7, -37, 1.5, 0, 7); ctx.fill(); }
  // speaker eyes
  for (const ex of [11, 29]) {
    ctx.fillStyle = "#2a2f3d"; ctx.beginPath(); ctx.arc(ex, -22, 8, 0, 7); ctx.fill();
    ctx.fillStyle = C.danger; ctx.beginPath(); ctx.arc(ex + ((player.x > x + 20) === (b.dir > 0) ? 1.5 : -1.5), -22, 3 + (bossThrow > 0 ? 1 : 0), 0, 7); ctx.fill();
  }
  // angry brows
  ctx.strokeStyle = C.danger; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(4, -33); ctx.lineTo(16, -29); ctx.moveTo(36, -33); ctx.lineTo(24, -29); ctx.stroke();
  // grille mouth
  ctx.fillStyle = "#2a2f3d"; ctx.fillRect(8, -11, 24, 7);
  ctx.strokeStyle = C.muted; ctx.beginPath(); for (let i = 10; i < 32; i += 3) { ctx.moveTo(i, -11); ctx.lineTo(i, -4); } ctx.stroke();
  // arm
  ctx.strokeStyle = "#111318"; ctx.lineWidth = 4; ctx.lineCap = "round";
  const a = bossThrow > 0 ? -0.2 : 0.8;
  ctx.beginPath(); ctx.moveTo(40, -20); ctx.lineTo(40 + Math.cos(a) * 10, -20 + Math.sin(a) * 10); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = C.muted; ctx.font = "700 7px system-ui,Segoe UI,sans-serif"; ctx.textAlign = "left";
  ctx.fillText("FEEDBACK", x, y - 46);
}

function drawPops() {
  ctx.textAlign = "center"; ctx.font = "800 9px system-ui,Segoe UI,sans-serif";
  for (const p of pops) { ctx.globalAlpha = 1 - p.t; ctx.fillStyle = C[p.col]; ctx.fillText(p.text, p.x, p.y - p.t * 14); }
  ctx.globalAlpha = 1;
}

function stageLabel() { return `${stage.theme.name.toUpperCase()} · ${stage.k + 1}/${LAYOUTS_PER_THEME}`; }
function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

const $ = id => document.getElementById(id);
let lastOverlay = "";
function render(t) {
  if (!stage) loadStage();
  drawBackground(t);
  drawPit();
  for (const l of ladders) drawLadder(l);
  for (const p of plats) p.belt ? drawConveyor(p, t) : drawTruss(p.x, p.y, p.w);
  for (const s of springs) drawSpring(s);
  for (const m of movers) m.kind === "truck" ? drawTruck(m, t) : m.kind === "bus" ? drawBus(m) : drawLift(m);
  for (const it of items) drawItem(it, t);
  drawBoss(t);
  drawPrince(t);
  for (const d of drums) drawDrum(d);
  for (const b of bolts) drawBolt(b);
  if (state !== "title") drawPlayer(t);
  drawPops();
  // stage name
  ctx.fillStyle = C.muted; ctx.font = "700 8px system-ui,Segoe UI,sans-serif"; ctx.textAlign = "right";
  ctx.fillText(stageLabel(), W - 6, 12);

  $("score").textContent = score; $("level").textContent = level; $("hi").textContent = hi;
  $("bonus").textContent = bonus; $("bonus").style.color = bonus <= 1000 ? C.danger : "";
  const lv = Math.max(0, lives); if ($("lives").childElementCount !== lv) $("lives").innerHTML = "<i></i>".repeat(lv);
  const html = state === "title" ? `<div class="panel card"><h1>Glam <span>Slam</span></h1><p>Feedback has kidnapped Prince Glitter!<br>Climb the rig, jump the drums, dodge the lightning.<br>Grab a guitar to smash your way through.</p><button class="btn primary big" data-start>Play</button><div class="keys"><kbd>←</kbd><kbd>→</kbd> move · <kbd>↑</kbd><kbd>↓</kbd> ladders · <kbd>Space</kbd> jump · <kbd>P</kbd> pause · <kbd>T</kbd> theme</div></div>`
    : state === "ready" ? `<div class="big-text">${stage.theme.name}<small>Layout ${stage.k + 1} of ${LAYOUTS_PER_THEME}</small></div>`
    : state === "paused" ? `<div class="panel card"><h1>Paused</h1><p>Press <kbd>P</kbd> to continue</p><button class="btn primary big" data-resume>Resume</button></div>`
    : state === "over" ? `<div class="panel card"><h1>Game over</h1><p>Score <b class="tabular">${score}</b>${score >= hi && score > 0 ? " · new best!" : ""}</p><button class="btn primary big" data-start>Play again</button></div>`
    : state === "clear" ? `<div class="big-text">Prince rescued!</div>` : "";
  if (html !== lastOverlay) { $("overlay").innerHTML = html; lastOverlay = html; }
}

// ---------- Input ----------
const KEYMAP = { ArrowLeft: "left", a: "left", A: "left", ArrowRight: "right", d: "right", D: "right", ArrowUp: "up", w: "up", W: "up", ArrowDown: "down", s: "down", S: "down" };
addEventListener("keydown", e => {
  audioInit();
  if (KEYMAP[e.key]) { keys[KEYMAP[e.key]] = true; e.preventDefault(); }
  if (e.key === " " || e.key === "z" || e.key === "Z" || e.key === "x" || e.key === "X") {
    e.preventDefault();
    if (state === "title" || state === "over") { newGame(); return; }
    if (!e.repeat) jumpPressed = true;
  }
  if (e.key === "Enter" && (state === "title" || state === "over")) newGame();
  if (e.key === "t" || e.key === "T") cycleTheme();
  if (e.key === "p" || e.key === "P" || e.key === "Escape") { if (state === "play") setState("paused"); else if (state === "paused") state = "play"; }
});
addEventListener("keyup", e => { if (KEYMAP[e.key]) keys[KEYMAP[e.key]] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; if (state === "play") setState("paused"); });
$("overlay").addEventListener("click", e => {
  audioInit();
  if (e.target.closest("[data-start]")) newGame();
  if (e.target.closest("[data-resume]")) state = "play";
});
$("themeBtn").addEventListener("click", e => { cycleTheme(); e.currentTarget.blur(); });
// touch pad
const isTouch = matchMedia("(pointer: coarse)").matches;
if (isTouch) document.body.classList.add("touch");
for (const btn of document.querySelectorAll("[data-k]")) {
  const k = btn.dataset.k;
  const on = e => { e.preventDefault(); audioInit(); btn.classList.add("on"); if (k === "jump") jumpPressed = true; else keys[k] = true; };
  const off = e => { e.preventDefault(); btn.classList.remove("on"); if (k !== "jump") keys[k] = false; };
  btn.addEventListener("pointerdown", on); btn.addEventListener("pointerup", off); btn.addEventListener("pointercancel", off); btn.addEventListener("pointerleave", off);
}
addEventListener("resize", resize);

// ---------- Sound ----------
let ac = null;
function audioInit() { if (!ac) try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
function blip(f, d) {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = "square"; o.frequency.value = f; g.gain.value = 0.035;
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + d);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + d);
}

// ---------- Loop (fixed physics step) ----------
let last = performance.now(), acc = 0;
function loop(now) {
  acc += Math.min(0.1, (now - last) / 1000); last = now;
  while (acc >= 1 / 120) { update(1 / 120); acc -= 1 / 120; }
  render(now / 1000);
  requestAnimationFrame(loop);
}
resize(); requestAnimationFrame(loop);
