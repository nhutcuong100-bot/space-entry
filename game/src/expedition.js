// expedition.js — the game loop and the expedition state machine.
// One job: own the state, advance it each frame, and hand it to the canvas.

import {
  CANVAS_W, CANVAS_H, WORLD_W, WORLD_H, SHIPS, PILOTS, LEGS,
  SCAN_PRICE, LEG_PAR_SECONDS, ROUTES, BONUS_PER_SECOND,
} from './tuning.js';
import { buildRegion, legTargetPlanet, laneForLeg } from './chart.js';
import { makeVessel, updateVessel, dockedAtStation } from './vessel.js';
import { makeSurvey, fireScan, updateSurvey, tryCollect, bankHold, buyFuel, buyRepair, settleWreck, wreckInReach } from './survey.js';
import { makeLedger, ledgerEntry } from './ledger.js';
import { makeHelm, consumeHelm } from './helm.js';
import { render, screenToWorld, SCAN_BUTTON, BANK_BUTTON, REFUEL_BUTTON, ROUTE_CARD_A, ROUTE_CARD_B, WRECK_SALVAGE, WRECK_BEACON } from './canvas.js';
import { applyShotFromUrl } from './stage.js';
import { makeDice } from './dice.js';

const params = new URLSearchParams(window.location.search);
const SEED = Number(params.get('seed') || 7);

function makeNebulae(dice) {
  const colors = [
    'rgba(90, 60, 160, 0.20)', 'rgba(40, 110, 140, 0.18)',
    'rgba(150, 60, 90, 0.16)', 'rgba(60, 90, 180, 0.16)',
  ];
  const out = [];
  for (let i = 0; i < 9; i++) {
    out.push({
      x: dice.span(0, WORLD_W),
      y: dice.span(0, WORLD_H),
      r: dice.span(220, 480),
      color: colors[i % colors.length],
    });
  }
  return out;
}

export function createState() {
  const region = buildRegion(SEED);
  const dice = makeDice(SEED + 101);
  const station = region.station;
  const state = {
    seed: SEED,
    time: 0,
    mode: 'title',
    frozen: false,
    region,
    nebulae: makeNebulae(dice),
    vessel: makeVessel(station.x + 70, station.y + 40),
    shipIndex: 0,
    pilotIndex: 0,
    survey: makeSurvey(),
    ledger: makeLedger(),
    medals: [],
    stats: { discoveries: 0, collected: 0, slingshots: 0, sectorsVisited: 0, scansFired: 0 },
    leg: {
      index: 0,
      targetPlanet: legTargetPlanet(region, 0),
      route: 'burn',
      par: LEG_PAR_SECONDS,
      phase: 'PICK YOUR ROUTE',
      elapsed: 0,
      damage: 0,
      scans: 0,
      rareCollected: false,
      cacheCollected: false,
    },
    lane: laneForLeg(region, 0),
    nearStation: false,
    nearWreck: null,
    nearestSector: null,
    ui: { message: null },
    wasSlinging: false,
  };
  state.region.bounds = { w: WORLD_W, h: WORLD_H };
  return state;
}

function setMessage(state, text, color = '#7fe7ff', seconds = 4) {
  state.ui.message = { text, color, until: state.time + seconds };
}

function awardMedals(state) {
  const leg = state.leg;
  const earned = [];
  const targetSystem = leg.targetPlanet.system;
  const systemDeposits = state.region.deposits.filter((d) => {
    const p = state.region.planets[d.planetId];
    return p.system === targetSystem;
  });
  const allRevealed = systemDeposits.every((d) => d.revealed || d.collected);
  if (leg.elapsed <= leg.par) earned.push('Swift');
  if (state.lastBankedMass >= 250) earned.push('Full Hold');
  if (leg.damage === 0) earned.push('Pristine');
  if (leg.scans === 1) earned.push('First Light');
  if (leg.rareCollected) earned.push('Rich Vein');
  if (allRevealed) earned.push('Cartographer');
  for (const m of earned) {
    if (!state.medals.includes(`${m} L${leg.index + 1}`)) {
      state.medals.push(`${m} L${leg.index + 1}`);
    }
  }
  return earned;
}

