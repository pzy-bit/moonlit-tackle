'use strict';
/* Moonlit Tackle — Lantern Lake
   An original offline fishing game: aim and charge a cast, hook on the bite,
   then win the tension battle against the fish. Earn coins, fill the log,
   upgrade your tackle, and make the most of one day on the lake. */

const cv = document.getElementById('lake');
const ctx = cv.getContext('2d');
const W = 1280, H = 720, SURFACE = 428;
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/* Seeded RNG so screenshot scenes (?seed=) are reproducible. */
const params = new URLSearchParams(location.search);
let seed = (parseInt(params.get('seed') || '0', 10) || (Date.now() % 2147483647)) >>> 0;
function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
const rr = (a, b) => a + rnd() * (b - a);
const pick = arr => arr[Math.floor(rnd() * arr.length)];

/* ---------------- Species ---------------- */
const RARITY = {
  common:    { label: 'Common',    stars: '★',     weight: 46 },
  uncommon:  { label: 'Uncommon',  stars: '★★',    weight: 27 },
  rare:      { label: 'Rare',      stars: '★★★',   weight: 16 },
  epic:      { label: 'Epic',      stars: '★★★★',  weight: 8 },
  legendary: { label: 'Legendary', stars: '★★★★★', weight: 3 },
};
const SPECIES = [
  { name: 'Puddle Perch',    rarity: 'common',    value: 8,   kg: [0.2, 0.9],  size: 34, strength: 0.7, body: '#7fb069', belly: '#dce8b8', fin: '#4c7a45', likes: 'any' },
  { name: 'Reed Minnow',     rarity: 'common',    value: 6,   kg: [0.1, 0.5],  size: 26, strength: 0.5, body: '#a8c6c0', belly: '#eef6ef', fin: '#6d9790', likes: 'clear' },
  { name: 'Mudwhisker',      rarity: 'common',    value: 12,  kg: [0.6, 2.2],  size: 48, strength: 1.0, body: '#8a7355', belly: '#d9c6a5', fin: '#5f4c36', likes: 'rain' },
  { name: 'Sunscale Carp',   rarity: 'uncommon',  value: 22,  kg: [0.8, 3.4],  size: 56, strength: 1.2, body: '#e0a458', belly: '#f7e3b0', fin: '#b97a33', likes: 'clear' },
  { name: 'Mist Trout',      rarity: 'uncommon',  value: 28,  kg: [0.5, 2.0],  size: 50, strength: 1.4, body: '#7fa8c9', belly: '#e8f2f8', fin: '#4d7496', likes: 'mist' },
  { name: 'Lantern Eel',     rarity: 'uncommon',  value: 34,  kg: [0.4, 1.6],  size: 64, strength: 1.5, body: '#5b6fb8', belly: '#c9d4ff', fin: '#39498a', likes: 'dusk', eel: true },
  { name: 'Rainbow Darter',  rarity: 'rare',      value: 55,  kg: [0.3, 1.1],  size: 42, strength: 1.8, body: '#e26d8d', belly: '#ffe3ec', fin: '#7a5fd0', likes: 'rain' },
  { name: 'Glass Pike',      rarity: 'rare',      value: 70,  kg: [1.2, 4.5],  size: 78, strength: 2.1, body: '#9fd8d2', belly: '#f2fffc', fin: '#4d9a94', likes: 'mist', pike: true },
  { name: 'Ember Koi',       rarity: 'rare',      value: 85,  kg: [0.9, 3.0],  size: 60, strength: 1.9, body: '#f2f0e6', belly: '#ffffff', fin: '#e4572e', likes: 'dusk', spots: '#e4572e' },
  { name: 'Storm Sturgeon',  rarity: 'epic',      value: 150, kg: [4, 11],     size: 96, strength: 2.7, body: '#5d6d7e', belly: '#cfd8dc', fin: '#37474f', likes: 'rain', pike: true },
  { name: 'Moonmoth Ray',    rarity: 'epic',      value: 180, kg: [2, 6],      size: 88, strength: 2.5, body: '#8e7cc3', belly: '#e6def7', fin: '#5e4b9e', likes: 'dusk', ray: true },
  { name: 'Old Lanternjaw',  rarity: 'legendary', value: 400, kg: [8, 18],     size: 118, strength: 3.4, body: '#2e4a5a', belly: '#ffe9a8', fin: '#17303e', likes: 'dusk', jaw: true },
];
const WEATHERS = [
  { id: 'clear', label: '☀ Clear',  bite: 1.0,  rare: 1.0 },
  { id: 'rain',  label: '🌧 Rain',   bite: 0.8,  rare: 1.25 },
  { id: 'mist',  label: '🌫 Mist',   bite: 1.15, rare: 1.45 },
];
const UPGRADES = [
  { id: 'rod',     name: '🎣 Carbon Rod',   desc: 'Reel fish in faster',            base: 60 },
  { id: 'line',    name: '🧵 Braided Line', desc: 'Tension builds more slowly',     base: 50 },
  { id: 'bait',    name: '🪱 Glow Bait',    desc: 'Quicker bites, rarer fish',      base: 55 },
  { id: 'lantern', name: '🏮 Lake Lantern', desc: 'Wider hook window, dusk bonus',  base: 70 },
  { id: 'creel',   name: '🧺 Lucky Creel',  desc: 'Combo coins pay +8% per level',  base: 65 },
];

/* ---------------- State ---------------- */
const DAY_SECONDS = 180, GOAL_COINS = 700;
let G;
function newGame() {
  G = {
    mode: 'title', overlay: null, paused: false, muted: false,
    time: 0, dayLeft: DAY_SECONDS, weather: WEATHERS[0], weatherT: 26,
    coins: 0, caught: 0, escaped: 0, combo: 1, bestCombo: 1,
    aim: 0.62, power: 0, powerDir: 1, holding: false,
    bobber: null, fish: null, castT: 0, waitT: 0, nibbleT: 0, biteT: 0,
    tension: 0, progress: 0, surge: 'calm', surgeT: 2, banner: null, bannerT: 0,
    log: {}, upgrades: { rod: 1, line: 1, bait: 1, lantern: 1, creel: 1 },
    particles: [], ripples: [], ambient: [], toastT: 0, shake: 0, splash: 0,
  };
  for (let i = 0; i < 9; i++) G.ambient.push(spawnAmbient());
}
function spawnAmbient() {
  const sp = pick(SPECIES.slice(0, 8));
  return { sp, x: rr(360, 1240), y: rr(SURFACE + 45, 660), dir: rnd() < 0.5 ? -1 : 1,
           speed: rr(14, 38), phase: rr(0, 6.28), scale: rr(0.55, 1.0) };
}
const up = id => G.upgrades[id];
const isDusk = () => G.dayLeft < DAY_SECONDS * 0.34;

