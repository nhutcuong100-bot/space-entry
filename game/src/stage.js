// stage.js — deterministic staged scenes for the screenshots.
// Each shot sets up one frozen frame of the real game code: same render,
// same HUD, a chosen moment. ?shot=route|slingshot|wreck|complete&seed=N

import { legTargetPlanet, legCacheDeposit, laneForLeg } from './chart.js';
import { FIND_TALES } from './tuning.js';

function parkNearPlanet(state, planet, dist, angle) {
  const vessel = state.vessel;
  vessel.x = planet.x + Math.cos(angle) * dist;
  vessel.y = planet.y + Math.sin(angle) * dist;
  vessel.vx = Math.cos(angle + 1.2) * 190;
  vessel.vy = Math.sin(angle + 1.2) * 190;
  vessel.angle = Math.atan2(vessel.vy, vessel.vx);
  vessel.trail = [];
  for (let i = 0; i < 26; i++) {
    vessel.trail.push({
      x: vessel.x - vessel.vx * i * 0.045,
      y: vessel.y - vessel.vy * i * 0.045,
      a: 0.55 * (1 - i / 26),
    });
  }
}

function stageCommon(state, legIndex, route) {
  state.mode = 'playing';
  state.frozen = true;
  state.leg.index = legIndex;
  state.leg.targetPlanet = legTargetPlanet(state.region, legIndex);
  state.leg.route = route;
  state.leg.par = 150 * (route === 'chain' ? 1.6 : 0.6);
  state.leg.phase = 'SCAN THE TARGET';
  state.leg.elapsed = 0;
  state.lane = laneForLeg(state.region, legIndex);
}

