// Instruments lit like a real panel: compass ribbon, speed and altitude
// tapes, an artificial horizon, fuel and hull, and a chart of the chain.

import { RUNWAY, islandNameAt } from "./world.js";
import { STALL_SPEED, gradeFor, nextTarget, objectivesDone } from "./flight.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const INK = "#fff3d6", DIM = "rgba(255,243,214,.68)", PANEL = "rgba(16,24,42,.62)";

function panel(ctx, x, y, w, h, r = 12, fill = PANEL) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = "rgba(255,217,138,.38)"; ctx.lineWidth = 1.4; ctx.stroke();
}

function compass(ctx, W, f) {
  const w = 430, x = W / 2 - w / 2, y = 14;
  panel(ctx, x, y, w, 44);
  const deg = ((f.heading * 180) / Math.PI % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, 36, 9); ctx.clip();
  ctx.font = "700 17px Georgia, serif"; ctx.textAlign = "center";
  const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
  for (let k = -6; k <= 6; k++) {
    const heading = ((Math.round(deg / 15) * 15 + k * 15) % 360 + 360) % 360;
    let off = heading - deg;
    if (off > 180) off -= 360;
    if (off < -180) off += 360;
    const px = W / 2 + off * 3.4;
    if (px < x + 8 || px > x + w - 8) continue;
    ctx.fillStyle = names[heading] ? INK : DIM;
    if (names[heading] || heading % 30 === 0) {
      ctx.fillText(names[heading] || String(heading / 10), px, y + 29);
    }
    ctx.fillRect(px - 1, y + 34, 2, 6);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, y + 2); ctx.lineTo(W / 2 + 8, y + 2); ctx.lineTo(W / 2, y + 13);
  ctx.closePath(); ctx.fillStyle = "#ffd98a"; ctx.fill();
  ctx.font = "700 15px Georgia, serif"; ctx.textAlign = "center"; ctx.fillStyle = INK;
  ctx.fillText(String(Math.round(deg)).padStart(3, "0") + "°", W / 2, y + 58);
}

function tape(ctx, x, y, h, value, step, label, unit, dangerBelow) {
  panel(ctx, x, y, 86, h);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, 80, h - 6, 9); ctx.clip();
  ctx.font = "600 15px Georgia, serif"; ctx.textAlign = "right";
  const base = Math.round(value / step) * step;
  for (let v = base - step * 4; v <= base + step * 4; v += step) {
    if (v < 0) continue;
    const py = y + h / 2 - (v - value) * (h / (step * 7));
    ctx.fillStyle = dangerBelow !== null && v < dangerBelow ? "#ff9a8a" : DIM;
    ctx.fillText(String(v), x + 58, py + 5);
    ctx.fillRect(x + 64, py - 1, 12, 2);
  }
  ctx.restore();
  ctx.fillStyle = "#ffd98a";
  ctx.beginPath();
  ctx.moveTo(x + 80, y + h / 2 - 9); ctx.lineTo(x + 80, y + h / 2 + 9); ctx.lineTo(x + 66, y + h / 2);
  ctx.closePath(); ctx.fill();
  ctx.font = "700 13px Georgia, serif"; ctx.textAlign = "center"; ctx.fillStyle = INK;
  ctx.fillText(label, x + 43, y - 8);
  ctx.font = "700 19px Georgia, serif";
  ctx.fillText(Math.round(value) + unit, x + 43, y + h + 24);
}

function horizon(ctx, x, y, r, f) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y); ctx.rotate(-f.roll);
  const pitchPx = f.pitch * r * 1.5;
  ctx.fillStyle = "#7fb6d9"; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a6b45"; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = "#fff3d6"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.strokeStyle = "rgba(255,243,214,.7)"; ctx.lineWidth = 1.4;
  for (const d of [-0.35, -0.18, 0.18, 0.35]) {
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, pitchPx + d * r * 1.5);
    ctx.lineTo(r * 0.34, pitchPx + d * r * 1.5);
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,217,138,.75)"; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x, y + r * 0.14);
  ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.62, y);
  ctx.stroke();
}

function bar(ctx, x, y, w, label, value, colour) {
  ctx.font = "700 12px Georgia, serif"; ctx.textAlign = "left"; ctx.fillStyle = DIM;
  ctx.fillText(label, x, y - 4);
  ctx.beginPath(); ctx.roundRect(x, y, w, 11, 5);
  ctx.fillStyle = "rgba(255,255,255,.16)"; ctx.fill();
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(6, w * clamp(value, 0, 100) / 100), 11, 5);
  ctx.fillStyle = value < 22 ? "#ff7a66" : colour; ctx.fill();
}

