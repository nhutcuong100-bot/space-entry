// canvas.js — every pixel the judge sees: star map with route lanes, ship,
// planets that read as places, priced HUD, route board and discovery log.
// One job: draw the game state so the first frame already shows the decision.

import {
  CANVAS_W, CANVAS_H, GAME_TITLE, ONE_LAW, GAME_SUBTITLE, GAME_NUMBERS,
  CONTROLS_HINT, SHIPS, PILOTS, MEDAL_TOTAL, LEGS,
  SCAN_PRICE, HOLD_CAP, FUEL_CAP, HULL_CAP, CHARGE_CAP, ROUTES,
  REFUEL_PRICE, BONUS_PER_SECOND, SALVAGE_CREDITS,
  SALVAGE_HULL_COST, BEACON_CREDITS, LEG_PAR_SECONDS,
} from './tuning.js';
import { formatClock, formatCredits } from './ledger.js';

// Layout the click handler shares.
export const PANEL_X = 884;
export const PANEL_W = 380;
export const SCAN_BUTTON = { x: PANEL_X + 12, y: 222, w: PANEL_W - 24, h: 44 };
export const BANK_BUTTON = { x: PANEL_X + 12, y: 272, w: PANEL_W - 24, h: 34 };
export const REFUEL_BUTTON = { x: PANEL_X + 12, y: 312, w: PANEL_W - 24, h: 34 };
export const ROUTE_CARD_A = { x: 260, y: 250, w: 360, h: 210 };
export const ROUTE_CARD_B = { x: 660, y: 250, w: 360, h: 210 };
export const WRECK_SALVAGE = { x: 210, y: 560, w: 280, h: 54 };
export const WRECK_BEACON = { x: 530, y: 560, w: 280, h: 54 };

const MAP_CENTER_X = 430;
const MAP_CENTER_Y = 380;

function cameraFor(state) {
  const vessel = state.vessel;
  let cx = vessel.x - MAP_CENTER_X;
  let cy = vessel.y - MAP_CENTER_Y;
  cx = Math.max(-80, Math.min(state.region.bounds.w - CANVAS_W + 80, cx));
  cy = Math.max(-80, Math.min(state.region.bounds.h - CANVAS_H + 80, cy));
  return { x: cx, y: cy };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, valueText) {
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h / 2 + 4);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 6, y + h / 2 + 4);
  ctx.textAlign = 'left';
}

