// The view over the nose: a hand-rolled perspective renderer on canvas 2D.
// Low-poly island mesh, lantern gates, villages, boats, clouds and the plane
// herself — no engine, no assets, everything drawn from numbers.

import { RUNWAY, TREES, HOUSES, BOATS, CLOUDS, terrainHeight } from "./world.js";
import { predictedImpact } from "./flight.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function makeCamera(f, W, H) {
  const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
  const rx = Math.cos(f.heading), rz = -Math.sin(f.heading);
  const cam = {
    x: f.x - fx * 42, y: f.y + 15 - f.pitch * 22, z: f.z - fz * 42,
    fx, fz, rx, rz, focal: H * 0.92, cx: W / 2,
    horizon: H * 0.455 + f.pitch * H * 0.62,
    roll: f.roll,
  };
  cam.project = (x, y, z) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const depth = dx * fx + dz * fz;
    if (depth < 9) return null;
    const side = dx * rx + dz * rz;
    let sx = cam.cx + (side / depth) * cam.focal;
    let sy = cam.horizon - (dy / depth) * cam.focal;
    // The world tilts against the bank, but only part-way: full roll nauseates.
    const a = -cam.roll * 0.52, ox = sx - cam.cx, oy = sy - cam.horizon;
    sx = cam.cx + ox * Math.cos(a) - oy * Math.sin(a);
    sy = cam.horizon + ox * Math.sin(a) + oy * Math.cos(a);
    return { x: sx, y: sy, depth, scale: cam.focal / depth };
  };
  return cam;
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function groundColour(h, slope, x, z, time) {
  if (h < 0.5) {
    const sparkle = 0.5 + 0.5 * Math.sin(x * 0.013 + z * 0.011 + time * 1.7);
    return `rgb(${36 + sparkle * 9},${106 + sparkle * 13},${150 + sparkle * 15})`;
  }
  if (h < 3.5) return "#e6cf9a";
  if (h < 42) return slope > 0.5 ? "#7d9b57" : "#8fae5f";
  if (h < 95) return slope > 0.55 ? "#6d7f52" : "#5f8a54";
  if (h < 150) return slope > 0.5 ? "#7a7268" : "#4f7450";
  if (h < 205) return "#8b8578";
  return "#f4f1e8";
}

function drawSky(ctx, W, H, f, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, f.route.sky[0]);
  grad.addColorStop(0.52, f.route.sky[1]);
  grad.addColorStop(0.72, f.route.sky[2]);
  grad.addColorStop(1, f.route.sky[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Sun, placed by bearing so it swings honestly as you turn.
  const sunBearing = 2.25;
  let rel = sunBearing - f.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.25) {
    const sx = cam.cx + Math.tan(rel) * cam.focal;
    const sy = cam.horizon - H * 0.24;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190);
    glow.addColorStop(0, f.route.sun);
    glow.addColorStop(0.18, "rgba(255,240,200,.75)");
    glow.addColorStop(1, "rgba(255,240,200,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sx - 200, sy - 200, 400, 400);
    ctx.beginPath(); ctx.arc(sx, sy, 27, 0, Math.PI * 2);
    ctx.fillStyle = f.route.sun; ctx.fill();
  }

  // Far ridge silhouette, parallax-slow, in two washes.
  for (const [amp, base, colour] of [[46, 6, "rgba(70,90,130,.34)"], [30, 2, "rgba(52,72,104,.42)"]]) {
    ctx.beginPath();
    ctx.moveTo(0, cam.horizon + base);
    for (let x = 0; x <= W; x += 32) {
      const a = f.heading + (x - cam.cx) / cam.focal;
      const y = cam.horizon + base - Math.abs(Math.sin(a * 3.1) * amp + Math.sin(a * 7.7) * amp * 0.4);
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, cam.horizon + base + 30);
    ctx.lineTo(0, cam.horizon + base + 30);
    ctx.closePath();
    ctx.fillStyle = colour;
    ctx.fill();
  }
  void time;
}

