// vessel.js — the survey ship: thrust, turning, drift, gravity and the
// gravity slingshot that charges the scanner. One job: how the ship moves
// and what flying past a planet earns.

import {
  THRUST, TURN_RATE, DRAG, TOP_SPEED, BURN_RATE,
  SLING_MIN_SPEED, SLING_CHARGE, CHARGE_CAP,
} from './tuning.js';

export function makeVessel(x, y) {
  return {
    x, y, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: 100, hull: 100,
    holdMass: 0, hold: [], credits: 0,
    charge: 0, thrusting: false, braking: false,
    targetX: null, targetY: null, autopilot: false,
    slinging: false, slingPlanet: null, slingGain: 0,
    invulnerable: 0, trail: [],
  };
}

export function vesselSpeed(vessel) {
  return Math.hypot(vessel.vx, vessel.vy);
}

function clampTopSpeed(vessel) {
  const speed = vesselSpeed(vessel);
  if (speed > TOP_SPEED) {
    vessel.vx = (vessel.vx / speed) * TOP_SPEED;
    vessel.vy = (vessel.vy / speed) * TOP_SPEED;
  }
  return speed;
}

// Steer toward the autopilot target. Returns true when the target is reached.
function steerToTarget(vessel, dt, drive) {
  if (vessel.targetX === null || vessel.targetY === null) return false;
  const dx = vessel.targetX - vessel.x;
  const dy = vessel.targetY - vessel.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 42) {
    vessel.targetX = null;
    vessel.targetY = null;
    vessel.autopilot = false;
    return true;
  }
  const want = Math.atan2(dy, dx);
  let diff = want - vessel.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const turn = Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, diff));
  vessel.angle += turn;
  if (Math.abs(diff) < 0.45 && vessel.fuel > 0) {
    vessel.vx += Math.cos(vessel.angle) * THRUST * drive.thrust * dt;
    vessel.vy += Math.sin(vessel.angle) * THRUST * drive.thrust * dt;
    vessel.fuel = Math.max(0, vessel.fuel - BURN_RATE * drive.burn * dt);
    vessel.thrusting = true;
  }
  return false;
}

export function updateVessel(vessel, helm, region, dt, drive) {
  vessel.thrusting = false;
  vessel.braking = false;
  vessel.slinging = false;
  vessel.slingPlanet = null;
  vessel.slingGain = 0;

  const manual = helm.left || helm.right || helm.up || helm.down;
  if (manual) {
    vessel.autopilot = false;
    vessel.targetX = null;
    vessel.targetY = null;
  }
  if (helm.left) vessel.angle -= TURN_RATE * dt;
  if (helm.right) vessel.angle += TURN_RATE * dt;
  if (helm.up && vessel.fuel > 0) {
    vessel.vx += Math.cos(vessel.angle) * THRUST * drive.thrust * dt;
    vessel.vy += Math.sin(vessel.angle) * THRUST * drive.thrust * dt;
    vessel.fuel = Math.max(0, vessel.fuel - BURN_RATE * drive.burn * dt);
    vessel.thrusting = true;
  }
  if (helm.down) {
    vessel.vx *= Math.max(0, 1 - 2.2 * dt);
    vessel.vy *= Math.max(0, 1 - 2.2 * dt);
    vessel.braking = true;
  }
  if (vessel.autopilot) steerToTarget(vessel, dt, drive);

  // Gravity from nearby planets, and the slingshot that charges the scanner.
  // The route's charge factor multiplies the gain: the chain flies on gravity.
  for (const planet of region.planets) {
    const dx = planet.x - vessel.x;
    const dy = planet.y - vessel.y;
    const dist = Math.hypot(dx, dy);
    if (dist < planet.gravityRadius && dist > planet.radius + 4) {
      const pull = (planet.radius * 2600) / (dist * dist);
      vessel.vx += (dx / dist) * pull * dt;
      vessel.vy += (dy / dist) * pull * dt;
      const speed = vesselSpeed(vessel);
      if (speed > SLING_MIN_SPEED && dist < planet.radius * 2.1) {
        vessel.slinging = true;
        vessel.slingPlanet = planet;
        const gain = SLING_CHARGE * drive.charge * dt;
        vessel.charge = Math.min(CHARGE_CAP, vessel.charge + gain);
        vessel.slingGain += gain;
      }
    }
  }

  // Gentle drag so the ship settles instead of drifting forever.
  vessel.vx *= Math.max(0, 1 - DRAG * dt);
  vessel.vy *= Math.max(0, 1 - DRAG * dt);
  clampTopSpeed(vessel);

  vessel.x += vessel.vx * dt;
  vessel.y += vessel.vy * dt;
  vessel.x = Math.max(20, Math.min(region.bounds.w - 20, vessel.x));
  vessel.y = Math.max(20, Math.min(region.bounds.h - 20, vessel.y));
  if (vessel.x <= 20 || vessel.x >= region.bounds.w - 20) vessel.vx *= -0.4;
  if (vessel.y <= 20 || vessel.y >= region.bounds.h - 20) vessel.vy *= -0.4;

  if (vessel.invulnerable > 0) vessel.invulnerable -= dt;

  vessel.trail.push({ x: vessel.x, y: vessel.y, a: 0.55 });
  if (vessel.trail.length > 26) vessel.trail.shift();
  for (const t of vessel.trail) t.a *= Math.max(0, 1 - 1.6 * dt);
}

export function dockedAtStation(vessel, station) {
  const dist = Math.hypot(station.x - vessel.x, station.y - vessel.y);
  return dist < station.radius + 42 && vesselSpeed(vessel) < 70;
}
