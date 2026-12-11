import * as T from 'three';
import { makeAircraft } from './aircraft';
import { makeDispatch } from './delivery';

function makeSpecimen(canvas: HTMLCanvasElement, redraw: () => void) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  });
  renderer.setClearColor(0, 0);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(29, 1, 0.05, 12);
  scene.add(new T.HemisphereLight(0xfffaf0, 0x899899, 2.1));
  for (const [color, power, x, y, z] of [
    [0xffe6c6, 3, -2, 3, 2],
    [0xdeefff, 3.8, 2, 2, -2],
    [0xff8e64, 1, -1, 0.3, -1],
  ]) {
    const light = new T.DirectionalLight(color, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  const aircraft = makeAircraft(redraw);
  scene.add(aircraft.body);
  return {
    ready: aircraft.ready,
    draw(progress: number, arrival: number, still: boolean) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      const ratio = Math.min(1.7, devicePixelRatio);
      if (
        canvas.width !== Math.floor(w * ratio) ||
        canvas.height !== Math.floor(h * ratio)
      ) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      const p = still ? 0.06 : progress;
      const distance = Math.max(1.32, 1.46 / (w / h));
      const az = 1.30 + p * 2.85,
        elevation = 0.14 + 0.64 * T.MathUtils.smoothstep(p, 0.12, 0.62);
      camera.position.set(
        Math.sin(az) * Math.cos(elevation) * distance,
        Math.sin(elevation) * distance,
        Math.cos(az) * Math.cos(elevation) * distance,
      );
      camera.lookAt(0, -0.045, 0);
      aircraft.body.position.y = still ? 0 : -(1 - arrival) * 0.28;
      aircraft.body.rotation.z = still
        ? 0
        : (1 - arrival) * -0.3 + 0.06 * Math.sin(p * Math.PI * 2);
      aircraft.rotors.forEach(
        (g, i) => (g.rotation.y = i * 1.32 + p * 3.2 * (i % 2 ? 1 : -1)),
      );
      renderer.render(scene, camera);
    },
  };
}

const hero = document.querySelector<HTMLCanvasElement>('#dispatch')!;
const specimen = document.querySelector<HTMLCanvasElement>('#specimen')!;
const story = document.querySelector<HTMLElement>('.story')!;
const control = document.querySelector<HTMLButtonElement>('#motion')!;
const preference = matchMedia('(prefers-reduced-motion: reduce)');
let paused = preference.matches,
  elapsed = 0,
  previous = performance.now(),
  request = 0;
let heroScene: ReturnType<typeof makeDispatch> | undefined;
let detailScene: ReturnType<typeof makeSpecimen> | undefined;
let heroVisible = true,
  detailVisible = false;
function schedule() {
  if (!request && !document.hidden) request = requestAnimationFrame(draw);
}
function updateButton() {
  document.body.classList.toggle('stilled', paused);
  control.setAttribute('aria-pressed', String(paused));
  control.querySelector('span')!.textContent = paused
    ? 'Play motion'
    : 'Pause motion';
}
function draw(now: number) {
  request = 0;
  if (document.hidden) return;
  if (heroVisible && !paused) elapsed += Math.min(0.1, (now - previous) / 1000);
  previous = now;
  if (heroVisible && heroScene)
    heroScene.draw(elapsed, preference.matches && paused);
  if (detailVisible && detailScene) {
    const rect = story.getBoundingClientRect();
    const progress = T.MathUtils.clamp(
      -rect.top / Math.max(1, rect.height - innerHeight),
      0,
      1,
    );
    const arrival = T.MathUtils.smoothstep(
      1 - rect.top / innerHeight,
      0.08,
      0.91,
    );
    detailScene.draw(progress, arrival, paused);
  }
  if (heroVisible && heroScene && !paused) schedule();
}
function initialize<T extends { ready: Promise<unknown> }>(
  canvas: HTMLCanvasElement,
  create: () => T,
) {
  try {
    const scene = create();
    scene.ready
      .then(() => {
        canvas.parentElement!.classList.add('loaded');
        schedule();
      })
      .catch(() => {
        canvas.hidden = true;
      });
    return scene;
  } catch {
    canvas.hidden = true;
    return undefined;
  }
}
heroScene = initialize(hero, () => makeDispatch(hero, schedule));
if (heroScene) control.hidden = false;
const observer = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.target === hero) heroVisible = entry.isIntersecting;
    else {
      detailVisible = entry.isIntersecting;
      if (detailVisible && !detailScene && !specimen.hidden)
        detailScene = initialize(specimen, () =>
          makeSpecimen(specimen, schedule),
        );
    }
  }
  previous = performance.now();
  schedule();
});
// Reveal each chapter as its text enters the reading area. Without motion or
// script the full text stays available in ordinary document flow.
const chapters = document.querySelectorAll<HTMLElement>(
  '.chapters article > div',
);
const reveal = new IntersectionObserver(
  (entries) => {
    for (const entry of entries)
      if (entry.isIntersecting) {
        entry.target.classList.add('in-view');
        reveal.unobserve(entry.target);
      }
  },
  { rootMargin: '0px 0px -7% 0px' },
);
for (const chapter of chapters) reveal.observe(chapter);
document.body.classList.add('choreographed');
observer.observe(hero);
observer.observe(specimen);
control.onclick = () => {
  paused = !paused;
  previous = performance.now();
  updateButton();
  schedule();
};
preference.addEventListener('change', () => {
  paused = preference.matches;
  updateButton();
  schedule();
});
window.addEventListener(
  'scroll',
  () => {
    if (detailVisible) schedule();
  },
  { passive: true },
);
new ResizeObserver(schedule).observe(document.documentElement);
window.addEventListener('resize', schedule);
document.addEventListener('visibilitychange', () => {
  previous = performance.now();
  schedule();
});
updateButton();
schedule();