function startLeg(state, index) {
  state.leg.index = index;
  state.leg.targetPlanet = legTargetPlanet(state.region, index);
  state.leg.route = 'burn';
  state.leg.par = LEG_PAR_SECONDS;
  state.leg.phase = 'PICK YOUR ROUTE';
  state.leg.elapsed = 0;
  state.leg.damage = 0;
  state.leg.scans = 0;
  state.leg.rareCollected = false;
  state.leg.cacheCollected = false;
  state.lane = laneForLeg(state.region, index);
  state.mode = 'route';
  ledgerEntry(state.ledger, state.time, `Leg ${index + 1}: survey ${state.leg.targetPlanet.name} in ${state.region.systems[state.leg.targetPlanet.system].name}`, 'info');
}

function pickRoute(state, key) {
  const route = key === 'chain' ? ROUTES.chain : ROUTES.burn;
  state.leg.route = route.key;
  state.leg.par = LEG_PAR_SECONDS * route.parFactor;
  state.leg.phase = 'SCAN THE TARGET';
  state.mode = 'playing';
  ledgerEntry(state.ledger, state.time, `Route ${route.label}: fuel ~−${route.fuelCost}, par ${Math.round(state.leg.par)}s, charge ×${route.chargeFactor}`, 'info');
  setMessage(state, `ROUTE ${route.label} — PAR ${Math.round(state.leg.par)}s · SWIFT BONUS TICKING`, '#ffd94d', 4);
}

function completeLeg(state) {
  const earned = awardMedals(state);
  const legNo = state.leg.index + 1;
  ledgerEntry(state.ledger, state.time, `Leg ${legNo} complete — medal${earned.length === 1 ? '' : 's'}: ${earned.join(', ') || 'none'}`, 'good');
  setMessage(state, `LEG ${legNo} COMPLETE — ${earned.join(' · ') || 'NO MEDAL'}`, '#ffd94d', 5);
  if (legNo >= LEGS) {
    state.mode = 'complete';
    ledgerEntry(state.ledger, state.time, 'EXPEDITION COMPLETE — all 20 legs surveyed', 'good');
    return;
  }
  startLeg(state, legNo);
}

function doScan(state) {
  const found = fireScan(state.survey, state.vessel, state.region);
  if (found === null) {
    if (state.vessel.charge < SCAN_PRICE) {
      setMessage(state, 'SCANNER NEEDS CHARGE — SLING PAST A PLANET', '#ff9d8a', 3);
    }
    return;
  }
  state.leg.scans += 1;
  state.stats.scansFired += 1;
  const deposits = found.filter((f) => f.kind === 'deposit').map((f) => f.deposit);
  const wrecks = found.filter((f) => f.kind === 'wreck').map((f) => f.wreck);
  state.stats.discoveries += deposits.length;
  if (deposits.length === 0 && wrecks.length === 0) {
    ledgerEntry(state.ledger, state.time, 'Scan fired — nothing new in range', 'info');
    setMessage(state, 'SCAN: NOTHING NEW IN RANGE', '#c9d6f2', 3);
    return;
  }
  for (const d of deposits) {
    const planet = state.region.planets[d.planetId];
    ledgerEntry(state.ledger, state.time, `DISCOVERED ${d.ore.name} ×${d.amount} on ${planet.name}`, 'find');
  }
  for (const w of wrecks) {
    const planet = state.region.planets[w.planetId];
    ledgerEntry(state.ledger, state.time, `DERELICT FOUND near ${planet.name} — fly close to choose`, 'find');
    state.stats.discoveries += 1;
  }
  const first = deposits[0];
  if (first) {
    const planet = state.region.planets[first.planetId];
    setMessage(state, `DISCOVERY: ${first.ore.name.toUpperCase()} ×${first.amount} ON ${planet.name.toUpperCase()}`, '#ffd94d', 4);
  } else {
    setMessage(state, 'DERELICT FOUND — FLY CLOSE TO CHOOSE', '#ff9de2', 4);
  }
  const cache = deposits.find((d) => d.isCache);
  if (cache) {
    state.leg.phase = 'COLLECT THE CACHE';
    ledgerEntry(state.ledger, state.time, 'Survey cache found — collect it, then bank at Tern', 'info');
  } else if (state.leg.phase === 'SCAN THE TARGET') {
    const targetDeposits = state.region.deposits.filter((d) => d.planetId === state.leg.targetPlanet.id);
    if (targetDeposits.some((d) => d.revealed)) state.leg.phase = 'COLLECT THE CACHE';
  }
}