function drawTerrain(ctx, W, H, f, cam, time) {
  // Sea first, so gaps at the mesh edge still read as water.
  ctx.fillStyle = "#2e6d99";
  ctx.fillRect(0, Math.max(0, cam.horizon - 4), W, H);

  const step = 90, span = 21;
  const ox = Math.round(f.x / step) * step, oz = Math.round(f.z / step) * step;
  const grid = [];
  for (let j = -span; j <= span; j++) {
    const row = [];
    for (let i = -span; i <= span; i++) {
      const x = ox + i * step, z = oz + j * step;
      const h = terrainHeight(x, z);
      row.push({ x, z, h, p: cam.project(x, Math.max(h, 0), z) });
    }
    grid.push(row);
  }
  const quads = [];
  for (let j = 0; j < grid.length - 1; j++) {
    for (let i = 0; i < grid[j].length - 1; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      const depth = (a.p.depth + c.p.depth) / 2;
      if (depth > 3400) continue;
      quads.push({ a, b, c, d, depth });
    }
  }
  quads.sort((p, q) => q.depth - p.depth);
  for (const q of quads) {
    const h = (q.a.h + q.b.h + q.c.h + q.d.h) / 4;
    const slope = Math.abs(q.a.h - q.c.h) / step + Math.abs(q.b.h - q.d.h) / step;
    poly(ctx, [q.a.p, q.b.p, q.c.p, q.d.p], groundColour(h, slope, q.a.x, q.a.z, time));
    const fogA = clamp((q.depth - 900) / 2600, 0, 0.62);
    if (fogA > 0.02) poly(ctx, [q.a.p, q.b.p, q.c.p, q.d.p], f.route.fog + fogA + ")");
  }
}

function drawRunway(ctx, f, cam, time) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
  const corners = [
    [-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl],
  ].map(([dx, dz]) => cam.project(RUNWAY.x + dx, 7, RUNWAY.z + dz));
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, "#3c4148");
  // Threshold bars and centreline dashes, laid in world space.
  ctx.strokeStyle = "rgba(255,250,235,.92)";
  for (let i = -3; i <= 3; i++) {
    const a = cam.project(RUNWAY.x + i * 5.4, 7.4, RUNWAY.z - hl + 14);
    const b = cam.project(RUNWAY.x + i * 5.4, 7.4, RUNWAY.z - hl + 58);
    if (a && b) { ctx.lineWidth = Math.max(1, a.scale * 2.4); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  for (let z = -hl + 90; z < hl - 40; z += 62) {
    const a = cam.project(RUNWAY.x, 7.4, RUNWAY.z + z);
    const b = cam.project(RUNWAY.x, 7.4, RUNWAY.z + z + 34);
    if (a && b) { ctx.lineWidth = Math.max(1, a.scale * 1.7); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
  }
  // Edge lanterns, lit and breathing.
  for (let z = -hl; z <= hl; z += 78) {
    for (const side of [-1, 1]) {
      const p = cam.project(RUNWAY.x + side * (hw + 5), 9, RUNWAY.z + z);
      if (!p) continue;
      const r = clamp(p.scale * 2.2, 1.2, 6) * (1 + 0.18 * Math.sin(time * 3 + z));
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.4, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,196,92,.28)"; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffd98a"; ctx.fill();
    }
  }
  void f;
}

function drawPads(ctx, f, cam, time) {
  for (const pad of f.route.pads) {
    const pts = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const p = cam.project(pad.x + Math.cos(a) * pad.r, pad.y + 2, pad.z + Math.sin(a) * pad.r);
      if (p) pts.push(p);
    }
    if (pts.length > 8) {
      poly(ctx, pts, pad.done ? "rgba(110,220,150,.30)" : "rgba(255,178,84,.34)");
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.strokeStyle = pad.done ? "#8fe8ae" : "#ffc46b";
      ctx.lineWidth = 3; ctx.stroke();
    }
    const c = cam.project(pad.x, pad.y + 3, pad.z);
    if (!c) continue;
    if (!pad.done) {
      const beam = ctx.createLinearGradient(0, c.y - 240 * c.scale * 8, 0, c.y);
      beam.addColorStop(0, "rgba(255,196,107,0)");
      beam.addColorStop(1, "rgba(255,196,107,.34)");
      ctx.fillStyle = beam;
      const bw = clamp(c.scale * 26, 3, 60);
      ctx.fillRect(c.x - bw / 2, c.y - clamp(c.scale * 900, 30, 320), bw, clamp(c.scale * 900, 30, 320));
    }
    ctx.font = `600 ${clamp(c.scale * 30, 10, 19)}px Georgia, serif`;
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(20,26,40,.55)";
    const label = pad.done ? "✓ " + pad.name : "✉ " + pad.name;
    const w = ctx.measureText(label).width + 18;
    ctx.fillRect(c.x - w / 2, c.y - 34, w, 24);
    ctx.fillStyle = "#fff3d6";
    ctx.fillText(label, c.x, c.y - 17);
    void time;
  }
}

