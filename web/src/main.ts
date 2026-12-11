import './style.css';
import { Flight, dt, type PolicyKind } from './flight';
import { loadPolicy, infer } from './policy';
import { createView, FlightSpace } from './flight-space';
import { spaces, type Space } from './scenery';
import { initArchive } from './archive';

function element<T extends HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}
const pilot = element<HTMLSelectElement>('pilot');
const gust = element<HTMLButtonElement>('gust');
const play = element<HTMLButtonElement>('play');
const reset = element<HTMLButtonElement>('reset');
const mode = element('mode');
const outcome = element('outcome');
const view = createView(element<HTMLCanvasElement>('flight'));
const moves = [...document.querySelectorAll<HTMLButtonElement>('[data-move]')];
const motors = [...document.querySelectorAll<HTMLElement>('.motors i')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const notes = {
  rookie: 'An early checkpoint from a separate hover training run.',
  hover: 'The original still-air hover checkpoint.',
  recovery: 'The final V4 checkpoint trained on six recovery lessons.',
};

let flight = new Flight('hover');
let session: Awaited<ReturnType<typeof loadPolicy>> | undefined;
let running = false;
let loading = true;
let loadError = false;
let last = performance.now();
let carry = 0;
let lastPaint = -1;

function updateControls() {
  const ready = !!session && !loadError;
  for (const b of moves) b.disabled = !ready || !running || !!flight.ended;
  play.disabled = loading || !ready || !!flight.ended;
  reset.disabled = loading;
  gust.disabled = !running || !ready || !!flight.ended || flight.pulseTicks > 0;
  play.textContent = running ? 'Pause' : 'Play';
  reset.textContent = loadError ? 'Retry loading' : 'Reset flight';
  mode.dataset.live = String(running);
  const status = loading
    ? 'Loading pilot…'
    : loadError
      ? 'Pilot unavailable'
      : flight.ended || (running ? 'Live inference' : 'Paused');
  if (mode.textContent !== status) mode.textContent = status;
}

function paint() {
  view.draw(flight, reduced.matches);
  element('alt').textContent = flight.position.y.toFixed(2);
  element('error').textContent = (flight.error * 100).toFixed(1);
  element('target-pos').textContent =
    'X ' +
    flight.target.x.toFixed(2) +
    ' m\nZ ' +
    flight.target.z.toFixed(2) +
    ' m';
  motors.forEach((m, i) => {
    m.style.height = (flight.commands[i] * 100).toFixed(1) + '%';
  });
  element('speed').textContent = flight.velocity.length().toFixed(2);
  const tenths = Math.floor(flight.ticks / 5);
  element('clock').textContent =
    String(Math.floor(tenths / 600)).padStart(2, '0') +
    ':' +
    String(Math.floor(tenths / 10) % 60).padStart(2, '0') +
    '.' +
    (tenths % 10);
  let result = 'Ready for a gust';
  if (loadError) result = 'Could not run the policy. Retry loading.';
  else if (flight.ended) result = flight.ended + ' · reset to fly again';
  else if (flight.recoveredAt !== null)
    result = 'Back in range after ' + flight.recoveredAt.toFixed(2) + ' s';
  else if (flight.gustStart !== null)
    result = flight.pulseTicks ? 'Applying the push…' : 'Measuring recovery…';
  if (outcome.textContent !== result) outcome.textContent = result;
  updateControls();
}

async function start(kind: PolicyKind, autoplay: boolean) {
  const next = new Flight(kind);
  flight = next;
  running = false;
  loading = true;
  loadError = false;
  session = undefined;
  carry = 0;
  element('pilot-note').textContent = notes[kind];
  paint();
  try {
    const loaded = await loadPolicy(kind);
    if (flight !== next) return;
    session = loaded;
    running = autoplay;
  } catch (error) {
    if (flight !== next) return;
    console.error('Policy load failed', error);
    loadError = true;
  }
  loading = false;
  last = performance.now();
  lastPaint = -1;
  paint();
}

async function frame(now: number) {
  const elapsed = Math.max(0, Math.min(0.12, (now - last) / 1000));
  last = now;
  const current = flight;
  if (!document.hidden && running && session) {
    carry = Math.min(0.12, carry + elapsed);
    try {
      while (carry >= dt && current === flight && running) {
        if (current.ticks % 2 === 0) {
          const actions = await infer(session, current.observations());
          if (current !== flight || !running || document.hidden) break;
          current.actuate(actions);
        }
        current.step();
        carry -= dt;
        if (current.ended) running = false;
      }
    } catch (error) {
      if (current === flight) {
        console.error('Policy inference failed', error);
        loadError = true;
        running = false;
      }
    }
    if (now - lastPaint > 32 || !running) {
      paint();
      lastPaint = now;
    }
  }
  requestAnimationFrame(frame);
}

pilot.addEventListener(
  'change',
  () =>
    void start(
      pilot.value as PolicyKind,
      running || !!flight.ended || loadError,
    ),
);
reset.addEventListener(
  'click',
  () =>
    void start(
      pilot.value as PolicyKind,
      running || !!flight.ended || loadError,
    ),
);
play.addEventListener('click', () => {
  running = !running;
  last = performance.now();
  carry = 0;
  paint();
});
gust.addEventListener('click', () => {
  flight.gust();
  paint();
});
document.addEventListener('visibilitychange', () => {
  last = performance.now();
  carry = 0;
});
new ResizeObserver(() => view.draw(flight, reduced.matches)).observe(
  element('flight'),
);
reduced.addEventListener('change', () => view.draw(flight, reduced.matches));
const redrawArchive = initArchive((kind) => {
  pilot.value = kind;
  void start(kind, !reduced.matches || running);
});
function selectSpace(id: Space) {
  if (!(view instanceof FlightSpace)) return;
  view.select(id);
  document.body.dataset.theme = id;
  element('space-name').textContent = spaces[id].name;
  document
    .querySelectorAll<HTMLButtonElement>('[data-space]')
    .forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.space === id)),
    );
  const url = new URL(location.href);
  url.searchParams.set('space', id);
  if (id === 'fjord') url.searchParams.set('mode', 'lab');
  else url.searchParams.delete('mode');
  history.replaceState(null, '', url);
  redrawArchive();
  paint();
}
document
  .querySelectorAll<HTMLButtonElement>('[data-space]')
  .forEach((b) => (b.onclick = () => selectSpace(b.dataset.space as Space)));