function doBank(state) {
  if (!state.nearStation) return;
  if (state.vessel.holdMass === 0) {
    setMessage(state, 'HOLD IS EMPTY — NOTHING TO BANK', '#c9d6f2', 3);
    return;
  }
  const result = bankHold(state.vessel);
  state.lastBankedMass = result.bankedMass;
  state.stats.collected += result.bankedMass;
  let line = `Banked ${result.bankedMass} t at Waystation Tern: +${result.credits.toLocaleString('en-US')} CR`;
  if (result.hadCache) {
    const bonus = Math.max(0, Math.round((state.leg.par - state.leg.elapsed) * BONUS_PER_SECOND));
    if (bonus > 0) {
      state.vessel.credits += bonus;
      line += ` + SWIFT BONUS ${bonus.toLocaleString('en-US')} CR`;
    }
  }
  ledgerEntry(state.ledger, state.time, line, 'good');
  setMessage(state, `BANKED ${result.bankedMass} t — +${result.credits.toLocaleString('en-US')} CR`, '#8aff9e', 4);
  if (result.hadCache) {
    state.leg.cacheCollected = true;
    completeLeg(state);
  }
}

function doService(state) {
  if (!state.nearStation) return;
  const fuel = buyFuel(state.vessel);
  const repair = buyRepair(state.vessel);
  if (fuel.bought === 0 && repair.bought === 0) {
    setMessage(state, state.vessel.credits < 2 ? 'NOT ENOUGH CREDITS TO SERVICE — BANK CARGO FIRST' : 'TANK FULL, HULL SOUND — NOTHING TO SERVICE', '#c9d6f2', 3);
    return;
  }
  const parts = [];
  if (fuel.bought > 0) parts.push(`fuel +${fuel.bought}% for ${fuel.cost} CR`);
  if (repair.bought > 0) parts.push(`hull +${repair.bought}% for ${repair.cost} CR`);
  ledgerEntry(state.ledger, state.time, `Serviced at Tern: ${parts.join(', ')}`, 'info');
  setMessage(state, `SERVICED — ${parts.join(' · ').toUpperCase()}`, '#8aff9e', 4);
}

function doWreckChoice(state, choice) {
  const wreck = state.nearWreck;
  if (!wreck) return;
  const line = settleWreck(wreck, choice === 1 ? 'salvage' : 'beacon', state.vessel);
  if (choice === 2) state.stats.discoveries += 1;
  ledgerEntry(state.ledger, state.time, line, choice === 1 ? 'warn' : 'good');
  setMessage(state, line.toUpperCase(), choice === 1 ? '#ff9d8a' : '#8aff9e', 4);
  state.nearWreck = null;
}

