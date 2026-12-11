import './explore.css';
import * as T from 'three';
import { makeAircraft } from './aircraft';
import { makeSpace } from './scenery';
import { blocks, groundAt, sea, sites } from './fjord-ground';
import { FreeFlight, type FlightAction } from './free-flight';
import { makeChart } from './fjord-map';

const el = <E extends HTMLElement>(id: string) =>
  document.getElementById(id) as E;
const canvas = el<HTMLCanvasElement>('viewport'),
  launch = el<HTMLButtonElement>('launch');
const destination = el<HTMLSelectElement>('destination');
const keys: Record<string, FlightAction> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyQ: 'turnLeft',
  KeyE: 'turnRight',
  KeyR: 'rise',
  Space: 'rise',
  KeyF: 'lower',
  ShiftLeft: 'lower',
  ShiftRight: 'lower',
};

function openWorld(renderer: T.WebGLRenderer) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(54, 1, 0.06, 580);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  scene.background = new T.Color(0xc3d7da);
  scene.fog = new T.FogExp2(0xc3d7da, 0.0046);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.01;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const sun = new T.DirectionalLight(0xffe6bf, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  Object.assign(sun.shadow.camera, {
    left: -9,
    right: 9,
    top: 9,
    bottom: -9,
    far: 48,
  });
  sun.shadow.normalBias = 0.018;
  scene.add(sun, sun.target, new T.HemisphereLight(0xd7e9f4, 0x89927e, 1.72));
  const rim = new T.DirectionalLight(0xc7e4ff, 0.95);
  rim.position.set(1, 3, -4);
  scene.add(rim);
  let dirty = true;
  const world = makeSpace('fjord', () => {
    dirty = true;
  });
  scene.add(world.root);
  world.root.traverse((o) => {
    if (o instanceof T.Mesh) o.receiveShadow = true;
  });
  const region = world.region!,
    flight = new FreeFlight(region);
  const aircraft = makeAircraft(() => {
    dirty = true;
  });
  void aircraft.ready.catch(() => console.warn('F450 mesh unavailable.'));
  aircraft.body.scale.setScalar(2.45);
  aircraft.body.traverse((o) => {
    if (o instanceof T.Mesh) o.castShadow = true;
  });
  scene.add(aircraft.body);
  const paintMap = makeChart(el<HTMLCanvasElement>('map'));
  for (const [i, s] of sites.entries())
    destination.add(new Option(s.name, String(i)));
  destination.value = '1';
  destination.onchange = () => {
    dirty = true;
  };
  const held = new Map<string, FlightAction>();
  function toggle() {
    if (flight.grounded) flight.takeOff();
    else flight.paused = !flight.paused;
    held.clear();
    dirty = true;
    canvas.focus({ preventScroll: true });
  }
  launch.disabled = false;
  launch.onclick = toggle;
  el('home').onclick = () => {
    flight.reset();
    destination.value = '1';
    held.clear();
    dirty = true;
    canvas.focus({ preventScroll: true });
  };
  function suspend() {
    held.clear();
    if (!flight.grounded) flight.paused = true;
    dirty = true;
  }
  window.addEventListener('blur', suspend);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) suspend();
  });
  document.addEventListener('keydown', (e) => {
    if (
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.target instanceof HTMLSelectElement ||
      e.target instanceof HTMLInputElement
    )
      return;
    if (
      (e.code === 'Space' || e.code === 'Enter') &&
      (e.target instanceof HTMLButtonElement ||
        e.target instanceof HTMLAnchorElement)
    )
      return;
    if (e.code === 'KeyP') {
      e.preventDefault();
      if (!e.repeat && !flight.grounded) toggle();
      return;
    }
    const action = keys[e.code];
    if (!action) return;
    e.preventDefault();
    held.set(e.code, action);
    if (flight.grounded && action === 'rise' && !e.repeat) flight.takeOff();
    dirty = true;
  });
  document.addEventListener('keyup', (e) => held.delete(e.code));
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    '[data-action]',
  )) {
    button.onpointerdown = (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      const action = button.dataset.action as FlightAction;
      held.set('touch' + e.pointerId, action);
      if (flight.grounded && action === 'rise') flight.takeOff();
      dirty = true;
    };
    button.onlostpointercapture =
      button.onpointercancel =
      button.onpointerup =
        (e) => {
          held.delete('touch' + e.pointerId);
        };
  }
  canvas.onpointerdown = () => canvas.focus({ preventScroll: true });
  const eye = new T.Vector3(),
    aim = new T.Vector3(),
    point = new T.Vector3(),
    sunlight = new T.Vector3(-15, 22, 10);
  function draw() {
    const p = flight.position,
      h = flight.heading,
      sn = Math.sin(h),
      cs = Math.cos(h);
    aircraft.body.position.copy(p);
    // Align the tips of the long CAD legs to the simulated landing surface.
    aircraft.body.position.y += 0.16015 * aircraft.body.scale.y - 0.14;
    aircraft.body.rotation.order = 'YXZ';
    aircraft.body.rotation.set(flight.pitch, Math.PI - h, flight.bank, 'YXZ');
    aircraft.rotors.forEach(
      (r, i) =>
        (r.rotation.y =
          i * 1.52 + (reduced.matches ? 0 : flight.time * (i % 2 ? 34 : -34))),
    );
    sun.target.position.copy(p);
    sun.position.copy(p).add(sunlight);
    // Follow from behind and keep the viewing segment clear of nearby slopes or structures.
    const distance = flight.grounded ? 3.7 : 4.7;
    aim.set(p.x + sn * 3.6, p.y + 0.34, p.z - cs * 3.6);
    eye.set(
      p.x - sn * distance,
      p.y + (flight.grounded ? 1.52 : 1.75),
      p.z + cs * distance,
    );
    for (let i = 1; i <= 9; i++) {
      point.copy(p).lerp(eye, i / 9);
      point.y += 0.16 * (1 - i / 9);
      if (blocks(region, point.x, point.z, point.y, 0.075)) {
        eye.lerp(p, 1 - Math.max(0.15, (i - 1) / 9));
        break;
      }
    }
    eye.y = Math.max(eye.y, Math.max(groundAt(eye.x, eye.z), sea) + 0.24);
    camera.position.copy(eye);
    camera.lookAt(aim);
    world.animate(reduced.matches ? 0 : flight.time);
    renderer.render(scene, camera);
  }
  function hud() {
    const site = sites[Number(destination.value)];
    const range = Math.hypot(
      site.x - flight.position.x,
      site.z - flight.position.z,
    );
    const bearing =
      ((Math.atan2(site.x - flight.position.x, flight.position.z - site.z) *
        180) /
        Math.PI +
        360) %
      360;
    const head = ((((flight.heading * 180) / Math.PI) % 360) + 360) % 360;
    el('height').textContent =
      (flight.position.y - sea - 0.14).toFixed(1) + ' m';
    el('velocity').textContent = flight.velocity.length().toFixed(1) + ' m/s';
    el('heading').textContent =
      String(Math.round(head) % 360).padStart(3, '0') + '°';
    el('range').textContent =
      Math.round(range) +
      ' m · ' +
      String(Math.round(bearing) % 360).padStart(3, '0') +
      '°';
    el('visits').textContent = flight.visited.size - 1 + ' / 3';
    const status = flight.paused ? 'Paused' : flight.status;
    if (el('flight-state').textContent !== status)
      el('flight-state').textContent = status;
    launch.textContent = flight.grounded
      ? 'Take off'
      : flight.paused
        ? 'Resume'
        : 'Pause';
    document.body.classList.toggle('airborne', !flight.grounded);
    el('brief').textContent =
      flight.visited.size === 4
        ? 'You landed at every destination.'
        : flight.grounded
          ? flight.location === 0
            ? 'Lift off from the dock and land on the marked pads.'
            : 'Take off to visit another landing site.'
          : 'Follow the chart. Hold descend over a pad to land.';
    paintMap(flight, Number(destination.value));
  }
  function resize() {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    camera.updateProjectionMatrix();
    dirty = true;
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  hud();
  draw();
  let last = performance.now(),
    lastHUD = last;
  function tick(now: number) {
    const elapsed = Math.max(0, Math.min(0.1, (now - last) / 1000));
    last = now;
    const moving = !flight.paused && !flight.grounded;
    if (!document.hidden && (moving || dirty)) {
      if (moving) {
        const actions = new Set(held.values());
        const steps = Math.max(1, Math.ceil(elapsed / 0.02));
        for (let i = 0; i < steps; i++) flight.step(elapsed / steps, actions);
      }
      draw();
      if (dirty || !moving || flight.grounded || now - lastHUD >= 80) {
        hud();
        lastHUD = now;
      }
      dirty = false;
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
let renderer: T.WebGLRenderer | undefined;
try {
  renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
} catch {
  el('fallback').hidden = false;
  el('flight-state').textContent = '3D unavailable';
  el<HTMLButtonElement>('home').disabled = true;
}
if (renderer) openWorld(renderer);