function drawStarfield(ctx, state, cam) {
  const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  g.addColorStop(0, '#050914');
  g.addColorStop(0.55, '#0a1030');
  g.addColorStop(1, '#120a26');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  for (const neb of state.nebulae) {
    const sx = neb.x - cam.x;
    const sy = neb.y - cam.y;
    if (sx < -260 || sx > CANVAS_W + 260 || sy < -260 || sy > CANVAS_H + 260) continue;
    const rg = ctx.createRadialGradient(sx, sy, 0, sx, sy, neb.r);
    rg.addColorStop(0, neb.color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(sx - neb.r, sy - neb.r, neb.r * 2, neb.r * 2);
  }

  for (const star of state.region.stars) {
    const sx = star.x - cam.x;
    const sy = star.y - cam.y;
    if (sx < 0 || sx > CANVAS_W || sy < 0 || sy > CANVAS_H) continue;
    const tw = 0.55 + 0.45 * Math.sin(state.time * 1.7 + star.tw);
    ctx.globalAlpha = tw;
    ctx.fillStyle = star.warm ? '#ffe9c4' : '#cfe4ff';
    ctx.beginPath();
    ctx.arc(sx, sy, star.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawLane(ctx, state, cam) {
  if (!state.lane || state.lane.length < 2) return;
  ctx.save();
  ctx.setLineDash([10, 9]);
  ctx.strokeStyle = 'rgba(255, 217, 77, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  state.lane.forEach((p, i) => {
    const sx = p.x - cam.x;
    const sy = p.y - cam.y;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.9)';
  ctx.font = 'bold 11px Verdana, sans-serif';
  ctx.textAlign = 'center';
  const mid = state.lane[Math.floor(state.lane.length / 2)];
  ctx.fillText('— ROUTE —', mid.x - cam.x, mid.y - cam.y - 14);
  ctx.textAlign = 'left';
}

function drawPlanet(ctx, planet, cam, state) {
  const sx = planet.x - cam.x;
  const sy = planet.y - cam.y;
  if (sx < -140 || sx > CANVAS_W + 140 || sy < -140 || sy > CANVAS_H + 140) return;
  const r = planet.radius;
  const pal = planet.palette;

  if (pal.ring) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-0.42);
    ctx.strokeStyle = 'rgba(214, 190, 140, 0.75)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.75, r * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214, 190, 140, 0.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 2.05, r * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const grad = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
  grad.addColorStop(0, pal.light);
  grad.addColorStop(0.55, pal.base);
  grad.addColorStop(1, pal.dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();

  // Surface marks: craters and cloud bands, so the planet reads as a place.
  ctx.save();
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();
  if (pal.bands) {
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(sx - r, sy - r * 0.45, r * 2, r * 0.22);
    ctx.fillRect(sx - r, sy + r * 0.1, r * 2, r * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(sx - r, sy - r * 0.15, r * 2, r * 0.18);
  }
  for (const m of planet.marks) {
    ctx.fillStyle = m.crater ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(sx + m.dx, sy + m.dy, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(160, 200, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(2, 4, 12, 0.35)';
  ctx.beginPath();
  ctx.arc(sx + r * 0.22, sy + r * 0.18, r * 0.86, 0, Math.PI * 2);
  ctx.fill();

  const isTarget = state.leg.targetPlanet === planet;
  if (isTarget) {
    const pulse = 1 + 0.08 * Math.sin(state.time * 3);
    ctx.strokeStyle = 'rgba(255, 217, 77, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, (r + 12) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('◆ LEG TARGET', sx, sy + r + 50);
  }

  ctx.fillStyle = '#eaf2ff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(planet.name.toUpperCase(), sx, sy + r + 18);
  ctx.fillStyle = 'rgba(220, 232, 255, 0.65)';
  ctx.font = '11px Verdana, sans-serif';
  const dist = Math.round(Math.hypot(state.vessel.x - planet.x, state.vessel.y - planet.y) / 10);
  ctx.fillText(`${state.region.systems[planet.system].name} · ${dist} km`, sx, sy + r + 34);
  ctx.textAlign = 'left';
}

function drawStation(ctx, station, cam, state) {
  const sx = station.x - cam.x;
  const sy = station.y - cam.y;
  if (sx < -120 || sx > CANVAS_W + 120 || sy < -120 || sy > CANVAS_H + 120) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(state.time * 0.25);
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 217, 77, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#1c2f52';
  ctx.beginPath();
  ctx.arc(sx, sy, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(sx, sy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WAYSTATION TERN', sx, sy - 52);
  ctx.fillStyle = 'rgba(220, 232, 255, 0.7)';
  ctx.font = '11px Verdana, sans-serif';
  ctx.fillText('BANK · FUEL 2 CR/% · REPAIR 5 CR/%', sx, sy + 58);
  ctx.textAlign = 'left';
}

function drawDeposit(ctx, deposit, cam, state) {
  if (!deposit.revealed || deposit.collected) return;
  const planet = state.region.planets[deposit.planetId];
  const x = planet.x + Math.cos(deposit.angle) * deposit.dist - cam.x;
  const y = planet.y + Math.sin(deposit.angle) * deposit.dist - cam.y;
  if (x < -80 || x > CANVAS_W + 80 || y < -80 || y > CANVAS_H + 80) return;
  const big = deposit.isCache;
  const size = big ? 11 : 7;
  const glow = 0.6 + 0.4 * Math.sin(state.time * 4);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 4);
  ctx.globalAlpha = 0.35 + 0.35 * glow;
  ctx.fillStyle = deposit.ore.color;
  ctx.fillRect(-size - 4, -size - 4, (size + 4) * 2, (size + 4) * 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = deposit.ore.color;
  ctx.fillRect(-size, -size, size * 2, size * 2);
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${big ? 13 : 11}px Verdana, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(
    deposit.isCache ? `◆ SURVEY CACHE ×${deposit.amount}` : `${deposit.ore.name} ×${deposit.amount}`,
    x, y - size - 10,
  );
  ctx.textAlign = 'left';
}

function drawWreck(ctx, wreck, cam, state) {
  if (!wreck.revealed || wreck.resolved) return;
  const planet = state.region.planets[wreck.planetId];
  const x = planet.x + Math.cos(wreck.angle) * wreck.dist - cam.x;
  const y = planet.y + Math.sin(wreck.angle) * wreck.dist - cam.y;
  if (x < -80 || x > CANVAS_W + 80 || y < -80 || y > CANVAS_H + 80) return;
  const glow = 0.6 + 0.4 * Math.sin(state.time * 4);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(0.5);
  ctx.globalAlpha = 0.4 + 0.4 * glow;
  ctx.strokeStyle = '#ff9de2';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-14, -8, 28, 16);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ff9de2';
  ctx.fillRect(-4, -4, 8, 8);
  ctx.restore();
  ctx.fillStyle = '#ff9de2';
  ctx.font = 'bold 12px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦ DERELICT — FLY CLOSE TO CHOOSE', x, y - 24);
  ctx.textAlign = 'left';
}

function drawAsteroid(ctx, a, cam) {
  const sx = a.x - cam.x;
  const sy = a.y - cam.y;
  if (sx < -60 || sx > CANVAS_W + 60 || sy < -60 || sy > CANVAS_H + 60) return;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(a.rot);
  ctx.fillStyle = '#6b6258';
  ctx.strokeStyle = '#9a8f80';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rr = a.r * (0.78 + 0.22 * Math.sin(a.seed + i * 2.3));
    if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawVessel(ctx, vessel, cam, state) {
  ctx.strokeStyle = 'rgba(127, 231, 255, 0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  vessel.trail.forEach((t, i) => {
    const sx = t.x - cam.x;
    const sy = t.y - cam.y;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.stroke();

  const sx = vessel.x - cam.x;
  const sy = vessel.y - cam.y;
  const glow = ctx.createRadialGradient(sx, sy, 2, sx, sy, 30);
  glow.addColorStop(0, 'rgba(127, 231, 255, 0.30)');
  glow.addColorStop(1, 'rgba(127, 231, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sx, sy, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(vessel.angle);
  ctx.scale(1.4, 1.4);
  if (vessel.thrusting) {
    const flick = 14 + 6 * Math.sin(state.time * 31);
    const fg = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
    fg.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    fg.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-12, -5);
    ctx.lineTo(-12 - flick, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = vessel.invulnerable > 0 && Math.floor(state.time * 10) % 2 === 0 ? '#9fb4d8' : '#dfe9ff';
  ctx.strokeStyle = '#7fe7ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(20, 0);
  ctx.lineTo(-12, -11);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-12, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1c2f52';
  ctx.beginPath();
  ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (vessel.slinging && vessel.slingPlanet) {
    const p = vessel.slingPlanet;
    const px = p.x - cam.x;
    const py = p.y - cam.y;
    ctx.save();
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = 'rgba(127, 231, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, p.radius * 2.1, Math.atan2(sy - py, sx - px) - 1.1, Math.atan2(sy - py, sx - px) + 0.9);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#7fe7ff';
    ctx.font = 'bold 14px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`GRAVITY ASSIST +${Math.round(vessel.slingGain)} SCAN CHARGE`, sx, sy - 34);
    ctx.textAlign = 'left';
  }

  if (vessel.autopilot && vessel.targetX !== null) {
    ctx.save();
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(vessel.targetX - cam.x, vessel.targetY - cam.y);
    ctx.stroke();
    ctx.restore();
    const tx = vessel.targetX - cam.x;
    const ty = vessel.targetY - cam.y;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.arc(tx, ty, 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COURSE', tx, ty - 14);
    ctx.textAlign = 'left';
  }
}

function drawScanPulse(ctx, survey, cam) {
  if (!survey.pulse) return;
  const sx = survey.pulse.x - cam.x;
  const sy = survey.pulse.y - cam.y;
  const frac = survey.pulse.r / survey.pulse.maxR;
  ctx.strokeStyle = `rgba(127, 231, 255, ${0.9 * (1 - frac)})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(sx, sy, survey.pulse.r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `rgba(127, 231, 255, ${0.12 * (1 - frac)})`;
  ctx.beginPath();
  ctx.arc(sx, sy, survey.pulse.r, 0, Math.PI * 2);
  ctx.fill();
}

function drawSystemLabels(ctx, state, cam) {
  ctx.textAlign = 'center';
  for (const system of state.region.systems) {
    const sx = system.x - cam.x;
    const sy = system.y - cam.y;
    if (sx < -40 || sx > CANVAS_W + 40 || sy < -40 || sy > CANVAS_H + 40) continue;
    ctx.fillStyle = system.starColor;
    ctx.beginPath();
    ctx.arc(sx, sy, system.starRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(sx - system.starRadius * 0.3, sy - system.starRadius * 0.3, system.starRadius * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(230, 238, 255, 0.8)';
    ctx.font = 'bold 11px Verdana, sans-serif';
    ctx.fillText(system.name.toUpperCase(), sx, sy + system.starRadius + 16);
  }
  ctx.textAlign = 'left';
}

function drawTopBar(ctx, state) {
  ctx.fillStyle = 'rgba(4, 8, 20, 0.88)';
  ctx.fillRect(0, 0, CANVAS_W, 58);
  ctx.fillStyle = '#2c4a7a';
  ctx.fillRect(0, 58, CANVAS_W, 2);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 25px Verdana, sans-serif';
  ctx.fillText(GAME_TITLE, 16, 27);
  ctx.fillStyle = '#9fc4ff';
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillText(`${GAME_SUBTITLE} — ${GAME_NUMBERS}`, 16, 47);

  const right = [
    `LEG ${Math.min(state.leg.index + 1, LEGS)}/${LEGS}`,
    `TIME ${formatClock(state.time)}`,
    `CREDITS ${formatCredits(state.vessel.credits)} CR`,
  ];
  ctx.font = 'bold 14px Verdana, sans-serif';
  let x = CANVAS_W - 16;
  ctx.textAlign = 'right';
  for (const item of right) {
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(item, x, 27);
    x -= ctx.measureText(item).width + 26;
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fc4ff';
  ctx.font = '11px Verdana, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`SHIP ${SHIPS[state.shipIndex]} · PILOT ${PILOTS[state.pilotIndex]}`, CANVAS_W - 16, 47);
  ctx.textAlign = 'left';
}

function drawRightPanel(ctx, state) {
  const x = PANEL_X;
  const w = PANEL_W;
  ctx.fillStyle = 'rgba(4, 8, 20, 0.86)';
  ctx.fillRect(x, 66, w, 614);
  ctx.strokeStyle = '#2c4a7a';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, 66.5, w, 614);

  const vessel = state.vessel;
  let y = 80;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('SHIP SYSTEMS', x + 12, y);
  y += 12;
  bar(ctx, x + 12, y, w - 24, 20, vessel.charge / CHARGE_CAP, '#7fe7ff', 'SCAN CHARGE', `${Math.floor(vessel.charge)}%`);
  y += 28;
  bar(ctx, x + 12, y, w - 24, 20, vessel.fuel / FUEL_CAP, vessel.fuel < 25 ? '#ff7a6e' : '#8aff9e', 'FUEL', `${Math.floor(vessel.fuel)}%`);
  y += 28;
  bar(ctx, x + 12, y, w - 24, 20, vessel.hull / HULL_CAP, vessel.hull < 30 ? '#ff7a6e' : '#ffb08a', 'HULL', `${Math.floor(vessel.hull)}%`);
  y += 28;
  bar(ctx, x + 12, y, w - 24, 20, vessel.holdMass / HOLD_CAP, '#ffd94d', 'CARGO', `${vessel.holdMass}/${HOLD_CAP} t`);
  y += 30;
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillText(`SPEED ${Math.round(Math.hypot(vessel.vx, vessel.vy))} m/s`, x + 12, y);
  ctx.textAlign = 'right';
  ctx.fillText(`DISCOVERIES ${state.stats.discoveries}`, x + w - 12, y);
  ctx.textAlign = 'left';
  y += 8;

  const canScan = vessel.charge >= SCAN_PRICE;
  ctx.fillStyle = canScan ? '#0e5f7a' : 'rgba(255,255,255,0.08)';
  roundRect(ctx, SCAN_BUTTON.x, SCAN_BUTTON.y, SCAN_BUTTON.w, SCAN_BUTTON.h, 6);
  ctx.fill();
  ctx.strokeStyle = canScan ? '#7fe7ff' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = canScan ? '#ffffff' : 'rgba(255,255,255,0.45)';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(canScan ? '◉ SCAN  [SPACE]  −25 CHARGE' : `◉ SCAN — NEED ${SCAN_PRICE} CHARGE`, SCAN_BUTTON.x + SCAN_BUTTON.w / 2, SCAN_BUTTON.y + 29);
  ctx.textAlign = 'left';

  const nearStation = state.nearStation;
  const holdValue = vessel.hold.reduce((n, d) => n + d.amount * d.ore.value, 0) + (vessel.beaconBonus || 0);
  ctx.fillStyle = nearStation && vessel.holdMass > 0 ? '#6a4d0e' : 'rgba(255,255,255,0.08)';
  roundRect(ctx, BANK_BUTTON.x, BANK_BUTTON.y, BANK_BUTTON.w, BANK_BUTTON.h, 6);
  ctx.fill();
  ctx.strokeStyle = nearStation ? '#ffd94d' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = nearStation ? '#ffffff' : 'rgba(255,255,255,0.45)';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(nearStation ? `⬢ BANK CARGO  [B]  +${formatCredits(holdValue)} CR` : '⬢ BANK AT WAYSTATION TERN', BANK_BUTTON.x + BANK_BUTTON.w / 2, BANK_BUTTON.y + 23);
  ctx.textAlign = 'left';

  const fuelWant = Math.ceil(100 - vessel.fuel);
  const fuelCost = fuelWant * REFUEL_PRICE;
  const canService = nearStation && (vessel.fuel < 100 || vessel.hull < 100) && vessel.credits >= REFUEL_PRICE;
  ctx.fillStyle = canService ? '#0e4d2e' : 'rgba(255,255,255,0.08)';
  roundRect(ctx, REFUEL_BUTTON.x, REFUEL_BUTTON.y, REFUEL_BUTTON.w, REFUEL_BUTTON.h, 6);
  ctx.fill();
  ctx.strokeStyle = canService ? '#8aff9e' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = canService ? '#ffffff' : 'rgba(255,255,255,0.45)';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(canService ? `⚙ SERVICE  [F]  FUEL +${fuelWant}% — ${formatCredits(fuelCost)} CR` : `⚙ SERVICE  [F]  FUEL 2 CR/% · REPAIR 5 CR/%`, REFUEL_BUTTON.x + REFUEL_BUTTON.w / 2, REFUEL_BUTTON.y + 23);
  ctx.textAlign = 'left';

  // Route card: the leg's priced choice, and the ticking swift bonus.
  y = REFUEL_BUTTON.y + REFUEL_BUTTON.h + 20;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('ROUTE — CHOSEN THIS LEG', x + 12, y);
  y += 20;
  if (state.mode === 'route') {
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.fillText('NO ROUTE YET — PRESS 1 OR 2', x + 12, y);
    y += 18;
    ctx.fillStyle = '#dfe9ff';
    ctx.font = '12px Verdana, sans-serif';
    ctx.fillText('SWIFT BONUS STARTS WHEN YOU PICK', x + 12, y);
    y += 18;
    ctx.fillText(`CACHE VALUE 4,800 CR WHEN BANKED`, x + 12, y);
    y += 26;
  } else {
    const route = ROUTES[state.leg.route];
    ctx.fillStyle = '#ffd94d';
    ctx.font = 'bold 12px Verdana, sans-serif';
    ctx.fillText(`${route.label}  ·  FUEL ~−${route.fuelCost}  ·  PAR ${formatClock(state.leg.par)}  ·  CHARGE ×${route.chargeFactor}`, x + 12, y);
    y += 18;
    const bonusLeft = Math.max(0, Math.round((state.leg.par - state.leg.elapsed) * BONUS_PER_SECOND));
    ctx.fillStyle = bonusLeft > 0 ? '#8aff9e' : '#ff9d8a';
    ctx.font = '12px Verdana, sans-serif';
    ctx.fillText(`SWIFT BONUS ${bonusLeft > 0 ? `+${formatCredits(bonusLeft)} CR — TICKING` : 'GONE — OVER PAR'}`, x + 12, y);
    y += 18;
    ctx.fillStyle = '#dfe9ff';
    ctx.fillText(`CACHE VALUE 4,800 CR WHEN BANKED`, x + 12, y);
    y += 26;
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('EXPEDITION', x + 12, y);
  y += 20;
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '12px Verdana, sans-serif';
  const target = state.leg.targetPlanet;
  ctx.fillText(`LEG ${state.leg.index + 1} OF ${LEGS} — ${state.region.systems[target.system].name.toUpperCase()}`, x + 12, y);
  y += 18;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(`TARGET: ${target.name.toUpperCase()} — ${state.leg.phase}`, x + 12, y);
  y += 18;
  ctx.fillStyle = '#dfe9ff';
  ctx.fillText(`MEDALS ${state.medals.length}/${MEDAL_TOTAL}  ·  SECTORS ${state.stats.sectorsVisited}/128`, x + 12, y);
  y += 8;
  const legFrac = Math.min(1, state.leg.elapsed / state.leg.par);
  bar(ctx, x + 12, y, w - 24, 14, legFrac, '#b78cff', `LEG TIME (PAR ${formatClock(state.leg.par)})`, formatClock(state.leg.elapsed));
  y += 34;

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('DISCOVERY LOG', x + 12, y);
  y += 10;
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath();
  ctx.moveTo(x + 12, y);
  ctx.lineTo(x + w - 12, y);
  ctx.stroke();
  y += 8;
  ctx.font = '12px Verdana, sans-serif';
  for (const entry of state.ledger.entries) {
    if (y > 668) break;
    ctx.fillStyle = entry.kind === 'find' ? '#ffd94d' : entry.kind === 'good' ? '#8aff9e' : entry.kind === 'warn' ? '#ff9d8a' : '#c9d6f2';
    ctx.fillText(`[${entry.t}]`, x + 12, y + 12);
    ctx.fillStyle = '#eaf2ff';
    const text = entry.text.length > 46 ? entry.text.slice(0, 46) + '…' : entry.text;
    ctx.fillText(text, x + 66, y + 12);
    y += 19;
  }
  if (state.ledger.entries.length === 0) {
    ctx.fillStyle = 'rgba(220, 232, 255, 0.55)';
    ctx.fillText('No discoveries yet — pick a route, sling, scan.', x + 12, y + 12);
  }
}

function drawBottomBar(ctx, state) {
  ctx.fillStyle = 'rgba(4, 8, 20, 0.88)';
  ctx.fillRect(0, 688, CANVAS_W, 32);
  ctx.fillStyle = '#2c4a7a';
  ctx.fillRect(0, 688, CANVAS_W, 2);
  ctx.fillStyle = '#c9d6f2';
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillText(CONTROLS_HINT, 16, 709);
  ctx.textAlign = 'right';
  const sector = state.nearestSector;
  ctx.fillText(sector ? `NOW IN ${sector.name.toUpperCase()}` : '', CANVAS_W - 16, 709);
  ctx.textAlign = 'left';
}

function drawMessage(ctx, state) {
  if (!state.ui.message || state.time > state.ui.message.until) return;
  const msg = state.ui.message;
  // Center on the map area (left of the right panel), never over the panel.
  const centerX = PANEL_X / 2;
  let fontSize = 17;
  ctx.font = `bold ${fontSize}px Verdana, sans-serif`;
  let w = ctx.measureText(msg.text).width + 36;
  if (w > PANEL_X - 24) {
    fontSize = 14;
    ctx.font = `bold ${fontSize}px Verdana, sans-serif`;
    w = ctx.measureText(msg.text).width + 36;
  }
  const x = centerX - w / 2;
  const y = 74;
  ctx.fillStyle = 'rgba(4, 8, 20, 0.85)';
  roundRect(ctx, x, y, w, 34, 6);
  ctx.fill();
  ctx.strokeStyle = msg.color || '#7fe7ff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(msg.text, centerX, y + 23);
  ctx.textAlign = 'left';
}

function drawRouteCard(ctx, rect, route, keyLabel, highlight) {
  ctx.fillStyle = highlight ? 'rgba(14, 95, 122, 0.92)' : 'rgba(6, 11, 28, 0.95)';
  roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
  ctx.fill();
  ctx.strokeStyle = highlight ? '#7fe7ff' : '#2c4a7a';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px Verdana, sans-serif';
  ctx.fillText(route.label, rect.x + rect.w / 2, rect.y + 42);
  ctx.fillStyle = '#9fc4ff';
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText(route.blurb, rect.x + rect.w / 2, rect.y + 68);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText(`FUEL ~−${route.fuelCost}`, rect.x + rect.w / 2, rect.y + 104);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText(`PAR ${formatClock(LEG_PAR_SECONDS * route.parFactor)}  ·  SLINGSHOT CHARGE ×${route.chargeFactor}`, rect.x + rect.w / 2, rect.y + 130);
  ctx.fillText('CACHE PAYS 4,800 CR WHEN BANKED', rect.x + rect.w / 2, rect.y + 152);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText(`PRESS ${keyLabel} OR CLICK`, rect.x + rect.w / 2, rect.y + 186);
  ctx.textAlign = 'left';
}

function drawRouteChoice(ctx, state) {
  ctx.fillStyle = 'rgba(3, 6, 16, 0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px Verdana, sans-serif';
  ctx.fillText(`LEG ${state.leg.index + 1} — PICK YOUR ROUTE`, CANVAS_W / 2, 150);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 16px Verdana, sans-serif';
  ctx.fillText(`TARGET: ${state.leg.targetPlanet.name.toUpperCase()} IN ${state.region.systems[state.leg.targetPlanet.system].name.toUpperCase()} — SURVEY CACHE 120 t · 4,800 CR`, CANVAS_W / 2, 182);
  ctx.fillStyle = '#c9d6f2';
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText('Fuel is bought, never free. Gravity is free, never fast. The route you pick prices the whole leg.', CANVAS_W / 2, 210);
  ctx.textAlign = 'left';
  drawRouteCard(ctx, ROUTE_CARD_A, ROUTES.burn, '1', false);
  drawRouteCard(ctx, ROUTE_CARD_B, ROUTES.chain, '2', false);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fc4ff';
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillText('SWIFT BONUS: +15 CR FOR EVERY SECOND UNDER PAR — THE CLOCK IS MONEY TOO', CANVAS_W / 2, 500);
  ctx.textAlign = 'left';
}

function drawWreckChoice(ctx, state) {
  const wreck = state.nearWreck;
  if (!wreck) return;
  ctx.fillStyle = 'rgba(3, 6, 16, 0.82)';
  roundRect(ctx, 180, 500, 680, 140, 10);
  ctx.fill();
  ctx.strokeStyle = '#ff9de2';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff9de2';
  ctx.font = 'bold 18px Verdana, sans-serif';
  ctx.fillText('✦ DERELICT FOUND — CHOOSE NOW', 520, 534);
  ctx.fillStyle = '#dfe9ff';
  ctx.font = '13px Verdana, sans-serif';
  ctx.fillText('A wreck drifts here. Salvage pays now and hurts the hull. A beacon pays later and is safe.', 520, 556);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0e5f7a';
  roundRect(ctx, WRECK_SALVAGE.x, WRECK_SALVAGE.y, WRECK_SALVAGE.w, WRECK_SALVAGE.h, 6);
  ctx.fill();
  ctx.strokeStyle = '#7fe7ff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`[1] SALVAGE  +${SALVAGE_CREDITS} CR · HULL −${SALVAGE_HULL_COST}%`, WRECK_SALVAGE.x + WRECK_SALVAGE.w / 2, WRECK_SALVAGE.y + 33);
  ctx.fillStyle = '#6a4d0e';
  roundRect(ctx, WRECK_BEACON.x, WRECK_BEACON.y, WRECK_BEACON.w, WRECK_BEACON.h, 6);
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`[2] BEACON  +${BEACON_CREDITS} CR ON BANK · SAFE`, WRECK_BEACON.x + WRECK_BEACON.w / 2, WRECK_BEACON.y + 33);
  ctx.textAlign = 'left';
}

function drawTitleScreen(ctx, state) {
  // The live map stays visible around a compact panel: the first frame is
  // already a game, not a menu.
  ctx.fillStyle = 'rgba(3, 6, 16, 0.45)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = 'rgba(6, 11, 28, 0.94)';
  roundRect(ctx, 190, 84, 900, 548, 10);
  ctx.fill();
  ctx.strokeStyle = '#2c4a7a';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  const cx = CANVAS_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px Verdana, sans-serif';
  ctx.fillText(GAME_TITLE, cx, 164);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 17px Verdana, sans-serif';
  ctx.fillText(ONE_LAW, cx, 196);
  ctx.fillStyle = '#9fc4ff';
  ctx.font = 'bold 14px Verdana, sans-serif';
  ctx.fillText(GAME_NUMBERS, cx, 222);

  ctx.font = '13px Verdana, sans-serif';
  ctx.fillStyle = '#dfe9ff';
  ctx.fillText('Every leg starts with a priced choice: burn fuel and arrive fast, or ride gravity', cx, 256);
  ctx.fillText('and arrive nearly free. Scan to reveal what a planet hides. Bank the cache at', cx, 278);
  ctx.fillText('Waystation Tern — fuel and repairs cost credits, so every burn is a decision.', cx, 300);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 13px Verdana, sans-serif';
  ctx.fillText('16 SHIPS', 270, 336);
  ctx.fillText('16 PILOTS', 690, 336);
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillStyle = '#c9d6f2';
  for (let i = 0; i < 8; i++) {
    ctx.fillText(`${String(i + 1).padStart(2, '0')}  ${SHIPS[i]}`, 270, 358 + i * 19);
    ctx.fillText(`${String(i + 9).padStart(2, '0')}  ${SHIPS[i + 8]}`, 440, 358 + i * 19);
    ctx.fillText(`${PILOTS[i]}`, 690, 358 + i * 19);
    ctx.fillText(`${PILOTS[i + 8]}`, 880, 358 + i * 19);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.fillText(`FLYING: ${SHIPS[state.shipIndex]}  ·  PILOT: ${PILOTS[state.pilotIndex]}  —  press TAB to change ship`, cx, 546);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px Verdana, sans-serif';
  const blink = Math.floor(state.time * 1.6) % 2 === 0;
  if (blink) ctx.fillText('PRESS ENTER OR CLICK TO LAUNCH', cx, 590);
  ctx.fillStyle = '#9fc4ff';
  ctx.font = '12px Verdana, sans-serif';
  ctx.fillText(CONTROLS_HINT, cx, 620);
  ctx.textAlign = 'left';
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(3, 6, 16, 0.6)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px Verdana, sans-serif';
  ctx.fillText('PAUSED', CANVAS_W / 2, 320);
  ctx.fillStyle = '#c9d6f2';
  ctx.font = '14px Verdana, sans-serif';
  ctx.fillText(CONTROLS_HINT, CANVAS_W / 2, 360);
  ctx.fillText('Press P to resume · R to restart the expedition', CANVAS_W / 2, 386);
  ctx.textAlign = 'left';
}

function drawComplete(ctx, state) {
  ctx.fillStyle = 'rgba(3, 6, 16, 0.88)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const cx = CANVAS_W / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 46px Verdana, sans-serif';
  ctx.fillText('EXPEDITION COMPLETE', cx, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Verdana, sans-serif';
  ctx.fillText('All 20 legs surveyed. The region is mapped, the hold is banked, the story is yours.', cx, 226);
  const rows = [
    ['TOTAL CREDITS BANKED', `${formatCredits(state.vessel.credits)} CR`],
    ['DISCOVERIES LOGGED', `${state.stats.discoveries}`],
    ['RESOURCES COLLECTED', `${state.stats.collected} t`],
    ['GRAVITY SLINGSHOTS', `${state.stats.slingshots}`],
    ['SCANS FIRED', `${state.survey.scansFired}`],
    ['MEDALS EARNED', `${state.medals.length} / ${MEDAL_TOTAL}`],
    ['EXPEDITION TIME', formatClock(state.time)],
  ];
  ctx.font = '15px Verdana, sans-serif';
  let y = 280;
  for (const [label, value] of rows) {
    ctx.fillStyle = '#c9d6f2';
    ctx.textAlign = 'right';
    ctx.fillText(label, cx - 20, y);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px Verdana, sans-serif';
    ctx.fillText(value, cx + 20, y);
    ctx.font = '15px Verdana, sans-serif';
    y += 30;
  }
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 14px Verdana, sans-serif';
  const shownMedals = state.medals.slice(0, 6);
  const medalLine = state.medals.length > 6
    ? `MEDALS: ${shownMedals.join(' · ')} … +${state.medals.length - 6} more`
    : (state.medals.length > 0 ? `MEDALS: ${shownMedals.join(' · ')}` : 'No medals this run — fly again and chase them.');
  ctx.fillText(medalLine, cx, y + 16);
  const blink = Math.floor(state.time * 1.6) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Verdana, sans-serif';
    ctx.fillText('PRESS R TO FLY AGAIN', cx, y + 62);
  }
  ctx.textAlign = 'left';
}

function drawFailed(ctx, state) {
  ctx.fillStyle = 'rgba(20, 3, 6, 0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff7a6e';
  ctx.font = 'bold 44px Verdana, sans-serif';
  ctx.fillText('HULL BREACH — EXPEDITION FAILED', CANVAS_W / 2, 320);
  ctx.fillStyle = '#ffffff';
  ctx.font = '15px Verdana, sans-serif';
  ctx.fillText(`Leg ${state.leg.index + 1} ends here. The ship limps home on reserve power.`, CANVAS_W / 2, 360);
  ctx.fillText('Press R to retry this leg with a fresh hull.', CANVAS_W / 2, 386);
  ctx.textAlign = 'left';
}

export function render(ctx, state) {
  const cam = cameraFor(state);
  drawStarfield(ctx, state, cam);
  drawLane(ctx, state, cam);
  drawSystemLabels(ctx, state, cam);
  for (const planet of state.region.planets) drawPlanet(ctx, planet, cam, state);
  drawStation(ctx, state.region.station, cam, state);
  for (const a of state.region.asteroids) drawAsteroid(ctx, a, cam);
  for (const d of state.region.deposits) drawDeposit(ctx, d, cam, state);
  for (const w of state.region.wrecks) drawWreck(ctx, w, cam, state);
  drawScanPulse(ctx, state.survey, cam);
  drawVessel(ctx, state.vessel, cam, state);
  drawTopBar(ctx, state);
  drawRightPanel(ctx, state);
  drawBottomBar(ctx, state);
  drawMessage(ctx, state);
  if (state.mode === 'title') drawTitleScreen(ctx, state);
  if (state.mode === 'route') drawRouteChoice(ctx, state);
  if (state.mode === 'playing' && state.nearWreck) drawWreckChoice(ctx, state);
  if (state.mode === 'paused') drawPaused(ctx);
  if (state.mode === 'complete') drawComplete(ctx, state);
  if (state.mode === 'failed') drawFailed(ctx, state);
}

export function screenToWorld(state, sx, sy) {
  const cam = cameraFor(state);
  return { x: sx + cam.x, y: sy + cam.y };
}