function updatePlaying(state, helm, edges, dt) {
  const vessel = state.vessel;
  state.time += dt;
  state.leg.elapsed += dt;

  for (const planet of state.region.planets) {
    planet.orbitAngle += planet.orbitSpeed * dt;
    const system = state.region.systems[planet.system];
    planet.x = system.x + Math.cos(planet.orbitAngle) * planet.orbitRadius;
    planet.y = system.y + Math.sin(planet.orbitAngle) * planet.orbitRadius;
  }
  for (const a of state.region.asteroids) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.rot += a.rotSpeed * dt;
    if (a.x < 40) a.x = WORLD_W - 40;
    if (a.x > WORLD_W - 40) a.x = 40;
    if (a.y < 40) a.y = WORLD_H - 40;
    if (a.y > WORLD_H - 40) a.y = 40;
  }

  const route = ROUTES[state.leg.route];
  const drive = {
    thrust: state.leg.route === 'burn' ? 1.5 : 1,
    burn: state.leg.route === 'burn' ? 2.2 : 1,
    charge: route.chargeFactor,
  };
  updateVessel(vessel, helm, state.region, dt, drive);
  if (vessel.slinging && !state.wasSlinging) {
    state.stats.slingshots += 1;
  }
  state.wasSlinging = vessel.slinging;
  updateSurvey(state.survey, dt);

  if (vessel.invulnerable <= 0) {
    for (const a of state.region.asteroids) {
      if (Math.hypot(a.x - vessel.x, a.y - vessel.y) < a.r + 12) {
        vessel.hull -= 8;
        state.leg.damage += 8;
        vessel.invulnerable = 1.2;
        vessel.vx *= -0.5;
        vessel.vy *= -0.5;
        ledgerEntry(state.ledger, state.time, 'Asteroid strike — hull −8%', 'warn');
        setMessage(state, 'ASTEROID STRIKE — HULL −8%', '#ff9d8a', 3);
        break;
      }
    }
  }
  if (vessel.hull <= 0) {
    state.mode = 'failed';
    ledgerEntry(state.ledger, state.time, 'Hull breach — expedition failed', 'warn');
    return;
  }

  for (const planet of state.region.planets) {
    const dist = Math.hypot(planet.x - vessel.x, planet.y - vessel.y);
    if (dist < planet.radius + 10) {
      const nx = (vessel.x - planet.x) / dist;
      const ny = (vessel.y - planet.y) / dist;
      vessel.x = planet.x + nx * (planet.radius + 10);
      vessel.y = planet.y + ny * (planet.radius + 10);
      const dot = vessel.vx * nx + vessel.vy * ny;
      if (dot < 0) {
        vessel.vx -= 2 * dot * nx;
        vessel.vy -= 2 * dot * ny;
        vessel.vx *= 0.6;
        vessel.vy *= 0.6;
      }
    }
  }

  const pickup = tryCollect(vessel, state.region);
  if (pickup && pickup.collected) {
    const d = pickup.deposit;
    const planet = state.region.planets[d.planetId];
    if (d.ore.rare) state.leg.rareCollected = true;
    if (d.isCache) state.leg.cacheCollected = true;
    ledgerEntry(state.ledger, state.time, `Collected ${d.ore.name} ×${d.amount} near ${planet.name}`, 'info');
    setMessage(state, `COLLECTED ${d.ore.name.toUpperCase()} ×${d.amount}`, '#8aff9e', 3);
    if (d.isCache) state.leg.phase = 'BANK THE CACHE';
  } else if (pickup && pickup.blocked) {
    setMessage(state, 'HOLD FULL — BANK AT WAYSTATION TERN', '#ff9d8a', 3);
  }

  let nearest = null;
  let nearestDist = Infinity;
  for (const sector of state.region.sectors) {
    const dist = Math.hypot(sector.x - vessel.x, sector.y - vessel.y);
    if (dist < nearestDist) {
      nearestDist = dist;
      nearest = sector;
    }
    if (!sector.visited && dist < 220) {
      sector.visited = true;
      state.stats.sectorsVisited += 1;
      ledgerEntry(state.ledger, state.time, `Entered ${sector.name}`, 'info');
    }
  }
  state.nearestSector = nearest;

  state.nearStation = dockedAtStation(vessel, state.region.station);
  state.nearWreck = wreckInReach(vessel, state.region);
  if (edges.bank) doBank(state);
  if (edges.refuel) doService(state);
  if (edges.scan) doScan(state);
  if (edges.choice === 1 || edges.choice === 2) {
    if (state.nearWreck) doWreckChoice(state, edges.choice);
  }

  if (edges.click) {
    const c = edges.click;
    if (c.x >= SCAN_BUTTON.x && c.x <= SCAN_BUTTON.x + SCAN_BUTTON.w
      && c.y >= SCAN_BUTTON.y && c.y <= SCAN_BUTTON.y + SCAN_BUTTON.h) {
      doScan(state);
    } else if (c.x >= BANK_BUTTON.x && c.x <= BANK_BUTTON.x + BANK_BUTTON.w
      && c.y >= BANK_BUTTON.y && c.y <= BANK_BUTTON.y + BANK_BUTTON.h) {
      doBank(state);
    } else if (c.x >= REFUEL_BUTTON.x && c.x <= REFUEL_BUTTON.x + REFUEL_BUTTON.w
      && c.y >= REFUEL_BUTTON.y && c.y <= REFUEL_BUTTON.y + REFUEL_BUTTON.h) {
      doService(state);
    } else if (state.nearWreck
      && c.x >= WRECK_SALVAGE.x && c.x <= WRECK_SALVAGE.x + WRECK_SALVAGE.w
      && c.y >= WRECK_SALVAGE.y && c.y <= WRECK_SALVAGE.y + WRECK_SALVAGE.h) {
      doWreckChoice(state, 1);
    } else if (state.nearWreck
      && c.x >= WRECK_BEACON.x && c.x <= WRECK_BEACON.x + WRECK_BEACON.w
      && c.y >= WRECK_BEACON.y && c.y <= WRECK_BEACON.y + WRECK_BEACON.h) {
      doWreckChoice(state, 2);
    } else if (c.y < 688 && c.x < 884) {
      const w = screenToWorld(state, c.x, c.y);
      vessel.targetX = w.x;
      vessel.targetY = w.y;
      vessel.autopilot = true;
    }
  }
}