/* ---------------- Audio (synthesised, no assets) ---------------- */
let AC = null;
function beep(freq, dur, type, vol, slide) {
  if (G.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, AC.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.08, AC.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + dur);
    o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + dur);
  } catch (e) { /* audio is optional */ }
}
const sfx = {
  cast: () => beep(700, 0.25, 'sine', 0.05, 180),
  splash: () => beep(240, 0.3, 'triangle', 0.09, 90),
  nibble: () => beep(880, 0.07, 'sine', 0.04),
  bite: () => { beep(1320, 0.12, 'square', 0.06); setTimeout(() => beep(1760, 0.16, 'square', 0.06), 90); },
  hook: () => beep(520, 0.18, 'triangle', 0.1, 980),
  snap: () => beep(1600, 0.2, 'sawtooth', 0.07, 200),
  coin: () => { beep(1568, 0.1, 'sine', 0.07); setTimeout(() => beep(2093, 0.18, 'sine', 0.07), 80); },
  rare: () => [1047, 1319, 1568, 2093].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'triangle', 0.08), i * 95)),
};

/* ---------------- Helpers ---------------- */
function toast(text, secs) {
  $('toast').textContent = text; G.toastT = secs || 2.2;
}
function prompt(text) { $('prompt').textContent = text || ''; }
function burst(x, y, n, color, speed) {
  for (let i = 0; i < n; i++) {
    const a = rr(0, 6.28), s = rr(speed * 0.3, speed);
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
                       life: rr(0.4, 0.9), t: 0, color, r: rr(1.5, 3.5) });
  }
}
function ripple(x) { G.ripples.push({ x, r: 6, t: 0 }); }

/* ---------------- Fish choice ---------------- */
function chooseFish(castX) {
  const depthBonus = clamp((castX - 480) / 720, 0, 1); // farther casts reach deeper water
  const pool = SPECIES.map(sp => {
    let w = RARITY[sp.rarity].weight;
    if (sp.likes === G.weather.id) w *= 2.1;
    if (sp.likes === 'dusk' && isDusk()) w *= 2.4 + up('lantern') * 0.35;
    if (sp.rarity !== 'common') w *= (0.55 + depthBonus) * G.weather.rare * (0.85 + up('bait') * 0.16);
    return { sp, w };
  });
  let total = pool.reduce((s, p) => s + p.w, 0), roll = rnd() * total;
  for (const p of pool) { roll -= p.w; if (roll <= 0) return makeFish(p.sp); }
  return makeFish(pool[0].sp);
}
function makeFish(sp) {
  const kg = rr(sp.kg[0], sp.kg[1]);
  const sizeFrac = (kg - sp.kg[0]) / Math.max(0.01, sp.kg[1] - sp.kg[0]);
  return { sp, kg, value: Math.round(sp.value * (0.7 + sizeFrac * 0.9)),
           x: 0, y: SURFACE + 90, phase: rr(0, 6.28), dir: -1 };
}

/* ---------------- Flow ---------------- */
function startDay() {
  const keepMuted = G.muted;
  newGame(); G.muted = keepMuted; G.mode = 'aim';
  toast('🎣 A new day on Lantern Lake — earn ◉' + GOAL_COINS + ' before dark!', 3);
}
function beginCharge() {
  if (G.mode !== 'aim' || G.overlay || G.paused) return;
  G.mode = 'charging'; G.power = 0; G.powerDir = 1;
}
function releaseCast() {
  if (G.mode !== 'charging') return;
  const dist = 260 + G.power * 640;                 // px from the dock
  const targetX = clamp(300 + dist * (0.55 + G.aim * 0.55), 430, 1235);
  G.bobber = { x: rodTip().x, y: rodTip().y, tx: targetX, ty: SURFACE + 4,
               sx: rodTip().x, sy: rodTip().y, dip: 0 };
  G.castT = 0; G.mode = 'flying'; sfx.cast();
}
function landBobber() {
  G.mode = 'waiting'; G.fish = chooseFish(G.bobber.x);
  G.fish.x = clamp(G.bobber.x + rr(180, 320) * (rnd() < 0.5 ? -1 : 1), 420, 1240);
  G.fish.y = SURFACE + rr(70, 150);
  G.waitT = rr(0.9, 2.6) * G.weather.bite / (0.8 + up('bait') * 0.22);
  G.nibbleT = rr(0.7, 1.6);
  burst(G.bobber.x, SURFACE, 16, '#dff4ff', 130); ripple(G.bobber.x); sfx.splash();
}
function startBite() {
  G.mode = 'bite'; G.biteT = 0; G.bobber.dip = 16;
  burst(G.bobber.x, SURFACE, 10, '#ffffff', 90); ripple(G.bobber.x); sfx.bite();
}
function hookWindow() { return 0.95 + up('lantern') * 0.09; }
function tryHook() {
  if (G.mode === 'bite') {
    const perfect = G.biteT < 0.34;
    G.mode = 'reeling'; G.tension = 22; G.progress = 16;
    G.surge = 'calm'; G.surgeT = rr(1.4, 2.4); G.shake = 5;
    if (perfect) { G.combo = Math.min(9, G.combo + 1); G.bestCombo = Math.max(G.bestCombo, G.combo);
                   toast('⚡ PERFECT HOOK! Combo ×' + G.combo, 1.6); }
    else toast('🎣 Hooked! Reel it in…', 1.4);
    burst(G.bobber.x, SURFACE, 22, '#ffe9a8', 160); sfx.hook();
  } else if (G.mode === 'waiting') {
    toast('Too soon — wait for the !', 1.2); G.combo = 1; reelInEmpty();
  }
}
function reelInEmpty() { G.mode = 'aim'; G.bobber = null; G.fish = null; }
function escape(reason) {
  G.escaped++; G.combo = 1; G.shake = 7; sfx.snap();
  toast(reason === 'snap' ? '💥 The line snapped!' : '🐟 It slipped the hook…', 2);
  if (G.bobber) burst(G.bobber.x, SURFACE, 18, '#ffd2d2', 140);
  reelInEmpty();
}
function landFish() {
  const f = G.fish, mult = 1 + (G.combo - 1) * (0.10 + up('creel') * 0.008);
  const coins = Math.round(f.value * mult);
  G.coins += coins; G.caught++;
  const entry = G.log[f.sp.name] || (G.log[f.sp.name] = { count: 0, best: 0, coins: 0 });
  entry.count++; entry.best = Math.max(entry.best, f.kg); entry.coins += coins;
  G.banner = { fish: f, coins, mult }; G.bannerT = 2.6; G.mode = 'caught';
  burst(330, SURFACE - 90, 34, f.sp.rarity === 'legendary' ? '#ffd75e' : '#bfeaff', 210);
  if (f.sp.rarity === 'epic' || f.sp.rarity === 'legendary') sfx.rare(); else sfx.coin();
}
function endDay() {
  G.mode = 'end'; G.overlay = 'end'; showPanel();
}

