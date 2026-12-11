import * as T from 'three';
import { makeFjordRegion } from './fjord-region';
import { addFjordWaterAndSky, timberDeck } from './fjord';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const spaces = {
  tunnel: { name: 'Wind Tunnel', color: 0xbfcbd0, fog: 0.035, light: 0xffffff },
  fjord: { name: 'Fjord Deck', color: 0xc3d7da, fog: 0.0058, light: 0xffe6c6 },
  circuit: {
    name: 'Night Circuit',
    color: 0x151526,
    fog: 0.043,
    light: 0xcfd7ff,
  },
};
export type Space = keyof typeof spaces;
const boxGeo = new T.BoxGeometry(1, 1, 1);
const softBox = new RoundedBoxGeometry(1, 1, 1, 2, 0.07);
const cylinder = new T.CylinderGeometry(1, 1, 1, 32);
const materials = new Map<string, T.Material>();
function mat(color: number, lit = true, metallic = false) {
  const key = [color, lit, metallic].join('/');
  let m = materials.get(key);
  if (!m) {
    m = lit
      ? new T.MeshStandardMaterial({
          color,
          roughness: metallic ? 0.38 : 0.72,
          metalness: metallic ? 0.55 : 0.05,
        })
      : new T.MeshBasicMaterial({ color });
    materials.set(key, m);
  }
  return m;
}
function part(
  parent: T.Object3D,
  g: T.BufferGeometry,
  m: T.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
) {
  const part = new T.Mesh(g, m);
  part.position.set(x, y, z);
  part.scale.set(sx, sy, sz);
  parent.add(part);
  return part;
}
function box(
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  lit = true,
) {
  return part(p, boxGeo, mat(c, lit), x, y, z, w, h, d);
}
function tube(
  p: T.Object3D,
  c: number,
  a: T.Vector3,
  b: T.Vector3,
  r: number,
  lit = true,
) {
  const delta = b.clone().sub(a),
    mid = a.clone().add(b).multiplyScalar(0.5);
  const m = part(
    p,
    cylinder,
    mat(c, lit),
    mid.x,
    mid.y,
    mid.z,
    r,
    delta.length(),
    r,
  );
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
  return m;
}
function solidCylinder(
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  lit = true,
) {
  return part(p, cylinder, mat(c, lit), x, y, z, r, h, r);
}
const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
function ring(
  p: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  r: number,
  t: number,
  flat = false,
  lit = true,
) {
  const m = part(p, new T.TorusGeometry(r, t, 8, 72), mat(c, lit), x, y, z);
  if (flat) m.rotation.x = -Math.PI / 2;
  return m;
}
function batch(root: T.Group) {
  root.updateMatrixWorld(true);
  const groups = new Map<string, T.Mesh[]>();
  root.traverse((o) => {
    if (o instanceof T.Mesh && !Array.isArray(o.material)) {
      const k = o.geometry.uuid + o.material.uuid;
      const set = groups.get(k) ?? [];
      set.push(o);
      groups.set(k, set);
    }
  });
  for (const set of groups.values()) {
    if (set.length < 3) continue;
    const inst = new T.InstancedMesh(
      set[0].geometry,
      set[0].material,
      set.length,
    );
    set.forEach((o, i) => {
      inst.setMatrixAt(i, o.matrixWorld);
      o.removeFromParent();
    });
    root.add(inst);
  }
}

