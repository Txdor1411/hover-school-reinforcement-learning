import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makeAircraft } from './aircraft';
import { makeSpace, spaces, type Space } from './scenery';
import { FlightView } from './view';
import type { Flight } from './flight';

export class FlightSpace {
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(36, 1, 0.08, 110);
  private renderer: T.WebGLRenderer;
  private controls: OrbitControls;
  private aircraft = makeAircraft(() => this.render());
  private worlds = new Map<Space, ReturnType<typeof makeSpace>>();
  private key: Space = 'tunnel';
  private target = new T.Group();
  private shadow: T.Mesh;
  private sun = new T.DirectionalLight(0xfff5df, 2.8);
  private fill = new T.HemisphereLight(0xe4f2ff, 0x899190, 2.2);
  private lastFollow = new T.Vector3();
  private width = 0;
  private height = 0;
  constructor(private canvas: HTMLCanvasElement) {
    void this.aircraft.ready.catch(() =>
      console.warn('F450 mesh unavailable.'),
    );
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'low-power',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
    this.renderer.toneMapping = T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(512, 512);
    Object.assign(this.sun.shadow.camera, {
      left: -4,
      right: 4,
      bottom: -4,
      top: 4,
      near: 0.1,
      far: 16,
    });
    this.sun.shadow.normalBias = 0.018;
    this.aircraft.body.traverse((o) => {
      if (o instanceof T.Mesh) o.castShadow = true;
    });
    this.sun.position.set(-2.5, 6, 3);
    this.scene.add(this.fill, this.sun);
    const rim = new T.DirectionalLight(0x9fcfff, 1.3);
    rim.position.set(1, 3, -4);
    this.scene.add(rim);
    this.aircraft.body.scale.setScalar(3.55);
    this.scene.add(this.aircraft.body);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enablePan = false;
    this.controls.enableZoom = false;
    this.controls.minPolarAngle = 0.23;
    this.controls.maxPolarAngle = Math.PI * 0.49;
    this.controls.addEventListener('change', () => this.render());

    const s = document.createElement('canvas');
    s.width = s.height = 128;
    const c = s.getContext('2d')!,
      gradient = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0,0,0,.29)');
    gradient.addColorStop(0.42, 'rgba(0,0,0,.13)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gradient;
    c.fillRect(0, 0, 128, 128);
    this.shadow = new T.Mesh(
      new T.PlaneGeometry(1.7, 1.7),
      new T.MeshBasicMaterial({
        map: new T.CanvasTexture(s),
        transparent: true,
        depthWrite: false,
      }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.shadow);
    const marker = new T.Mesh(
      new T.TorusGeometry(0.23, 0.008, 6, 64),
      new T.MeshBasicMaterial({ color: 0xff824c }),
    );
    marker.rotation.x = -Math.PI / 2;
    this.target.add(marker);
    const stem = new T.Line(
      new T.BufferGeometry().setFromPoints([
        new T.Vector3(0, -1.89, 0),
        new T.Vector3(0, -0.12, 0),
      ]),
      new T.LineDashedMaterial({
        color: 0xe79158,
        dashSize: 0.045,
        gapSize: 0.055,
      }),
    );
    stem.computeLineDistances();
    this.target.add(stem);
    this.scene.add(this.target);
    this.select('tunnel');
  }
  select(id: Space) {
    if (!this.worlds.has(id)) {
      const world = makeSpace(id, () => this.render());
      world.root.traverse((o) => {
        if (o instanceof T.Mesh) o.receiveShadow = true;
      });
      this.worlds.set(id, world);
      this.scene.add(world.root);
    }
    for (const [key, world] of this.worlds) world.root.visible = key === id;
    this.key = id;
    this.camera.far = id === 'fjord' ? 510 : 110;
    this.camera.updateProjectionMatrix();
    const style = spaces[id];
    this.scene.background = new T.Color(style.color);
    this.scene.fog = new T.FogExp2(style.color, style.fog);
    if (id === 'fjord') this.sun.position.set(-4.2, 4.4, 1.8);
    else this.sun.position.set(-2.5, 6, 3);
    this.fill.groundColor.setHex(id === 'fjord' ? 0x8c9f96 : 0x899190);
    this.sun.color.setHex(style.light);
    this.sun.intensity = id === 'circuit' ? 3 : 2.55;
    this.fill.intensity = id === 'circuit' ? 1.32 : 1.75;
    this.shadow.position.y =
      id === 'circuit' ? 0.108 : id === 'tunnel' ? 0.075 : 0.018;
    this.worlds.get(id)!.animate(0);
    this.resetCamera();
  }
  resetCamera() {
    const pos =
      this.key === 'fjord'
        ? new T.Vector3(1.15, 2.35, 5.1)
        : new T.Vector3(1.78, 2.62, 4.85);
    this.camera.position.copy(pos).add(this.lastFollow);
    this.controls.target.copy(this.lastFollow).add(new T.Vector3(0, 1.58, 0));
    this.controls.update();
    this.render();
  }
  private render() {
    if (this.width && this.height)
      this.renderer.render(this.scene, this.camera);
  }
  draw(f: Flight, reduced: boolean) {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h) return;
    if (w !== this.width || h !== this.height) {
      this.width = w;
      this.height = h;
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.fov = w / h < 1.12 ? 46 : 36;
      this.camera.updateProjectionMatrix();
    }
    this.aircraft.body.position.copy(f.position);
    this.aircraft.body.quaternion.copy(f.rotation);
    this.aircraft.rotors.forEach(
      (g, i) =>
        (g.rotation.y =
          i * 1.6 + (reduced ? 0 : f.time * (i % 2 ? 1 : -1) * 36)),
    );
    this.target.position.copy(f.target);
    this.shadow.position.x = f.position.x;
    this.shadow.position.z = f.position.z;
    this.shadow.scale.setScalar(Math.max(0.45, 1 - (f.position.y - 2) * 0.1));
    const offset = f.position.clone().sub(new T.Vector3(0, 2, 0));
    if (offset.length() > 1) offset.multiplyScalar(1 - 1 / offset.length());
    else offset.set(0, 0, 0);
    const diff = offset.clone().sub(this.lastFollow);
    this.camera.position.add(diff);
    this.controls.target.add(diff);
    this.lastFollow.copy(offset);
    this.worlds.get(this.key)!.animate(reduced ? 0 : f.time);
    this.render();
  }
}

export function createView(canvas: HTMLCanvasElement) {
  try {
    return new FlightSpace(canvas);
  } catch (error) {
    console.warn('Using the illustrated flight view.', error);
    const replacement = canvas.cloneNode(false) as HTMLCanvasElement;
    canvas.replaceWith(replacement);
    document
      .querySelectorAll<HTMLButtonElement>('[data-space],#camera')
      .forEach((b) => (b.disabled = true));
    document.getElementById('space-name')!.textContent =
      'Illustrated view · WebGL 2 unavailable';
    return new FlightView(replacement);
  }
}