function chart(ctx, W, H, f, time) {
  const w = 196, h = 196, x = W - w - 18, y = H - h - 18;
  panel(ctx, x, y, w, h);
  const px = (wx) => x + w / 2 + wx * 0.038;
  const py = (wz) => y + h * 0.78 - (wz + 1500) * 0.038;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, h - 8, 9); ctx.clip();
  ctx.fillStyle = "rgba(46,109,153,.55)"; ctx.fillRect(x, y, w, h);
  const blobs = [[0, -1500, 30], [-1150, -350, 24], [1050, -250, 27], [-450, 850, 32],
    [1250, 1050, 25], [-1500, 1750, 28], [250, 2150, 35], [1650, 2450, 26], [-650, 3300, 30]];
  ctx.fillStyle = "rgba(143,174,95,.9)";
  for (const [bx, bz, br] of blobs) {
    ctx.beginPath(); ctx.ellipse(px(bx), py(bz), br, br * 0.78, 0.4, 0, Math.PI * 2); ctx.fill();
  }
  // Runway tick, gates, pads.
  ctx.strokeStyle = "#fff3d6"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(px(RUNWAY.x), py(RUNWAY.z - 300)); ctx.lineTo(px(RUNWAY.x), py(RUNWAY.z + 300)); ctx.stroke();
  for (const g of f.route.gates) {
    ctx.beginPath(); ctx.arc(px(g.x), py(g.z), g.kind === "fuel" ? 4 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = g.done ? "#8fe8ae" : g.kind === "fuel" ? "#ffb84d" : "#ffe08a";
    ctx.fill();
  }
  for (const pad of f.route.pads) {
    ctx.font = "13px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillText(pad.done ? "✓" : "✉", px(pad.x), py(pad.z) + 4);
  }
  // The plane, a paper dart on the chart.
  ctx.save();
  ctx.translate(px(f.x), py(f.z)); ctx.rotate(f.heading);
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fillStyle = "#fff"; ctx.fill();
  ctx.strokeStyle = "#26324a"; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  if (Math.sin(time * 4) > 0) {
    const t = nextTarget(f);
    ctx.beginPath(); ctx.arc(px(t.x), py(t.z), 11, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffe08a"; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.restore();
  ctx.font = "700 12px Georgia, serif"; ctx.textAlign = "left"; ctx.fillStyle = DIM;
  ctx.fillText("LANTERN CHAIN", x + 12, y + 20);
}

function objectiveLine(f) {
  const gates = f.route.gates.filter((g) => g.kind === "gate");
  const left = gates.filter((g) => !g.done).length;
  const pads = f.route.pads.filter((p) => !p.done);
  if (f.finished) return "Round complete — the kettle is on.";
  if (f.landed) return "Rolling out — brake with B and come to a stop.";
  if (left > 0) return `Thread ${left} more lantern gate${left === 1 ? "" : "s"}  ·  ${f.gatesHit}/${gates.length} done`;
  if (pads.length) return `Parcel for ${pads[0].name}  ·  Space drops (${f.cargo} aboard)`;
  return "All delivered — gear down (G), land northbound at Homefield.";
}

export function drawHud(ctx, W, H, f, time) {
  compass(ctx, W, f);
  tape(ctx, 18, 150, 300, f.speed * 3.6, 20, "SPEED", " km/h", STALL_SPEED * 3.6);
  tape(ctx, W - 104, 150, 300, Math.max(0, f.y), 50, "ALTITUDE", " m", null);

  // Objective and score, top-left under the compass shadow.
  panel(ctx, 18, 66, 470, 62);
  ctx.textAlign = "left";
  ctx.font = "700 17px Georgia, serif"; ctx.fillStyle = INK;
  ctx.fillText(objectiveLine(f), 36, 93);
  ctx.font = "15px Georgia, serif"; ctx.fillStyle = DIM;
  const mins = Math.floor(f.elapsed / 60), secs = Math.floor(f.elapsed % 60);
  ctx.fillText(
    `${f.route.name} · over ${islandNameAt(f.x, f.z)} · ${mins}:${String(secs).padStart(2, "0")} · score ${f.score}`,
    36, 117,
  );

  // Target arrow: bearing to the next errand, relative to the nose.
  const t = nextTarget(f);
  const bearing = Math.atan2(t.x - f.x, t.z - f.z);
  let rel = bearing - f.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const dist = Math.round(Math.hypot(t.x - f.x, t.z - f.z));
  ctx.save();
  ctx.translate(W / 2, 104); ctx.rotate(rel);
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(9, 10); ctx.lineTo(0, 4); ctx.lineTo(-9, 10);
  ctx.closePath(); ctx.fillStyle = "#ffe08a"; ctx.fill();
  ctx.restore();
  ctx.font = "600 14px Georgia, serif"; ctx.textAlign = "center"; ctx.fillStyle = INK;
  ctx.fillText(`${t.label} · ${dist} m`, W / 2, 138);

  // Lower-left panel: horizon, throttle, fuel, hull, configuration lamps.
  panel(ctx, 18, H - 218, 330, 200);
  horizon(ctx, 92, H - 132, 58, f);
  bar(ctx, 172, H - 196, 152, "THROTTLE  W/S", f.throttle * 100, "#ffd98a");
  bar(ctx, 172, H - 158, 152, "FUEL", f.fuel, "#ffb84d");
  bar(ctx, 172, H - 120, 152, "HULL", f.hull, "#8fe8ae");
  ctx.font = "700 13px Georgia, serif"; ctx.textAlign = "left";
  const lamps = [["GEAR", f.gear], ["FLAPS", f.flaps], ["BRAKE", f.brake], ["✉ × " + f.cargo, f.cargo > 0]];
  lamps.forEach(([label, on], i) => {
    const lx = 172 + (i % 2) * 82, ly = H - 82 + Math.floor(i / 2) * 30;
    ctx.beginPath(); ctx.arc(lx + 6, ly - 4, 5, 0, Math.PI * 2);
    ctx.fillStyle = on ? "#8fe8ae" : "rgba(255,255,255,.22)"; ctx.fill();
    ctx.fillStyle = on ? INK : DIM;
    ctx.fillText(label, lx + 17, ly);
  });
  ctx.font = "600 13px Georgia, serif"; ctx.fillStyle = DIM;
  ctx.fillText(`wind ${f.route.wind} m/s · sink ${f.vy.toFixed(1)} m/s`, 36, H - 32);

  chart(ctx, W, H, f, time);

  if (f.warning && Math.sin(time * 7) > -0.25) {
    ctx.font = "800 25px Georgia, serif"; ctx.textAlign = "center";
    ctx.fillStyle = "rgba(90,16,10,.72)";
    const w = ctx.measureText(f.warning).width + 44;
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 158, w, 42, 10); ctx.fill();
    ctx.fillStyle = "#ffd9d0";
    ctx.fillText(f.warning, W / 2, 187);
  }
  if (f.messageT > 0 && f.message) {
    ctx.font = "600 20px Georgia, serif"; ctx.textAlign = "center";
    const w = ctx.measureText(f.message).width + 48;
    ctx.globalAlpha = clamp(f.messageT, 0, 1);
    panel(ctx, W / 2 - w / 2, H - 86, w, 44, 12);
    ctx.fillStyle = INK;
    ctx.fillText(f.message, W / 2, H - 57);
    ctx.globalAlpha = 1;
  }
}

export function drawTitle(ctx, W, H, routeIndex, time) {
  const x = 54, y = 64, w = 560;
  panel(ctx, x, y, w, 560, 20, "rgba(16,24,42,.88)");
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd98a";
  ctx.font = "700 17px Georgia, serif";
  ctx.fillText("THE ISLAND MAIL SERVICE PRESENTS", x + 38, y + 52);
  ctx.fillStyle = INK;
  ctx.font = "800 76px Georgia, serif";
  ctx.fillText("Lantern Post", x + 34, y + 128);
  ctx.font = "italic 21px Georgia, serif"; ctx.fillStyle = DIM;
  ctx.fillText("Thread the gates, drop the parcels, bring her home.", x + 38, y + 164);

  const routes = [
    ["1 · Dawn Round", "Six gates · one parcel · gentle air"],
    ["2 · The Long Post", "Eight gates · two parcels · the whole chain"],
    ["3 · Storm Letter", "Dusk gusts · one urgent letter · far beacon"],
  ];
  routes.forEach(([name, sub], i) => {
    const ry = y + 196 + i * 74;
    ctx.beginPath(); ctx.roundRect(x + 34, ry, w - 68, 60, 12);
    ctx.fillStyle = i === routeIndex ? "rgba(255,217,138,.24)" : "rgba(255,255,255,.07)";
    ctx.fill();
    ctx.strokeStyle = i === routeIndex ? "#ffd98a" : "rgba(255,243,214,.25)";
    ctx.lineWidth = i === routeIndex ? 2.4 : 1.2; ctx.stroke();
    ctx.font = "700 23px Georgia, serif"; ctx.fillStyle = INK;
    ctx.fillText(name, x + 56, ry + 28);
    ctx.font = "16px Georgia, serif"; ctx.fillStyle = DIM;
    ctx.fillText(sub, x + 56, ry + 50);
  });

  ctx.font = "600 17px Georgia, serif"; ctx.fillStyle = INK;
  const pulse = 0.72 + 0.28 * Math.sin(time * 3.4);
  ctx.globalAlpha = pulse;
  ctx.fillText("Press 1–3 to choose a route · Enter to take off", x + 38, y + 452);
  ctx.globalAlpha = 1;
  ctx.font = "15.5px Georgia, serif"; ctx.fillStyle = DIM;
  const lines = [
    "Mouse or ← → bank · ↑ ↓ climb and dive · W/S throttle",
    "Space drop parcel · F flaps · G gear · B brake · C cockpit",
    "Land northbound on the lit strip, slow, gear down, gentle.",
  ];
  lines.forEach((line, i) => ctx.fillText(line, x + 38, y + 486 + i * 24));
}

export function drawEndCard(ctx, W, H, f) {
  const w = 620, h = 430, x = W / 2 - w / 2, y = H / 2 - h / 2;
  panel(ctx, x, y, w, h, 20, "rgba(16,24,42,.9)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd98a"; ctx.font = "700 16px Georgia, serif";
  ctx.fillText(f.route.name.toUpperCase(), W / 2, y + 52);
  ctx.fillStyle = INK; ctx.font = "800 52px Georgia, serif";
  ctx.fillText(f.crashed ? "The mail is wet." : objectivesDone(f) ? "Every letter home." : "Down safe and sound.", W / 2, y + 112);
  ctx.font = "italic 19px Georgia, serif"; ctx.fillStyle = DIM;
  ctx.fillText(f.message || "The kettle is on at Homefield.", W / 2, y + 148);

  const gates = f.route.gates.filter((g) => g.kind === "gate").length;
  const rows = [
    ["Lantern gates", `${f.gatesHit} / ${gates}`],
    ["Parcels delivered", `${f.padsHit} / ${f.route.pads.length}`],
    ["Hull remaining", `${Math.round(f.hull)}%`],
    ["Fuel remaining", `${Math.round(f.fuel)}%`],
    ["Time aloft", `${Math.floor(f.elapsed / 60)}:${String(Math.floor(f.elapsed % 60)).padStart(2, "0")}`],
    ["Score", `${f.score}${f.best ? "   (best " + f.best + ")" : ""}`],
  ];
  ctx.font = "600 20px Georgia, serif";
  rows.forEach(([label, value], i) => {
    const ry = y + 196 + i * 34;
    ctx.textAlign = "left"; ctx.fillStyle = DIM; ctx.fillText(label, x + 90, ry);
    ctx.textAlign = "right"; ctx.fillStyle = INK; ctx.fillText(value, x + w - 90, ry);
  });
  // Grade stamp, slightly crooked, as all good stamps are.
  ctx.save();
  ctx.translate(x + w - 104, y + 108); ctx.rotate(-0.16);
  ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2);
  ctx.strokeStyle = "#ffd98a"; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.fillStyle = "#ffd98a"; ctx.font = "800 54px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText(gradeFor(f), 0, 19);
  ctx.restore();

  ctx.textAlign = "center"; ctx.font = "600 18px Georgia, serif"; ctx.fillStyle = INK;
  ctx.fillText("Enter — fly it again · T — back to the route board", W / 2, y + h - 30);
}

export function drawPaused(ctx, W, H) {
  ctx.fillStyle = "rgba(10,16,30,.45)";
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 250, H / 2 - 120, 500, 240, 18);
  ctx.textAlign = "center"; ctx.fillStyle = INK;
  ctx.font = "800 44px Georgia, serif";
  ctx.fillText("Holding pattern", W / 2, H / 2 - 34);
  ctx.font = "18px Georgia, serif"; ctx.fillStyle = DIM;
  ctx.fillText("P to resume · R to restart the round · T for routes", W / 2, H / 2 + 12);
  ctx.fillText("Mouse steers, W/S throttle, Space drops the parcel.", W / 2, H / 2 + 44);
}