export function stageShot(state, shot) {
  const region = state.region;
  const vessel = state.vessel;

  if (shot === 'route') {
    state.mode = 'route';
    state.frozen = true;
    state.time = 12;
    state.leg.index = 6;
    state.leg.targetPlanet = legTargetPlanet(region, 6);
    state.leg.phase = 'PICK YOUR ROUTE';
    state.leg.elapsed = 0;
    state.leg.par = 150;
    state.lane = laneForLeg(region, 6);
    vessel.credits = 1250;
    vessel.holdMass = 240;
    vessel.charge = 82;
    vessel.fuel = 64;
    vessel.hull = 92;
    state.medals.push('Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer');
    state.stats.discoveries = 14;
    state.stats.collected = 812;
    state.stats.slingshots = 9;
    state.stats.sectorsVisited = 41;
    const target = state.leg.targetPlanet;
    parkNearPlanet(state, target, target.radius + 400, -2.2);
    vessel.thrusting = false;
    state.nearStation = false;
    state.nearestSector = region.sectors[41];
    state.ledger.entries = [
      { t: '12:34', text: 'DISCOVERED Xenocrystals ×34 on Glassmere', kind: 'find' },
      { t: '12:21', text: 'Slingshot past Emberfall: +38 scan charge', kind: 'good' },
      { t: '11:58', text: 'Banked 240 t at Waystation Tern: +2,880 CR', kind: 'good' },
      { t: '11:40', text: 'DISCOVERED a signal repeating prime numbers', kind: 'find' },
      { t: '11:12', text: 'Survey cache secured in Halcyon Drift', kind: 'find' },
      { t: '10:47', text: 'Leg 6 complete — medal: Swift, Full Hold', kind: 'good' },
      { t: '10:31', text: 'Scanned Pale Meridian: 3 deposits revealed', kind: 'info' },
      { t: '10:05', text: 'Expedition launched from Waystation Tern', kind: 'info' },
    ];
    state.ui.message = { text: 'LEG 7 — PICK YOUR ROUTE: FUEL IS BOUGHT, GRAVITY IS FREE', until: 9999, color: '#ffd94d' };
    return;
  }

  if (shot === 'slingshot') {
    stageCommon(state, 2, 'chain');
    state.time = 402;
    state.leg.elapsed = 61;
    vessel.credits = 480;
    vessel.holdMass = 95;
    vessel.charge = 47;
    vessel.fuel = 71;
    vessel.hull = 100;
    state.medals.push('Swift', 'Full Hold');
    state.stats.discoveries = 5;
    state.stats.slingshots = 4;
    state.stats.sectorsVisited = 12;
    const target = state.leg.targetPlanet;
    parkNearPlanet(state, target, target.radius + 155, 0.9);
    vessel.slinging = true;
    vessel.slingPlanet = target;
    vessel.slingGain = 26;
    vessel.thrusting = true;
    state.nearestSector = region.sectors[12];
    state.ledger.entries = [
      { t: '06:42', text: 'Slingshot past Thalassa Deep: +26 charge', kind: 'good' },
      { t: '06:31', text: 'Fuel 71% — route to Tern still open', kind: 'warn' },
      { t: '06:12', text: 'DISCOVERED fossil reefs under a methane sea', kind: 'find' },
      { t: '05:58', text: 'Scanned Emberfall: 2 deposits revealed', kind: 'info' },
    ];
    state.ui.message = { text: 'GRAVITY CHAIN — HOLD THE ARC, CHARGE ×2, FUEL −5', until: 9999, color: '#7fe7ff' };
    return;
  }

  if (shot === 'wreck') {
    stageCommon(state, 3, 'burn');
    state.time = 521;
    state.leg.elapsed = 88;
    state.leg.phase = 'COLLECT THE CACHE';
    vessel.credits = 860;
    vessel.holdMass = 150;
    vessel.charge = 55;
    vessel.fuel = 58;
    vessel.hull = 88;
    state.medals.push('Swift', 'Full Hold', 'Pristine', 'First Light');
    state.stats.discoveries = 9;
    state.stats.slingshots = 6;
    state.stats.sectorsVisited = 23;
    const target = state.leg.targetPlanet;
    parkNearPlanet(state, target, target.radius + 150, 2.4);
    vessel.thrusting = false;
    state.survey.pulse = { x: vessel.x, y: vessel.y, r: 330, maxR: 460, t: 0.55 };
    for (const d of region.deposits) {
      if (d.planetId === target.id) d.revealed = true;
    }
    const cache = legCacheDeposit(region, 3);
    if (cache) cache.revealed = true;
    const wreck = region.wrecks.find((w) => w.leg === 2);
    if (wreck) {
      wreck.revealed = true;
      state.nearWreck = wreck;
    }
    state.nearestSector = region.sectors[23];
    state.ledger.entries = [
      { t: '08:41', text: 'DISCOVERED Xenocrystals ×34 on Glassmere', kind: 'find' },
      { t: '08:41', text: 'DISCOVERED a survey cache — bank it at Tern', kind: 'find' },
      { t: '08:40', text: 'Scan fired — 3 deposits revealed', kind: 'info' },
      { t: '08:12', text: 'Slingshot past Pale Meridian: +31 charge', kind: 'good' },
    ];
    state.ui.message = { text: `DISCOVERY: ${FIND_TALES[0].toUpperCase()}`, until: 9999, color: '#ffd94d' };
    return;
  }

  if (shot === 'complete') {
    state.mode = 'complete';
    state.frozen = true;
    state.time = 2847;
    state.leg.index = 19;
    vessel.credits = 18420;
    vessel.holdMass = 0;
    vessel.charge = 100;
    vessel.fuel = 100;
    vessel.hull = 100;
    state.stats.discoveries = 41;
    state.stats.collected = 4860;
    state.stats.slingshots = 37;
    state.stats.sectorsVisited = 128;
    state.survey.scansFired = 52;
    state.medals.push(
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
      'Swift', 'Full Hold', 'Pristine', 'First Light', 'Rich Vein', 'Cartographer',
    );
    const home = region.planets[0];
    parkNearPlanet(state, home, home.radius + 120, -1.2);
    state.nearestSector = region.sectors[127];
    state.ledger.entries = [
      { t: '47:27', text: 'LEG 20 COMPLETE — expedition complete!', kind: 'good' },
      { t: '47:10', text: 'Banked 300 t at Waystation Tern: +9,400 CR', kind: 'good' },
      { t: '46:52', text: 'DISCOVERED ruins older than any chart', kind: 'find' },
      { t: '46:31', text: 'Medal earned: Cartographer — Wrenwood mapped', kind: 'good' },
    ];
    state.ui.message = null;
    return;
  }
}

export function applyShotFromUrl(state) {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return false;
  stageShot(state, shot);
  return true;
}
