// render3d.js — hand-rolled 3D projection and the polar-night scene:
// aurora sky, snow terrain mesh, frozen river, runway, rings and village.
// No engine, no assets: every pixel is computed from world.js heights.

import { terrainHeight, isFrozenWater, RUNWAY, VILLAGE, BEACON, CARGO_ZONE } from "./world.js";
import { drawChaseAircraft, drawCockpitFrame } from "./aircraft.js";
import { clamp, wrapAngle } from "./physics.js";

const FOG = [24, 44, 70];

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
function css(rgb, alpha = 1) {
  return `rgba(${rgb[0] | 0},${rgb[1] | 0},${rgb[2] | 0},${alpha})`;
}
function hash01(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Camera sits behind the tail in chase view, at the pilot's eyes in cockpit.
export function makeCamera(plane, view, w, h) {
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  const back = view === "cockpit" ? -8 : 102;
  const up = view === "cockpit" ? 5 : 34;
  const cam = {
    x: plane.x - fx * back,
    y: plane.y + up,
    z: plane.z - fz * back,
    heading: plane.heading,
    pitch: plane.pitch * 0.55 - (view === "cockpit" ? 0.02 : 0.10),
    roll: plane.roll * (view === "cockpit" ? 0.92 : 0.38),
    cx: w / 2, cy: h * 0.46, focal: h * 0.98, w, h,
  };
  cam.fx = fx; cam.fz = fz;
  cam.rx = Math.cos(plane.heading); cam.rz = -Math.sin(plane.heading);
  return cam;
}

export function project(cam, x, y, z) {
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
  const side = dx * cam.rx + dz * cam.rz;
  const ahead = dx * cam.fx + dz * cam.fz;
  const cosP = Math.cos(cam.pitch), sinP = Math.sin(cam.pitch);
  const up = dy * cosP - ahead * sinP;
  const depth = dy * sinP + ahead * cosP;
  if (depth < 4) return null;
  let sx = cam.cx + (side / depth) * cam.focal;
  let sy = cam.cy - (up / depth) * cam.focal;
  if (cam.roll) {
    const cosR = Math.cos(cam.roll), sinR = Math.sin(cam.roll);
    const ox = sx - cam.cx, oy = sy - cam.cy;
    sx = cam.cx + ox * cosR - oy * sinR;
    sy = cam.cy + ox * sinR + oy * cosR;
  }
  return { x: sx, y: sy, depth, scale: cam.focal / depth };
}

function polygon(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// --- Sky: gradient, stars, moon, aurora ribbons, far peak silhouette. ---
function drawSky(ctx, cam, time) {
  const { w, h } = cam;
  const grad = ctx.createLinearGradient(0, 0, 0, h * 0.72);
  grad.addColorStop(0, "#030816");
  grad.addColorStop(0.38, "#0a1d3d");
  grad.addColorStop(0.66, "#14506b");
  grad.addColorStop(0.85, "#2b7d8c");
  grad.addColorStop(1, "#7fb6b5");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Dawn glow low in the east (left when flying north, swings with heading).
  const glowAz = wrapAngle(Math.PI / 2 - cam.heading);
  const glowX = cam.cx + glowAz * cam.focal * 0.9;
  const glow = ctx.createRadialGradient(glowX, h * 0.62, 0, glowX, h * 0.62, w * 0.55);
  glow.addColorStop(0, "rgba(255,170,90,0.34)");
  glow.addColorStop(0.5, "rgba(240,120,110,0.12)");
  glow.addColorStop(1, "rgba(240,120,110,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Stars fixed to the celestial sphere.
  for (let i = 0; i < 260; i++) {
    const az = hash01(i * 3 + 1) * Math.PI * 2;
    const el = 0.06 + hash01(i * 3 + 2) * 1.15;
    const rel = wrapAngle(az - cam.heading);
    if (Math.abs(rel) > 1.25) continue;
    const x = cam.cx + rel * cam.focal;
    const y = cam.cy - Math.tan(el - cam.pitch) * cam.focal * 0.72;
    if (y < -4 || y > h * 0.66) continue;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(time * (0.7 + hash01(i)) + i));
    ctx.fillStyle = `rgba(235,245,255,${0.75 * tw})`;
    const r = hash01(i * 7) > 0.92 ? 1.9 : 1.1;
    ctx.fillRect(x, y, r, r);
  }

  drawAurora(ctx, cam, time);
  drawMoon(ctx, cam);
  drawFarPeaks(ctx, cam);
}

function drawAurora(ctx, cam, time) {
  const { w, h } = cam;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  for (let band = 0; band < 3; band++) {
    const baseY = h * (0.10 + band * 0.085);
    const amp = h * (0.045 + band * 0.016);
    const drift = time * (0.05 + band * 0.02) + band * 2.1;
    const headingShift = -cam.heading * w * 0.22;
    for (let layer = 0; layer < 3; layer++) {
      ctx.beginPath();
      const steps = 42;
      for (let i = 0; i <= steps; i++) {
        const x = (i / steps) * (w * 1.3) - w * 0.15;
        const wave = Math.sin(i * 0.34 + drift + headingShift * 0.004) * amp +
          Math.sin(i * 0.11 - drift * 0.7) * amp * 0.7;
        const y = baseY + wave + layer * h * 0.028;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let i = steps; i >= 0; i--) {
        const x = (i / steps) * (w * 1.3) - w * 0.15;
        const wave = Math.sin(i * 0.34 + drift + headingShift * 0.004) * amp +
          Math.sin(i * 0.11 - drift * 0.7) * amp * 0.7;
        const curtain = h * (0.10 - layer * 0.024) *
          (0.65 + 0.35 * Math.sin(i * 0.9 + time * 0.4 + band));
        ctx.lineTo(x, baseY + wave + layer * h * 0.028 + curtain);
      }
      ctx.closePath();
      const colours = [
        "rgba(64,255,170,A)", "rgba(40,220,210,A)", "rgba(150,110,255,A)",
      ];
      const alpha = (0.13 - layer * 0.032) * (1 - band * 0.18);
      ctx.fillStyle = colours[band].replace("A", alpha.toFixed(3));
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawMoon(ctx, cam) {
  const rel = wrapAngle(0.85 - cam.heading);
  if (Math.abs(rel) > 1.2) return;
  const x = cam.cx + rel * cam.focal;
  const y = cam.cy - Math.tan(0.52 - cam.pitch) * cam.focal * 0.72;
  const r = cam.h * 0.038;
  const halo = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 4.2);
  halo.addColorStop(0, "rgba(220,238,255,0.5)");
  halo.addColorStop(1, "rgba(220,238,255,0)");
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, r * 4.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#eef6ff";
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(170,195,220,0.55)";
  for (const [ox, oy, orr] of [[-0.3, -0.2, 0.2], [0.25, 0.3, 0.26], [0.4, -0.35, 0.14]]) {
    ctx.beginPath(); ctx.arc(x + ox * r, y + oy * r, orr * r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawFarPeaks(ctx, cam) {
  const { w, h } = cam;
  const horizon = cam.cy + Math.tan(-cam.pitch) * cam.focal * 0.55 + h * 0.10;
  for (const [shade, lift, seed] of [["#1c3a5c", 0.16, 5], ["#274b70", 0.10, 11]]) {
    ctx.beginPath();
    ctx.moveTo(-20, h);
    for (let x = -20; x <= w + 20; x += 26) {
      const az = cam.heading + (x - cam.cx) / cam.focal;
      const peak = Math.abs(Math.sin(az * 7 + seed)) * 0.6 +
        Math.abs(Math.sin(az * 17 + seed * 2)) * 0.4;
      ctx.lineTo(x, horizon - peak * h * lift - h * 0.02);
    }
    ctx.lineTo(w + 20, h);
    ctx.closePath();
    ctx.fillStyle = shade;
    ctx.fill();
  }
}

// --- Terrain mesh, painter-sorted, fogged with distance. ---
function terrainColour(x, z, height, slope, depth) {
  let base;
  if (isFrozenWater(x, z) && height < 12) {
    base = [126, 196, 220];                       // frozen river / lake ice
  } else if (slope > 1.25) {
    base = [104, 122, 150];                        // bare rock faces
  } else if (height < 210 && slope < 0.5 &&
      Math.sin(x * 0.004 + Math.sin(z * 0.003) * 2.2) +
      Math.sin(z * 0.005 + Math.sin(x * 0.002) * 1.8) > 0.55) {
    base = [36, 82, 72];                          // pine forest floor
  } else if (height < 90) {
    base = [182, 211, 235];                       // valley snow in shadow
  } else if (height < 380) {
    base = [205, 226, 244];                       // lit snowfields
  } else {
    base = [240, 248, 255];                       // high peaks
  }
  const grain = 0.94 + hash01(Math.floor(x / 92) * 57 + Math.floor(z / 92) * 131) * 0.11;
  const shade = clamp((0.80 + slope * 0.20) * grain, 0.66, 1.10);
  const lit = [base[0] * shade, base[1] * shade, base[2] * shade];
  const fogT = clamp((depth - 900) / 3400, 0, 0.82);
  return css(mix(lit, FOG, fogT));
}

function drawTerrain(ctx, cam) {
  const step = 92;
  const span = 2750;
  const originX = Math.round(cam.x / step) * step;
  const originZ = Math.round(cam.z / step) * step;
  const n = Math.floor(span * 2 / step);
  const points = [];
  for (let iz = 0; iz <= n; iz++) {
    points.push([]);
    for (let ix = 0; ix <= n; ix++) {
      const x = originX - span + ix * step;
      const z = originZ - span + iz * step;
      const y = terrainHeight(x, z);
      points[iz].push({ x, y, z, p: project(cam, x, y, z) });
    }
  }
  const cells = [];
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const a = points[iz][ix], b = points[iz][ix + 1];
      const c = points[iz + 1][ix + 1], d = points[iz + 1][ix];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const depth = (a.p.depth + b.p.depth + c.p.depth + d.p.depth) / 4;
      const minX = Math.min(a.p.x, b.p.x, c.p.x, d.p.x);
      const maxX = Math.max(a.p.x, b.p.x, c.p.x, d.p.x);
      const minY = Math.min(a.p.y, b.p.y, c.p.y, d.p.y);
      if (maxX < -60 || minX > cam.w + 60 || minY > cam.h + 60) continue;
      const slope = Math.max(Math.abs(b.y - a.y), Math.abs(d.y - a.y)) / step;
      cells.push({ a, b, c, d, depth, slope });
    }
  }
  cells.sort((p, q) => q.depth - p.depth);
  for (const cell of cells) {
    const midX = (cell.a.x + cell.c.x) / 2;
    const midZ = (cell.a.z + cell.c.z) / 2;
    const midY = (cell.a.y + cell.c.y) / 2;
    const fill = terrainColour(midX, midZ, midY, cell.slope, cell.depth);
    polygon(ctx, [cell.a.p, cell.b.p, cell.c.p, cell.d.p], fill);
    ctx.strokeStyle = fill; // seal hairline gaps between mesh cells
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
}

// --- Built things: runway, rings, village, beacon, trees, poles. ---
function glowDot(ctx, p, radius, colour) {
  const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 3.4);
  g.addColorStop(0, colour);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, radius * 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff6dd";
  ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, radius * 0.45), 0, Math.PI * 2); ctx.fill();
}

function drawRunway(ctx, cam, time) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
  const corners = [
    [RUNWAY.x - hw, RUNWAY.z - hl], [RUNWAY.x + hw, RUNWAY.z - hl],
    [RUNWAY.x + hw, RUNWAY.z + hl], [RUNWAY.x - hw, RUNWAY.z + hl],
  ].map(([x, z]) => project(cam, x, 4.5, z));
  if (corners.some((p) => !p)) return;
  polygon(ctx, corners, "#20344c");
  // Centreline dashes and threshold bars.
  ctx.fillStyle = "#e8f2fb";
  for (let z = -hl + 40; z < hl - 30; z += 74) {
    const a = project(cam, RUNWAY.x - 3, 5, RUNWAY.z + z);
    const b = project(cam, RUNWAY.x + 3, 5, RUNWAY.z + z);
    const c = project(cam, RUNWAY.x + 3, 5, RUNWAY.z + z + 34);
    const d = project(cam, RUNWAY.x - 3, 5, RUNWAY.z + z + 34);
    if (a && b && c && d) polygon(ctx, [a, b, c, d], "rgba(232,242,251,0.9)");
  }
  // Amber edge lights, sequenced flashers down the centre of the approach.
  for (let z = -hl; z <= hl; z += 76) {
    for (const side of [-1, 1]) {
      const p = project(cam, RUNWAY.x + side * (hw + 7), 7, RUNWAY.z + z);
      if (p && p.depth < 3600) glowDot(ctx, p, clamp(140 / p.depth, 1, 5), "rgba(255,176,66,0.95)");
    }
  }
  for (let i = 0; i < 6; i++) {
    const p = project(cam, RUNWAY.x, 7, RUNWAY.z - hl - 60 - i * 85);
    if (p && Math.sin(time * 6 - i * 1.1) > 0.25) {
      glowDot(ctx, p, clamp(190 / p.depth, 1.2, 6), "rgba(255,240,200,1)");
    }
  }
  // Hangar and windsock beside the strip.
  const hangar = project(cam, RUNWAY.x + 215, 4, RUNWAY.z - 260);
  if (hangar && hangar.depth < 3200) {
    const s = hangar.scale;
    ctx.fillStyle = "#5c2e35";
    ctx.fillRect(hangar.x - 46 * s, hangar.y - 30 * s, 92 * s, 30 * s);
    polygon(ctx, [
      { x: hangar.x - 52 * s, y: hangar.y - 30 * s },
      { x: hangar.x, y: hangar.y - 52 * s },
      { x: hangar.x + 52 * s, y: hangar.y - 30 * s },
    ], "#e8dcc0");
    ctx.fillStyle = "#ffd98a";
    ctx.fillRect(hangar.x - 30 * s, hangar.y - 20 * s, 14 * s, 12 * s);
    ctx.fillRect(hangar.x + 14 * s, hangar.y - 20 * s, 14 * s, 12 * s);
  }
}

function drawRing(ctx, cam, objective, active, time, done) {
  const centre = project(cam, objective.x, objective.y, objective.z);
  if (!centre || centre.depth > 5200) return;
  const points = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const p = project(cam,
      objective.x + Math.cos(a) * objective.radius,
      objective.y + Math.sin(a) * objective.radius,
      objective.z);
    if (!p) return;
    points.push(p);
  }
  const pulse = active ? 1 + Math.sin(time * 4) * 0.10 : 1;
  ctx.save();
  ctx.lineJoin = "round";
  const trace = (width, style) => {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.stroke();
  };
  const base = clamp(centre.scale * 4.4, 2.2, 15) * pulse;
  if (done) {
    trace(base * 0.7, "rgba(90,255,180,0.35)");
  } else if (active) {
    trace(base * 2.6, "rgba(255,170,50,0.20)");
    trace(base * 1.5, "rgba(255,186,73,0.95)");
    trace(base * 0.55, "rgba(255,246,220,0.98)");
    // Chevrons on the hoop point the way through.
    ctx.fillStyle = "#ffd98a";
    for (let i = 0; i < 4; i++) {
      const p = points[i * 10 + 5];
      const r = clamp(centre.scale * 7, 3, 18);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r);
      ctx.lineTo(p.x + r * 0.8, p.y + r * 0.7);
      ctx.lineTo(p.x - r * 0.8, p.y + r * 0.7);
      ctx.closePath(); ctx.fill();
    }
    // Light pillar so the active ring is findable from far off.
    const foot = project(cam, objective.x, terrainHeight(objective.x, objective.z), objective.z);
    if (foot) {
      const grad = ctx.createLinearGradient(0, centre.y, 0, foot.y);
      grad.addColorStop(0, "rgba(255,190,90,0.30)");
      grad.addColorStop(1, "rgba(255,190,90,0)");
      ctx.fillStyle = grad;
      const wdt = clamp(centre.scale * 9, 3, 30);
      ctx.fillRect(centre.x - wdt / 2, centre.y, wdt, foot.y - centre.y);
    }
  } else {
    trace(base * 0.9, "rgba(120,220,230,0.45)");
  }
  ctx.restore();
}