// All dimensions here are visual. Flight state and forces come from Flight.
export function makeAircraft() {
  const body = new T.Group(),
    rotors: T.Group[] = [];
  const charcoal = 0x293037,
    carbon = 0x343b3c,
    orange = 0xe85a26,
    metal = 0xa8b5b6;
  part(body, softBox, mat(carbon), 0, -0.015, 0, 0.142, 0.017, 0.155);
  part(body, softBox, mat(charcoal), 0, 0.017, 0, 0.141, 0.015, 0.151);
  part(body, softBox, mat(orange), 0, 0.047, -0.003, 0.078, 0.045, 0.132);
  for (const z of [-0.04, 0.032])
    box(body, 0x353c3b, 0, 0.052, z, 0.082, 0.043, 0.012);
  for (const x of [-0.054, 0.054])
    for (const z of [-0.055, 0.055]) {
      solidCylinder(body, metal, x, 0.001, z, 0.005, 0.028);
      solidCylinder(body, metal, x, 0.028, z, 0.005, 0.005);
    }
  part(body, softBox, mat(0x444e51), 0, 0.018, 0.08, 0.048, 0.036, 0.027);
  const lens = solidCylinder(body, 0x11232a, 0, 0.018, 0.096, 0.014, 0.011);
  lens.rotation.x = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const x = (i === 0 || i === 3 ? -1 : 1) * 0.159,
      z = (i < 2 ? 1 : -1) * 0.159;
    const arm = new T.Group();
    body.add(arm);
    arm.rotation.y = Math.atan2(x, z);
    for (const sign of [-1, 1]) {
      tube(
        arm,
        i < 2 ? orange : carbon,
        V(sign * 0.029, 0.007, 0.047),
        V(sign * 0.012, 0.013, 0.224),
        0.006,
      );
      tube(
        arm,
        i < 2 ? orange : carbon,
        V(sign * 0.028, -0.01, 0.052),
        V(sign * 0.012, 0.012, 0.221),
        0.004,
      );
    }
    for (let j = 0; j < 5; j++) {
      const d = 0.06 + j * 0.031,
        w = 0.023 - j * 0.002;
      tube(
        arm,
        i < 2 ? orange : carbon,
        V(-w, 0.009, d),
        V(w, 0.012, d + 0.025),
        0.0035,
      );
    }
    solidCylinder(body, 0x252b30, x, 0.023, z, 0.021, 0.025);
    solidCylinder(body, metal, x, 0.042, z, 0.017, 0.013);
    solidCylinder(body, 0xb96e3e, x, 0.05, z, 0.013, 0.006);
    tube(
      body,
      carbon,
      V(x * 0.88, 0.005, z * 0.88),
      V(x * 0.94, -0.039, z * 0.94),
      0.005,
    );
    box(body, carbon, x * 0.94, -0.04, z * 0.94, 0.028, 0.009, 0.04);
    const rotor = new T.Group();
    rotor.position.set(x, 0.058, z);
    body.add(rotor);
    rotors.push(rotor);
    for (const sign of [-1, 1]) {
      const blade = new T.Shape();
      blade.moveTo(0.002, 0);
      blade.bezierCurveTo(0.033, -0.006, 0.082, -0.022, 0.123, -0.012);
      blade.quadraticCurveTo(0.127, -0.008, 0.124, -0.004);
      blade.bezierCurveTo(0.082, 0.009, 0.042, 0.014, 0.002, 0.006);
      blade.closePath();
      const prop = part(
        rotor,
        new T.ExtrudeGeometry(blade, {
          depth: 0.002,
          bevelEnabled: false,
          curveSegments: 5,
        }),
        mat(0x22292c),
        0,
        0,
        0,
      );
      prop.rotation.order = 'YXZ';
      prop.rotation.x = -Math.PI / 2;
      prop.rotation.y = sign < 0 ? Math.PI : 0;
    }
    solidCylinder(rotor, metal, 0, 0.003, 0, 0.005, 0.007);
  }
  const glass = solidCylinder(body, 0x274656, 0, 0.018, 0.104, 0.009, 0.004);
  glass.rotation.x = Math.PI / 2;
  for (const x of [-0.025, 0.025])
    box(body, 0xe0b28a, x, 0.07, 0.054, 0.013, 0.003, 0.01);
  const lead = new T.CatmullRomCurve3([
    V(0.015, 0.047, -0.072),
    V(0.02, 0.069, -0.087),
    V(0.047, 0.05, -0.092),
    V(0.047, 0.029, -0.059),
  ]);
  part(
    body,
    new T.TubeGeometry(lead, 12, 0.0026, 6, false),
    mat(0xaa4936),
    0,
    0,
    0,
  );
  // Batch only the rigid airframe so each propeller can still turn freely.
  body.remove(...rotors);
  batch(body);
  body.add(...rotors);
  return { body, rotors };
}