/* ---------------- Update ---------------- */
function update(dt) {
  G.time += dt;
  if (G.toastT > 0) { G.toastT -= dt; if (G.toastT <= 0) $('toast').textContent = ''; }
  G.particles = G.particles.filter(p => (p.t += dt) < p.life);
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt; }
  G.ripples = G.ripples.filter(r => (r.t += dt) < 1.6);
  for (const r of G.ripples) r.r += 46 * dt;
  for (const a of G.ambient) {
    a.x += a.dir * a.speed * dt; a.phase += dt * 3;
    if (a.x < 390) a.dir = 1; if (a.x > 1250) a.dir = -1;
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 14);
  if (G.overlay || G.paused || G.mode === 'title' || G.mode === 'end') { syncHud(); return; }

  G.dayLeft -= dt;
  G.weatherT -= dt;
  if (G.weatherT <= 0) {
    G.weather = pick(WEATHERS); G.weatherT = rr(24, 38);
    toast('Weather turns: ' + G.weather.label, 2);
  }
  if (G.dayLeft <= 0 && G.mode !== 'reeling' && G.mode !== 'caught') { endDay(); return; }

  if (G.mode === 'charging') {
    G.power += G.powerDir * dt * 0.85;
    if (G.power > 1) { G.power = 1; G.powerDir = -1; }
    if (G.power < 0) { G.power = 0; G.powerDir = 1; }
  } else if (G.mode === 'flying') {
    G.castT += dt * 1.5;
    const t = Math.min(1, G.castT), b = G.bobber;
    b.x = lerp(b.sx, b.tx, t);
    b.y = lerp(b.sy, b.ty, t) - Math.sin(t * Math.PI) * 190;
    if (t >= 1) landBobber();
  } else if (G.mode === 'waiting') {
    const b = G.bobber, f = G.fish;
    b.dip = Math.max(0, b.dip - dt * 30);
    f.x += clamp(b.x - f.x, -1, 1) * 55 * dt;
    f.y += ((SURFACE + 62) - f.y) * dt * 0.8; f.phase += dt * 5;
    G.nibbleT -= dt;
    if (G.nibbleT <= 0 && G.waitT > 0.5) {           // a teasing nibble, not the bite
      b.dip = 7; ripple(b.x); sfx.nibble(); G.nibbleT = rr(0.8, 1.8);
    }
    G.waitT -= dt;
    if (G.waitT <= 0) startBite();
  } else if (G.mode === 'bite') {
    G.biteT += dt;
    G.fish.x += (G.bobber.x - G.fish.x) * dt * 6;
    if (G.biteT > hookWindow()) escape('slip');
  } else if (G.mode === 'reeling') {
    updateReel(dt);
  } else if (G.mode === 'caught') {
    G.bannerT -= dt;
    if (G.bannerT <= 0) { G.banner = null; reelInEmpty(); if (G.dayLeft <= 0) endDay(); }
  }
  syncHud();
}
function updateReel(dt) {
  const f = G.fish, str = f.sp.strength;
  G.surgeT -= dt;
  if (G.surgeT <= 0) {
    if (G.surge === 'calm') { G.surge = 'warn'; G.surgeT = 0.5; }
    else if (G.surge === 'warn') { G.surge = 'surge'; G.surgeT = rr(0.85, 1.35); G.shake = Math.max(G.shake, 3); }
    else { G.surge = 'calm'; G.surgeT = rr(1.5, 2.7) / Math.sqrt(str); }
  }
  const surging = G.surge === 'surge';
  if (G.holding) {
    const reelRate = (13 + up('rod') * 3.2) / Math.sqrt(str);
    G.progress += reelRate * (surging ? 0.18 : 1) * dt;
    G.tension += (surging ? 34 : 12) * Math.sqrt(str) * dt / (0.75 + up('line') * 0.22);
    if (rnd() < dt * 9) burst(G.bobber.x, SURFACE, 2, '#dff4ff', 80);
  } else {
    G.tension -= 34 * dt;
    G.progress -= (surging ? 1.5 * Math.sqrt(str) : 0.6) * dt;
  }
  G.tension = clamp(G.tension, 0, 115);
  G.progress = clamp(G.progress, 0, 100);
  f.phase += dt * (surging ? 11 : 6);
  f.x = lerp(1180, G.bobber.x + 40, G.progress / 100) + Math.sin(G.time * 2.1) * 26;
  f.y = SURFACE + 58 + Math.sin(G.time * 3.2) * 16 + (1 - G.progress / 100) * 60;
  G.bobber.x = f.x - 30; G.bobber.dip = 10 + Math.sin(G.time * 9) * 4;
  if (G.tension >= 100) escape('snap');
  else if (G.progress >= 100) landFish();
  else if (G.progress <= 0 && G.tension < 5) escape('slip');
}

