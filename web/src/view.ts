import { Vector3 } from 'three';
import type { Flight } from './flight';

type Point = [number, number];
type Vertex = [number, number, number];
type Face = { depth: number; points: Point[]; fill: string };

function polygon(c: CanvasRenderingContext2D, points: Point[], fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}

function fjord(w: number, h: number, ratio: number) {
  const bg = document.createElement('canvas');
  bg.width = Math.round(w * ratio);
  bg.height = Math.round(h * ratio);
  const c = bg.getContext('2d')!;
  c.scale(ratio, ratio);
  const sky = c.createLinearGradient(0, 0, 0, h * 0.72);
  sky.addColorStop(0, '#9cc4ca');
  sky.addColorStop(0.75, '#e3e7d6');
  sky.addColorStop(1, '#f4dfbb');
  c.fillStyle = sky;
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#fff0c8';
  c.beginPath();
  c.arc(w * 0.76, h * 0.23, h * 0.078, 0, 2 * Math.PI);
  c.fill();

  // Broken ridgelines and lit snow faces form the fjord around the flight range.
  const ridge = (outline: Point[], color: string) => {
    const points = outline.map(([x, y]): Point => [x * w, y * h]);
    polygon(c, [...points, [w, h], [0, h]], color);
  };
  ridge(
    [
      [0, 0.32],
      [0.07, 0.27],
      [0.12, 0.34],
      [0.23, 0.2],
      [0.29, 0.29],
      [0.33, 0.25],
      [0.43, 0.43],
      [0.52, 0.38],
      [0.58, 0.46],
      [0.67, 0.31],
      [0.73, 0.4],
      [0.84, 0.25],
      [0.92, 0.37],
      [1, 0.28],
    ],
    '#a2b9b1',
  );
  ridge(
    [
      [0, 0.38],
      [0.09, 0.49],
      [0.15, 0.42],
      [0.25, 0.51],
      [0.34, 0.4],
      [0.4, 0.46],
      [0.46, 0.39],
      [0.57, 0.58],
      [0.67, 0.53],
      [0.76, 0.41],
      [0.86, 0.46],
      [0.95, 0.31],
      [1, 0.37],
    ],
    '#849f95',
  );
  const cliffs: Point[][] = [
    [
      [0, 0.22],
      [0.06, 0.29],
      [0.13, 0.31],
      [0.2, 0.46],
      [0.24, 0.49],
      [0.32, 0.62],
      [0.45, 0.65],
      [0.55, 0.72],
      [0, 0.77],
    ],
    [
      [0.62, 0.72],
      [0.71, 0.66],
      [0.78, 0.65],
      [0.86, 0.52],
      [0.9, 0.5],
      [0.96, 0.37],
      [1, 0.34],
      [1, 0.77],
    ],
  ];
  for (const outline of cliffs)
    polygon(
      c,
      outline.map(([x, y]) => [x * w, y * h]),
      '#577b70',
    );
  polygon(
    c,
    [
      [0, h * 0.22],
      [w * 0.06, h * 0.29],
      [w * 0.13, h * 0.31],
      [w * 0.2, h * 0.46],
      [w * 0.12, h * 0.39],
      [w * 0.07, h * 0.41],
    ],
    '#91a794',
  );
  polygon(
    c,
    [
      [w * 0.9, h * 0.5],
      [w * 0.96, h * 0.37],
      [w, h * 0.34],
      [w, h * 0.43],
      [w * 0.95, h * 0.44],
    ],
    '#9bab91',
  );
  const water = c.createLinearGradient(0, h * 0.71, 0, h);
  water.addColorStop(0, '#a4c1b6');
  water.addColorStop(1, '#699a93');
  c.fillStyle = water;
  c.fillRect(0, h * 0.72, w, h * 0.28);
  c.fillStyle = '#d1d8ba';
  for (let i = 0; i < 60; i++) {
    const x = (((i * 73 + 17) % 167) / 167) * w,
      d = ((i * 37 + 3) % 89) / 89;
    c.fillRect(x, h * (0.725 + 0.25 * d), w * (0.007 + 0.045 * d), 0.7 + d);
  }
  for (const side of [0, 1]) {
    const bank = (x: number) => (side ? w * (1 - x) : w * x);
    polygon(
      c,
      [
        [bank(0), h * 0.62],
        [bank(0.1), h * 0.67],
        [bank(0.2), h * 0.72],
        [bank(0.29), h * 0.735],
        [bank(0), h * 0.76],
      ],
      '#385d51',
    );
    for (let i = 0; i < 40; i++) {
      const s = i / 40,
        x = bank(s * 0.2),
        y = h * (0.62 + 0.1 * s);
      const size = h * (0.015 + (0.05 * ((i * 23) % 17)) / 17) * (1 - s);
      polygon(
        c,
        [
          [x - size * 0.32, y + 2],
          [x, y - size],
          [x + size * 0.32, y + 2],
        ],
        '#385d51',
      );
    }
  }
  return bg;
}