function drawVillageAndBeacon(ctx, cam, scenery, time) {
  const items = [];
  for (const house of scenery.houses) {
    const p = project(cam, house.x, house.y, house.z);
    if (p && p.depth < 3400) items.push({ kind: "house", house, p });
  }
  for (const tree of scenery.trees) {
    const p = project(cam, tree.x, tree.y, tree.z);
    if (p && p.depth < 2300 && p.x > -80 && p.x < cam.w + 80) {
      items.push({ kind: "tree", tree, p });
    }
  }
  for (const pole of scenery.poles) {
    const p = project(cam, pole.x, pole.y + 16, pole.z);
    if (p && p.depth < 3000) items.push({ kind: "pole", pole, p });
  }
  items.sort((a, b) => b.p.depth - a.p.depth);

  for (const item of items) {
    const { p } = item;
    const s = p.scale;
    if (item.kind === "tree") {
      const hgt = item.tree.size * s;
      if (hgt < 2.5) continue;
      const wdt = hgt * 0.34;
      const tone = item.tree.tone;
      ctx.fillStyle = tone > 0.6 ? "#123c34" : "#0d2f33";
      for (let tier = 0; tier < 3; tier++) {
        const ty = p.y - hgt * (0.32 + tier * 0.26);
        const tw = wdt * (1 - tier * 0.26);
        ctx.beginPath();
        ctx.moveTo(p.x - tw, ty);
        ctx.lineTo(p.x, ty - hgt * 0.42);
        ctx.lineTo(p.x + tw, ty);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = "rgba(235,246,255,0.75)";
      ctx.beginPath();
      ctx.moveTo(p.x - wdt * 0.3, p.y - hgt * 0.86);
      ctx.lineTo(p.x, p.y - hgt * 1.02);
      ctx.lineTo(p.x + wdt * 0.3, p.y - hgt * 0.86);
      ctx.closePath(); ctx.fill();
    } else if (item.kind === "house") {
      const house = item.house;
      const wdt = house.w * s, hgt = house.h * s;
      if (wdt < 2) continue;
      ctx.fillStyle = house.roof > 0.5 ? "#6e3540" : "#33506b";
      ctx.fillRect(p.x - wdt / 2, p.y - hgt, wdt, hgt);
      polygon(ctx, [
        { x: p.x - wdt * 0.62, y: p.y - hgt },
        { x: p.x, y: p.y - hgt * 1.55 },
        { x: p.x + wdt * 0.62, y: p.y - hgt },
      ], "#e9f1f8");
      // Lit windows: the village is awake, waiting for the mail.
      ctx.fillStyle = `rgba(255,205,110,${house.lit})`;
      const win = Math.max(1.4, wdt * 0.14);
      ctx.fillRect(p.x - wdt * 0.32, p.y - hgt * 0.72, win, win);
      ctx.fillRect(p.x + wdt * 0.16, p.y - hgt * 0.72, win, win);
      if (p.depth < 900) glowDot(ctx, { x: p.x, y: p.y - hgt * 0.6 },
        clamp(90 / p.depth, 1, 4), "rgba(255,196,96,0.55)");
    } else {
      const top = p;
      const foot = project(cam, item.pole.x, item.pole.y, item.pole.z);
      if (foot) {
        ctx.strokeStyle = "rgba(30,42,60,0.9)";
        ctx.lineWidth = Math.max(1, s * 0.7);
        ctx.beginPath(); ctx.moveTo(foot.x, foot.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      }
      glowDot(ctx, top, clamp(120 / p.depth, 1, 4.5), "rgba(140,230,255,0.9)");
    }
  }

  // Aurora beacon: lattice tower, rotating beam, red aircraft warning lamp.
  const baseY = terrainHeight(BEACON.x, BEACON.z);
  const foot = project(cam, BEACON.x, baseY, BEACON.z);
  const top = project(cam, BEACON.x, baseY + 95, BEACON.z);
  if (foot && top && foot.depth < 5200) {
    ctx.strokeStyle = "#22344c";
    ctx.lineWidth = Math.max(1.5, top.scale * 1.6);
    ctx.beginPath();
    ctx.moveTo(foot.x - 14 * foot.scale, foot.y);
    ctx.lineTo(top.x, top.y);
    ctx.lineTo(foot.x + 14 * foot.scale, foot.y);
    ctx.moveTo(foot.x - 9 * foot.scale, foot.y - (foot.y - top.y) * 0.45);
    ctx.lineTo(foot.x + 9 * foot.scale, foot.y - (foot.y - top.y) * 0.45);
    ctx.stroke();
    const beamAngle = time * 0.7;
    const beamEnd = project(cam,
      BEACON.x + Math.sin(beamAngle) * 900, baseY + 150,
      BEACON.z + Math.cos(beamAngle) * 900);
    if (beamEnd) {
      const grad = ctx.createLinearGradient(top.x, top.y, beamEnd.x, beamEnd.y);
      grad.addColorStop(0, "rgba(255,240,190,0.5)");
      grad.addColorStop(1, "rgba(255,240,190,0)");
      ctx.strokeStyle = grad;
      ctx.lineWidth = Math.max(2, top.scale * 5);
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(beamEnd.x, beamEnd.y); ctx.stroke();
    }
    glowDot(ctx, top, clamp(260 / top.depth, 1.6, 7), "rgba(255,90,80,0.95)");
  }

  // Cargo clearing: ring of green lamps and stacked crates.
  const centre = project(cam, CARGO_ZONE.x, 28, CARGO_ZONE.z);
  if (centre && centre.depth < 4200) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const p = project(cam,
        CARGO_ZONE.x + Math.cos(a) * CARGO_ZONE.radius, 30,
        CARGO_ZONE.z + Math.sin(a) * CARGO_ZONE.radius);
      if (p) glowDot(ctx, p, clamp(150 / p.depth, 1.2, 5), "rgba(90,255,170,0.95)");
    }
  }
  void VILLAGE;
}