function windTunnel(shell: T.Group, moving: T.Group) {
  const wall = 0xc9d2d3,
    rib = 0x8c999d,
    graphite = 0x52636c;
  box(shell, 0xa7b2b4, 0, -0.12, 0, 16, 0.22, 19);
  for (let z = -7; z <= 8; z += 1)
    box(shell, 0x8c9a9e, 0, 0.002, z, 15, 0.006, 0.014);
  for (let x = -7; x <= 7; x += 1.5)
    box(shell, 0x8c9a9e, x, 0.002, 0.5, 0.013, 0.006, 16);
  for (const side of [-1, 1]) {
    box(shell, wall, side * 5, 2.4, -1, 0.16, 4.8, 15);
    for (let z = -7; z < 6; z += 1.65) {
      box(shell, 0xaab7b9, side * 4.86, 2.25, z, 0.15, 4.5, 0.075);
      box(shell, 0xf7fbf5, side * 4.75, 3.8, z + 0.7, 0.04, 0.055, 1.3, false);
    }
  }
  box(shell, 0xb5c2c4, 0, 2.35, -6.8, 10, 4.7, 0.3);
  // Angled seams, recessed service windows and louvres break up the rear wall.
  for (let n = 0; n < 12; n++) {
    box(shell, 0x89969a, -4.7 + n * 0.84, 0.51, -6.58, 0.78, 0.31, 0.045);
    for (let j = 0; j < 3; j++)
      box(
        shell,
        0x586972,
        -4.7 + n * 0.84,
        0.42 + j * 0.076,
        -6.54,
        0.65,
        0.023,
        0.023,
      );
  }
  for (const z of [-4.3, -1.7, 0.9, 3.5]) {
    for (const side of [-1, 1]) {
      box(shell, 0x778e94, 4.86 * side, 2.04, z, 0.075, 1.34, 1.65);
      box(shell, 0xc3d1d1, 4.81 * side, 2.19, z, 0.02, 0.026, 1.65);
      box(shell, 0xf5ebd8, 4.8 * side, 1.34, z, 0.025, 0.048, 1.73, false);
    }
  }
  const fans: T.Group[] = [];
  for (const x of [-2.7, 0.1, 2.9]) {
    const y = 2.04,
      z = -6.46;
    const drum = solidCylinder(shell, 0x39464d, x, y, z, 1.26, 0.24);
    drum.rotation.x = Math.PI / 2;
    ring(shell, rib, x, y, z + 0.17, 1.22, 0.086);
    const blades = new T.Group();
    blades.position.set(x, y, z + 0.19);
    moving.add(blades);
    fans.push(blades);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const blade = part(
        blades,
        softBox,
        mat(0x88a0a5, true),
        Math.sin(a) * 0.7,
        Math.cos(a) * 0.7,
        0,
        0.34,
        0.89,
        0.11,
      );
      blade.rotation.z = -a - 0.32;
      blade.rotation.y = 0.35;
    }
    const hub = solidCylinder(shell, 0x9daaad, x, y, z + 0.32, 0.26, 0.23);
    hub.rotation.x = Math.PI / 2;
    for (const radius of [0.44, 0.73, 1.01])
      ring(shell, graphite, x, y, z + 0.36, radius, 0.012);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      tube(
        shell,
        graphite,
        V(x, y, z + 0.35),
        V(x + Math.cos(a) * 1.19, y + Math.sin(a) * 1.19, z + 0.35),
        0.011,
      );
    }
  }
  for (const x of [-3.9, 3.9]) {
    box(shell, wall, x, 4.9, -1, 0.35, 0.3, 14);
    box(shell, 0xfafff7, x, 4.72, -1, 0.18, 0.018, 13, false);
  }
  for (const x of [-2.3, 2.3]) {
    box(shell, 0x687a80, x, 0.012, -0.3, 0.07, 0.012, 9);
    for (let n = 0; n < 21; n++)
      box(
        shell,
        0xf9f8ed,
        x + 0.11,
        0.022,
        -4.4 + n * 0.4,
        n % 5 ? 0.09 : 0.19,
        0.012,
        0.019,
      );
  }
  for (const x of [-1.6, 1.6]) {
    for (let i = 0; i < 5; i++) {
      const dash = box(
        shell,
        0xd66d3f,
        x,
        0.02,
        -0.5 + i * 0.18,
        0.28,
        0.009,
        0.048,
      );
      dash.rotation.y = -0.55;
    }
  }
  solidCylinder(shell, 0x64747a, 0, 0.018, 0, 1.16, 0.045);
  solidCylinder(shell, 0xced7d5, 0, 0.049, 0, 1.11, 0.023);
  ring(shell, 0xd86033, 0, 0.068, 0, 0.9, 0.011, true);
  const traceGeometry = new T.BufferGeometry();
  const data = new Float32Array(24 * 6);
  traceGeometry.setAttribute('position', new T.BufferAttribute(data, 3));
  const trace = new T.LineSegments(
    traceGeometry,
    new T.LineBasicMaterial({
      color: 0xfdfffb,
      transparent: true,
      opacity: 0.48,
    }),
  );
  trace.frustumCulled = false;
  moving.add(trace);
  return (time: number) => {
    fans.forEach((fan, i) => (fan.rotation.z = time * (i % 2 ? 0.42 : -0.42)));
    for (let i = 0; i < 24; i++) {
      const x = -4 + ((i * 1.72 + time * 0.76) % 8),
        y = 0.68 + (i % 6) * 0.41,
        z = -2.5 + (i % 4) * 1.04;
      const j = i * 6;
      data.set(
        [
          x,
          y + 0.05 * Math.sin(x),
          z,
          x + 0.35,
          y + 0.05 * Math.sin(x + 0.35),
          z,
        ],
        j,
      );
    }
    traceGeometry.attributes.position.needsUpdate = true;
  };
}