function gateBasis(f, index) {
  const g = f.route.gates[index];
  const next = f.route.gates[index + 1] || { x: RUNWAY.x, y: 60, z: RUNWAY.z };
  let dx = next.x - g.x, dz = next.z - g.z;
  const len = Math.hypot(dx, dz) || 1;
  dx /= len; dz /= len;
  return { rightX: dz, rightZ: -dx }; // ring faces along the route
}

function drawGates(ctx, f, cam, time) {
  const firstOpen = f.route.gates.findIndex((g) => !g.done && g.kind === "gate");
  const items = f.route.gates.map((g, i) => ({ g, i, p: cam.project(g.x, g.y, g.z) }))
    .filter((it) => it.p).sort((a, b) => b.p.depth - a.p.depth);
  for (const { g, i, p } of items) {
    const { rightX, rightZ } = gateBasis(f, i);
    const pts = [];
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      const q = cam.project(
        g.x + Math.cos(a) * g.r * rightX,
        g.y + Math.sin(a) * g.r,
        g.z + Math.cos(a) * g.r * rightZ,
      );
      if (q) pts.push(q);
    }
    if (pts.length < 12) continue;
    const isNext = i === firstOpen;
    const colour = g.done ? "rgba(140,230,170,.55)"
      : g.kind === "fuel" ? "#ffb84d" : isNext ? "#ffe08a" : "rgba(255,214,140,.78)";
    ctx.beginPath();
    pts.forEach((q, k) => (k ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
    ctx.closePath();
    ctx.strokeStyle = colour;
    ctx.lineWidth = clamp(p.scale * (isNext ? 7 : 5), 2, 13);
    ctx.shadowColor = colour;
    ctx.shadowBlur = isNext ? 22 : 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // Paper lanterns strung around the hoop.
    for (let k = 0; k < 10; k++) {
      const q = pts[Math.floor((k / 10) * pts.length)];
      const r = clamp(p.scale * 4.4, 1.6, 8) * (1 + 0.15 * Math.sin(time * 2.6 + k));
      ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
      ctx.fillStyle = g.kind === "fuel" ? "#ff9d3c" : "#fff0bd";
      ctx.fill();
    }
    if (isNext && p.depth > 120) {
      const bob = Math.sin(time * 3.2) * 6;
      ctx.beginPath();
      ctx.moveTo(p.x - 13, p.y - g.r * p.scale - 34 + bob);
      ctx.lineTo(p.x + 13, p.y - g.r * p.scale - 34 + bob);
      ctx.lineTo(p.x, p.y - g.r * p.scale - 16 + bob);
      ctx.closePath();
      ctx.fillStyle = "#ffe08a"; ctx.fill();
    }
    if (g.kind === "fuel" && !g.done) {
      ctx.font = `700 ${clamp(p.scale * 34, 11, 22)}px Georgia, serif`;
      ctx.textAlign = "center"; ctx.fillStyle = "#fff3d6";
      ctx.fillText("FUEL", p.x, p.y + 6);
    }
  }
}

function drawScatter(ctx, f, cam, time) {
  const items = [];
  for (const t of TREES) {
    const p = cam.project(t.x, t.y, t.z);
    if (p && p.depth < 1900) items.push({ kind: "tree", p, t });
  }
  for (const h of HOUSES) {
    const p = cam.project(h.x, h.y, h.z);
    if (p && p.depth < 2400) items.push({ kind: "house", p, t: h });
  }
  for (const b of BOATS) {
    const p = cam.project(b.x, 1, b.z);
    if (p && p.depth < 2600) items.push({ kind: "boat", p, t: b });
  }
  items.sort((a, b) => b.p.depth - a.p.depth);
  for (const { kind, p, t } of items) {
    if (kind === "tree") {
      const h = clamp(p.scale * 26 * t.s, 2, 64), w = h * 0.42;
      ctx.fillStyle = "#5a4632";
      ctx.fillRect(p.x - w * 0.07, p.y - h * 0.24, w * 0.14, h * 0.24);
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y - h * 0.18);
      ctx.lineTo(p.x, p.y - h);
      ctx.lineTo(p.x + w / 2, p.y - h * 0.18);
      ctx.closePath();
      ctx.fillStyle = t.hue > 0.82 ? "#c97b4a" : t.hue > 0.5 ? "#3e6b3f" : "#2f5d3a";
      ctx.fill();
    } else if (kind === "house") {
      const w = clamp(p.scale * 30 * t.s, 3, 74), h = w * 0.52;
      ctx.fillStyle = "#f2e4c8";
      ctx.fillRect(p.x - w / 2, p.y - h, w, h);
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - h);
      ctx.lineTo(p.x, p.y - h * 1.62);
      ctx.lineTo(p.x + w * 0.62, p.y - h);
      ctx.closePath();
      ctx.fillStyle = t.roof > 0.5 ? "#b6543e" : "#7a4a3a";
      ctx.fill();
      if (w > 16) {
        ctx.fillStyle = "#ffd98a";
        ctx.fillRect(p.x - w * 0.24, p.y - h * 0.62, w * 0.16, h * 0.3);
        ctx.fillRect(p.x + w * 0.1, p.y - h * 0.62, w * 0.16, h * 0.3);
      }
    } else {
      const w = clamp(p.scale * 34 * t.s, 3, 66);
      ctx.beginPath();
      ctx.moveTo(p.x - w / 2, p.y);
      ctx.lineTo(p.x + w / 2, p.y);
      ctx.lineTo(p.x + w * 0.32, p.y + w * 0.16);
      ctx.lineTo(p.x - w * 0.32, p.y + w * 0.16);
      ctx.closePath();
      ctx.fillStyle = "#8a5a3b"; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - w * 0.72);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(p.x + w * 0.4, p.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(255,250,238,.94)"; ctx.fill();
    }
  }
  void f; void time;
}

