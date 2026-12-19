// Lantern Post — boot, the frame loop, and the little state machine that
// carries a pilot from the route board to the rollout at Homefield.

import { FlightAudio } from "./audio.js";
import { PilotInput } from "./input.js";
import { newFlight, stepFlight, dropCargo, say } from "./flight.js";
import { drawScene } from "./render.js";
import { drawHud, drawTitle, drawEndCard, drawPaused } from "./hud.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const W = canvas.width, H = canvas.height;
const audio = new FlightAudio();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

let mode = "title";           // title | flying | paused | ended
let routeIndex = 0;
let flight = newFlight(0);
let cockpit = false;
let alarmT = 0;

// The title backdrop is the real game on autopilot: a lazy circuit of the
// home island so the route board always sits over living sky.
function titleFlight(time) {
  const f = flight;
  const a = time * 0.055;
  f.x = Math.sin(a) * 980;
  f.z = -1250 + Math.cos(a) * 980;
  f.heading = a + Math.PI / 2 + Math.PI;
  f.y = 215 + Math.sin(time * 0.4) * 18;
  f.roll = -0.34;
  f.pitch = 0.03;
  f.speed = 48;
  f.throttle = 0.6;
  f.prop += 0.5;
  f.gear = false;
  return f;
}

function start(route) {
  routeIndex = route;
  flight = newFlight(route);
  mode = "flying";
  say(flight, "Airborne over Homefield — follow the golden arrow.");
  audio.wake();
}

function onKey(key) {
  audio.wake();
  if (key === "m") { audio.muted = !audio.muted; return; }
  if (mode === "title") {
    if (key === "1" || key === "2" || key === "3") {
      routeIndex = Number(key) - 1;
      flight = newFlight(routeIndex);
    } else if (key === "enter" || key === " ") start(routeIndex);
    return;
  }
  if (key === "p" && (mode === "flying" || mode === "paused")) {
    mode = mode === "flying" ? "paused" : "flying";
    return;
  }
  if (key === "t") { mode = "title"; flight = newFlight(routeIndex); return; }
  if (key === "r") { start(routeIndex); return; }
  if (mode === "ended") {
    if (key === "enter" || key === " ") start(routeIndex);
    return;
  }
  if (mode !== "flying") return;
  if (key === " ") dropCargo(flight, audio);
  else if (key === "f") { flight.flaps = !flight.flaps; say(flight, flight.flaps ? "Flaps down — she floats slower now." : "Flaps up."); }
  else if (key === "g") { flight.gear = !flight.gear; say(flight, flight.gear ? "Gear down and locked." : "Gear up."); }
  else if (key === "c") { cockpit = !cockpit; say(flight, cockpit ? "Cockpit view." : "Chase view."); }
}

const input = new PilotInput(canvas, onKey);
canvas.addEventListener("pointerdown", (e) => {
  audio.wake();
  if (mode !== "title") return;
  const r = canvas.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * W;
  const y = ((e.clientY - r.top) / r.height) * H;
  // Route cards live at fixed canvas coordinates; a click picks and launches.
  for (let i = 0; i < 3; i++) {
    const ry = 64 + 196 + i * 74;
    if (x > 88 && x < 580 && y > ry && y < ry + 60) { start(i); return; }
  }
});

// Screenshot poses: the same renderer, the same physics state, arranged so
// each frame shows a different promise the game keeps.
function poseShot(name) {
  if (name === "title") {
    mode = "title"; routeIndex = 0; flight = newFlight(0);
    titleFlight(38);
    return;
  }
  mode = "flying";
  if (name === "cover") {
    flight = newFlight(0);
    Object.assign(flight, {
      x: -58, y: 162, z: -990, heading: 0.1, pitch: 0.05, roll: -0.2,
      speed: 52, throttle: 0.72, fuel: 88, score: 640, gatesHit: 0, elapsed: 74,
    });
    say(flight, "Gate one ahead — thread the lanterns.");
  } else if (name === "cargo") {
    flight = newFlight(1);
    Object.assign(flight, {
      x: 820, y: 190, z: 560, heading: 0.55, pitch: -0.04, roll: 0.3,
      speed: 44, throttle: 0.55, fuel: 64, score: 2980, gatesHit: 8, elapsed: 312,
    });
    flight.route.gates.forEach((g) => { if (g.kind === "gate") g.done = true; });
    flight.parcels.push({ x: 1035, y: 92, z: 905, vx: 8, vz: 14, vy: -11, spin: 1, landed: false });
    flight.cargo = 2;
    say(flight, "Parcel away — Gullwatch jetty below.");
  } else if (name === "landing") {
    flight = newFlight(2);
    Object.assign(flight, {
      x: 16, y: 66, z: -1990, heading: -0.02, pitch: -0.03, roll: 0.06,
      speed: 34, throttle: 0.34, fuel: 41, score: 3410, gatesHit: 6, padsHit: 1,
      gear: true, flaps: true, elapsed: 428,
    });
    flight.route.gates.forEach((g) => { g.done = true; });
    flight.route.pads.forEach((p) => { p.done = true; });
    say(flight, "Final approach — gear down, lanterns lit.");
  }
  flight.messageT = 9;
}
if (shot) poseShot(shot);

let last = performance.now();
let time = shot ? 12.5 : 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) time += dt;

  if (mode === "title") {
    const f = titleFlight(shot ? 38 : time);
    drawScene(ctx, W, H, f, time, false);
    drawTitle(ctx, W, H, routeIndex, time);
    audio.update(0.5, 44, false);
  } else {
    if (mode === "flying" && !shot) {
      stepFlight(flight, input, dt, audio);
      if (flight.warning) {
        alarmT -= dt;
        if (alarmT <= 0) { audio.alarm(); alarmT = 1.15; }
      }
      if (flight.finished || flight.crashed) mode = "ended";
    }
    drawScene(ctx, W, H, flight, time, cockpit);
    drawHud(ctx, W, H, flight, time);
    if (mode === "paused") drawPaused(ctx, W, H);
    if (mode === "ended") drawEndCard(ctx, W, H, flight);
    audio.update(flight.throttle, flight.speed, mode === "flying");
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A tiny handle for the maker's own play-tests in the console.
window.lanternPost = {
  get flight() { return flight; },
  get mode() { return mode; },
  start, poseShot,
};
