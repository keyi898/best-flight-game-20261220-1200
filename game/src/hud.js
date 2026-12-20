// hud.js — lit instruments and screens. Everything a pilot checks at a
// glance: speed, altitude, heading, horizon, fuel, hull, throttle, map.

import { currentObjective, distanceTo, gradeSortie } from "./missions.js";
import { headingDegrees, clamp, STALL_SPEED } from "./physics.js";
import { terrainHeight, LANDMARK_NAMES, riverCentreX } from "./world.js";

const AMBER = "#ffc45e";
const CREAM = "#f4ead2";
const TEAL = "#5ee8d8";
const PANEL = "rgba(7,16,30,0.82)";

function panel(ctx, x, y, w, h, radius = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = PANEL;
  ctx.fill();
  ctx.strokeStyle = "rgba(255,196,94,0.45)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function label(ctx, text, x, y, size, colour = CREAM, align = "center", weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

// A round back-lit gauge with tick marks, coloured arcs and a needle.
function roundGauge(ctx, cx, cy, r, value, min, max, title, unit, arcs) {
  ctx.save();
  const face = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
  face.addColorStop(0, "#16283f");
  face.addColorStop(0.8, "#0b1728");
  face.addColorStop(1, "#060e1a");
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = face; ctx.fill();
  ctx.strokeStyle = "#c8a24e"; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = "rgba(255,220,150,0.35)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.92, 0, Math.PI * 2); ctx.stroke();

  const angleFor = (v) => Math.PI * 0.75 + ((v - min) / (max - min)) * Math.PI * 1.5;
  for (const arc of arcs) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.82, angleFor(arc.from), angleFor(arc.to));
    ctx.strokeStyle = arc.colour;
    ctx.lineWidth = r * 0.10;
    ctx.stroke();
  }
  ctx.fillStyle = CREAM;
  for (let i = 0; i <= 10; i++) {
    const v = min + (max - min) * i / 10;
    const a = angleFor(v);
    const inner = i % 5 === 0 ? 0.66 : 0.74;
    ctx.strokeStyle = "rgba(244,234,210,0.85)";
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * inner, cy + Math.sin(a) * r * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.80, cy + Math.sin(a) * r * 0.80);
    ctx.stroke();
  }
  const a = angleFor(clamp(value, min, max));
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * r * 0.16, cy - Math.sin(a) * r * 0.16);
  ctx.lineTo(cx + Math.cos(a) * r * 0.72, cy + Math.sin(a) * r * 0.72);
  ctx.stroke();
  ctx.fillStyle = "#e8dcc0";
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.09, 0, Math.PI * 2); ctx.fill();

  label(ctx, title, cx, cy - r * 0.50, r * 0.20, "#ffd98a");
  label(ctx, Math.round(value) + unit, cx, cy + r * 0.60, r * 0.30, "#ffffff", "center", 800);
  ctx.restore();
}

function artificialHorizon(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = clamp(plane.pitch, -0.6, 0.6) * r * 1.15;
  const sky = ctx.createLinearGradient(0, -r * 2, 0, pitchPx);
  sky.addColorStop(0, "#155e75");
  sky.addColorStop(1, "#3d9bb5");
  ctx.fillStyle = sky;
  ctx.fillRect(-r * 2, -r * 2, r * 4, r * 2 + pitchPx);
  ctx.fillStyle = "#c9d9e8";
  ctx.fillRect(-r * 2, pitchPx, r * 4, r * 2);
  ctx.fillStyle = "rgba(90,140,180,0.5)";
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    ctx.fillRect(-r * 0.34, pitchPx + i * r * 0.24, r * 0.68, 2);
  }
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#c8a24e"; ctx.lineWidth = 3; ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy);
  ctx.lineTo(cx, cy + r * 0.12); ctx.lineTo(cx + r * 0.18, cy);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
  label(ctx, "ATTITUDE", cx, cy + r * 0.68, r * 0.20, "#27435f");
  ctx.restore();
}

function barGauge(ctx, x, y, w, title, value, colour) {
  label(ctx, title, x, y, 13, "#ffd98a", "left");
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  ctx.beginPath(); ctx.roundRect(x + 62, y - 7, w, 14, 7); ctx.fill();
  const fillColour = value < 22 ? "#ff6a5e" : value < 45 ? AMBER : colour;
  ctx.fillStyle = fillColour;
  if (value > 1) {
    ctx.beginPath();
    ctx.roundRect(x + 62, y - 7, Math.max(12, w * value / 100), 14, 7);
    ctx.fill();
  }
  label(ctx, Math.round(value) + "%", x + 70 + w, y, 14, "#ffffff", "left", 800);
}

