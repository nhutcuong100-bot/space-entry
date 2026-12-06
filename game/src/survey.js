// survey.js — the survey loop: scan, collect, bank, refuel, repair, and the
// derelict choice. One job: turn what the ship finds into credits, and make
// every service at the station cost credits, so fuel is a real decision.

import {
  SCAN_PRICE, SCAN_REACH, HOLD_CAP, REFUEL_PRICE, REPAIR_PRICE,
  SALVAGE_CREDITS, SALVAGE_HULL_COST, BEACON_CREDITS,
} from './tuning.js';

export function makeSurvey() {
  return { pulse: null, cooldown: 0, scansFired: 0 };
}

// Fire a scan. Returns what it revealed, or null when it cannot fire.
export function fireScan(survey, vessel, region) {
  if (survey.cooldown > 0 || vessel.charge < SCAN_PRICE) return null;
  vessel.charge -= SCAN_PRICE;
  survey.cooldown = 0.9;
  survey.scansFired += 1;
  survey.pulse = { x: vessel.x, y: vessel.y, r: 12, maxR: SCAN_REACH, t: 0 };
  const found = [];
  for (const deposit of region.deposits) {
    if (deposit.revealed || deposit.collected) continue;
    const planet = region.planets[deposit.planetId];
    const dx = planet.x + Math.cos(deposit.angle) * deposit.dist - vessel.x;
    const dy = planet.y + Math.sin(deposit.angle) * deposit.dist - vessel.y;
    if (Math.hypot(dx, dy) <= SCAN_REACH) {
      deposit.revealed = true;
      found.push({ kind: 'deposit', deposit });
    }
  }
  for (const wreck of region.wrecks) {
    if (wreck.revealed || wreck.resolved) continue;
    const planet = region.planets[wreck.planetId];
    const wx = planet.x + Math.cos(wreck.angle) * wreck.dist;
    const wy = planet.y + Math.sin(wreck.angle) * wreck.dist;
    if (Math.hypot(wx - vessel.x, wy - vessel.y) <= SCAN_REACH) {
      wreck.revealed = true;
      found.push({ kind: 'wreck', wreck });
    }
  }
  return found;
}

export function updateSurvey(survey, dt) {
  if (survey.cooldown > 0) survey.cooldown -= dt;
  if (survey.pulse) {
    survey.pulse.t += dt;
    survey.pulse.r += 620 * dt;
    if (survey.pulse.r >= survey.pulse.maxR) survey.pulse = null;
  }
}

export function holdFree(vessel) {
  return HOLD_CAP - vessel.holdMass;
}

// Pick up a revealed deposit the ship flies over.
export function tryCollect(vessel, region) {
  for (const deposit of region.deposits) {
    if (!deposit.revealed || deposit.collected) continue;
    const planet = region.planets[deposit.planetId];
    const dx = planet.x + Math.cos(deposit.angle) * deposit.dist;
    const dy = planet.y + Math.sin(deposit.angle) * deposit.dist;
    if (Math.hypot(dx - vessel.x, dy - vessel.y) < 30) {
      if (vessel.holdMass + deposit.amount > HOLD_CAP) return { blocked: true, deposit };
      deposit.collected = true;
      vessel.holdMass += deposit.amount;
      vessel.hold.push(deposit);
      return { collected: true, deposit };
    }
  }
  return null;
}

// Bank everything at the station: cargo becomes credits. Fuel and hull are
// NOT restored here — the station sells those, and this is where credits go.
export function bankHold(vessel) {
  let credits = 0;
  let hadCache = false;
  for (const deposit of vessel.hold) {
    credits += deposit.amount * deposit.ore.value;
    if (deposit.isCache) hadCache = true;
  }
  credits += vessel.beaconBonus || 0;
  vessel.beaconBonus = 0;
  vessel.credits += credits;
  const bankedMass = vessel.holdMass;
  vessel.hold = [];
  vessel.holdMass = 0;
  return { credits, bankedMass, hadCache };
}

// Buy fuel at the station: as much as the credits cover, up to a full tank.
export function buyFuel(vessel) {
  if (vessel.fuel >= 100) return { bought: 0, cost: 0 };
  const want = Math.ceil(100 - vessel.fuel);
  const afford = Math.floor(vessel.credits / REFUEL_PRICE);
  const bought = Math.min(want, afford);
  if (bought <= 0) return { bought: 0, cost: 0 };
  const cost = bought * REFUEL_PRICE;
  vessel.credits -= cost;
  vessel.fuel = Math.min(100, vessel.fuel + bought);
  return { bought, cost };
}

// Buy hull repair at the station: as much as the credits cover.
export function buyRepair(vessel) {
  if (vessel.hull >= 100) return { bought: 0, cost: 0 };
  const want = Math.ceil(100 - vessel.hull);
  const afford = Math.floor(vessel.credits / REPAIR_PRICE);
  const bought = Math.min(want, afford);
  if (bought <= 0) return { bought: 0, cost: 0 };
  const cost = bought * REPAIR_PRICE;
  vessel.credits -= cost;
  vessel.hull = Math.min(100, vessel.hull + bought);
  return { bought, cost };
}

// The derelict choice: salvage pays now and costs hull; a beacon pays later
// and counts as a discovery. Returns a line for the log.
export function settleWreck(wreck, choice, vessel) {
  wreck.resolved = true;
  wreck.choice = choice;
  if (choice === 'salvage') {
    vessel.credits += SALVAGE_CREDITS;
    vessel.hull = Math.max(1, vessel.hull - SALVAGE_HULL_COST);
    return `Salvaged the wreck: +${SALVAGE_CREDITS} CR, hull −${SALVAGE_HULL_COST}%`;
  }
  vessel.beaconBonus = (vessel.beaconBonus || 0) + BEACON_CREDITS;
  return `Beacon left on the wreck: +${BEACON_CREDITS} CR when banked`;
}

// The nearest unresolved, revealed wreck within reach of the ship.
export function wreckInReach(vessel, region) {
  for (const wreck of region.wrecks) {
    if (!wreck.revealed || wreck.resolved) continue;
    const planet = region.planets[wreck.planetId];
    const wx = planet.x + Math.cos(wreck.angle) * wreck.dist;
    const wy = planet.y + Math.sin(wreck.angle) * wreck.dist;
    if (Math.hypot(wx - vessel.x, wy - vessel.y) < 60) return wreck;
  }
  return null;
}
