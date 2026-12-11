import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Visual equipment for the display assembly, in metres relative to the upper plate.
function buildElectronics() {
  const batches = new Map<number, T.BufferGeometry[]>();
  function add(
    color: number,
    g: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
  ) {
    const geometry = g.index ? g.toNonIndexed() : g;
    geometry.translate(x, y, z);
    const group = batches.get(color) ?? [];
    group.push(geometry);
    batches.set(color, group);
  }
  function box(
    color: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    r = 0,
  ) {
    add(
      color,
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      x,
      y,
      z,
    );
  }
  function lead(color: number, r: number, points: number[][]) {
    const path = new T.CatmullRomCurve3(
      points.map(([x, y, z]) => new T.Vector3(x, y, z)),
    );
    add(color, new T.TubeGeometry(path, 16, r, 6, false), 0, 0, 0);
  }
  const black = 0x202426,
    metal = 0xa9b8b9,
    copper = 0xd4a15b,
    board = 0x16706a;
  // Battery, textile retaining band and power lead.
  box(0x465a65, -0.027, 0.023, 0, 0.042, 0.038, 0.091, 0.005);
  box(black, -0.027, 0.023, -0.043, 0.042, 0.037, 0.005, 0.002);
  box(black, -0.027, 0.023, 0.043, 0.042, 0.037, 0.005, 0.002);
  box(0x343632, -0.027, 0.023, 0.004, 0.046, 0.041, 0.016, 0.004);
  box(0xe77345, -0.027, 0.044, 0.004, 0.03, 0.002, 0.013, 0.0007);
  for (const [offset, color] of [
    [0, 0xd95134],
    [0.004, black],
  ]) {
    lead(color, 0.0018, [
      [-0.024 + offset, 0.026, -0.044],
      [-0.022 + offset, 0.019, -0.059],
      [-0.008 + offset, 0.01, -0.061],
      [0.004 + offset, 0.013, -0.04],
    ]);
  }
  box(0xd79c3f, 0.007, 0.013, -0.039, 0.016, 0.009, 0.012, 0.002);
  // Two boards on isolating spacers, with the controller exposed on top.
  const x = 0.025,
    z = 0.001;
  box(0x293f43, x, 0.009, z, 0.043, 0.003, 0.043, 0.001);
  box(board, x, 0.021, z, 0.043, 0.003, 0.043, 0.0015);
  for (const dx of [-0.017, 0.017])
    for (const dz of [-0.017, 0.017]) {
      add(
        black,
        new T.CylinderGeometry(0.003, 0.003, 0.018, 10),
        x + dx,
        0.012,
        z + dz,
      );
      add(
        copper,
        new T.CylinderGeometry(0.0025, 0.0025, 0.002, 10),
        x + dx,
        0.023,
        z + dz,
      );
    }
  box(black, x, 0.025, z, 0.015, 0.005, 0.015, 0.001);
  box(metal, x - 0.009, 0.024, z + 0.013, 0.009, 0.003, 0.005);
  box(black, x + 0.011, 0.024, z - 0.01, 0.007, 0.003, 0.008);
  box(metal, x + 0.019, 0.025, z + 0.004, 0.007, 0.005, 0.011, 0.0008);
  for (let i = 0; i < 5; i++) {
    box(copper, x - 0.01 + i * 0.004, 0.023, z - 0.018, 0.002, 0.001, 0.0035);
    box(
      0xc5c5ad,
      x - 0.009 + i * 0.004,
      0.023,
      z + 0.01,
      0.002,
      0.0016,
      0.0017,
    );
  }
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      lead(black, 0.0019, [
        [sx * 0.036, 0.007, sz * 0.024],
        [sx * 0.058, 0.002, sz * 0.055],
        [sx * 0.103, 0.001, sz * 0.11],
        [sx * 0.164, 0.002, sz * 0.161],
      ]);
    }
  // The inside faces of the CAD plates sit at -43 and -1 mm.
  // Mount the power board on the lower plate and leave its edges visible.
  box(board, 0, -0.0355, 0, 0.07, 0.003, 0.047, 0.0015);
  for (const x of [-0.027, 0.027]) {
    for (const z of [-0.016, 0.016]) {
      add(copper, new T.CylinderGeometry(0.003, 0.003, 0.006, 6), x, -0.04, z);
      add(
        metal,
        new T.CylinderGeometry(0.002, 0.002, 0.001, 10),
        x,
        -0.0335,
        z,
      );
    }
  }

  // Aluminium capacitor tops project above the dark insulating sleeves.
  for (const z of [-0.009, 0.009]) {
    add(
      black,
      new T.CylinderGeometry(0.0065, 0.0065, 0.019, 16),
      0.021,
      -0.0245,
      z,
    );
    add(
      metal,
      new T.CylinderGeometry(0.0058, 0.0058, 0.001, 16),
      0.021,
      -0.0145,
      z,
    );
    box(metal, 0.0274, -0.024, z, 0.0007, 0.015, 0.002);
  }

  // Receiver daughterboard, shield and front-facing harness socket.
  box(black, -0.01, -0.031, 0, 0.026, 0.006, 0.022);
  box(0x293f43, -0.01, -0.027, 0, 0.038, 0.002, 0.032, 0.001);
  box(metal, -0.013, -0.022, -0.003, 0.023, 0.008, 0.021, 0.0012);
  box(0xeee4d0, -0.01, -0.022, 0.014, 0.014, 0.008, 0.008, 0.0007);
  for (const [offset, color] of [
    [-0.004, black],
    [0, 0xd95134],
    [0.004, 0xe9ac59],
  ]) {
    lead(color, 0.00135, [
      [-0.01 + offset, -0.022, 0.017],
      [-0.009 + offset, -0.023, 0.028],
      [0.002 + offset, -0.018, 0.035],
      [0.012 + offset, -0.008, 0.029],
      [0.013 + offset, -0.001, 0.022],
    ]);
  }
  const output = new T.Group();
  for (const [color, parts] of batches) {
    const geometry = mergeGeometries(parts)!;
    const metallic = color === metal || color === copper;
    const material = new T.MeshStandardMaterial({
      color,
      roughness: 0.54,
      metalness: metallic ? 0.58 : 0.1,
    });
    const mesh = new T.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    output.add(mesh);
    for (const part of parts) part.dispose();
  }
  return output;
}
let template: T.Group | undefined;
export function makeElectronics() {
  template ??= buildElectronics();
  return template.clone();
}