function compassRibbon(ctx, w, plane) {
  const cx = w / 2, y = 30, width = Math.min(560, w * 0.46);
  panel(ctx, cx - width / 2, 10, width, 42, 10);
  const hdg = headingDegrees(plane);
  const pxPerDeg = width / 120;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx - width / 2, 10, width, 42, 10); ctx.clip();
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = cx + (deg - hdg + (deg - hdg > 180 ? -360 : deg - hdg < -180 ? 360 : 0)) * pxPerDeg;
    if (x < cx - width / 2 || x > cx + width / 2) continue;
    ctx.strokeStyle = "rgba(244,234,210,0.8)";
    ctx.lineWidth = deg % 45 === 0 ? 2.4 : 1.1;
    ctx.beginPath();
    ctx.moveTo(x, 44); ctx.lineTo(x, deg % 45 === 0 ? 32 : 38);
    ctx.stroke();
    if (names[deg]) label(ctx, names[deg], x, 22, 15, deg === 0 ? AMBER : CREAM);
    else if (deg % 30 === 0) label(ctx, String(deg / 10).padStart(2, "0"), x, 22, 11, "#b9cfe4");
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(cx - 8, 10); ctx.lineTo(cx + 8, 10); ctx.lineTo(cx, 22);
  ctx.closePath(); ctx.fill();
  label(ctx, "HDG " + String(Math.round(hdg)).padStart(3, "0") + "°", cx, 66, 17, "#ffffff", "center", 800);
}