/* ---------------- Drawing ---------------- */
function rodTip() {
  const bend = G.mode === 'reeling' ? G.tension / 100 * 46 : G.mode === 'charging' ? G.power * 22 : 0;
  const ang = -0.9 + G.aim * 0.35 + (G.mode === 'charging' ? G.power * 0.5 : 0);
  return { x: 292 + Math.cos(ang) * 168, y: 300 + Math.sin(ang) * 168 + bend };
}
function skyColors() {
  const t = 1 - G.dayLeft / DAY_SECONDS;             // 0 morning → 1 night
  const stops = [
    [0.00, '#8fd0ee', '#eaf7ff'], [0.45, '#7ec3ec', '#dff2ff'],
    [0.72, '#f2a56b', '#ffe3ba'], [0.88, '#5b5f9e', '#c9a0c0'], [1.00, '#101c3f', '#2c3a66'],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const f = (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
      return [mix(stops[i - 1][1], stops[i][1], f), mix(stops[i - 1][2], stops[i][2], f), t];
    }
  }
  return [stops[4][1], stops[4][2], 1];
}
function mix(a, b, t) {
  const pa = [1, 3, 5].map(i => parseInt(a.substr(i, 2), 16));
  const pb = [1, 3, 5].map(i => parseInt(b.substr(i, 2), 16));
  return 'rgb(' + pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',') + ')';
}
function draw() {
  ctx.save();
  if (G.shake > 0) ctx.translate(rr(-G.shake, G.shake), rr(-G.shake, G.shake));
  const [skyTop, skyBot, dayT] = skyColors();
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE);
  sky.addColorStop(0, skyTop); sky.addColorStop(1, skyBot);
  ctx.fillStyle = sky; ctx.fillRect(-10, -10, W + 20, SURFACE + 10);

  // sun / moon and stars
  const sunX = lerp(180, 1080, dayT), sunY = 330 - Math.sin(dayT * Math.PI) * 240;
  if (dayT < 0.86) {
    ctx.fillStyle = dayT > 0.66 ? '#ff9d5c' : '#fff3b0';
    ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,180,.35)';
    ctx.beginPath(); ctx.arc(sunX, sunY, 52, 0, 7); ctx.fill();
  } else {
    ctx.fillStyle = '#f4f1de';
    ctx.beginPath(); ctx.arc(1060, 92, 30, 0, 7); ctx.fill();
    ctx.fillStyle = skyTop;
    ctx.beginPath(); ctx.arc(1046, 82, 26, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 70; i++) {
      const x = (i * 173) % W, y = (i * 97) % 300;
      ctx.globalAlpha = 0.35 + 0.6 * Math.abs(Math.sin(G.time + i));
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  // clouds
  ctx.fillStyle = G.weather.id === 'rain' ? 'rgba(90,105,125,.85)' : 'rgba(255,255,255,.8)';
  for (let i = 0; i < 5; i++) {
    const x = ((i * 330 + G.time * (6 + i * 2)) % (W + 260)) - 130, y = 56 + i * 34;
    for (const [dx, dy, r] of [[0, 0, 34], [36, 6, 26], [-36, 8, 24], [8, -14, 26]]) {
      ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, 7); ctx.fill();
    }
  }
  // mountains + pine shore
  ctx.fillStyle = dayT > 0.8 ? '#22355c' : '#6d93b8';
  ctx.beginPath(); ctx.moveTo(0, SURFACE);
  for (const [x, y] of [[150, 250], [330, 360], [520, 215], [700, 350], [900, 240], [1080, 360], [1280, 270]])
    ctx.lineTo(x, y);
  ctx.lineTo(W, SURFACE); ctx.closePath(); ctx.fill();
  ctx.fillStyle = dayT > 0.8 ? '#16283f' : '#3f6d54';
  ctx.beginPath(); ctx.moveTo(0, SURFACE);
  for (const [x, y] of [[220, 368], [470, 330], [760, 372], [1010, 332], [1280, 378]])
    ctx.lineTo(x, y);
  ctx.lineTo(W, SURFACE); ctx.closePath(); ctx.fill();
  for (let i = 0; i < 26; i++) pine(430 + i * 34 + (i % 3) * 7, SURFACE - 6 - (i % 4) * 9, 34 + (i % 5) * 7, dayT);

  drawWater(dayT);
  drawDock(dayT);
  drawAngler();
  drawLineAndBobber();
  for (const p of G.particles) {
    ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (G.weather.id === 'rain') drawRain();
  if (G.weather.id === 'mist') drawMist();
  drawMeters();
  if (G.mode === 'title') drawTitle();
  if (G.mode === 'caught' && G.banner) drawCatchCard();
  if (G.paused) centerText('⏸ Paused — press P to resume', 40);
  ctx.restore();
}
function pine(x, y, h, dayT) {
  ctx.fillStyle = dayT > 0.8 ? '#0f2233' : '#2c5440';
  for (let i = 0; i < 3; i++) {
    const w = h * (0.62 - i * 0.15), yy = y - i * h * 0.3;
    ctx.beginPath(); ctx.moveTo(x - w / 2, yy); ctx.lineTo(x + w / 2, yy);
    ctx.lineTo(x, yy - h * 0.52); ctx.closePath(); ctx.fill();
  }
}
function drawWater(dayT) {
  const g = ctx.createLinearGradient(0, SURFACE, 0, H);
  g.addColorStop(0, dayT > 0.8 ? '#1d4e6e' : '#3d9dbd');
  g.addColorStop(0.35, dayT > 0.8 ? '#123a5c' : '#22749e');
  g.addColorStop(1, '#0a2c4c');
  ctx.fillStyle = g; ctx.fillRect(-10, SURFACE, W + 20, H - SURFACE + 10);
  // light rays
  ctx.fillStyle = 'rgba(255,255,220,.07)';
  for (let i = 0; i < 5; i++) {
    const x = 520 + i * 170 + Math.sin(G.time * 0.4 + i) * 18;
    ctx.beginPath(); ctx.moveTo(x, SURFACE); ctx.lineTo(x + 54, SURFACE);
    ctx.lineTo(x + 130, H); ctx.lineTo(x + 30, H); ctx.closePath(); ctx.fill();
  }
  // lake bed, rocks, reeds
  ctx.fillStyle = '#0d3552';
  ctx.beginPath(); ctx.moveTo(0, H);
  for (let x = 0; x <= W; x += 80) ctx.lineTo(x, H - 26 - Math.sin(x * 0.02) * 14);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#17506e';
  for (let i = 0; i < 14; i++) {
    const x = 400 + i * 64, sway = Math.sin(G.time * 1.3 + i) * 6;
    ctx.beginPath(); ctx.ellipse(x, H - 34, 30, 13, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(90,190,140,.55)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + 16, H - 30);
    ctx.quadraticCurveTo(x + 16 + sway, H - 92, x + 24 + sway * 1.6, H - 128 - (i % 3) * 22);
    ctx.stroke();
  }
  // ambient fish (silhouettes with a hint of colour)
  for (const a of G.ambient) drawFish(a.sp, a.x, a.y + Math.sin(a.phase) * 5, a.dir, a.scale, a.phase, 0.5);
  // the fish that matters
  if (G.fish && ['waiting', 'bite', 'reeling', 'title'].includes(G.mode)) {
    const f = G.fish, flash = G.surge === 'warn' && Math.sin(G.time * 22) > 0;
    drawFish(f.sp, f.x, f.y, -1, 1, f.phase, 1, flash);
    if (G.mode === 'reeling') {
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.font = '700 21px Georgia';
      ctx.textAlign = 'center';
      ctx.fillText(f.sp.name + ' · ' + f.kg.toFixed(1) + ' kg', f.x + 30, f.y - f.sp.size * 0.72 - 16);
    }
  }
  // surface waves + ripples
  ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 2;
  for (let i = 0; i < 22; i++) {
    const x = (i * 67 + G.time * 26) % (W + 60) - 30;
    const y = SURFACE + 6 + (i % 4) * 9;
    ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 16, y - 4, x + 34, y); ctx.stroke();
  }
  for (const r of G.ripples) {
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.65 * (1 - r.t / 1.6)) + ')';
    ctx.beginPath(); ctx.ellipse(r.x, SURFACE + 5, r.r, r.r * 0.24, 0, 0, 7); ctx.stroke();
  }
}
function drawFish(sp, x, y, dir, scale, phase, alpha, flash) {
  const s = sp.size, wag = Math.sin(phase) * 0.32;
  ctx.save(); ctx.translate(x, y); ctx.scale(dir * scale, scale); ctx.globalAlpha = alpha;
  const body = flash ? '#ffffff' : sp.body;
  // tail
  ctx.fillStyle = flash ? '#fff' : sp.fin;
  ctx.save(); ctx.translate(-s * 0.46, 0); ctx.rotate(wag);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-s * 0.34, -s * 0.3);
  ctx.lineTo(-s * 0.26, 0); ctx.lineTo(-s * 0.34, s * 0.3); ctx.closePath(); ctx.fill();
  ctx.restore();
  // body
  const grad = ctx.createLinearGradient(0, -s / 2, 0, s / 2);
  grad.addColorStop(0, body); grad.addColorStop(1, flash ? '#fff' : sp.belly);
  ctx.fillStyle = grad;
  ctx.beginPath();
  if (sp.ray) { ctx.ellipse(0, 0, s * 0.62, s * 0.3, 0, 0, 7); }
  else if (sp.eel) { ctx.ellipse(0, Math.sin(phase) * 4, s * 0.66, s * 0.17, 0, 0, 7); }
  else if (sp.pike) {
    ctx.moveTo(-s * 0.52, 0); ctx.quadraticCurveTo(-s * 0.1, -s * 0.3, s * 0.34, -s * 0.13);
    ctx.lineTo(s * 0.62, 0); ctx.lineTo(s * 0.34, s * 0.13);
    ctx.quadraticCurveTo(-s * 0.1, s * 0.3, -s * 0.52, 0);
  } else {
    ctx.moveTo(-s * 0.52, 0);
    ctx.quadraticCurveTo(-s * 0.12, -s * 0.46, s * 0.3, -s * 0.3);
    ctx.quadraticCurveTo(s * 0.58, -s * 0.1, s * 0.56, 0);
    ctx.quadraticCurveTo(s * 0.58, s * 0.14, s * 0.28, s * 0.32);
    ctx.quadraticCurveTo(-s * 0.14, s * 0.46, -s * 0.52, 0);
  }
  ctx.fill();
  if (sp.spots && !flash) {
    ctx.fillStyle = sp.spots;
    for (const [dx, dy, r] of [[-0.2, -0.12, 0.13], [0.08, 0.1, 0.16], [0.3, -0.08, 0.1], [-0.02, -0.22, 0.09]]) {
      ctx.beginPath(); ctx.arc(dx * s, dy * s, r * s, 0, 7); ctx.fill();
    }
  }
  // dorsal + pectoral fins
  ctx.fillStyle = flash ? '#fff' : sp.fin;
  ctx.beginPath(); ctx.moveTo(-s * 0.16, -s * 0.3); ctx.lineTo(s * 0.06, -s * 0.52);
  ctx.lineTo(s * 0.2, -s * 0.26); ctx.closePath(); ctx.fill();
  ctx.save(); ctx.translate(s * 0.16, s * 0.14); ctx.rotate(0.7 + wag * 0.5);
  ctx.beginPath(); ctx.ellipse(0, s * 0.12, s * 0.09, s * 0.2, 0, 0, 7); ctx.fill(); ctx.restore();
  // gill + eye + mouth
  ctx.strokeStyle = 'rgba(10,40,60,.35)'; ctx.lineWidth = 2 / scale;
  ctx.beginPath(); ctx.arc(s * 0.26, 0, s * 0.2, -1.1, 1.1); ctx.stroke();
  ctx.fillStyle = '#10222e';
  ctx.beginPath(); ctx.arc(s * 0.4, -s * 0.1, Math.max(2.4, s * 0.045), 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(s * 0.415, -s * 0.125, Math.max(1, s * 0.016), 0, 7); ctx.fill();
  if (sp.jaw) {
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath(); ctx.arc(s * 0.52, s * 0.1, s * 0.09, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,220,120,.35)';
    ctx.beginPath(); ctx.arc(s * 0.52, s * 0.1, s * 0.2, 0, 7); ctx.fill();
  }
  ctx.restore();
}
function drawDock(dayT) {
  // shore + dock planks
  ctx.fillStyle = '#4a6b4f'; ctx.fillRect(-10, SURFACE - 26, 250, 40);
  ctx.fillStyle = '#7a5a38';
  for (let i = 0; i < 7; i++) ctx.fillRect(120 + i * 34, SURFACE - 34, 30, 10);
  ctx.fillStyle = '#5d4227';
  for (const x of [150, 240, 330]) ctx.fillRect(x, SURFACE - 26, 12, 74);
  // lantern posts (glow grows as the day fades)
  for (const x of [128, 352]) {
    ctx.fillStyle = '#4a3823'; ctx.fillRect(x, SURFACE - 118, 7, 88);
    const glow = 0.25 + dayT * 0.75;
    const rg = ctx.createRadialGradient(x + 3, SURFACE - 128, 2, x + 3, SURFACE - 128, 66);
    rg.addColorStop(0, 'rgba(255,214,110,' + 0.75 * glow + ')');
    rg.addColorStop(1, 'rgba(255,214,110,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(x + 3, SURFACE - 128, 66, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffdf8e'; ctx.fillRect(x - 5, SURFACE - 140, 17, 22);
    ctx.strokeStyle = '#4a3823'; ctx.lineWidth = 2; ctx.strokeRect(x - 5, SURFACE - 140, 17, 22);
  }
  // creel basket + bucket
  ctx.fillStyle = '#a87c46'; ctx.fillRect(196, SURFACE - 62, 42, 28);
  ctx.strokeStyle = '#7a5a2e'; ctx.strokeRect(196, SURFACE - 62, 42, 28);
  ctx.beginPath(); ctx.moveTo(196, SURFACE - 48); ctx.lineTo(238, SURFACE - 48); ctx.stroke();
}
function drawAngler() {
  const x = 292, feet = SURFACE - 34, bob = Math.sin(G.time * 1.6) * 1.6;
  ctx.strokeStyle = '#31435c'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, feet - 52); ctx.lineTo(x - 12, feet); ctx.stroke();      // legs
  ctx.beginPath(); ctx.moveTo(x, feet - 52); ctx.lineTo(x + 16, feet); ctx.stroke();
  ctx.strokeStyle = '#c65d3b'; ctx.lineWidth = 17;                                          // coat
  ctx.beginPath(); ctx.moveTo(x, feet - 104 + bob); ctx.lineTo(x + 3, feet - 50); ctx.stroke();
  ctx.fillStyle = '#f2c79b';                                                                // head
  ctx.beginPath(); ctx.arc(x + 2, feet - 122 + bob, 15, 0, 7); ctx.fill();
  ctx.fillStyle = '#e9b84c';                                                                // hat
  ctx.beginPath(); ctx.ellipse(x + 2, feet - 132 + bob, 26, 7, 0, 0, 7); ctx.fill();
  ctx.fillRect(x - 13, feet - 150 + bob, 30, 19);
  ctx.fillStyle = '#b9822a'; ctx.fillRect(x - 13, feet - 136 + bob, 30, 5);
  const tip = rodTip(), hand = { x: x + 26, y: feet - 86 + bob };
  ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 10;                                          // arm
  ctx.beginPath(); ctx.moveTo(x + 4, feet - 98 + bob); ctx.lineTo(hand.x, hand.y); ctx.stroke();
  // rod (bent under load)
  const bend = G.mode === 'reeling' ? G.tension * 0.5 : G.mode === 'charging' ? G.power * 26 : 6;
  ctx.strokeStyle = '#5d4227'; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.moveTo(hand.x - 16, hand.y + 12);
  ctx.quadraticCurveTo((hand.x + tip.x) / 2, (hand.y + tip.y) / 2 + bend * 0.4, tip.x, tip.y);
  ctx.stroke();
  ctx.fillStyle = '#d9a83f';                                                                // reel
  ctx.beginPath(); ctx.arc(hand.x + 4, hand.y + 13, 8, 0, 7); ctx.fill();
}
function drawLineAndBobber() {
  const tip = rodTip();
  if (G.mode === 'aim' || G.mode === 'charging') {
    // dotted cast preview
    const power = G.mode === 'charging' ? G.power : 0.45;
    const tx = clamp(300 + (260 + power * 640) * (0.55 + G.aim * 0.55), 430, 1235);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 1; i < 16; i++) {
      const t = i / 16;
      const x = lerp(tip.x, tx, t), y = lerp(tip.y, SURFACE, t) - Math.sin(t * Math.PI) * 190;
      ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,233,168,.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(tx, SURFACE + 4, 26, 7, 0, 0, 7); ctx.stroke();
    // lure hanging from the tip
    ctx.strokeStyle = 'rgba(240,250,255,.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(tip.x + 6, tip.y + 44); ctx.stroke();
    bobberAt(tip.x + 6, tip.y + 50);
    return;
  }
  if (!G.bobber) return;
  const b = G.bobber, by = b.y + (b.dip || 0) + Math.sin(G.time * 2.4) * 2;
  ctx.strokeStyle = G.mode === 'reeling' && G.tension > 78 ? 'rgba(255,120,120,.95)' : 'rgba(240,250,255,.9)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  const sag = G.mode === 'reeling' ? 8 : 46;
  ctx.quadraticCurveTo((tip.x + b.x) / 2, Math.max(tip.y, by) + sag, b.x, by);
  ctx.stroke();
  if (G.mode === 'reeling' && G.fish) {          // line down to the hooked fish
    ctx.beginPath(); ctx.moveTo(b.x, by); ctx.lineTo(G.fish.x - G.fish.sp.size * 0.52, G.fish.y + 4);
    ctx.stroke();
  }
  bobberAt(b.x, by);
  if (G.mode === 'bite') {
    const s = 1 + Math.sin(G.time * 18) * 0.14;
    ctx.save(); ctx.translate(b.x, by - 74); ctx.scale(s, s);
    ctx.fillStyle = '#ffd75e'; ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, 0, 27, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#5c3a00'; ctx.font = '700 42px Georgia'; ctx.textAlign = 'center';
    ctx.fillText('!', 0, 15); ctx.restore();
  }
}
function bobberAt(x, y) {
  ctx.fillStyle = '#e4572e'; ctx.beginPath(); ctx.arc(x, y, 9, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI); ctx.fill();
  ctx.strokeStyle = 'rgba(20,50,70,.5)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(x, y, 9, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#333'; ctx.beginPath(); ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 19); ctx.stroke();
  ctx.fillStyle = '#ffd75e'; ctx.beginPath(); ctx.arc(x, y - 21, 3.4, 0, 7); ctx.fill();
}
function drawRain() {
  ctx.strokeStyle = 'rgba(200,230,255,.55)'; ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const x = (i * 149 + G.time * 320) % W, y = (i * 83 + G.time * 620) % SURFACE;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 7, y + 22); ctx.stroke();
  }
}
function drawMist() {
  for (let i = 0; i < 6; i++) {
    const x = ((i * 280 + G.time * 14) % (W + 420)) - 210, y = SURFACE - 26 - i * 22;
    const g = ctx.createRadialGradient(x, y, 10, x, y, 230);
    g.addColorStop(0, 'rgba(240,248,255,.34)'); g.addColorStop(1, 'rgba(240,248,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, 230, 44, 0, 0, 7); ctx.fill();
  }
}
function meter(x, y, w, frac, color, label) {
  ctx.fillStyle = 'rgba(6,28,48,.78)';
  ctx.beginPath(); ctx.roundRect(x - 10, y - 26, w + 20, 52, 12); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '700 16px Georgia'; ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 6);
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  ctx.beginPath(); ctx.roundRect(x, y + 2, w, 14, 7); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(x, y + 2, Math.max(8, w * clamp(frac, 0, 1)), 14, 7); ctx.fill();
}
function drawMeters() {
  if (G.mode === 'charging') {
    meter(490, 596, 300, G.power, G.power > 0.85 ? '#ff8a5c' : '#ffd75e',
          'CAST POWER ' + Math.round(G.power * 100) + '%');
  }
  if (G.mode === 'reeling') {
    meter(880, 118, 320, G.progress / 100, '#7fe0a8', 'REELING IN — ' + Math.round(G.progress) + '%');
    const danger = G.tension > 78;
    meter(880, 188, 320, G.tension / 100, danger ? '#ff5c5c' : G.tension > 55 ? '#ffb35c' : '#8fd0ee',
          'LINE TENSION ' + Math.round(G.tension) + '%');
    if (G.surge === 'warn') centerText('⚠ It is about to surge — get ready to release!', 34, 292);
    if (G.surge === 'surge') centerText('🌊 SURGE! Release the reel!', 38, 292);
  }
  if (G.mode === 'bite') {
    meter(490, 596, 300, 1 - G.biteT / hookWindow(), '#ffd75e', 'HOOK IT NOW — Space / Click!');
  }
}
function centerText(text, size, y) {
  ctx.font = '700 ' + size + 'px Georgia'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(6,28,48,.72)';
  const w = ctx.measureText(text).width + 44;
  ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, (y || 330) - size - 14, w, size + 30, 16); ctx.fill();
  ctx.fillStyle = '#fff8dd'; ctx.fillText(text, W / 2, (y || 330));
}
function drawTitle() {
  ctx.fillStyle = 'rgba(6,24,44,.42)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8'; ctx.font = '700 84px Georgia';
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 18;
  ctx.fillText('☾ Moonlit Tackle', W / 2, 196);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#eaf6ff'; ctx.font = 'italic 30px Georgia';
  ctx.fillText('— Lantern Lake —', W / 2, 242);
  ctx.font = '22px Georgia'; ctx.fillStyle = '#d7ecff';
  ctx.fillText('One day, one rod, twelve species. Earn ◉' + GOAL_COINS + ' before the lanterns take over.', W / 2, 300);
  ctx.fillText('Aim with the mouse · hold & release to cast · hook on the ! · ease off when it surges', W / 2, 336);
  const pulse = 0.72 + Math.sin(G.time * 3.4) * 0.28;
  ctx.fillStyle = 'rgba(255,215,94,' + pulse + ')'; ctx.font = '700 32px Georgia';
  ctx.fillText('Press Enter or click to start fishing', W / 2, 640);
}
function drawCatchCard() {
  const { fish, coins, mult } = G.banner, sp = fish.sp;
  const pop = clamp((2.6 - G.bannerT) * 4, 0, 1);
  ctx.save(); ctx.translate(W / 2, 252); ctx.scale(0.8 + pop * 0.2, 0.8 + pop * 0.2);
  ctx.fillStyle = 'rgba(7,26,44,.92)';
  ctx.strokeStyle = sp.rarity === 'legendary' ? '#ffd75e' : 'rgba(170,220,255,.6)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(-300, -118, 600, 236, 22); ctx.fill(); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8'; ctx.font = '700 26px Georgia';
  ctx.fillText('🎣 CAUGHT!  ' + RARITY[sp.rarity].stars, 0, -76);
  drawFish(sp, 0, -22, 1, 1.05, G.time * 7, 1);
  ctx.fillStyle = '#fff'; ctx.font = '700 40px Georgia';
  ctx.fillText(sp.name, 0, 58);
  ctx.font = '22px Georgia'; ctx.fillStyle = '#cfeaff';
  ctx.fillText(fish.kg.toFixed(1) + ' kg · ' + RARITY[sp.rarity].label +
               ' · +◉' + coins + (mult > 1.01 ? ' (combo ×' + mult.toFixed(2) + ')' : '') +
               ' · ' + G.caught + ' in the creel', 0, 94);
  ctx.restore();
}