function fjordDeck(shell: T.Group, moving: T.Group, redraw: () => void) {
  const x = -0.48,
    z = 0.12,
    width = 3.84,
    length = 4.52;
  const steel = 0x677573,
    timber = 0x76604d,
    iron = 0x344647;
  const surface = part(
    shell,
    new T.PlaneGeometry(width, length),
    timberDeck(redraw),
    x,
    0,
    z,
  );
  surface.rotation.x = -Math.PI / 2;
  box(shell, timber, x, -0.09, z, width, 0.17, length);

  // The float drums and crossbeams show below the deck when orbiting.
  for (const side of [-1, 1]) {
    const edge = x + side * (width / 2 - 0.04);
    box(shell, iron, edge, -0.22, z, 0.095, 0.23, length);
    const drum = solidCylinder(
      shell,
      0x364747,
      edge - side * 0.31,
      -0.58,
      z,
      0.31,
      length - 0.12,
    );
    drum.rotation.x = Math.PI / 2;
    for (const dz of [-1.52, -0.51, 0.51, 1.52]) {
      const collar = solidCylinder(
        shell,
        steel,
        drum.position.x,
        -0.58,
        z + dz,
        0.321,
        0.075,
      );
      collar.rotation.x = Math.PI / 2;
    }
  }

  // Rounded rail, tension cables and bolted footplates on the port edge.
  const railX = x - width / 2 + 0.085;
  for (const postZ of [-2.04, -0.96, 0.12, 1.2, 2.28]) {
    part(
      shell,
      softBox,
      mat(steel, true, true),
      railX,
      0.018,
      postZ,
      0.12,
      0.03,
      0.15,
    );
    solidCylinder(shell, steel, railX, 0.24, postZ, 0.026, 0.45);
    for (const dz of [-0.047, 0.047])
      solidCylinder(
        shell,
        iron,
        railX + 0.034,
        0.036,
        postZ + dz,
        0.008,
        0.008,
      );
  }
  for (const y of [0.17, 0.32])
    tube(shell, steel, V(railX, y, -2.04), V(railX, y, 2.28), 0.005);
  part(shell, softBox, mat(timber), railX, 0.478, z, 0.084, 0.053, 4.49);

  // Two low mooring cleats leave the pilot's view across the water open.
  for (const cleatZ of [-1.89, 2.13]) {
    const cleatX = x + width / 2 - 0.17;
    part(shell, softBox, mat(iron), cleatX, 0.018, cleatZ, 0.12, 0.035, 0.28);
    for (const dz of [-0.065, 0.065])
      tube(
        shell,
        steel,
        V(cleatX, 0.026, cleatZ + dz),
        V(cleatX, 0.105, cleatZ + dz * 1.4),
        0.021,
      );
    part(
      shell,
      softBox,
      mat(steel, true, true),
      cleatX,
      0.11,
      cleatZ,
      0.06,
      0.04,
      0.36,
    );
  }

  const paint = mat(0xe1d6b7);
  const arc = new T.RingGeometry(0.75, 0.777, 48, 1, 0.085, Math.PI / 2 - 0.17);
  for (let quarter = 0; quarter < 4; quarter++) {
    const mark = part(shell, arc, paint, 0, 0.003, 0);
    mark.rotation.order = 'YXZ';
    mark.rotation.y = (quarter * Math.PI) / 2;
    mark.rotation.x = -Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    box(shell, 0xe1d6b7, side * 0.82, 0.003, 0, 0.13, 0.003, 0.025);
    box(shell, 0xe1d6b7, 0, 0.003, side * 0.82, 0.025, 0.003, 0.13);
  }
  return addFjordWaterAndSky(moving, redraw);
}