function drawClouds(ctx, f, cam, time) {
  const items = CLOUDS.map((c) => ({
    c, p: cam.project(c.x + Math.sin(time * 0.01 * c.drift) * 60, c.y, c.z),
  })).filter((it) => it.p && it.p.depth > 160 && it.p.depth < 4200)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of items) {
    const w = clamp(p.scale * c.s, 12, 420), h = w * 0.3;
    ctx.fillStyle = f.route.id === "storm" ? "rgba(96,92,128,.72)" : "rgba(255,252,246,.82)";
    for (const [dx, dy, s] of [[-0.34, 0.08, 0.62], [0, -0.12, 0.85], [0.36, 0.06, 0.66], [0.08, 0.14, 0.9]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + dx * w, p.y + dy * h, w * s * 0.5, h * s * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParcels(ctx, f, cam) {
  // Drop sight: a dotted fall-line and a ring where the parcel would land,
  // shown while a delivery is still owed and the hold is not empty.
  if (f.cargo > 0 && f.route.pads.some((p) => !p.done) && !f.landed && !f.crashed) {
    const hit = predictedImpact(f);
    const q = cam.project(hit.x, hit.y + 2, hit.z);
    const from = cam.project(f.x, f.y - 4, f.z);
    if (q && from) {
      ctx.strokeStyle = "rgba(255,224,138,.75)";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 7]);
      ctx.beginPath(); ctx.moveTo(from.x, from.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      ctx.setLineDash([]);
      const r = clamp(q.scale * 30, 7, 44);
      ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.34, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#ffe08a"; ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(q.x, q.y, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe08a"; ctx.fill();
    }
  }
  for (const p of f.parcels) {
    const q = cam.project(p.x, p.y, p.z);
    if (!q) continue;
    const s = clamp(q.scale * 7, 2.5, 26);
    if (!p.landed) {
      ctx.beginPath();
      ctx.arc(q.x, q.y - s * 1.5, s * 1.7, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = "#e8eef7"; ctx.fill();
      ctx.strokeStyle = "rgba(40,50,70,.6)"; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(q.x - s * 1.7, q.y - s * 1.5); ctx.lineTo(q.x, q.y);
      ctx.moveTo(q.x + s * 1.7, q.y - s * 1.5); ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
    ctx.fillStyle = "#b07a45";
    ctx.fillRect(q.x - s / 2, q.y - s / 2, s, s * 0.8);
    ctx.beginPath(); ctx.arc(q.x, q.y - s * 0.1, s * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = "#ffd98a"; ctx.fill();
  }
}

// The mail plane herself, drawn big enough to love: cream fuselage, teal
// wings, a lantern under the belly and a propeller that is mostly blur.
export function drawPlane(ctx, W, H, f, time, cockpit) {
  const shakeX = f.shake ? (Math.random() - 0.5) * f.shake * 9 : 0;
  const shakeY = f.shake ? (Math.random() - 0.5) * f.shake * 7 : 0;
  if (cockpit) {
    // Nose, spinning disc and a dashboard lip; instruments live in the HUD.
    const cx = W / 2 + shakeX, cy = H * 0.78 + shakeY;
    ctx.save();
    ctx.translate(cx, cy); ctx.rotate(-f.roll * 0.35);
    ctx.beginPath(); ctx.ellipse(0, -H * 0.16, 120, 118, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(240,240,235,.13)"; ctx.fill();
    ctx.strokeStyle = "rgba(240,240,235,.3)"; ctx.lineWidth = 3; ctx.stroke();
    const a = f.prop;
    ctx.strokeStyle = "rgba(60,48,38,.75)"; ctx.lineWidth = 13; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -104, -H * 0.16 + Math.sin(a) * -104);
    ctx.lineTo(Math.cos(a) * 104, -H * 0.16 + Math.sin(a) * 104);
    ctx.stroke();
    ctx.beginPath(); ctx.ellipse(0, 26, 150, 92, 0, Math.PI, 0);
    ctx.fillStyle = "#2e7d7b"; ctx.fill();
    ctx.beginPath(); ctx.ellipse(0, 8, 62, 42, 0, Math.PI, 0);
    ctx.fillStyle = "#f6ead2"; ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#26324a";
    ctx.beginPath();
    ctx.moveTo(0, H); ctx.lineTo(0, H * 0.86);
    ctx.quadraticCurveTo(W / 2, H * 0.74, W, H * 0.86);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(255,217,138,.5)"; ctx.lineWidth = 2; ctx.stroke();
    return;
  }

  const cx = W / 2 + shakeX;
  const cy = H * 0.66 - f.pitch * H * 0.16 + Math.sin(time * 2.1) * 2 + shakeY;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-f.roll * 0.82);
  ctx.scale(1.22, 0.94);

  // Tail feathers first, then the long wing, then the body over both.
  ctx.fillStyle = "#2e7d7b";
  ctx.beginPath();
  ctx.moveTo(-16, 44); ctx.lineTo(-88, 78); ctx.lineTo(-78, 92); ctx.lineTo(-8, 66); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(16, 44); ctx.lineTo(88, 78); ctx.lineTo(78, 92); ctx.lineTo(8, 66); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 38); ctx.lineTo(0, -6); ctx.lineTo(10, 40); ctx.lineTo(4, 68); ctx.lineTo(-5, 68); ctx.closePath();
  ctx.fillStyle = "#d96f4e"; ctx.fill();

  const wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
  wingGrad.addColorStop(0, "#256b69"); wingGrad.addColorStop(0.5, "#3b9a94"); wingGrad.addColorStop(1, "#256b69");
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-258, -2); ctx.quadraticCurveTo(-130, -30, -38, -22);
  ctx.lineTo(38, -22); ctx.quadraticCurveTo(130, -30, 258, -2);
  ctx.quadraticCurveTo(130, 30, 34, 26); ctx.lineTo(-34, 26);
  ctx.quadraticCurveTo(-130, 30, -258, -2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,217,138,.9)";
  ctx.fillRect(-258, -6, 36, 10); ctx.fillRect(222, -6, 36, 10);
  ctx.strokeStyle = "rgba(20,60,58,.45)"; ctx.lineWidth = 2;
  for (const dx of [-190, -120, 120, 190]) {
    ctx.beginPath(); ctx.moveTo(dx, -18); ctx.lineTo(dx, 20); ctx.stroke();
  }

  const bodyGrad = ctx.createLinearGradient(-40, 0, 40, 0);
  bodyGrad.addColorStop(0, "#e3d3ae"); bodyGrad.addColorStop(0.5, "#fff6df"); bodyGrad.addColorStop(1, "#d9c49a");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -108);
  ctx.quadraticCurveTo(40, -78, 42, -24);
  ctx.quadraticCurveTo(40, 36, 18, 72);
  ctx.lineTo(-18, 72);
  ctx.quadraticCurveTo(-40, 36, -42, -24);
  ctx.quadraticCurveTo(-40, -78, 0, -108);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#d96f4e";
  ctx.fillRect(-41, -2, 82, 10);
  ctx.beginPath(); ctx.ellipse(0, -94, 17, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#2e7d7b"; ctx.fill();

  // Canopy glass with a sky reflection and the pilot's scarf.
  ctx.beginPath(); ctx.ellipse(0, -42, 17, 24, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-20, -78, 20, -10);
  glass.addColorStop(0, "#bfe6f2"); glass.addColorStop(1, "#3d6f8e");
  ctx.fillStyle = glass; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-7, -58, 7, 16, -0.4, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.65)"; ctx.fill();
  ctx.strokeStyle = "#c94f38"; ctx.lineWidth = 6; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(8, -30);
  ctx.quadraticCurveTo(38 + Math.sin(time * 9) * 7, -12, 58 + Math.sin(time * 7.3) * 10, 8);
  ctx.stroke();

  // Propeller disc at the nose.
  ctx.beginPath(); ctx.ellipse(0, -112, 66, 13, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(245,245,240,.20)"; ctx.fill();
  ctx.strokeStyle = "rgba(245,245,240,.42)"; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -108, 9, 0, Math.PI * 2);
  ctx.fillStyle = "#8a5a3b"; ctx.fill();

  // Lantern cargo pod and, when asked, the wheels.
  ctx.beginPath(); ctx.ellipse(0, 30, 17, 12, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd98a"; ctx.fill();
  ctx.strokeStyle = "#b07a45"; ctx.lineWidth = 2; ctx.stroke();
  if (f.gear) {
    ctx.strokeStyle = "#3c4148"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-24, 34); ctx.lineTo(-38, 62); ctx.moveTo(24, 34); ctx.lineTo(38, 62); ctx.stroke();
    for (const dx of [-40, 40]) {
      ctx.beginPath(); ctx.arc(dx, 68, 11, 0, Math.PI * 2);
      ctx.fillStyle = "#22262e"; ctx.fill();
      ctx.beginPath(); ctx.arc(dx, 68, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#cfd6df"; ctx.fill();
    }
  }
  // Navigation lights, blinking their little semaphore.
  const blink = Math.sin(time * 5.2) > 0.55;
  ctx.beginPath(); ctx.arc(-258, 5, blink ? 6 : 3.4, 0, Math.PI * 2);
  ctx.fillStyle = "#ff5a4e"; ctx.fill();
  ctx.beginPath(); ctx.arc(258, 5, blink ? 3.4 : 6, 0, Math.PI * 2);
  ctx.fillStyle = "#54e08a"; ctx.fill();
  ctx.restore();
}

function drawShadow(ctx, f, cam) {
  const ground = Math.max(0, terrainHeight(f.x, f.z));
  const p = cam.project(f.x, ground + 1, f.z);
  if (!p) return;
  const alt = clamp(f.y - ground, 0, 500);
  const w = clamp(p.scale * 90 * (1 - alt / 900), 8, 190);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w, w * 0.16, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(18,30,44,${clamp(0.34 - alt / 1600, 0.05, 0.34)})`;
  ctx.fill();
}

function drawRain(ctx, W, H, f, time) {
  if (f.route.id !== "storm") return;
  ctx.strokeStyle = "rgba(220,230,255,.34)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = ((i * 173 + time * 620) % (W + 120)) - 60;
    const y = ((i * 291 + time * 980) % (H + 80)) - 40;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 9 - f.speed * 0.08, y + 26);
  }
  ctx.stroke();
}

export function drawScene(ctx, W, H, f, time, cockpit) {
  const cam = makeCamera(f, W, H);
  drawSky(ctx, W, H, f, cam, time);
  drawTerrain(ctx, W, H, f, cam, time);
  drawRunway(ctx, f, cam, time);
  drawPads(ctx, f, cam, time);
  drawScatter(ctx, f, cam, time);
  drawGates(ctx, f, cam, time);
  drawParcels(ctx, f, cam);
  drawShadow(ctx, f, cam);
  drawClouds(ctx, f, cam, time);
  drawPlane(ctx, W, H, f, time, cockpit);
  drawRain(ctx, W, H, f, time);

  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(8,12,24,.34)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
  return cam;
}