element('camera').onclick = () => {
  if (view instanceof FlightSpace) view.resetCamera();
};
for (const button of moves)
  button.onclick = () => {
    const move = button.dataset.move;
    const dx = move === 'west' ? -0.25 : move === 'east' ? 0.25 : 0;
    const dz = move === 'north' ? -0.25 : move === 'south' ? 0.25 : 0;
    flight.target.x = Math.max(-0.75, Math.min(0.75, flight.target.x + dx));
    flight.target.z = Math.max(-0.75, Math.min(0.75, flight.target.z + dz));
    flight.gustStart = null;
    flight.recoveredAt = null;
    flight.quietTicks = 0;
    paint();
  };
const archivePanel = element<HTMLDetailsElement>('training');
function openLinkedArchive() {
  if (location.hash === '#training') archivePanel.open = true;
}
window.addEventListener('hashchange', openLinkedArchive);
document.querySelector('a[href="#training"]')?.addEventListener('click', () => {
  archivePanel.open = true;
});
archivePanel.addEventListener('toggle', () => {
  if (archivePanel.open) redrawArchive();
});
openLinkedArchive();
const initial = new URLSearchParams(location.search).get('space');
selectSpace(initial === 'fjord' || initial === 'circuit' ? initial : 'tunnel');
void start('hover', !reduced.matches);
requestAnimationFrame(frame);
