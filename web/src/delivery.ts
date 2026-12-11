import * as T from 'three';
import { makeAircraft } from './aircraft';

const box = new T.BoxGeometry(1, 1, 1);
const material = (color: number) =>
  new T.MeshStandardMaterial({ color, roughness: 0.72 });
const board = material(0xc3966a),
  lid = material(0xe4b88e),
  interior = material(0x9a7049);
const orange = material(0xef4923),
  white = material(0xfaf8ed),
  ink = material(0x2a302c);
function block(
  parent: T.Object3D,
  mat: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const m = new T.Mesh(box, mat);
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
function cardTexture(word: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 148;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fffcf2';
  ctx.fillRect(0, 0, 512, 148);
  ctx.strokeStyle = '#31362d';
  ctx.lineWidth = 7;
  ctx.strokeRect(4, 4, 504, 140);
  ctx.fillStyle = '#ef502a';
  ctx.fillRect(26, 52, 16, 44);
  ctx.fillStyle = '#20251f';
  ctx.font = 'bold 69px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(word, 278, 77, 416);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
function parcel(word: string) {
  const group = new T.Group(),
    flaps: T.Group[] = [];
  const w = 0.85,
    d = 0.66,
    h = 0.54,
    t = 0.025;
  block(group, interior, 0, t * 0.5, 0, w, t, d);
  for (const s of [-1, 1]) {
    block(group, board, 0, h / 2, (s * d) / 2, w, h, t);
    block(group, board, (s * w) / 2, h / 2, 0, t, h, d);
    const long = new T.Group();
    long.position.set(0, h, (s * d) / 2);
    group.add(long);
    block(long, lid, 0, 0, (-s * d) / 4, w, t, d / 2);
    block(long, orange, -w * 0.22, 0.016, (-s * d) / 4, 0.1, 0.009, d / 2);
    const end = new T.Group();
    end.position.set((s * w) / 2, h - 0.019, 0);
    group.add(end);
    block(end, board, -s * w * 0.102, 0, 0, w * 0.205, t, d - 0.045);
    flaps.push(long, end);
  }
  block(group, white, 0.13, 0.27, d / 2 + 0.018, 0.31, 0.2, 0.012);
  for (let i = 0; i < 9; i++)
    block(
      group,
      ink,
      0.02 + i * 0.026,
      0.266,
      d / 2 + 0.027,
      i % 3 === 0 ? 0.016 : 0.008,
      0.086,
      0.005,
    );
  block(group, orange, -w * 0.22, 0.41, d / 2 + 0.017, 0.1, 0.25, 0.013);
  const sign = new T.Mesh(
    new T.PlaneGeometry(1.09, 0.315),
    new T.MeshBasicMaterial({ map: cardTexture(word), side: T.DoubleSide }),
  );
  group.add(sign);
  return {
    group,
    open(amount: number, camera: T.Camera) {
      flaps.forEach((pivot, i) => {
        const s = i < 2 ? -1 : 1;
        if (i % 2 === 0) pivot.rotation.x = s * amount * 2.08;
        else pivot.rotation.z = -s * amount * 1.98;
      });
      sign.visible = amount > 0.05;
      sign.position.y = 0.23 + 0.61 * amount;
      sign.scale.setScalar(Math.min(1, amount * 1.6));
      sign.quaternion.copy(camera.quaternion);
    },
  };
}
function bracket(parent: T.Object3D, side: number, x: number, z: number) {
  const g = new T.Group();
  g.position.set(x, 0.004, z);
  g.rotation.y = (side * Math.PI) / 12;
  parent.add(g);
  for (const s of [-1, 1]) {
    block(g, orange, s * 0.77, 0.012, 0, 0.11, 0.023, 1.22);
    for (const end of [-1, 1])
      block(g, orange, s * 0.59, 0.012, end * 0.57, 0.43, 0.023, 0.11);
  }
}
function courier(
  scene: T.Scene,
  x: number,
  z: number,
  scale: number,
  offset: number,
  word: string,
  redraw: () => void,
) {
  const aircraft = makeAircraft(redraw);
  aircraft.body.scale.setScalar(scale);
  scene.add(aircraft.body);
  const cargo = parcel(word);
  scene.add(cargo.group);
  bracket(scene, x < 0 ? -1 : 1, x, z);
  const cord = new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 1, 6), ink);
  scene.add(cord);
  return {
    ready: aircraft.ready,
    draw(time: number, camera: T.Camera, still: boolean) {
      const phase = still ? 0.7 : (time / 11.8 + offset) % 1;
      const orbit = Math.min(1, phase / 0.47) * Math.PI * 2;
      const arc = Math.sin(orbit),
        sweep = 1 - Math.cos(orbit);
      const drop =
        T.MathUtils.smoothstep(phase, 0.42, 0.56) *
        (1 - T.MathUtils.smoothstep(phase, 0.88, 0.99));
      const opened =
        T.MathUtils.smoothstep(phase, 0.53, 0.645) *
        (1 - T.MathUtils.smoothstep(phase, 0.81, 0.9));
      const drift =
        T.MathUtils.smoothstep(phase, 0.535, 0.7) *
        (1 - T.MathUtils.smoothstep(phase, 0.78, 0.97));
      const px = x + arc * 0.83,
        pz = z - sweep * 0.54;
      const y = 1.69 + sweep * 0.14 + 0.055 * Math.sin(phase * Math.PI * 4);
      aircraft.body.position.set(
        px + 0.48 * drift,
        y + 0.37 * drift,
        pz - 0.26 * drift,
      );
      aircraft.body.rotation.set(
        0.035 * arc,
        0.36 + arc * 0.28 + drift * 0.22,
        0.075 * arc,
      );
      aircraft.rotors.forEach((r, i) => {
        r.rotation.y = i * 1.34 + (still ? 0 : time * 21 * (i % 2 ? 1 : -1));
      });
      cargo.group.position.set(px, T.MathUtils.lerp(y - 0.99, 0.035, drop), pz);
      cargo.open(opened, camera);
      const top = y - 0.14,
        bottom = cargo.group.position.y + 0.54;
      cord.visible = drift < 0.05;
      cord.position.set(px, (top + bottom) / 2, pz);
      cord.scale.y = top - bottom;
    },
  };
}
export function makeDispatch(canvas: HTMLCanvasElement, redraw: () => void) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-3, 3, 2, -2, 0.1, 45);
  camera.position.set(3.2, 3.8, 8.5);
  camera.lookAt(0, 0.94, 0);
  scene.add(new T.HemisphereLight(0xfffbec, 0xc0c6c1, 2.1));
  const sun = new T.DirectionalLight(0xfff6de, 2.85);
  sun.position.set(-2.2, 9, 3.8);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.011;
  scene.add(sun);
  const ground = new T.Mesh(
    new T.PlaneGeometry(30, 26),
    new T.ShadowMaterial({ opacity: 0.16 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.position.y = -0.018;
  scene.add(ground);
  // A sparse printed dot field gives the moving objects a fixed ground plane.
  const positions: number[] = [];
  for (let x = -3.6; x <= 3.6; x += 0.21)
    for (let z = -2.3; z < 2.1; z += 0.21) {
      if ((x / 3.6) ** 2 + (z / 2.5) ** 2 < 1) positions.push(x, -0.004, z);
    }
  const dotGeo = new T.BufferGeometry();
  dotGeo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  scene.add(
    new T.Points(
      dotGeo,
      new T.PointsMaterial({
        color: 0xbfc4b7,
        size: 1.55,
        sizeAttenuation: false,
      }),
    ),
  );
  const fleet = [
    courier(scene, 0.9, 0.48, 3.62, 0.3, 'HOVER', redraw),
    courier(scene, -1.8, -1.12, 2.35, 0.72, 'RECOVER', redraw),
  ];
  return {
    ready: Promise.all(fleet.map((c) => c.ready)),
    draw(time: number, still: boolean) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(1.65, devicePixelRatio);
      if (
        canvas.width !== Math.floor(w * ratio) ||
        canvas.height !== Math.floor(h * ratio)
      ) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        const width = Math.max(6.65, (3.78 * w) / h);
        camera.left = -width / 2;
        camera.right = width / 2;
        camera.top = (width * h) / w / 2;
        camera.bottom = -camera.top;
        camera.updateProjectionMatrix();
      }
      fleet.forEach((c) => c.draw(time, camera, still));
      renderer.render(scene, camera);
    },
  };
}
