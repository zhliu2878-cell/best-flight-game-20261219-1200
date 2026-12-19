// The Lantern Post archipelago: one hand-placed island chain, three routes over it.
// World units are metres. x runs east, z runs north, y is altitude above the sea.

export const RUNWAY = { x: 0, z: -1450, heading: 0, length: 620, width: 46 };

const ISLANDS = [
  { x: 0, z: -1500, r: 760, h: 54, name: "Homefield" },
  { x: -1150, z: -350, r: 620, h: 150, name: "Pine Crown" },
  { x: 1050, z: -250, r: 700, h: 118, name: "Kettle Bay" },
  { x: -450, z: 850, r: 820, h: 205, name: "Lantern Peak" },
  { x: 1250, z: 1050, r: 640, h: 142, name: "Gullwatch" },
  { x: -1500, z: 1750, r: 720, h: 176, name: "Moth Harbour" },
  { x: 250, z: 2150, r: 900, h: 238, name: "The Bell Mountain" },
  { x: 1650, z: 2450, r: 680, h: 130, name: "Saltmarsh" },
  { x: -650, z: 3300, r: 780, h: 190, name: "Far Post" },
];

export function terrainHeight(x, z) {
  let h = -14;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d2 = (dx * dx + dz * dz) / (isle.r * isle.r);
    if (d2 > 2.6) continue;
    const dome = Math.exp(-d2 * 1.55);
    const ridge = 1 + 0.24 * Math.sin(x * 0.0041 + z * 0.0027) + 0.16 * Math.cos(z * 0.0053 - x * 0.0019);
    h = Math.max(h, isle.h * dome * ridge - 10);
  }
  // Flatten the home field so the strip sits on honest ground.
  const rx = Math.abs(x - RUNWAY.x), rz = Math.abs(z - RUNWAY.z);
  if (rx < 340 && rz < 620) {
    const t = Math.max(rx / 340, rz / 620);
    const blend = t * t * (3 - 2 * t);
    h = h * blend + 6 * (1 - blend);
  }
  if (rx < 110 && rz < 460) h = 6;
  return h;
}

export function islandNameAt(x, z) {
  let best = "Open Sea", bestD = 1e9;
  for (const isle of ISLANDS) {
    const d = Math.hypot(x - isle.x, z - isle.z) - isle.r;
    if (d < bestD) { bestD = d; best = isle.name; }
  }
  return bestD < 350 ? best : "Open Sea";
}

// Deterministic scatter: trees, cottages and boats, fixed for every pilot.
function seeded(n) {
  let s = n >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

export const TREES = (() => {
  const rand = seeded(20261219), out = [];
  for (let i = 0; i < 900 && out.length < 420; i++) {
    const isle = ISLANDS[1 + Math.floor(rand() * (ISLANDS.length - 1))];
    const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * isle.r * 0.82;
    const x = isle.x + Math.cos(a) * r, z = isle.z + Math.sin(a) * r;
    const y = terrainHeight(x, z);
    if (y > 14 && y < 150) out.push({ x, z, y, s: 0.7 + rand() * 0.9, hue: rand() });
  }
  return out;
})();

export const HOUSES = (() => {
  const rand = seeded(778899), out = [];
  const villages = [
    { x: 190, z: -1620 }, { x: -980, z: -520 }, { x: 900, z: -420 },
    { x: -260, z: 650 }, { x: 1120, z: 900 }, { x: -1330, z: 1580 }, { x: 420, z: 1980 },
  ];
  for (const v of villages) {
    for (let i = 0; i < 9; i++) {
      const x = v.x + (rand() - 0.5) * 300, z = v.z + (rand() - 0.5) * 300;
      const y = terrainHeight(x, z);
      if (y > 5) out.push({ x, z, y, s: 0.8 + rand() * 0.7, roof: rand() });
    }
  }
  return out;
})();

export const BOATS = (() => {
  const rand = seeded(424242), out = [];
  for (let i = 0; i < 26; i++) {
    const x = (rand() - 0.5) * 5200, z = -1800 + rand() * 5600;
    if (terrainHeight(x, z) < -4) out.push({ x, z, a: rand() * Math.PI * 2, s: 0.8 + rand() });
  }
  return out;
})();

export const CLOUDS = (() => {
  const rand = seeded(13579), out = [];
  for (let i = 0; i < 70; i++) {
    out.push({
      x: (rand() - 0.5) * 7000, z: -2600 + rand() * 8000,
      y: 330 + rand() * 260, s: 90 + rand() * 190, drift: 1 + rand() * 2,
    });
  }
  return out;
})();

const ring = (x, y, z, kind = "gate") => ({ x, y, z, r: kind === "fuel" ? 26 : 34, kind, done: false });
const pad = (x, z, name) => ({ x, z, y: Math.max(8, terrainHeight(x, z)), r: 58, name, done: false });

export const ROUTES = [
  {
    id: "dawn", name: "1 · Dawn Round", sub: "Six lantern gates, one parcel, home for breakfast.",
    sky: ["#2c4a7c", "#7fb0d8", "#ffd9a0"], sun: "#fff0c4", fog: "rgba(255,217,160,",
    wind: 3, gust: 2, fuel: 100, time: 420,
    gates: [ring(0, 150, -700), ring(-420, 190, -60), ring(-980, 230, 420),
      ring(-350, 280, 1050), ring(520, 240, 760), ring(760, 180, 60), ring(330, 150, -620, "fuel")],
    pads: [pad(880, -430, "Kettle Bay postbox")],
  },
  {
    id: "noon", name: "2 · The Long Post", sub: "Eight gates and two parcels across the whole chain.",
    sky: ["#2f6fb4", "#8fd0ee", "#e8fbff"], sun: "#ffffff", fog: "rgba(210,240,255,",
    wind: 7, gust: 5, fuel: 92, time: 540,
    gates: [ring(0, 160, -650), ring(650, 210, 80), ring(1180, 260, 760),
      ring(560, 330, 1500), ring(-80, 380, 2250), ring(-850, 300, 2650),
      ring(-1450, 240, 1850), ring(-900, 200, 700), ring(-250, 170, -250, "fuel"),
      ring(900, 300, 1900, "fuel")],
    pads: [pad(1080, 980, "Gullwatch jetty"), pad(-1400, 1640, "Moth Harbour steps")],
  },
  {
    id: "storm", name: "3 · Storm Letter", sub: "Dusk, gusts and a letter that cannot wait until morning.",
    sky: ["#232946", "#5d5a8a", "#e88ca0"], sun: "#ffb37a", fog: "rgba(190,150,190,",
    wind: 14, gust: 13, fuel: 86, time: 480,
    gates: [ring(0, 170, -600), ring(-560, 230, 180), ring(-1080, 300, 980),
      ring(-420, 370, 1800), ring(420, 330, 2400), ring(1250, 260, 1750),
      ring(900, 200, 650), ring(250, 160, -350, "fuel")],
    pads: [pad(-560, 3300, "Far Post beacon")],
  },
];

export function freshRoute(index) {
  const base = ROUTES[index];
  return {
    ...base,
    gates: base.gates.map((g) => ({ ...g, done: false })),
    pads: base.pads.map((p) => ({ ...p, done: false })),
  };
}