function resetExpedition(state) {
  const fresh = createState();
  fresh.shipIndex = state.shipIndex;
  fresh.pilotIndex = state.pilotIndex;
  Object.keys(state).forEach((k) => delete state[k]);
  Object.assign(state, fresh);
  startLeg(state, 0);
  ledgerEntry(state.ledger, state.time, `Expedition launched — ${SHIPS[state.shipIndex]}, pilot ${PILOTS[state.pilotIndex]}`, 'info');
}

function main() {
  const canvas = document.getElementById('game');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext('2d');
  const helm = makeHelm(canvas);
  let state = createState();

  const staged = applyShotFromUrl(state);
  window.__slingshotSurvey = { getState: () => state };
  window.__shotReady = false;
  window.addEventListener('error', (e) => {
    document.title = `PAGEERROR: ${e.message}`;
  });
  if (!staged) {
    ledgerEntry(state.ledger, 0, 'Welcome aboard — press ENTER to launch', 'info');
  }

  let last = performance.now();
  let painted = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const edges = consumeHelm(helm);

    if (edges.restart && (state.mode === 'complete' || state.mode === 'failed' || state.mode === 'playing' || state.mode === 'paused' || state.mode === 'route')) {
      resetExpedition(state);
    }

    if (!state.frozen) {
      if (state.mode === 'title') {
        state.time += dt;
        for (const planet of state.region.planets) {
          planet.orbitAngle += planet.orbitSpeed * dt;
          const system = state.region.systems[planet.system];
          planet.x = system.x + Math.cos(planet.orbitAngle) * planet.orbitRadius;
          planet.y = system.y + Math.sin(planet.orbitAngle) * planet.orbitRadius;
        }
        if (edges.shipCycle) state.shipIndex = (state.shipIndex + 1) % SHIPS.length;
        if (edges.launch || edges.click) {
          ledgerEntry(state.ledger, state.time, `Expedition launched — ${SHIPS[state.shipIndex]}, pilot ${PILOTS[state.pilotIndex]}`, 'info');
          startLeg(state, 0);
        }
      } else if (state.mode === 'route') {
        state.time += dt;
        // Docked between legs, the station still serves: bank and service
        // stay available while the route is being picked.
        if (edges.bank) doBank(state);
        if (edges.refuel) doService(state);
        if (edges.choice === 1) pickRoute(state, 'burn');
        else if (edges.choice === 2) pickRoute(state, 'chain');
        else if (edges.click) {
          const c = edges.click;
          if (c.x >= SCAN_BUTTON.x && c.x <= SCAN_BUTTON.x + SCAN_BUTTON.w
            && c.y >= SCAN_BUTTON.y && c.y <= SCAN_BUTTON.y + SCAN_BUTTON.h) {
            setMessage(state, 'PICK A ROUTE FIRST — THEN SCAN', '#c9d6f2', 3);
          } else if (c.x >= BANK_BUTTON.x && c.x <= BANK_BUTTON.x + BANK_BUTTON.w
            && c.y >= BANK_BUTTON.y && c.y <= BANK_BUTTON.y + BANK_BUTTON.h) {
            doBank(state);
          } else if (c.x >= REFUEL_BUTTON.x && c.x <= REFUEL_BUTTON.x + REFUEL_BUTTON.w
            && c.y >= REFUEL_BUTTON.y && c.y <= REFUEL_BUTTON.y + REFUEL_BUTTON.h) {
            doService(state);
          } else if (c.x >= ROUTE_CARD_A.x && c.x <= ROUTE_CARD_A.x + ROUTE_CARD_A.w
            && c.y >= ROUTE_CARD_A.y && c.y <= ROUTE_CARD_A.y + ROUTE_CARD_A.h) pickRoute(state, 'burn');
          else if (c.x >= ROUTE_CARD_B.x && c.x <= ROUTE_CARD_B.x + ROUTE_CARD_B.w
            && c.y >= ROUTE_CARD_B.y && c.y <= ROUTE_CARD_B.y + ROUTE_CARD_B.h) pickRoute(state, 'chain');
        }
      } else if (state.mode === 'playing') {
        if (edges.pause) {
          state.mode = 'paused';
        } else {
          updatePlaying(state, helm, edges, dt);
        }
      } else if (state.mode === 'paused') {
        if (edges.pause) state.mode = 'playing';
      } else if (state.mode === 'complete' || state.mode === 'failed') {
        state.time += dt;
      }
    }

    render(ctx, state);
    if (!painted) {
      painted = true;
      window.__shotReady = true;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main();