/* ---------------- HUD + panels ---------------- */
function syncHud() {
  const s = Math.max(0, Math.ceil(G.dayLeft));
  $('hud-day').textContent = (isDusk() ? '🌙 Dusk' : '☀ Day') + ' · ' +
    Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + ' left';
  $('hud-weather').textContent = G.weather.label;
  $('hud-coins').textContent = '◉ ' + G.coins + ' / ' + GOAL_COINS;
  $('hud-catch').textContent = '🐟 ' + G.caught + ' caught';
  $('hud-combo').textContent = 'Combo ×' + G.combo;
  $('hud-rod').textContent = 'Rod Lv.' + up('rod') + ' · Line Lv.' + up('line');
  const hints = {
    title: '', aim: '🎯 Aim with mouse / ← →, then hold Space or mouse to charge your cast',
    charging: 'Release to cast — farther water hides rarer fish!',
    flying: '…', waiting: '🐟 Something is circling the bait… wait for the !',
    bite: '❗ HOOK IT — Space / Click, fast for a perfect hook!',
    reeling: G.surge === 'surge' ? '🌊 SURGE — release!' : 'Hold Space / mouse to reel · release when it surges',
    caught: '', end: '',
  };
  prompt(G.overlay ? '' : hints[G.mode]);
}
function upgradeCost(u) { return Math.round(u.base * Math.pow(1.85, up(u.id) - 1)); }
function showPanel() {
  const p = $('panel');
  if (!G.overlay) { p.className = 'hidden'; p.innerHTML = ''; return; }
  p.className = '';
  if (G.overlay === 'help') {
    p.innerHTML = '<h1>How to fish</h1><p>One day on Lantern Lake lasts three minutes, from bright morning to lantern-lit dusk. ' +
      'Earn <b>◉' + GOAL_COINS + '</b> to make the day pay. Far casts, foul weather and dusk all tempt rarer species — ' +
      'and the legendary <b>Old Lanternjaw</b> only stirs when the lanterns glow.</p>' +
      '<table class="keys">' +
      '<tr><td>Mouse / ← →</td><td>Aim the cast</td></tr>' +
      '<tr><td>Hold &amp; release Space / Click</td><td>Charge power, then cast</td></tr>' +
      '<tr><td>Space / Click on !</td><td>Hook the fish — fast means a perfect hook and combo up</td></tr>' +
      '<tr><td>Hold Space / Click</td><td>Reel in. Release during a surge or the line tension will snap it</td></tr>' +
      '<tr><td>B</td><td>Shop &amp; catch log (time pauses)</td></tr>' +
      '<tr><td>H / P / M</td><td>Help / pause / mute</td></tr></table>' +
      '<p>Small nibbles are teases — striking at one scares the fish and breaks your combo. ' +
      'Spend coins on tackle between casts; every upgrade is felt on the next fish.</p>' +
      '<button class="big-btn" id="panel-close">Back to the lake</button>';
  } else if (G.overlay === 'shop') {
    const shop = UPGRADES.map(u => {
      const lv = up(u.id), maxed = lv >= 5, cost = upgradeCost(u);
      return '<div class="shop-item"><span>' + u.name + ' <b>Lv.' + lv + '</b><br><small>' + u.desc + '</small></span>' +
        '<button data-up="' + u.id + '"' + (maxed || G.coins < cost ? ' disabled' : '') + '>' +
        (maxed ? 'MAX' : '◉ ' + cost) + '</button></div>';
    }).join('');
    const log = SPECIES.map(sp => {
      const e = G.log[sp.name];
      return '<div class="log-row"><span class="rar-' + sp.rarity + '">' + RARITY[sp.rarity].stars + ' ' +
        (e ? sp.name : '???') + '</span><span>' +
        (e ? '×' + e.count + ' · best ' + e.best.toFixed(1) + ' kg · ◉' + e.coins : 'not caught yet') +
        '</span></div>';
    }).join('');
    const species = Object.keys(G.log).length;
    p.innerHTML = '<h1>🏮 Tackle Shop &amp; Catch Log</h1>' +
      '<p>◉ <b>' + G.coins + '</b> coins · 🐟 ' + G.caught + ' caught · ' + species + ' / ' + SPECIES.length +
      ' species logged · best combo ×' + G.bestCombo + '</p>' +
      '<div class="cols"><div><h2>Upgrade your tackle</h2>' + shop + '</div>' +
      '<div><h2>Catch log</h2>' + log + '</div></div>' +
      '<button class="big-btn" id="panel-close">Back to fishing (B)</button>';
    p.querySelectorAll('[data-up]').forEach(btn => btn.onclick = () => {
      const u = UPGRADES.find(x => x.id === btn.dataset.up), cost = upgradeCost(u);
      if (G.coins >= cost && up(u.id) < 5) {
        G.coins -= cost; G.upgrades[u.id]++; sfx.coin();
        toast(u.name + ' → Lv.' + up(u.id), 1.6); showPanel(); syncHud();
      }
    });
  } else if (G.overlay === 'end') {
    const species = Object.keys(G.log).length;
    const score = G.coins + species * 40 + G.bestCombo * 25;
    const grade = G.coins >= GOAL_COINS * 1.5 ? 'S' : G.coins >= GOAL_COINS ? 'A' :
                  G.coins >= GOAL_COINS * 0.6 ? 'B' : G.coins >= GOAL_COINS * 0.3 ? 'C' : 'D';
    const rows = Object.entries(G.log).sort((a, b) => b[1].coins - a[1].coins).map(([name, e]) =>
      '<div class="log-row"><span>' + name + '</span><span>×' + e.count + ' · best ' +
      e.best.toFixed(1) + ' kg · ◉' + e.coins + '</span></div>').join('') ||
      '<p>The creel is empty — the lake keeps its secrets today.</p>';
    p.innerHTML = '<h1>🌙 The lanterns take over</h1>' +
      '<div class="cols"><div><div class="grade">' + grade + '</div>' +
      '<p>' + (G.coins >= GOAL_COINS ? 'The day paid for itself — and then some.' :
               'Short of the ◉' + GOAL_COINS + ' goal, but the lake will be here tomorrow.') + '</p>' +
      '<p>◉ ' + G.coins + ' earned · 🐟 ' + G.caught + ' caught · ' + G.escaped + ' escaped<br>' +
      species + ' / ' + SPECIES.length + ' species · best combo ×' + G.bestCombo + ' · score ' + score + '</p>' +
      '<button class="big-btn" id="panel-restart">Fish another day (Enter)</button></div>' +
      '<div><h2>Today\'s log</h2>' + rows + '</div></div>';
    const rb = $('panel-restart');
    if (rb) rb.onclick = () => { G.overlay = null; showPanel(); startDay(); };
  }
  const close = $('panel-close');
  if (close) close.onclick = () => { G.overlay = null; showPanel(); };
}

