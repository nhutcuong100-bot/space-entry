// chart.js — builds the survey region: 20 star systems, planets with real
// surfaces, ore deposits, survey caches, derelict wrecks, 128 named sectors,
// asteroids and the home station. Deterministic: one seed, one region.

import {
  WORLD_W, WORLD_H, SYSTEM_NAMES, PLANET_FIRST, PLANET_SECOND,
  SECTOR_ADJ, SECTOR_NOUN, ORES, LEGS, CACHE_TONNES, CACHE_VALUE,
} from './tuning.js';
import { makeDice } from './dice.js';

const PALETTES = [
  { base: '#c96a3b', light: '#e8a06a', dark: '#5e2f16', ring: false, bands: true },
  { base: '#4b7fa6', light: '#7fb3d9', dark: '#1d3a52', ring: false, bands: true },
  { base: '#8a6fb8', light: '#b39ddb', dark: '#453063', ring: true, bands: false },
  { base: '#5da271', light: '#93c9a4', dark: '#2c5238', ring: false, bands: false },
  { base: '#b8a24b', light: '#e0c878', dark: '#5c4d1e', ring: true, bands: true },
  { base: '#a65353', light: '#d98a8a', dark: '#542626', ring: false, bands: false },
  { base: '#5fb8b0', light: '#8fd8d0', dark: '#2a5c56', ring: false, bands: true },
  { base: '#c98bb8', light: '#e8b3d9', dark: '#63304f', ring: true, bands: false },
];

function namePlanet(dice) {
  return dice.pick(PLANET_FIRST) + dice.pick(PLANET_SECOND);
}

function nameSector(dice, index) {
  return `Sector ${String(index + 1).padStart(3, '0')} — The ${dice.pick(SECTOR_ADJ)} ${dice.pick(SECTOR_NOUN)}`;
}

// Surface marks make a planet read as a place: craters and cloud bands,
// placed once from the seed so the planet looks the same every run.
function surfaceMarks(dice, radius) {
  const marks = [];
  const count = dice.whole(3, 6);
  for (let i = 0; i < count; i++) {
    marks.push({
      dx: dice.span(-0.55, 0.55) * radius,
      dy: dice.span(-0.55, 0.55) * radius,
      r: dice.span(0.08, 0.2) * radius,
      crater: dice.maybe(0.6),
    });
  }
  return marks;
}

