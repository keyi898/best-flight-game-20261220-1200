// aircraft.js — the mail plane, drawn as shaded shapes in chase view and
// as nose, prop arc and panel in cockpit view. Crimson and cream, on skis,
// with lit navigation lamps so it reads as built, not sketched.

function poly(ctx, points, fill) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function lamp(ctx, x, y, colour, radius, glow) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius * glow);
  g.addColorStop(0, colour);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius * glow, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff7e0";
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.42, 0, Math.PI * 2);
  ctx.fill();
}

// Chase view: camera sits behind and a little above the tail. The whole
// airframe banks and pitches with the flight model; control surfaces move.
export function drawChaseAircraft(ctx, w, h, plane, time) {
  const cx = w / 2;
  const cy = h * 0.585 + Math.sin(time * 2.1) * 3 - plane.pitch * 46;
  const s = Math.min(w, h) / 800; // scale unit

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.82);
  ctx.scale(s, s);

  // Soft shadow of the airframe on the snow is drawn by the renderer;
  // here: exhaust haze trailing from the cowling.
  for (let i = 0; i < 5; i++) {
    const t = (time * 1.6 + i / 5) % 1;
    ctx.fillStyle = `rgba(210,228,245,${0.10 * (1 - t)})`;
    ctx.beginPath();
    ctx.ellipse(26 + t * 30, 34 + t * 66, 12 + t * 30, 7 + t * 16, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main wing, behind the fuselage: crimson top, cream underside edge.
  poly(ctx, [[-268, -38], [-44, -58], [44, -58], [268, -38], [252, -8], [40, -26], [-40, -26], [-252, -8]], "#8e1f2f");
  poly(ctx, [[-268, -38], [-44, -58], [44, -58], [268, -38], [260, -28], [-260, -28]], "#c22e42");
  // Wing tips and ailerons (deflect with roll).
  const ail = plane.roll * 16;
  poly(ctx, [[-268, -38], [-196, -46], [-192, -18 + ail], [-252, -8]], "#e8dcc0");
  poly(ctx, [[268, -38], [196, -46], [192, -18 - ail], [252, -8]], "#e8dcc0");
  // Struts down to the skis.
  ctx.strokeStyle = "#2b3444";
  ctx.lineWidth = 7;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 118, -34); ctx.lineTo(side * 62, 78);
    ctx.moveTo(side * 40, -22); ctx.lineTo(side * 62, 78);
    ctx.stroke();
  }
  // Skis.
  for (const side of [-1, 1]) {
    poly(ctx, [[side * 44, 84], [side * 86, 84], [side * 96, 74], [side * 88, 94], [side * 46, 96]], "#37445c");
    poly(ctx, [[side * 44, 84], [side * 86, 84], [side * 88, 90], [side * 46, 90]], "#d9b45c");
  }

  // Fuselage: tapered body seen from behind-above, cream cheatline.
  poly(ctx, [[-34, -66], [34, -66], [27, 34], [12, 96], [-12, 96], [-27, 34]], "#a92438");
  poly(ctx, [[-34, -66], [-8, -72], [-6, 92], [-12, 96], [-27, 34]], "#c22e42");
  poly(ctx, [[-28, 6], [28, 6], [24, 30], [-24, 30]], "#f2e4c4");
  poly(ctx, [[-24, 44], [24, 44], [19, 62], [-19, 62]], "#123c4a");

  // Cabin glass with a warm interior glow and pilot silhouette.
  poly(ctx, [[-27, -64], [27, -64], [22, -18], [-22, -18]], "#0d2b3d");
  poly(ctx, [[-27, -64], [0, -70], [0, -18], [-22, -18]], "#1d5a73");
  ctx.fillStyle = "rgba(255,196,96,0.85)";
  ctx.beginPath(); ctx.arc(0, -40, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#20303f";
  ctx.beginPath(); ctx.arc(0, -43, 6.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-8, -38, 16, 18);

  // Tailplane and fin, rudder deflected in turns.
  poly(ctx, [[-104, 78], [-16, 66], [16, 66], [104, 78], [96, 96], [-96, 96]], "#8e1f2f");
  poly(ctx, [[-104, 78], [104, 78], [100, 86], [-100, 86]], "#e8dcc0");
  const rud = Math.sin(plane.roll) * 10;
  poly(ctx, [[-7, 96], [7, 96], [5 + rud, 34], [-5 + rud, 30]], "#c22e42");
  poly(ctx, [[-5 + rud, 30], [5 + rud, 34], [4 + rud, 52], [-4 + rud, 50]], "#f2e4c4");

  // Propeller blur ahead of the cowling (visible over the nose).
  ctx.save();
  ctx.translate(0, -78);
  ctx.fillStyle = "rgba(220,235,250,0.16)";
  ctx.beginPath(); ctx.ellipse(0, 0, 96, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(Math.sin(plane.propAngle) * 0.12);
  poly(ctx, [[-96, -4], [96, -4], [88, 5], [-88, 5]], "rgba(30,38,52,0.55)");
  ctx.restore();
  ctx.fillStyle = "#f2e4c4";
  ctx.beginPath(); ctx.arc(0, -74, 10, 0, Math.PI * 2); ctx.fill();

  // Navigation lamps: red left, green right, white tail strobe.
  lamp(ctx, -264, -30, "rgba(255,70,60,0.9)", 9, 3.2);
  lamp(ctx, 264, -30, "rgba(70,255,150,0.9)", 9, 3.2);
  if (Math.sin(time * 5.2) > 0.72) lamp(ctx, 0, 98, "rgba(255,255,255,0.95)", 8, 3.6);

  ctx.restore();
}

// Cockpit view: pillars, glareshield, nose and spinning prop arc. The
// instrument panel itself is drawn by hud.js so gauges stay readable.
export function drawCockpitFrame(ctx, w, h, plane, time) {
  const horizonDip = plane.pitch * h * 0.32;
  ctx.save();
  // Nose cowling.
  const noseY = h * 0.71 - horizonDip * 0.35;
  poly(ctx, [[w * 0.34, h], [w * 0.42, noseY], [w * 0.58, noseY], [w * 0.66, h]], "#7e1c2c");
  poly(ctx, [[w * 0.42, noseY], [w * 0.50, noseY - 14], [w * 0.58, noseY], [w * 0.60, h], [w * 0.50, h]], "#a92438");
  poly(ctx, [[w * 0.44, h * 0.93], [w * 0.56, h * 0.93], [w * 0.585, h], [w * 0.415, h]], "#f2e4c4");
  // Prop arc.
  ctx.strokeStyle = "rgba(225,240,252,0.13)";
  ctx.lineWidth = 20;
  ctx.beginPath();
  ctx.arc(w / 2, noseY - 6, w * 0.155, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.strokeStyle = "rgba(20,28,40,0.5)";
  ctx.lineWidth = 7;
  const blade = plane.propAngle % Math.PI;
  ctx.beginPath();
  ctx.moveTo(w / 2 - Math.cos(blade) * w * 0.18, noseY - 6 - Math.sin(blade) * w * 0.055);
  ctx.lineTo(w / 2 + Math.cos(blade) * w * 0.18, noseY - 6 + Math.sin(blade) * w * 0.055);
  ctx.stroke();
  // Windscreen pillars and top rail.
  ctx.fillStyle = "#101826";
  poly(ctx, [[0, h], [0, 0], [w * 0.055, 0], [w * 0.16, h]], "#101826");
  poly(ctx, [[w, h], [w, 0], [w * 0.945, 0], [w * 0.84, h]], "#101826");
  ctx.fillRect(0, 0, w, h * 0.045);
  ctx.fillStyle = "rgba(242,228,196,0.75)";
  ctx.font = `700 ${Math.round(h * 0.020)}px "Segoe UI", sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText("FROSTLINE · TALVIK MAIL", w * 0.075, h * 0.030);
  ctx.restore();
}