function drawSnowfall(ctx, cam, plane, time) {
  ctx.strokeStyle = "rgba(235,246,255,0.5)";
  ctx.lineWidth = 1.4;
  const speedStretch = clamp(plane.speed / 55, 0.4, 1.7);
  ctx.beginPath();
  for (let i = 0; i < 90; i++) {
    const seed = i * 17.31;
    const x = ((hash01(seed) * cam.w + time * (30 + plane.speed * 1.4) * (0.4 + hash01(seed + 1))) % (cam.w + 60)) - 30;
    const y = ((hash01(seed + 2) * cam.h + time * (46 + plane.speed)) % (cam.h + 40)) - 20;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9 * speedStretch, y + 3.5 * speedStretch);
  }
  ctx.stroke();
}

// One full frame of the world (HUD is hud.js, drawn afterwards).
export function renderScene(ctx, w, h, state) {
  const { plane, scenery, mission, time, view } = state;
  const cam = makeCamera(plane, view, w, h);
  drawSky(ctx, cam, time);
  drawTerrain(ctx, cam);
  drawRunway(ctx, cam, time);
  drawVillageAndBeacon(ctx, cam, scenery, time);
  mission.objectives.forEach((objective, i) => {
    if (objective.kind === "ring") {
      drawRing(ctx, cam, objective, i === mission.index, time, i < mission.index);
    }
  });
  // Objective marker for non-ring jobs.
  const active = mission.objectives[mission.index];
  if (active && active.kind !== "ring") {
    const p = project(cam, active.x, active.y, active.z);
    if (p && p.depth < 6000) {
      glowDot(ctx, p, clamp(320 / p.depth, 2, 9), "rgba(255,196,96,1)");
      ctx.strokeStyle = "rgba(255,217,138,0.85)";
      ctx.lineWidth = 2;
      const r = clamp(p.scale * 26, 9, 44) * (1 + Math.sin(time * 3.4) * 0.12);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
    }
  }
  // Aircraft shadow on the snow below.
  if (view === "chase") {
    const groundY = terrainHeight(plane.x, plane.z);
    const shadow = project(cam, plane.x, groundY + 1, plane.z);
    if (shadow && plane.y - groundY < 420) {
      ctx.fillStyle = `rgba(8,18,34,${0.34 * (1 - (plane.y - groundY) / 460)})`;
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, 52 * shadow.scale, 13 * shadow.scale,
        -plane.roll * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    drawChaseAircraft(ctx, w, h, plane, time);
  } else {
    drawCockpitFrame(ctx, w, h, plane, time);
  }
  drawSnowfall(ctx, cam, plane, time);
  return cam;
}
