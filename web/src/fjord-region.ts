import * as T from 'three';
import {
  grid,
  getHeights,
  groundAt,
  noise,
  sea,
  sites,
  type Solid,
} from './fjord-ground';

import meadowUrl from './assets/aerial_grass_rock.webp';
import graniteUrl from './assets/rock_face_03.webp';

function groundMaterial(redraw: () => void) {
  const loader = new T.TextureLoader();
  const grass = loader.load(meadowUrl, redraw),
    rock = loader.load(graniteUrl, redraw);
  for (const texture of [grass, rock]) {
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = 4;
  }
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
  });
  // Project granite onto the cliff faces as well as the tops of the islands.
  // Detail maps modulate the terrain palette, keeping moss and snow continuous.
  material.onBeforeCompile = (shader) => {
    shader.uniforms.groundGrain = { value: grass };
    shader.uniforms.rockGrain = { value: rock };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 landPoint; varying vec3 landNormal;',
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nlandPoint=position; landNormal=normal;',
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D groundGrain, rockGrain; varying vec3 landPoint; varying vec3 landNormal;',
      )
      .replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 n=abs(normalize(landNormal));
      vec3 weights=pow(n,vec3(3.0)); weights/=dot(weights,vec3(1.0));
      vec3 coarse=texture2D(rockGrain,landPoint.zy*.13).rgb*weights.x
                + texture2D(rockGrain,landPoint.xz*.13).rgb*weights.y
                + texture2D(rockGrain,landPoint.xy*.13).rgb*weights.z;
      vec3 moss=texture2D(groundGrain,landPoint.xz*.17).rgb;
      float stony=max(1.0-smoothstep(.57,.93,n.y),1.0-smoothstep(-.4,2.1,landPoint.y));
      float relief=mix(dot(moss,vec3(.23,.65,.12))/.40,dot(coarse,vec3(.27,.58,.15))/.43,stony);
      float micro=texture2D(rockGrain,(landPoint.xz+landPoint.y*.46)*.65).g;
      float snow=smoothstep(49.0,66.0,landPoint.y)*smoothstep(.72,1.0,n.y);
      diffuseColor.rgb*=mix(clamp(pow(relief,1.8)*(.74+.52*micro),.25,1.8),.94,snow);
    `,
      );
  };
  return material;
}

function terrain(redraw: () => void) {
  const heights = getHeights();
  const count = heights.length,
    positions = new Float32Array(count * 3),
    colors = new Float32Array(count * 3);
  const indices: number[] = [];
  const grass = new T.Color(0x687a4b),
    meadow = new T.Color(0x899852),
    granite = new T.Color(0x626963),
    shale = new T.Color(0x9b9b8b);
  const snow = new T.Color(0xe4ece7),
    beach = new T.Color(0x878979),
    color = new T.Color(),
    stone = new T.Color();
  for (let j = 0; j < grid.rows; j++)
    for (let i = 0; i < grid.cols; i++) {
      const k = j * grid.cols + i,
        x = grid.x + i * grid.step,
        z = grid.z + j * grid.step,
        y = heights[k];
      positions.set([x, y, z], k * 3);
      const slope =
        Math.hypot(
          (heights[k + 1] ?? y) - y,
          (heights[k + grid.cols] ?? y) - y,
        ) / grid.step;
      const patch = noise(x * 0.065, z * 0.065),
        detail = noise(x * 0.52, z * 0.52);
      color.copy(grass).lerp(meadow, patch * 0.85);
      stone
        .copy(granite)
        .lerp(shale, Math.min(1, patch * 0.75 + detail * 0.32));
      color.lerp(
        stone,
        T.MathUtils.smoothstep(slope + patch * 0.28, 0.21, 0.9),
      );
      if (y < 1.6)
        color.lerp(
          beach,
          1 - T.MathUtils.smoothstep(y + detail * 0.45, 0.2, 1.9),
        );
      color.lerp(
        snow,
        T.MathUtils.smoothstep(y + patch * 11 - slope * 7, 53, 70),
      );
      color
        .multiplyScalar(0.84 + 0.19 * detail + 0.07 * patch)
        .toArray(colors, k * 3);
      if (i < grid.cols - 1 && j < grid.rows - 1)
        indices.push(
          k,
          k + grid.cols,
          k + 1,
          k + 1,
          k + grid.cols,
          k + grid.cols + 1,
        );
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new T.Mesh(geo, groundMaterial(redraw));
}

// Uneven tiers give each spruce a broken silhouette from the side and above.
function spruceGeometry() {
  const vertices: number[] = [],
    colors: number[] = [];
  function triangle(a: number[], b: number[], c: number[], light: number) {
    vertices.push(...a, ...b, ...c);
    for (const shade of [0.82, 0.88, 1.0])
      colors.push(light * shade, light * shade, light * shade);
  }
  // Each bough has a ridge, pointed end and drooping tips. Gaps between
  // neighbouring boughs keep the tree silhouette irregular as the pilot turns.
  for (let tier = 0; tier < 6; tier++) {
    const y = 0.18 + tier * 0.125,
      r = 0.255 * Math.pow(1 - tier / 7, 0.8),
      count = 9 - (tier % 2);
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + tier * 1.91,
        length = r * (0.78 + 0.22 * Math.sin(i * 13 + tier * 7));
      const outer = [
        Math.cos(a) * length,
        y - 0.032 + 0.025 * Math.cos(i * 9 + tier),
        Math.sin(a) * length,
      ];
      const peak = [
        Math.cos(a) * length * 0.41,
        y + 0.088,
        Math.sin(a) * length * 0.41,
      ];
      const left = [
        Math.cos(a - 0.43) * length * 0.65,
        y + 0.009,
        Math.sin(a - 0.43) * length * 0.65,
      ];
      const right = [
        Math.cos(a + 0.43) * length * 0.65,
        y + 0.002,
        Math.sin(a + 0.43) * length * 0.65,
      ];
      const top = [0, y + 0.19, 0],
        light = 0.75 + (0.21 * tier) / 5;
      triangle(left, peak, outer, light);
      triangle(outer, peak, right, light * 0.87);
      triangle(left, top, peak, light * 1.09);
      triangle(peak, top, right, light);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

export function makeFjordRegion(redraw: () => void) {
  const root = new T.Group(),
    solids: Solid[] = [];
  const land = terrain(redraw);
  land.receiveShadow = true;
  root.add(land);
  const cube = new T.BoxGeometry(1, 1, 1),
    cyl = new T.CylinderGeometry(1, 1, 1, 16),
    rock = new T.IcosahedronGeometry(1, 0),
    spruce = spruceGeometry();
  const dummy = new T.Object3D(),
    tint = new T.Color(),
    up = new T.Vector3(0, 1, 0);
  const meshData = new Map<
    T.BufferGeometry,
    { matrices: T.Matrix4[]; colors: T.Color[] }
  >();
  function put(
    g: T.BufferGeometry,
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    dummy.position.set(x, y, z);
    dummy.scale.set(w, h, d);
    dummy.rotation.set(rx, ry, rz);
    dummy.updateMatrix();
    let data = meshData.get(g);
    if (!data) {
      data = { matrices: [], colors: [] };
      meshData.set(g, data);
    }
    data.matrices.push(dummy.matrix.clone());
    data.colors.push(tint.setHex(c).clone());
  }
  function box(
    c: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    put(cube, c, x, y, z, w, h, d, rx, ry, rz);
  }
  function pole(
    c: number,
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
  ) {
    put(cyl, c, x, y, z, r, h, r);
  }
  function beam(c: number, a: T.Vector3, b: T.Vector3, r: number) {
    const dir = b.clone().sub(a),
      m = a.clone().lerp(b, 0.5);
    const e = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(up, dir.clone().normalize()),
    );
    put(cyl, c, m.x, m.y, m.z, r, dir.length(), r, e.x, e.y, e.z);
  }
  function solid(
    x: number,
    z: number,
    w: number,
    d: number,
    bottom: number,
    top: number,
  ) {
    solids.push({ x, z, w, d, bottom, top });
  }
  solid(-0.48, 0.12, 3.84, 4.52, -0.65, 0);
  solid(-2.31, 0.12, 0.08, 4.5, 0, 0.49);
  function hut(
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
  ) {
    const y = groundAt(x, z) - 0.35,
      roof = 0x454e52,
      trim = 0xe6d9bb;
    box(0x777a72, x, y + 0.25, z, w + 0.2, 0.65, d + 0.2);
    box(c, x, y + h / 2 + 0.5, z, w, h, d);
    const pitch = 0.53,
      rise = w * 0.5 * Math.tan(pitch),
      roofY = y + h + 0.48 + rise * 0.5;
    for (const s of [-1, 1]) {
      box(
        roof,
        x + s * w * 0.25,
        roofY,
        z,
        (w * 0.5 + 0.32) / Math.cos(pitch),
        0.17,
        d + 0.62,
        0,
        0,
        -s * pitch,
      );
      box(
        trim,
        x + s * w * 0.25,
        roofY,
        z + d * 0.5 + 0.22,
        (w * 0.5 + 0.23) / Math.cos(pitch),
        0.12,
        0.1,
        0,
        0,
        -s * pitch,
      );
      box(
        trim,
        x + s * (w * 0.5 - 0.07),
        y + h * 0.5 + 0.5,
        z + d * 0.5 + 0.035,
        0.12,
        h,
        0.08,
      );
    }
    for (let i = 0; i < 7; i++) {
      const boardX = x + ((i - 3) * w) / 8,
        gable = rise * (1 - Math.abs(boardX - x) / (w * 0.5));
      box(
        c,
        boardX,
        y + h + 0.46 + gable * 0.5,
        z,
        w / 8 + 0.02,
        Math.max(0.05, gable),
        d,
      );
    }
    box(trim, x - w * 0.2, y + 1.24, z + d * 0.5 + 0.07, 0.99, 1.62, 0.12);
    box(0x334a4c, x - w * 0.2, y + 1.2, z + d * 0.5 + 0.15, 0.79, 1.48, 0.09);
    for (const s of [-1, 1]) {
      const zz = z + s * d * 0.24;
      box(trim, x + w * 0.5 + 0.04, y + h * 0.63 + 0.4, zz, 0.08, 0.91, 1.11);
      box(
        0x4d7180,
        x + w * 0.5 + 0.1,
        y + h * 0.63 + 0.4,
        zz,
        0.07,
        0.72,
        0.92,
      );
      box(trim, x + w * 0.5 + 0.15, y + h * 0.63 + 0.4, zz, 0.04, 0.74, 0.055);
    }
    box(
      0x91887a,
      x + w * 0.26,
      y + h + rise + 0.25,
      z - d * 0.22,
      0.42,
      1.25,
      0.48,
    );
    solid(x, z, w, d, y, y + h + rise + 0.5);
  }
  hut(-34, -24, 4, 2.7, 5.4, 0xa44836);
  hut(-41, -29, 3.6, 2.45, 5.1, 0xbc7051);
  hut(-32, -32, 4.2, 2.6, 5.7, 0xd4ae72);
  hut(-13, 15, 4, 2.4, 5.3, 0x964e42);
  hut(47, -126, 3.3, 2.2, 4, 0x82594b);
  const lx = 5,
    lz = -47,
    ly = groundAt(lx, lz);
  // Tapered bands, gallery, glazed lantern room and pitched metal cap.
  for (let i = 0; i < 5; i++) {
    const base = 1.42 - i * 0.105;
    put(
      new T.CylinderGeometry(base - 0.105, base, 1.95, 20),
      i === 2 ? 0xa73d30 : 0xf2e5c9,
      lx,
      ly + (i + 0.5) * 1.95,
      lz,
      1,
      1,
      1,
    );
  }
  pole(0x777e75, lx, ly + 0.13, lz, 1.56, 0.3);
  box(0xe5d6b7, lx, ly + 0.96, lz + 1.39, 0.94, 1.92, 0.17);
  box(0x445850, lx, ly + 0.91, lz + 1.48, 0.73, 1.73, 0.11);
  for (const [height, radius] of [
    [3.1, 1.28],
    [7.2, 1.04],
    [8.65, 0.97],
  ]) {
    box(0xd0cbbb, lx, ly + height, lz + radius, 0.5, 0.75, 0.11);
    box(0x344e52, lx, ly + height, lz + radius + 0.065, 0.35, 0.55, 0.09);
    box(0xd8d7c7, lx, ly + height, lz + radius + 0.12, 0.035, 0.55, 0.045);
  }
  pole(0x3e4d4b, lx, ly + 9.8, lz, 1.52, 0.25);
  pole(0xe7c479, lx, ly + 10.55, lz, 0.33, 1.0);
  for (const height of [10.0, 10.48, 11.18])
    pole(0x4d574b, lx, ly + height, lz, 0.91, 0.068);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      dx = Math.cos(a),
      dz = Math.sin(a);
    pole(0x3d4c49, lx + dx * 1.35, ly + 10.25, lz + dz * 1.35, 0.032, 0.8);
    if (i % 2 === 0)
      pole(0x3d4c49, lx + dx * 0.87, ly + 10.55, lz + dz * 0.87, 0.055, 1.38);
    const b = a + Math.PI / 6;
    beam(
      0x53615c,
      new T.Vector3(lx + dx * 1.35, ly + 10.63, lz + dz * 1.35),
      new T.Vector3(
        lx + Math.cos(b) * 1.35,
        ly + 10.63,
        lz + Math.sin(b) * 1.35,
      ),
      0.034,
    );
  }
  put(
    new T.ConeGeometry(1.35, 1.15, 16),
    0x91483b,
    lx,
    ly + 11.79,
    lz,
    1,
    1,
    1,
  );
  pole(0x46534d, lx, ly + 12.65, lz, 0.055, 0.7);
  solid(lx, lz, 2.6, 2.6, ly, ly + 12.65);

  // A continuous bridge deck and open central span, with space to fly underneath.
  const bz = -96,
    by = 10.4;
  box(0x837a68, 0, by, bz, 58, 0.68, 3.25);
  solid(0, bz, 58, 3.25, by - 0.34, by + 0.34);
  for (const s of [-1, 1]) {
    const z = bz + s * 1.55;
    box(0x475953, 0, by + 0.92, z, 58, 0.12, 0.12);
    for (let x = -28; x <= 28; x += 2)
      box(0x59645b, x, by + 0.64, z, 0.08, 0.58, 0.08);
    for (const x of [-21, 21]) {
      box(0xc1b8a0, x, 7, z, 0.95, 20, 1.1);
      solid(x, z, 0.95, 1.1, -3, 17);
    }
    function cableHeight(x: number) {
      return 12.35 + 4.8 * (x / 21) ** 2;
    }
    for (let x = -21; x < 21; x += 2.625) {
      const x2 = x + 2.625;
      beam(
        0x49544e,
        new T.Vector3(x, cableHeight(x), z),
        new T.Vector3(x2, cableHeight(x2), z),
        0.092,
      );
      box(
        0x535f59,
        x,
        (by + 0.4 + cableHeight(x)) * 0.5,
        z,
        0.045,
        cableHeight(x) - by - 0.4,
        0.045,
      );
    }
  }
  for (const site of sites.slice(1)) {
    pole(0x726857, site.x, site.y - 0.4, site.z, 2.5, 0.8);
    const pad = new T.Mesh(
      new T.RingGeometry(1.47, 1.58, 48),
      new T.MeshBasicMaterial({ color: 0xf2d198 }),
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(site.x, site.y + 0.014, site.z);
    root.add(pad);
    for (const sign of [-1, 1])
      box(
        0xedd8ad,
        site.x + sign * 0.44,
        site.y + 0.015,
        site.z,
        0.16,
        0.022,
        1.05,
      );
    box(0xedd8ad, site.x, site.y + 0.018, site.z, 0.9, 0.025, 0.14);
    solid(site.x, site.z, 4.15, 4.15, site.y - 0.35, site.y);
  }
  // Mooring jetty connects the launch float to the shore.
  for (let j = 0; j < 19; j++)
    box(
      j % 4 === 0 ? 0x8c7d64 : 0x9e8869,
      -0.68,
      0.016,
      2.48 + j * 0.31,
      1.27,
      0.13,
      0.29,
    );
  solid(-0.68, 5.3, 1.27, 5.95, -0.2, 0.08);
  for (const x of [-1.22, -0.13])
    for (const z of [2.4, 5.2, 7.9]) pole(0x6a6557, x, -0.35, z, 0.12, 1.32);

  let seed = 814713;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const greens = [0x334e40, 0x3d5945, 0x526742, 0x47604c, 0x5b704a];
  for (let i = 0; i < 5400; i++) {
    const x = rand() * 342 - 171,
      z = rand() * 321 - 200,
      y = groundAt(x, z);
    if (
      y < 0.3 ||
      y > 48 + noise(x * 0.07, z * 0.07) * 8 ||
      Math.abs(groundAt(x + 2, z) - y) > 3.2
    )
      continue;
    if (
      sites.some((s) => Math.hypot(x - s.x, z - s.z) < 5.2) ||
      solids.some(
        (s) =>
          Math.abs(x - s.x) < s.w / 2 + 1.4 &&
          Math.abs(z - s.z) < s.d / 2 + 1.4,
      )
    )
      continue;
    const h = 2 + rand() * 3.4,
      w = h * (0.85 + rand() * 0.32);
    put(
      spruce,
      greens[Math.floor(rand() * greens.length)],
      x,
      y,
      z,
      w,
      h,
      w,
      0,
      rand() * 6.28,
    );
    put(
      cyl,
      0x554937,
      x,
      y + h * 0.14,
      z,
      (0.09 * h) / 3,
      h * 0.43,
      (0.09 * h) / 3,
    );
    // A compact collision volume leaves room to skim beside the branches.
    if (x >= -144 && x <= 144 && z >= -182 && z <= 92)
      solid(x, z, h * 0.23, h * 0.23, y, y + h * 0.95);
  }
  for (let i = 0; i < 510; i++) {
    const x = rand() * 218 - 109,
      z = rand() * 224 - 148,
      y = groundAt(x, z);
    if (
      y < sea - 0.7 ||
      y > sea + 2.5 ||
      sites.some((s) => Math.hypot(x - s.x, z - s.z) < 4)
    )
      continue;
    const r = 0.3 + rand() * 0.95;
    put(
      rock,
      rand() < 0.5 ? 0x807e71 : 0x747c78,
      x,
      y,
      z,
      r,
      r * 0.49,
      r * 0.72,
      0,
      rand() * 6.28,
    );
    solid(x, z, r * 1.4, r, y - r * 0.25, y + r * 0.43);
  }
  const mat = new T.MeshStandardMaterial({ roughness: 0.86 });
  for (const [g, data] of meshData) {
    if (g === spruce) {
      // Cull trees by grove and switch to a small canopy mesh across the channel.
      const groves = new Map<string, number[]>(),
        low = new T.LatheGeometry(
          [
            new T.Vector2(0.03, 0.18),
            new T.Vector2(0.235, 0.16),
            new T.Vector2(0.103, 0.49),
            new T.Vector2(0.189, 0.39),
            new T.Vector2(0.075, 0.68),
            new T.Vector2(0.13, 0.6),
            new T.Vector2(0.005, 1.0),
          ],
          7,
        );
      const needles = new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 1,
        side: T.DoubleSide,
      });
      data.matrices.forEach((m, i) => {
        const id =
          Math.floor(m.elements[12] / 34) +
          ',' +
          Math.floor(m.elements[14] / 34);
        const grove = groves.get(id) ?? [];
        grove.push(i);
        groves.set(id, grove);
      });
      for (const indices of groves.values()) {
        const center = new T.Vector3();
        for (const i of indices)
          center.add(new T.Vector3().setFromMatrixPosition(data.matrices[i]));
        center.divideScalar(indices.length);
        const lod = new T.LOD();
        lod.position.copy(center);
        for (const [geometry, material, distance] of [
          [spruce, needles, 0],
          [low, mat, 73],
        ] as const) {
          const trees = new T.InstancedMesh(geometry, material, indices.length);
          indices.forEach((i, j) => {
            const m = data.matrices[i].clone();
            m.elements[12] -= center.x;
            m.elements[13] -= center.y;
            m.elements[14] -= center.z;
            trees.setMatrixAt(j, m);
            trees.setColorAt(j, data.colors[i]);
          });
          lod.addLevel(trees, distance, 0.13);
        }
        root.add(lod);
      }
      continue;
    }
    const inst = new T.InstancedMesh(g, mat, data.matrices.length);
    data.matrices.forEach((m, i) => {
      inst.setMatrixAt(i, m);
      inst.setColorAt(i, data.colors[i]);
    });
    inst.receiveShadow = true;
    root.add(inst);
  }
  return { root, solids };
}