function minimap(ctx, x, y, size, plane, mission) {
  panel(ctx, x, y, size, size, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 12); ctx.clip();
  ctx.fillStyle = "#0d2138";
  ctx.fillRect(x, y, size, size);
  // World window: x -2400..2400, z -1400..9600 squashed into the square.
  const mapX = (wx) => x + ((wx + 2400) / 4800) * size;
  const mapY = (wz) => y + size - ((wz + 1400) / 11000) * size;
  ctx.strokeStyle = "rgba(140,220,240,0.75)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  for (let z = -1200; z <= 9400; z += 300) {
    const px = mapX(riverCentreX(z)), py = mapY(z);
    if (z === -1200) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  for (const mark of LANDMARK_NAMES) {
    ctx.fillStyle = "#ffd98a";
    ctx.beginPath(); ctx.arc(mapX(mark.x), mapY(mark.z), 3, 0, Math.PI * 2); ctx.fill();
  }
  mission.objectives.forEach((objective, i) => {
    if (i < mission.index) return;
    const active = i === mission.index;
    ctx.strokeStyle = active ? AMBER : "rgba(94,232,216,0.55)";
    ctx.lineWidth = active ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(mapX(objective.x), mapY(objective.z), active ? 8 : 5, 0, Math.PI * 2);
    ctx.stroke();
  });
  // Aircraft arrow.
  const px = mapX(plane.x), py = mapY(plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(plane.heading);
  ctx.fillStyle = "#ff5a4e";
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  label(ctx, "FJORD MAP", x + size / 2, y + 14, 11, "#ffd98a");
}

export function drawHud(ctx, w, h, state) {
  const { plane, mission, time } = state;
  const objective = currentObjective(mission);
  compassRibbon(ctx, w, plane);

  // Objective banner, top-left.
  panel(ctx, 18, 16, 392, 86, 12);
  label(ctx, "✉  AURORA MAIL RUN", 38, 38, 15, TEAL, "left", 800);
  if (objective) {
    label(ctx, objective.title, 38, 62, 21, "#ffffff", "left", 800);
    const dist = Math.round(distanceTo(plane, objective));
    label(ctx, objective.hint, 38, 86, 13.5, "#c7d9ec", "left", 500);
    label(ctx, dist + " m", 392, 62, 19, AMBER, "right", 800);
  } else {
    label(ctx, "SORTIE COMPLETE", 38, 62, 21, "#ffffff", "left", 800);
  }

  // Score and clock, top-right.
  panel(ctx, w - 212, 16, 194, 86, 12);
  label(ctx, "SCORE", w - 192, 38, 13, TEAL, "left", 800);
  label(ctx, String(mission.score), w - 38, 40, 26, "#ffffff", "right", 800);
  const mins = Math.floor(mission.elapsed / 60);
  const secs = Math.floor(mission.elapsed % 60);
  label(ctx, "TIME  " + mins + ":" + String(secs).padStart(2, "0"),
    w - 192, 72, 16, CREAM, "left", 700);
  label(ctx, "JOB " + Math.min(mission.index + 1, 8) + "/8",
    w - 38, 72, 16, AMBER, "right", 800);

  // Bottom instrument panel.
  const panelY = h - 168;
  panel(ctx, 18, panelY, 700, 150, 16);
  const speedKmh = plane.speed * 3.6;
  roundGauge(ctx, 112, panelY + 74, 62, speedKmh, 0, 320, "AIRSPEED", " km/h", [
    { from: 0, to: STALL_SPEED * 3.6, colour: "#ff6a5e" },
    { from: STALL_SPEED * 3.6, to: 235, colour: "#3ddc97" },
    { from: 235, to: 320, colour: AMBER },
  ]);
  artificialHorizon(ctx, 262, panelY + 74, 60, plane);
  roundGauge(ctx, 412, panelY + 74, 62, plane.y, 0, 800, "ALTITUDE", " m", [
    { from: 0, to: 90, colour: AMBER },
    { from: 90, to: 800, colour: "#3d9bdc" },
  ]);
  // Vertical speed, throttle, fuel, hull as stacked bars.
  const vsi = plane.verticalSpeed;
  label(ctx, "CLIMB", 500, panelY + 30, 13, "#ffd98a", "left");
  label(ctx, (vsi >= 0 ? "▲ +" : "▼ ") + vsi.toFixed(1) + " m/s",
    562, panelY + 30, 16, vsi < -6 ? "#ff6a5e" : "#ffffff", "left", 800);
  label(ctx, "THR", 500, panelY + 56, 13, "#ffd98a", "left");
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  ctx.beginPath(); ctx.roundRect(542, panelY + 49, 92, 14, 7); ctx.fill();
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.roundRect(542, panelY + 49, Math.max(10, 92 * plane.throttle), 14, 7);
  ctx.fill();
  label(ctx, Math.round(plane.throttle * 100) + "%", 642, panelY + 56, 14, "#ffffff", "left", 800);
  barGauge(ctx, 500, panelY + 86, 92, "FUEL", plane.fuel, "#3ddc97");
  barGauge(ctx, 500, panelY + 116, 92, "HULL", plane.hull, "#5ee8d8");
  // Height above the snow, the number that matters on approach.
  const agl = Math.max(0, Math.round(plane.y - terrainHeight(plane.x, plane.z)));
  label(ctx, "RADAR ALT  " + agl + " m", 262, panelY + 140, 13,
    agl < 45 && !plane.onGround ? "#ff6a5e" : "#b9cfe4");

  minimap(ctx, w - 196, h - 196, 178, plane, mission);

  // Centre warnings and job messages.
  if (plane.stalled && Math.sin(time * 9) > -0.2) {
    label(ctx, "⚠ STALL — NOSE DOWN, ADD POWER", w / 2, h * 0.30, 30, "#ff6a5e", "center", 900);
  } else if (plane.fuel < 18 && plane.fuel > 0) {
    label(ctx, "LOW FUEL — LAND SOON", w / 2, h * 0.30, 24, AMBER, "center", 800);
  } else if (plane.fuel <= 0 && !plane.onGround) {
    label(ctx, "ENGINE OUT — GLIDE TO THE ICE", w / 2, h * 0.30, 24, "#ff6a5e", "center", 800);
  }
  if (mission.message && time < mission.messageUntil) {
    panel(ctx, w / 2 - 300, h * 0.34, 600, 48, 12);
    label(ctx, mission.message, w / 2, h * 0.34 + 24, 21, "#ffffff", "center", 800);
  }
  if (mission.ringFlash > 0) {
    ctx.fillStyle = `rgba(255,205,110,${mission.ringFlash * 0.16})`;
    ctx.fillRect(0, 0, w, h);
  }
  // Objective direction arrow at the top of the windscreen.
  if (objective) {
    const bearing = Math.atan2(objective.x - plane.x, objective.z - plane.z);
    let rel = bearing - plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ax = w / 2 + clamp(rel, -1.1, 1.1) * 190;
    ctx.save();
    ctx.translate(ax, 96);
    ctx.rotate(clamp(rel, -1.4, 1.4));
    ctx.fillStyle = AMBER;
    ctx.beginPath();
    ctx.moveTo(0, -13); ctx.lineTo(9, 9); ctx.lineTo(0, 4); ctx.lineTo(-9, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

const CONTROLS = [
  ["W / S", "throttle up / down"],
  ["← →  or A / D", "bank and turn"],
  ["↑ / ↓", "climb / descend"],
  ["Mouse", "gentle steering"],
  ["SPACE", "drop the medicine crate"],
  ["F", "take the aurora photograph"],
  ["C", "chase / cockpit view"],
  ["P pause · M mute · R restart", ""],
];

export function drawStartScreen(ctx, w, h, time) {
  ctx.fillStyle = "rgba(3,8,20,0.34)";
  ctx.fillRect(0, 0, w, h);
  const boxW = 600, boxX = 56, boxY = h * 0.14, boxH = h * 0.72;
  panel(ctx, boxX, boxY, boxW, boxH, 20);
  label(ctx, "FROSTLINE", boxX + 44, boxY + 58, 62, "#ffffff", "left", 900);
  label(ctx, "A U R O R A   M A I L   R U N", boxX + 46, boxY + 104, 19, TEAL, "left", 800);
  label(ctx, "Polar night. One ski-plane, eight jobs, and a fjord lit by aurora.",
    boxX + 44, boxY + 140, 17, "#d7e6f5", "left", 500);
  label(ctx, "Thread the rings, drop medicine, photograph the beacon,",
    boxX + 44, boxY + 166, 17, "#d7e6f5", "left", 500);
  label(ctx, "then land on the ice before the fuel runs out.",
    boxX + 44, boxY + 190, 17, "#d7e6f5", "left", 500);
  let y = boxY + 238;
  for (const [key, what] of CONTROLS) {
    label(ctx, key, boxX + 44, y, 16, AMBER, "left", 800);
    label(ctx, what, boxX + 268, y, 16, CREAM, "left", 500);
    y += 30;
  }
  const pulse = 0.72 + Math.sin(time * 3.2) * 0.28;
  ctx.save();
  ctx.globalAlpha = pulse;
  label(ctx, "PRESS ENTER TO FLY", boxX + 44, boxY + boxH - 40, 25, "#ffffff", "left", 900);
  ctx.restore();
}

export function drawPauseScreen(ctx, w, h) {
  ctx.fillStyle = "rgba(3,8,20,0.55)";
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 260, h / 2 - 110, 520, 220, 18);
  label(ctx, "PAUSED", w / 2, h / 2 - 58, 44, "#ffffff", "center", 900);
  label(ctx, "The aurora waits. Press P to keep flying.", w / 2, h / 2 - 6, 18, CREAM);
  label(ctx, "W/S throttle · arrows steer · SPACE drop · F photo · C view",
    w / 2, h / 2 + 34, 15, "#b9cfe4");
  label(ctx, "R restarts the mail run", w / 2, h / 2 + 62, 15, "#b9cfe4");
}

export function drawEndScreen(ctx, w, h, state) {
  const { plane, mission } = state;
  ctx.fillStyle = plane.crashed ? "rgba(30,6,8,0.52)" : "rgba(3,14,18,0.48)";
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 340, h / 2 - 190, 680, 380, 20);
  label(ctx, plane.crashed ? "DOWN IN THE SNOW" : "MAIL DELIVERED",
    w / 2, h / 2 - 128, 46, plane.crashed ? "#ff8a7a" : "#ffffff", "center", 900);
  label(ctx, gradeSortie(mission, plane), w / 2, h / 2 - 76, 18, CREAM);
  const mins = Math.floor(mission.elapsed / 60);
  const secs = Math.floor(mission.elapsed % 60);
  const rows = [
    ["Jobs completed", Math.min(mission.index, 8) + " / 8"],
    ["Final score", String(mission.score)],
    ["Flight time", mins + ":" + String(secs).padStart(2, "0")],
    ["Fuel remaining", Math.round(plane.fuel) + "%"],
    ["Hull remaining", Math.round(plane.hull) + "%"],
  ];
  let y = h / 2 - 28;
  for (const [name, value] of rows) {
    label(ctx, name, w / 2 - 210, y, 18, "#b9cfe4", "left", 600);
    label(ctx, value, w / 2 + 210, y, 19, "#ffffff", "right", 800);
    y += 34;
  }
  label(ctx, "PRESS R OR ENTER TO FLY AGAIN", w / 2, h / 2 + 146, 21, AMBER, "center", 900);
}