export function buildRegion(seed) {
  const dice = makeDice(seed);
  const stars = [];
  const systems = [];
  const planets = [];
  const deposits = [];
  const wrecks = [];
  const asteroids = [];

  for (let i = 0; i < 520; i++) {
    stars.push({
      x: dice.span(0, WORLD_W),
      y: dice.span(0, WORLD_H),
      r: dice.span(0.6, 2.1),
      tw: dice.span(0, Math.PI * 2),
      warm: dice.maybe(0.25),
    });
  }

  // 20 systems on a loose spiral: later legs fly further from home.
  for (let s = 0; s < SYSTEM_NAMES.length; s++) {
    const t = s / SYSTEM_NAMES.length;
    const angle = t * Math.PI * 3.4 + dice.span(-0.25, 0.25);
    const dist = 260 + t * 1650 + dice.span(-70, 70);
    const cx = WORLD_W / 2 + Math.cos(angle) * dist;
    const cy = WORLD_H / 2 + Math.sin(angle) * dist * 0.72;
    const system = {
      index: s,
      name: SYSTEM_NAMES[s],
      x: Math.max(180, Math.min(WORLD_W - 180, cx)),
      y: Math.max(180, Math.min(WORLD_H - 180, cy)),
      starColor: dice.pick(['#ffd27f', '#ffb08a', '#9fd8ff', '#ffe9a8']),
      starRadius: dice.span(16, 26),
    };
    systems.push(system);

    const planetCount = s === 0 ? 2 : dice.whole(1, 3);
    for (let p = 0; p < planetCount; p++) {
      const pa = dice.span(0, Math.PI * 2);
      const pr = dice.span(120, 300);
      const palette = dice.pick(PALETTES);
      const radius = dice.span(26, 52);
      const planet = {
        id: planets.length,
        system: s,
        name: namePlanet(dice),
        x: system.x + Math.cos(pa) * pr,
        y: system.y + Math.sin(pa) * pr,
        radius,
        palette,
        marks: surfaceMarks(dice, radius),
        gravityRadius: radius * 3.4,
        orbitAngle: pa,
        orbitRadius: pr,
        orbitSpeed: dice.span(0.008, 0.02) * (dice.maybe(0.5) ? 1 : -1),
      };
      planets.push(planet);

      const depositCount = dice.whole(1, 3);
      for (let d = 0; d < depositCount; d++) {
        const ore = dice.pick(ORES);
        deposits.push({
          id: deposits.length,
          planetId: planet.id,
          ore,
          amount: ore.rare ? dice.whole(18, 40) : dice.whole(25, 70),
          angle: dice.span(0, Math.PI * 2),
          dist: planet.radius + dice.span(14, 42),
          revealed: false,
          collected: false,
          isCache: false,
        });
      }
    }

    // Each system's survey cache: the leg target. Big, rare, worth the trip.
    const firstPlanet = planets.find((pl) => pl.system === s);
    if (firstPlanet) {
      deposits.push({
        id: deposits.length,
        planetId: firstPlanet.id,
        ore: { name: 'Survey cache', color: '#ffd94d', value: CACHE_VALUE, rare: true },
        amount: CACHE_TONNES,
        angle: dice.span(0, Math.PI * 2),
        dist: firstPlanet.radius + 30,
        revealed: false,
        collected: false,
        isCache: true,
        leg: s,
      });
    }
  }

  // 128 named sectors spread over the region.
  const sectors = [];
  for (let i = 0; i < 128; i++) {
    sectors.push({
      index: i,
      name: nameSector(dice, i),
      x: dice.span(120, WORLD_W - 120),
      y: dice.span(120, WORLD_H - 120),
      visited: false,
    });
  }

  for (let i = 0; i < 26; i++) {
    asteroids.push({
      x: dice.span(150, WORLD_W - 150),
      y: dice.span(150, WORLD_H - 150),
      r: dice.span(10, 26),
      vx: dice.span(-14, 14),
      vy: dice.span(-14, 14),
      rot: dice.span(0, Math.PI * 2),
      rotSpeed: dice.span(-0.4, 0.4),
      seed: dice.span(0, 100),
    });
  }

  // One derelict wreck every two legs: a discovery that forces a choice.
  for (let w = 0; w < 10; w++) {
    const planet = planets[(w * 2 + 1) % planets.length];
    wrecks.push({
      id: w,
      planetId: planet.id,
      leg: w * 2,
      angle: dice.span(0, Math.PI * 2),
      dist: planet.radius + dice.span(60, 110),
      revealed: false,
      resolved: false,
      choice: null,
    });
  }

  // Home station sits in system 0, beside its star.
  const home = systems[0];
  const station = {
    x: home.x + 150,
    y: home.y - 90,
    radius: 34,
    name: 'Waystation Tern',
  };

  return { seed, systems, planets, deposits, wrecks, asteroids, stars, sectors, station };
}

export function legTargetPlanet(region, legIndex) {
  const inSystem = region.planets.filter((p) => p.system === legIndex % LEGS);
  return inSystem[0] || region.planets[0];
}

export function legCacheDeposit(region, legIndex) {
  return region.deposits.find((d) => d.isCache && d.leg === legIndex % LEGS);
}

// The route lane for a leg: station, then the two planets closest to the
// straight line home-to-target (the slingshot stepping stones), then target.
// Drawn dashed on the map so the region reads as a route, not dots.
export function laneForLeg(region, legIndex) {
  const target = legTargetPlanet(region, legIndex);
  const home = region.station;
  const dx = target.x - home.x;
  const dy = target.y - home.y;
  const len2 = dx * dx + dy * dy || 1;
  const scored = region.planets
    .filter((p) => p.id !== target.id)
    .map((p) => {
      const t = Math.max(0, Math.min(1, ((p.x - home.x) * dx + (p.y - home.y) * dy) / len2));
      const px = home.x + dx * t;
      const py = home.y + dy * t;
      return { planet: p, off: Math.hypot(p.x - px, p.y - py), along: t };
    })
    .filter((s) => s.along > 0.08 && s.along < 0.95 && s.off < 700)
    .sort((a, b) => a.along - b.along)
    .slice(0, 2);
  const points = [{ x: home.x, y: home.y }];
  for (const s of scored) points.push({ x: s.planet.x, y: s.planet.y });
  points.push({ x: target.x, y: target.y });
  return points;
}