/* ---------------- Input ---------------- */
function press() {
  if (G.overlay) return;
  if (G.mode === 'title') { startDay(); return; }
  G.holding = true;
  if (G.mode === 'aim') beginCharge();
  else if (G.mode === 'bite' || G.mode === 'waiting') tryHook();
}
function release() {
  G.holding = false;
  if (G.mode === 'charging') releaseCast();
}
cv.addEventListener('pointermove', e => {
  const r = cv.getBoundingClientRect();
  G.aim = clamp(((e.clientX - r.left) / r.width - 0.28) / 0.62, 0, 1);
});
cv.addEventListener('pointerdown', e => { e.preventDefault(); press(); });
window.addEventListener('pointerup', release);
window.addEventListener('keydown', e => {
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) press(); }
  else if (e.code === 'ArrowLeft') G.aim = clamp(G.aim - 0.06, 0, 1);
  else if (e.code === 'ArrowRight') G.aim = clamp(G.aim + 0.06, 0, 1);
  else if (e.code === 'Enter') {
    if (G.mode === 'title') startDay();
    else if (G.overlay === 'end') { G.overlay = null; showPanel(); startDay(); }
  }
  else if (e.code === 'KeyB' && G.mode !== 'title' && G.mode !== 'end') {
    G.overlay = G.overlay === 'shop' ? null : 'shop'; showPanel();
  }
  else if (e.code === 'KeyH') { G.overlay = G.overlay === 'help' ? null : 'help'; showPanel(); }
  else if (e.code === 'Escape') { G.overlay = null; showPanel(); }
  else if (e.code === 'KeyP' && !G.overlay) G.paused = !G.paused;
  else if (e.code === 'KeyM') { G.muted = !G.muted; toast(G.muted ? '🔇 Sound off' : '🔊 Sound on', 1.2); }
});
window.addEventListener('keyup', e => { if (e.code === 'Space') release(); });
$('btn-shop').onclick = () => { if (G.mode !== 'title' && G.mode !== 'end') { G.overlay = 'shop'; showPanel(); } };
$('btn-help').onclick = () => { G.overlay = 'help'; showPanel(); };