export class FlightView {
  private readonly c: CanvasRenderingContext2D;
  private bg?: HTMLCanvasElement;
  private width = 0;
  private height = 0;
  private ratio = 0;
  constructor(private canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!;
  }

  draw(f: Flight, reducedMotion: boolean) {
    const { width: w, height: h } = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (!w || !h) return;
    if (w !== this.width || h !== this.height || dpr !== this.ratio) {
      this.width = w;
      this.height = h;
      this.ratio = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.bg = fjord(w, h, dpr);
    }
    const c = this.c;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.drawImage(this.bg!, 0, 0, w, h);
    // Expand the displayed range on large excursions while keeping the target in view.
    const span = Math.max(
      2.8,
      f.position.y + 0.5,
      Math.abs(f.position.x) * 2.5,
      Math.abs(f.position.z) * 2.5,
    );
    const scale = Math.min((h * 0.7) / span, w * 0.28);
    const cx = w * 0.52,
      padY = h * 0.88;
    const project = (v: Vector3): Point => [
      cx + (0.91 * v.x - 0.415 * v.z) * scale,
      padY + (0.415 * v.x + 0.91 * v.z) * 0.3 * scale - v.y * scale,
    ];
    const [x, y] = project(f.position);
    const [targetX, targetY] = project(f.target);
    c.fillStyle = '#304e46';
    polygon(
      c,
      [
        [cx - w * 0.21, padY],
        [cx + w * 0.035, padY - h * 0.049],
        [cx + w * 0.21, padY],
        [cx - w * 0.028, padY + h * 0.065],
      ],
      '#405e53',
    );
    polygon(
      c,
      [
        [cx - w * 0.21, padY],
        [cx - w * 0.028, padY + h * 0.065],
        [cx + w * 0.21, padY],
        [cx + w * 0.21, padY + 4],
        [cx - w * 0.028, padY + h * 0.065 + 5],
        [cx - w * 0.21, padY + 4],
      ],
      '#294a40',
    );
    c.strokeStyle = '#e2d9a1';
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(cx, padY, w * 0.085, h * 0.02, 0, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = '#e2e8ccaa';
    c.setLineDash([3, 5]);
    c.beginPath();
    c.moveTo(targetX, targetY + f.target.y * scale - 1);
    c.lineTo(targetX, targetY);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = '#214d4b99';
    c.lineWidth = 1;
    c.beginPath();
    c.ellipse(targetX, targetY, scale * 0.15, scale * 0.045, 0, 0, Math.PI * 2);
    c.stroke();
    // Altitude ruler is in metres and rescales with the viewport.
    c.font = '11px ui-monospace, monospace';
    c.fillStyle = '#294c47';
    c.textAlign = 'left';
    const spacing = span > 8 ? 2 : 1;
    for (let alt = 0; alt <= span; alt += spacing) {
      const row = padY - alt * scale;
      if (row < 45) break;
      c.fillRect(18, row, 10, 1);
      c.fillText(alt + ' m', 33, row + 4);
    }
    this.aircraft(f, x, y, Math.min(w * 0.61, h * 0.8), reducedMotion);
    if (f.gustStart !== null && f.time - f.gustStart < 0.65) {
      c.strokeStyle = '#fff4c9';
      c.lineWidth = 2;
      for (let i = 0; i < 3; i++) {
        const base = x - Math.min(w * 0.22, 135),
          row = y - 7 + i * 8;
        c.beginPath();
        c.moveTo(base - i * 6, row);
        c.lineTo(base + 22 + i * 3, row);
        c.stroke();
      }
    }
  }

  private aircraft(
    f: Flight,
    x: number,
    y: number,
    scale: number,
    still: boolean,
  ) {
    const faces: Face[] = [];
    const face = (vertices: Vertex[], fill: string) => {
      let depth = 0;
      const points = vertices.map(([a, b, c]): Point => {
        const v = new Vector3(a, b, c).applyQuaternion(f.rotation);
        const across = 0.91 * v.x - 0.415 * v.z,
          along = 0.415 * v.x + 0.91 * v.z;
        depth += along * 0.94 + v.y * 0.34;
        return [x + scale * across, y + scale * (along * 0.34 - 0.94 * v.y)];
      });
      faces.push({ depth: depth / points.length, points, fill });
    };
    const plate = (
      cx: number,
      cy: number,
      cz: number,
      width: number,
      height: number,
      length: number,
      angle: number,
      top: string,
      side: string,
    ) => {
      const ring = (dy: number): Vertex[] =>
        [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ].map(([i, k]) => {
          const a = (i * width) / 2,
            b = (k * length) / 2;
          return [
            cx + a * Math.cos(angle) + b * Math.sin(angle),
            cy + dy,
            cz - a * Math.sin(angle) + b * Math.cos(angle),
          ];
        });
      const bottom = ring(-height / 2),
        upper = ring(height / 2);
      face(bottom, side);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        face([bottom[i], bottom[j], upper[j], upper[i]], side);
      }
      face(upper, top);
    };
    for (let i = 0; i < 4; i++) {
      const sx = i === 0 || i === 3 ? -1 : 1,
        sz = i < 2 ? 1 : -1;
      const mx = sx * 0.159,
        mz = sz * 0.159;
      const angle = Math.atan2(mx, mz);
      plate(
        mx * 0.56,
        0,
        mz * 0.56,
        0.027,
        0.026,
        0.208,
        angle,
        sz > 0 ? '#e5903e' : '#41565c',
        sz > 0 ? '#aa502b' : '#243638',
      );
      plate(mx, -0.019, mz, 0.024, 0.044, 0.026, angle, '#466164', '#273e40');
      plate(mx, 0.03, mz, 0.038, 0.034, 0.038, angle, '#d7d4be', '#5f6c68');
      const spin =
        0.65 + i * 1.6 + (still ? 0 : f.time * (i % 2 ? 1 : -1) * 19);
      if (!still) {
        const disc: Vertex[] = Array.from({ length: 32 }, (_, j) => [
          mx + 0.126 * Math.cos((j * Math.PI) / 16),
          0.055,
          mz + 0.126 * Math.sin((j * Math.PI) / 16),
        ]);
        face(disc, 'rgba(39,60,58,.12)');
      }
      plate(mx, 0.057, mz, 0.017, 0.002, 0.249, spin, '#253936', '#1e302e');
      plate(mx, 0.061, mz, 0.012, 0.007, 0.012, 0, '#d4c394', '#746f62');
    }
    plate(0, 0.01, 0, 0.112, 0.032, 0.15, 0, '#63746a', '#283b39');
    plate(0, 0.044, -0.005, 0.065, 0.035, 0.116, 0, '#f1b85d', '#c98236');
    plate(0, 0.063, -0.006, 0.068, 0.004, 0.021, 0, '#394744', '#28332f');
    faces.sort((a, b) => a.depth - b.depth);
    for (const item of faces) polygon(this.c, item.points, item.fill);
  }
}
