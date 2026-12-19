// The flight model: throttle, stall, flaps, gear, gusts and honest landings.
// Deliberately readable rather than realistic — every number earns its place.

import { RUNWAY, terrainHeight, freshRoute } from "./world.js";

export const STALL_SPEED = 23;

export function newFlight(routeIndex) {
  const route = freshRoute(routeIndex);
  return {
    routeIndex, route,
    x: 0, y: 128, z: -980,          // already airborne, south of Homefield
    heading: 0, pitch: 0.02, roll: 0,
    speed: 46, throttle: 0.62, vy: 0,
    fuel: route.fuel, hull: 100,
    gear: false, flaps: false, brake: false,
    cargo: route.pads.length + 1, parcels: [],
    score: 0, gatesHit: 0, padsHit: 0,
    elapsed: 0, message: "", messageT: 0,
    warning: "", landed: false, crashed: false, finished: false,
    gustPhase: Math.random() * 10, shake: 0, prop: 0,
    best: Number(localStorage.getItem("lantern-post-best-" + route.id) || 0),
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function say(f, text) { f.message = text; f.messageT = 3.4; }

export function dropCargo(f, audio) {
  if (f.cargo <= 0 || f.landed || f.crashed) { say(f, "No parcels left in the hold."); return; }
  f.cargo -= 1;
  const fx = Math.sin(f.heading), fz = Math.cos(f.heading);
  f.parcels.push({
    x: f.x, y: f.y - 3, z: f.z,
    vx: fx * f.speed * 0.92, vz: fz * f.speed * 0.92, vy: f.vy,
    spin: 0, landed: false,
  });
  say(f, "Parcel away — watch the lantern fall.");
  if (audio) audio.tone(880, audio.ctx ? audio.ctx.currentTime : 0, 0.18, "sine", 0.08);
}

function updateParcels(f, dt, audio) {
  for (const p of f.parcels) {
    if (p.landed) continue;
    p.vy -= 22 * dt;
    p.vx *= 1 - 1.05 * dt; p.vz *= 1 - 1.05 * dt;   // the little parachute bites hard
    if (p.vy < -16) p.vy = -16;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    p.spin += dt * 2.2;
    const ground = Math.max(2, terrainHeight(p.x, p.z) + 2);
    if (p.y <= ground) {
      p.y = ground; p.landed = true;
      let nearest = null, nd = 1e9;
      for (const pad of f.route.pads) {
        const d = Math.hypot(p.x - pad.x, p.z - pad.z);
        if (d < nd) { nd = d; nearest = pad; }
      }
      if (nearest && !nearest.done && nd <= nearest.r) {
        nearest.done = true; f.padsHit += 1;
        const points = Math.round(500 + 700 * (1 - nd / nearest.r));
        f.score += points;
        say(f, `Delivered to ${nearest.name} — ${nd.toFixed(0)} m from the lantern. +${points}`);
        if (audio) audio.thud(true);
      } else if (nearest && nd <= nearest.r * 2.2) {
        f.score += 120;
        say(f, `Close — ${nd.toFixed(0)} m short of ${nearest.name}. +120`);
        if (audio) audio.thud(false);
      } else {
        say(f, "That parcel is feeding the gulls now.");
        if (audio) audio.thud(false);
      }
    }
  }
}

function checkGates(f, audio) {
  for (const g of f.route.gates) {
    if (g.done) continue;
    const d = Math.hypot(f.x - g.x, f.y - g.y, f.z - g.z);
    if (d < g.r) {
      g.done = true;
      if (g.kind === "fuel") {
        f.fuel = Math.min(100, f.fuel + 34);
        f.score += 150;
        say(f, "Fuel lantern caught — tanks topped up. +150");
      } else {
        f.gatesHit += 1;
        const points = 300 + f.gatesHit * 40;
        f.score += points;
        say(f, `Gate ${f.gatesHit} threaded clean. +${points}`);
      }
      if (audio) audio.chime(f.gatesHit);
    }
  }
}

export function objectivesDone(f) {
  const gates = f.route.gates.filter((g) => g.kind === "gate");
  return gates.every((g) => g.done) && f.route.pads.every((p) => p.done);
}

export function nextTarget(f) {
  const gate = f.route.gates.find((g) => !g.done && g.kind === "gate");
  if (gate) return { x: gate.x, y: gate.y, z: gate.z, label: "next gate" };
  const pad = f.route.pads.find((p) => !p.done);
  if (pad) return { x: pad.x, y: pad.y + 95, z: pad.z, label: pad.name };
  return { x: RUNWAY.x, y: 40, z: RUNWAY.z, label: "Homefield runway" };
}

function tryLanding(f, ground, audio) {
  const onStrip = Math.abs(f.x - RUNWAY.x) < RUNWAY.width
    && Math.abs(f.z - RUNWAY.z) < RUNWAY.length / 2;
  const aligned = Math.abs(Math.sin(f.heading)) < 0.42;
  const gentle = f.vy > -9 && f.speed < 48;
  if (onStrip && aligned && gentle && f.gear) {
    f.landed = true;
    f.y = ground + 2.2;
    const bonus = objectivesDone(f) ? 1000 : 350;
    f.score += bonus + Math.round(f.hull * 4) + Math.round(f.fuel * 3);
    say(f, objectivesDone(f) ? "Home, with every letter delivered." : "Down safely — the round is unfinished, but so are we all.");
    if (audio) audio.fanfare();
    return true;
  }
  if (onStrip && !f.gear && f.speed < 50 && f.vy > -9) {
    f.hull -= 34; f.shake = 1;
    f.y = ground + 14; f.vy = 4; f.speed *= 0.82;
    say(f, "Belly scrape! Gear down with G before the next try.");
    if (audio) audio.thud(false);
    return false;
  }
  f.crashed = true;
  f.hull = Math.max(0, f.hull - 70);
  say(f, ground < 2 ? "Into the sea she goes. The mail, at least, is waterproof." : "That hillside was not on the chart.");
  if (audio) audio.thud(false);
  return true;
}

export function stepFlight(f, input, dt, audio) {
  if (f.crashed) { f.prop += dt * 2; return; }
  f.elapsed += dt;
  f.messageT = Math.max(0, f.messageT - dt);
  f.shake = Math.max(0, f.shake - dt * 1.6);
  f.prop += dt * (6 + f.throttle * 46);

  if (f.landed) {
    // Rollout: brake hard, steer with rudder, stop to finish the round.
    if (input.down("b")) f.speed = Math.max(0, f.speed - 16 * dt);
    else f.speed = Math.max(0, f.speed - 4.5 * dt);
    f.heading += input.bankIntent() * 0.35 * dt * Math.min(1, f.speed / 18);
    f.x += Math.sin(f.heading) * f.speed * dt;
    f.z += Math.cos(f.heading) * f.speed * dt;
    f.y = terrainHeight(f.x, f.z) + 2.2;
    f.roll *= 1 - 3 * dt; f.pitch *= 1 - 3 * dt; f.vy = 0;
    if (f.speed < 1.2 && !f.finished) {
      f.finished = true;
      if (f.score > f.best) {
        f.best = f.score;
        localStorage.setItem("lantern-post-best-" + f.route.id, String(f.best));
      }
    }
    updateParcels(f, dt, audio);
    return;
  }

  // Throttle: W/S nudge, Shift is the emergency handful.
  if (input.down("w")) f.throttle = clamp(f.throttle + 0.55 * dt, 0, 1);
  if (input.down("s")) f.throttle = clamp(f.throttle - 0.55 * dt, 0, 1);
  if (input.down("shift")) f.throttle = clamp(f.throttle + 1.4 * dt, 0, 1);
  f.brake = input.down("b");

  const bank = input.bankIntent(), pull = input.pitchIntent();
  const authority = clamp(f.speed / 42, 0.35, 1.15);
  f.roll += ((bank * 0.95) - f.roll) * Math.min(1, 3.4 * dt);
  f.pitch = clamp(f.pitch + pull * 0.85 * authority * dt, -0.52, 0.5);
  if (pull === 0) f.pitch += (0.015 - f.pitch) * 0.55 * dt; // she wants to fly level

  const stalled = f.speed < STALL_SPEED + (f.flaps ? -4 : 0);
  f.warning = "";
  if (stalled) {
    f.pitch = clamp(f.pitch - 0.9 * dt, -0.55, 0.5);
    f.warning = "STALL — nose down, throttle up";
    f.shake = Math.max(f.shake, 0.35);
  }

  // Gusts lean on the wings; the storm route leans harder.
  f.gustPhase += dt;
  const gust = Math.sin(f.gustPhase * 0.9) + Math.sin(f.gustPhase * 2.37) * 0.6;
  f.roll += gust * f.route.gust * 0.0016;
  const windX = Math.sin(f.gustPhase * 0.23) * f.route.wind;

  // Energy: thrust against drag, height traded for speed and back again.
  const drag = 0.0038 * f.speed * f.speed * (f.gear ? 1.35 : 1) * (f.flaps ? 1.3 : 1) * (f.brake ? 2.1 : 1);
  const thrust = f.fuel > 0 ? f.throttle * 17.5 : 0;
  f.speed = clamp(f.speed + (thrust - drag - Math.sin(f.pitch) * 21) * dt, 0, 96);
  const liftSink = stalled ? -13 : (f.speed - 34) * 0.055;
  f.vy = Math.sin(f.pitch) * f.speed * 0.82 + liftSink;

  f.heading += Math.tan(f.roll) * 0.62 * authority * dt * (46 / Math.max(24, f.speed));
  f.x += (Math.sin(f.heading) * f.speed + windX * 0.35) * dt;
  f.z += Math.cos(f.heading) * f.speed * dt;
  f.y += f.vy * dt;
  if (f.y > 720) { f.y = 720; f.warning = "The lanterns do not burn up here — descend"; }

  f.fuel = Math.max(0, f.fuel - dt * (0.035 + f.throttle * 0.105));
  if (f.fuel < 18 && f.fuel > 0) f.warning = f.warning || "Fuel low — find an amber lantern";
  if (f.fuel <= 0) f.warning = "Tanks dry — glide her home";

  checkGates(f, audio);
  updateParcels(f, dt, audio);

  const ground = terrainHeight(f.x, f.z);
  if (f.y <= ground + 2.4) tryLanding(f, Math.max(0, ground), audio);
}

// Where a parcel released this instant would land — the drop sight the
// pilot steers by, simulated with the same numbers the parcel will obey.
export function predictedImpact(f) {
  let x = f.x, y = f.y - 3, z = f.z;
  let vx = Math.sin(f.heading) * f.speed * 0.92;
  let vz = Math.cos(f.heading) * f.speed * 0.92;
  let vy = f.vy;
  const dt = 1 / 30;
  for (let i = 0; i < 30 * 40; i++) {
    vy = Math.max(-16, vy - 22 * dt);
    vx *= 1 - 1.05 * dt; vz *= 1 - 1.05 * dt;
    x += vx * dt; y += vy * dt; z += vz * dt;
    const ground = Math.max(2, terrainHeight(x, z) + 2);
    if (y <= ground) return { x, y: ground, z };
  }
  return { x, y, z };
}

export function gradeFor(f) {
  const total = f.route.gates.filter((g) => g.kind === "gate").length;
  const share = (f.gatesHit + f.padsHit * 1.5) / (total + f.route.pads.length * 1.5);
  if (f.crashed) return "—";
  if (share >= 0.98 && f.hull > 80) return "S";
  if (share >= 0.8) return "A";
  if (share >= 0.55) return "B";
  if (share >= 0.3) return "C";
  return "D";
}