/* ---------------- Screenshot scenes (?shot=…) ----------------
   Deterministic staged moments of the real game, for the entry's
   screenshots: cover, the tension battle, a legendary catch card,
   and the shop/log. They use the same state and drawing code. */
function stageShot(name) {
  G.coins = 342; G.caught = 7; G.combo = 3; G.bestCombo = 4;
  G.log = {
    'Puddle Perch': { count: 3, best: 0.8, coins: 31 },
    'Sunscale Carp': { count: 2, best: 2.9, coins: 74 },
    'Mist Trout': { count: 1, best: 1.7, coins: 41 },
    'Ember Koi': { count: 1, best: 2.4, coins: 118 },
  };
  G.upgrades = { rod: 2, line: 2, bait: 2, lantern: 1, creel: 1 };
  if (name === 'cover') {
    G.mode = 'title'; G.dayLeft = 138; G.weather = WEATHERS[0];
    G.bobber = { x: 880, y: SURFACE + 4, dip: 6 };
    G.fish = makeFish(SPECIES[8]); G.fish.x = 950; G.fish.y = SURFACE + 78;
  } else if (name === 'reel') {
    G.mode = 'reeling'; G.dayLeft = 48; G.weather = WEATHERS[1];
    G.fish = makeFish(SPECIES[10]); G.fish.kg = 4.6; G.fish.x = 820; G.fish.y = SURFACE + 86;
    G.bobber = { x: 742, y: SURFACE + 10, dip: 12 };
    G.tension = 64; G.progress = 57; G.surge = 'warn'; G.holding = true;
  } else if (name === 'catch') {
    G.mode = 'caught'; G.dayLeft = 30; G.weather = WEATHERS[2];
    G.coins = 742; G.caught = 8; G.combo = 4;
    const f = makeFish(SPECIES[11]); f.kg = 13.8; f.value = 372;
    G.log['Old Lanternjaw'] = { count: 1, best: 13.8, coins: 484 };
    G.banner = { fish: f, coins: 484, mult: 1.3 }; G.bannerT = 2.4;
    G.bobber = { x: 700, y: SURFACE + 4, dip: 0 };
  } else if (name === 'log') {
    G.mode = 'aim'; G.dayLeft = 95; G.overlay = 'shop'; showPanel();
  }
}

/* ---------------- Boot + loop ---------------- */
newGame();
const shot = params.get('shot');
if (shot) stageShot(shot);
syncHud();
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!shot) update(dt); else { G.time += dt; syncHud(); }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
