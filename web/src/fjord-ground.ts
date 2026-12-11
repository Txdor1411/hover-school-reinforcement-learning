export const sea = -0.83;
export const bounds = { west: -142, east: 142, north: -180, south: 90 };
export const sites = [
  { name: 'Fjord Deck', x: 0, z: 0, y: 0, radius: 1.15 },
  { name: 'Lightkeeper’s Isle', x: 0, z: -38, y: 1.65, radius: 1.9 },
  { name: 'Fishing village', x: -27, z: -19, y: 2.85, radius: 1.9 },
  { name: 'North lookout', x: 41, z: -121, y: 9.2, radius: 1.9 },
] as const;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
function ease(x: number) {
  const t = clamp(x);
  return t * t * (3 - 2 * t);
}
function hash(x: number, z: number) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
export function noise(x: number, z: number) {
  const i = Math.floor(x),
    j = Math.floor(z),
    u = ease(x - i),
    v = ease(z - j);
  const a = hash(i, j) * (1 - u) + hash(i + 1, j) * u,
    b = hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u;
  return a * (1 - v) + b * v;
}

// Two long glacial ridges open into a winding channel. Smaller positive relief
// forms the actual islands beneath the buildings and landing platforms.
const islets = [
  [5, -46, 16, 14, 9],
  [-35, -27, 22, 18, 12],
  [-9, 18, 15, 12, 8],
  [-31, -94, 17, 17, 14],
  [30, -97, 17, 21, 17],
  [46, -123, 21, 20, 20],
  [28, 22, 8, 6, 6],
  [-8, -145, 12, 7, 9],
  [-30, 42, 10, 9, 10],
];
function elevation(x: number, z: number) {
  const n = noise(x * 0.033, z * 0.033);
  const center = 8 * Math.sin(z * 0.023) + 5 * Math.sin(z * 0.051);
  const side = Math.abs(x - center);
  const shore = 45 + 13 * Math.sin(z * 0.042 + (x < 0 ? 1 : 3)) + 6 * n;
  const distance = side - shore;
  const wall = ease(distance / 71);
  const crest = Math.max(0.35, 1 - Math.abs(distance - 71) / 145);
  const ridge =
    1 -
    Math.abs(
      Math.sin(z * 0.043 + x * 0.009 + 1.8 * noise(x * 0.012, z * 0.014)),
    );
  const gullies = Math.abs(Math.sin(z * 0.18 + x * 0.046 + 4 * n));
  const peaks =
    27 + 23 * noise(x * 0.017, z * 0.017) + 31 * ridge + 8 * gullies;
  let y = -4.8 + wall * crest * (peaks + 9 * n + 6 * noise(x * 0.13, z * 0.13));
  for (const [cx, cz, rx, rz, h] of islets) {
    const d = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2 + (n - 0.5) * 0.24;
    if (d < 1.6)
      y += h * ease((1.45 - d) / 1.3) + (n - 0.5) * 2 * ease(1.6 - d);
  }
  // Close the distant head of the fjord with a traversable mountain saddle.
  const headwall = ease((-z - 172) / 63);
  const saddle =
    1 -
    Math.abs(
      Math.sin(x * 0.041 + z * 0.007 + noise(x * 0.012, z * 0.016) * 1.8),
    );
  y +=
    headwall *
    (19 +
      48 * saddle +
      16 * noise(x * 0.067, z * 0.043) +
      6 * Math.abs(Math.sin(x * 0.16 + z * 0.08)));
  y += ease((z - 92) / 72) * (32 + 22 * n);
  for (const p of sites.slice(1)) {
    const d = Math.hypot(x - p.x, z - p.z);
    const level = ease((6 - d) / 3.3);
    y += (p.y - 0.18 - y) * level;
  }
  return y;
}

export const grid = { x: -250, z: -264, step: 2, cols: 251, rows: 217 };
let samples: Float32Array | undefined;
export function getHeights() {
  if (samples) return samples;
  samples = new Float32Array(grid.cols * grid.rows);
  for (let j = 0; j < grid.rows; j++)
    for (let i = 0; i < grid.cols; i++)
      samples[j * grid.cols + i] = elevation(
        grid.x + i * grid.step,
        grid.z + j * grid.step,
      );
  return samples;
}
// Interpolate the same two triangles drawn by the terrain mesh.
export function groundAt(x: number, z: number) {
  const heights = getHeights();
  const u = Math.max(
    0,
    Math.min(grid.cols - 1.00001, (x - grid.x) / grid.step),
  );
  const v = Math.max(
    0,
    Math.min(grid.rows - 1.00001, (z - grid.z) / grid.step),
  );
  const i = Math.floor(u),
    j = Math.floor(v),
    a = j * grid.cols + i;
  const fx = u - i,
    fz = v - j,
    h = heights[a];
  if (fx + fz <= 1)
    return h + (heights[a + 1] - h) * fx + (heights[a + grid.cols] - h) * fz;
  const opposite = heights[a + grid.cols + 1];
  return (
    opposite +
    (heights[a + grid.cols] - opposite) * (1 - fx) +
    (heights[a + 1] - opposite) * (1 - fz)
  );
}

export interface Solid {
  x: number;
  z: number;
  w: number;
  d: number;
  bottom: number;
  top: number;
}
export interface FjordSurface {
  solids: Solid[];
}
export function supportAt(
  world: FjordSurface,
  x: number,
  z: number,
  fromY: number,
) {
  let h = Math.max(sea, groundAt(x, z));
  for (const o of world.solids) {
    if (
      Math.abs(x - o.x) < o.w / 2 &&
      Math.abs(z - o.z) < o.d / 2 &&
      o.top <= fromY + 0.12
    )
      h = Math.max(h, o.top);
  }
  return h;
}
export function blocks(
  world: FjordSurface,
  x: number,
  z: number,
  y: number,
  radius: number,
) {
  if (groundAt(x, z) > y - radius) return true;
  return world.solids.some(
    (o) =>
      Math.abs(x - o.x) < o.w / 2 + radius &&
      Math.abs(z - o.z) < o.d / 2 + radius &&
      y + radius > o.bottom &&
      y - radius < o.top - 0.015,
  );
}