function nightCircuit(shell: T.Group, moving: T.Group) {
  box(shell, 0x242536, 0, -0.2, 0, 50, 0.38, 50);
  for (let i = -16; i <= 16; i += 2) {
    box(shell, 0x424356, i, 0.003, 0, 0.015, 0.006, 36);
    box(shell, 0x424356, 0, 0.003, i, 36, 0.006, 0.015);
  }
  const violet = 0xaa79ff,
    lime = 0xc6ff60;
  function gate(
    x: number,
    z: number,
    w: number,
    h: number,
    angle: number,
    accent: number,
  ) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    g.rotation.y = angle;
    shell.add(g);
    const cut = 0.55,
      points = [
        V(-w / 2, 0, 0),
        V(-w / 2, h - cut, 0),
        V(-w / 2 + cut, h, 0),
        V(w / 2 - cut, h, 0),
        V(w / 2, h - cut, 0),
        V(w / 2, 0, 0),
      ];
    for (let i = 0; i < points.length - 1; i++) {
      tube(g, 0x3e3b50, points[i], points[i + 1], 0.11);
      const glow = tube(
        g,
        accent,
        points[i].clone().add(V(0, 0, 0.099)),
        points[i + 1].clone().add(V(0, 0, 0.099)),
        0.071,
        false,
      );
      glow.material = new T.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.18,
        depthWrite: false,
        blending: T.AdditiveBlending,
      });
      tube(
        g,
        accent,
        points[i].clone().add(V(0, 0, 0.095)),
        points[i + 1].clone().add(V(0, 0, 0.095)),
        0.034,
        false,
      );
    }
    for (const s of [-1, 1])
      box(g, 0x474852, (s * w) / 2, 0.095, 0, 0.5, 0.19, 0.64);
  }
  gate(-2.3, -3.3, 2.85, 2.55, 0.14, violet);
  gate(1.05, -6.5, 3.05, 2.96, -0.24, lime);
  gate(-4.3, -8.8, 2.9, 3.35, 0.55, violet);
  gate(4.0, 2.8, 3.3, 3.25, 1.52, violet);
  gate(-3.9, 4.2, 2.5, 2.8, -1.3, lime);
  for (let i = 0; i < 20; i++) {
    const a = (i * Math.PI) / 10,
      r = 13 + (i % 4) * 1.8,
      h = 1.6 + ((i * 7) % 9) * 0.58;
    box(
      shell,
      i % 3 === 0 ? 0x38354a : 0x292a3c,
      r * Math.cos(a),
      h / 2,
      r * Math.sin(a),
      1.2 + (i % 3) * 0.65,
      h,
      2.4,
    );
  }
  solidCylinder(shell, 0x444152, 0, 0.029, 0, 1.37, 0.07);
  solidCylinder(shell, 0x2d2b3f, 0, 0.074, 0, 1.27, 0.03);
  ring(shell, lime, 0, 0.098, 0, 1.11, 0.013, true, false);
  ring(shell, 0x66617b, 0, 0.098, 0, 0.89, 0.009, true);
  const lane = new T.CatmullRomCurve3([
    V(-2.8, 0.019, 7),
    V(-2.25, 0.019, 1),
    V(-2.3, 0.019, -3.3),
    V(1.05, 0.019, -6.5),
    V(4.5, 0.019, -2.3),
    V(4, 0.019, 3),
  ]);
  const road = new T.BufferGeometry(),
    vert: number[] = [];
  for (let i = 0; i < 100; i++) {
    const a = lane.getPoint(i / 100),
      b = lane.getPoint((i + 1) / 100),
      v = b.clone().sub(a);
    const n = V(-v.z, 0, v.x).normalize().multiplyScalar(0.5);
    const left = a.clone().add(n),
      right = a.clone().sub(n),
      bl = b.clone().add(n),
      br = b.clone().sub(n);
    for (const q of [left, right, bl, right, br, bl]) vert.push(q.x, q.y, q.z);
    if (i % 3 === 0)
      tube(shell, i % 6 === 0 ? violet : lime, left, bl, 0.014, false);
  }
  road.setAttribute('position', new T.Float32BufferAttribute(vert, 3));
  shell.add(
    new T.Mesh(
      road,
      new T.MeshBasicMaterial({ color: 0x343349, side: T.DoubleSide }),
    ),
  );
  const chasers: T.Mesh[] = [];
  for (const x of [-2.1, 2.1]) {
    box(shell, 0x645f83, x, 0.012, -0.5, 0.042, 0.016, 17);
    for (let j = 0; j < 5; j++)
      chasers.push(
        box(
          moving,
          j % 2 ? lime : violet,
          x,
          0.033,
          0,
          0.045,
          0.012,
          0.4,
          false,
        ),
      );
  }
  return (t: number) =>
    chasers.forEach((m, i) => (m.position.z = -8 + ((i * 3.3 + t * 1.2) % 16)));
}

export function makeSpace(id: Space, redraw: () => void) {
  const root = new T.Group(),
    shell = new T.Group(),
    moving = new T.Group();
  root.add(shell, moving);
  const animate = {
    tunnel: windTunnel,
    fjord: fjordDeck,
    circuit: nightCircuit,
  }[id](shell, moving, redraw);
  batch(shell);
  const region = id === 'fjord' ? makeFjordRegion(redraw) : undefined;
  if (region) root.add(region.root);
  return { root, animate, region };
}
