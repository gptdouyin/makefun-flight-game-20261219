// Aurora Valley: the fixed world the dawn patrol flies over.
// Coordinates are metres: x east, y north, z up. The runway sits at the
// origin, running north-south; eight rings loop around the valley and the
// course ends with a landing back on the same strip.

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth value noise for the patchwork fields and the far ridge line.
const hash2 = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export const RUNWAY = {
  halfWidth: 22,          // metres either side of the centreline
  south: -520,            // threshold ends
  north: 520,
  heading: 0,             // strip runs due north
};

export const LAKE = { x: 1500, y: 2350, rx: 950, ry: 620 };

// The eight rings of the patrol, in order. Each faces the course direction
// (its normal points where the pilot should be heading through it).
export const RINGS = [
  { x: 0,     y: 1500,  z: 190, r: 62, name: "North Gate" },
  { x: 950,   y: 2350,  z: 260, r: 58, name: "Lake Mirror" },
  { x: 2050,  y: 1750,  z: 340, r: 55, name: "Pine Shoulder" },
  { x: 2450,  y: 350,   z: 430, r: 55, name: "Eagle Turn" },
  { x: 1550,  y: -950,  z: 360, r: 58, name: "Amber Fields" },
  { x: 250,   y: -1750, z: 280, r: 58, name: "South Saddle" },
  { x: -1150, y: -1250, z: 330, r: 55, name: "Windmill Bend" },
  { x: -1350, y: 250,   z: 240, r: 60, name: "Homecoming" },
].map((ring, i, all) => {
  const next = all[(i + 1) % all.length];
  const prev = all[(i - 1 + all.length) % all.length];
  // Face along the course: average of the incoming and outgoing legs.
  const dx = next.x - prev.x, dy = next.y - prev.y;
  const len = Math.hypot(dx, dy) || 1;
  return { ...ring, nx: dx / len, ny: dy / len };
});

// Peaks ringing the valley. Flying into one below its summit is a crash;
// the patrol route threads between them.
export const PEAKS = [
  { x: -2600, y: 3200, h: 780, r: 1150 },
  { x: -900,  y: 3900, h: 920, r: 1300 },
  { x: 1100,  y: 4100, h: 860, r: 1250 },
  { x: 3000,  y: 3300, h: 980, r: 1350 },
  { x: 3900,  y: 1300, h: 820, r: 1200 },
  { x: 3800,  y: -900, h: 900, r: 1300 },
  { x: 2700,  y: -2900, h: 840, r: 1200 },
  { x: 700,   y: -3700, h: 940, r: 1350 },
  { x: -1400, y: -3400, h: 800, r: 1150 },
  { x: -3200, y: -1900, h: 880, r: 1250 },
  { x: -3700, y: 300,  h: 760, r: 1100 },
  { x: -3400, y: 2100, h: 700, r: 1050 },
  { x: 3250,  y: 2350, h: 520, r: 800 },
  { x: -2450, y: -350, h: 460, r: 720 },
];

// Deterministic scatter: pines, farmhouses, wind turbines, clouds, balloons.
function scatter(seed, count, place) {
  const rand = mulberry(seed);
  const out = [];
  for (let i = 0; i < count; i++) out.push(place(rand));
  return out;
}
const clearOfStrip = (x, y) => Math.abs(x) > 130 || y < RUNWAY.south - 160 || y > RUNWAY.north + 160;
const inLake = (x, y) => {
  const dx = (x - LAKE.x) / LAKE.rx, dy = (y - LAKE.y) / LAKE.ry;
  return dx * dx + dy * dy < 1;
};

export const PINES = scatter(7101, 420, (rand) => {
  let x = 0, y = 0;
  do { x = (rand() - 0.5) * 7600; y = (rand() - 0.5) * 7600; }
  while (!clearOfStrip(x, y) || inLake(x, y));
  return { x, y, s: 0.7 + rand() * 0.9, tone: rand() };
});

export const HOUSES = scatter(9202, 46, (rand) => {
  let x = 0, y = 0;
  do { x = (rand() - 0.5) * 5600; y = (rand() - 0.5) * 5600; }
  while (!clearOfStrip(x, y) || inLake(x, y) || Math.hypot(x, y) < 700);
  return { x, y, rot: rand() * Math.PI, tone: rand() };
});

export const TURBINES = [
  { x: -1500, y: -1550 }, { x: -1850, y: -1150 }, { x: -1250, y: -1950 },
  { x: 2900, y: -300 }, { x: 3050, y: 250 },
];

export const CLOUDS = scatter(4403, 64, (rand) => ({
  x: (rand() - 0.5) * 9000,
  y: (rand() - 0.5) * 9000,
  z: 620 + rand() * 520,
  s: 130 + rand() * 260,
  drift: 2 + rand() * 4,
}));

export const BALLOONS = [
  { x: 700, y: 1050, z: 330, hue: 8 },
  { x: -950, y: 700, z: 410, hue: 205 },
  { x: 1750, y: -450, z: 380, hue: 150 },
];

// Ground height: the valley floor is flat where the course flies; the
// foothills rise toward the peaks so low flying far out gets dangerous.
export function groundHeight(x, y) {
  let h = 0;
  for (const p of PEAKS) {
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < p.r) h = Math.max(h, p.h * (1 - d / p.r) ** 1.6);
  }
  const edge = Math.max(0, Math.hypot(x, y) - 3300) / 900;
  return h + edge * edge * 260;
}

export function onRunway(x, y) {
  return Math.abs(x) <= RUNWAY.halfWidth && y >= RUNWAY.south && y <= RUNWAY.north;
}

// Field colour for one ground patch: meadow, wheat, ploughed earth, water.
export function patchColor(cx, cy) {
  if (inLake(cx, cy)) return null; // lake drawn separately, glossy
  const n = noise2(cx / 620, cy / 620);
  const m = noise2(cx / 210 + 40, cy / 210 - 17);
  if (Math.hypot(cx, cy) > 3150) return [86, 104, 92];        // high moor
  if (n > 0.72) return [196, 158, 74];                        // wheat
  if (n > 0.58) return [140, 108, 66];                        // ploughed
  if (n > 0.42) return m > 0.5 ? [92, 148, 74] : [80, 134, 68];
  return m > 0.5 ? [66, 122, 66] : [58, 110, 62];            // meadow
}
