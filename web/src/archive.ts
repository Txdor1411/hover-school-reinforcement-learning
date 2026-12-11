import records from './training-records.json';
import type { PolicyKind } from './flight';

type Run = 'hover' | 'v4';
const lessons = [
  'Quiet hover',
  'Vertical braking',
  'Small pushes',
  'Tilt and position',
  'Large attitude',
  'Full orientation',
];
const byId = (id: string) => document.getElementById(id)!;
const short = (step: number) =>
  step >= 1_000_000
    ? (step / 1_000_000).toFixed(2) + 'm'
    : (step / 1000).toFixed(1) + 'k';

export function initArchive(fly: (kind: PolicyKind) => void) {
  const graph = byId('curve') as HTMLCanvasElement;
  const slider = byId('step') as HTMLInputElement;
  const replay = byId('replay') as HTMLButtonElement;
  let run: Run = 'hover',
    frame = 0,
    origin = 0,
    startAt = 0;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    replay.textContent = 'Replay history';
  }
  function draw() {
    const series = records[run].samples,
      i = Number(slider.value),
      row = series[i],
      hover = run === 'hover';
    const value = hover ? row[1].toFixed(2) + ' cm' : row[1].toFixed(1) + '%';
    byId('step-value').textContent = row[0].toLocaleString('en-US');
    byId('measure').textContent = value;
    byId('aux').textContent = hover
      ? row[2].toFixed(3) + ' m/s'
      : lessons[row[2]];
    slider.setAttribute(
      'aria-valuetext',
      'Step ' + row[0].toLocaleString('en-US') + ', ' + value,
    );

    const w = graph.clientWidth,
      h = graph.clientHeight,
      dpr = Math.min(devicePixelRatio || 1, 2);
    if (!w || !h) return;
    const c = graph.getContext('2d')!;
    if (
      graph.width !== Math.round(w * dpr) ||
      graph.height !== Math.round(h * dpr)
    ) {
      graph.width = Math.round(w * dpr);
      graph.height = Math.round(h * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, w, h);
    const styles = getComputedStyle(document.body),
      ink = styles.getPropertyValue('--accent').trim(),
      grid = styles.getPropertyValue('--line').trim(),
      muted = styles.getPropertyValue('--sub').trim();
    const left = 34,
      right = w - 19,
      top = 10,
      bottom = h - 23;
    const first = series[0][0],
      last = series[series.length - 1][0],
      max = hover ? 12 : 100;
    const x = (step: number) =>
      left + ((right - left) * (step - first)) / (last - first);
    const y = (v: number) => bottom - ((bottom - top) * v) / max;
    c.font = '10px ui-monospace, monospace';
    c.textAlign = 'right';
    for (let n = 0; n <= 4; n++) {
      const v = (n * max) / 4;
      c.strokeStyle = grid;
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(left, y(v));
      c.lineTo(right, y(v));
      c.stroke();
      c.fillStyle = muted;
      c.fillText(String(v), left - 6, y(v) + 3);
    }
    c.textAlign = 'left';
    c.fillText(short(first), left, h - 4);
    c.textAlign = 'right';
    c.fillText(short(last), right, h - 4);
    if (!hover) {
      c.strokeStyle = grid;
      c.setLineDash([2, 4]);
      c.beginPath();
      for (let j = 1; j < series.length; j++) {
        if (series[j][2] === series[j - 1][2]) continue;
        const boundary = x(series[j][0]);
        c.moveTo(boundary, top);
        c.lineTo(boundary, bottom);
      }
      c.stroke();
      c.setLineDash([]);
    }
    const path = (end: number) => {
      c.beginPath();
      for (let j = 0; j <= end; j++) {
        const point = series[j];
        if (j === 0) c.moveTo(x(point[0]), y(point[1]));
        else c.lineTo(x(point[0]), y(point[1]));
      }
    };
    path(series.length - 1);
    c.strokeStyle = grid;
    c.lineWidth = 1.3;
    c.stroke();
    path(i);
    c.lineTo(x(row[0]), bottom);
    c.lineTo(left, bottom);
    c.closePath();
    c.fillStyle = ink;
    c.globalAlpha = 0.085;
    c.fill();
    c.globalAlpha = 1;
    path(i);
    c.strokeStyle = ink;
    c.lineWidth = 1.7;
    c.stroke();
    c.setLineDash([3, 3]);
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x(row[0]), top);
    c.lineTo(x(row[0]), bottom);
    c.stroke();
    c.setLineDash([]);
    c.beginPath();
    c.arc(x(row[0]), y(row[1]), 4, 0, Math.PI * 2);
    c.fillStyle = ink;
    c.fill();
  }
  function select(id: Run) {
    stop();
    run = id;
    const hover = id === 'hover';
    document
      .querySelectorAll<HTMLButtonElement>('[data-run]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', String(b.dataset.run === id)),
      );
    slider.max = String(records[id].samples.length - 1);
    slider.value = slider.max;
    byId('metric-title').textContent = hover
      ? 'Mean target error'
      : 'Recent skill pass rate';
    byId('metric-unit').textContent = hover ? 'centimetres' : 'percent';
    byId('measure-label').textContent = hover
      ? 'Target error'
      : 'Recent pass rate';
    byId('fly-record').textContent = hover
      ? 'Fly final Hover policy ↑'
      : 'Fly final V4 policy ↑';
    byId('aux-label').textContent = hover ? 'Mean speed' : 'Curriculum lesson';
    byId('run-note').textContent = hover
      ? 'Target-error logging began at step 92,160. Each point is a recorded training summary.'
      : 'Six lessons, from quiet hover to full-orientation drops. The pass rate tracks recent training episodes.';
    draw();
  }
  function animate(now: number) {
    const len = records[run].samples.length;
    slider.value = String(
      Math.min(
        len - 1,
        startAt + Math.floor(((now - origin) / 15000) * (len - 1)),
      ),
    );
    draw();
    if (Number(slider.value) >= len - 1) {
      stop();
      return;
    }
    frame = requestAnimationFrame(animate);
  }
  replay.onclick = () => {
    if (frame) {
      stop();
      return;
    }
    startAt =
      Number(slider.value) === Number(slider.max) ? 0 : Number(slider.value);
    slider.value = String(startAt);
    origin = performance.now();
    replay.textContent = 'Pause history';
    frame = requestAnimationFrame(animate);
  };
  slider.oninput = () => {
    stop();
    draw();
  };
  graph.addEventListener('pointerdown', (e) => {
    const rect = graph.getBoundingClientRect(),
      data = records[run].samples;
    const u = Math.max(
      0,
      Math.min(1, (e.clientX - rect.left - 34) / (rect.width - 53)),
    );
    const step = data[0][0] + u * (data[data.length - 1][0] - data[0][0]);
    let index = 0;
    while (
      index + 1 < data.length &&
      Math.abs(data[index + 1][0] - step) < Math.abs(data[index][0] - step)
    )
      index++;
    stop();
    slider.value = String(index);
    draw();
  });
  document
    .querySelectorAll<HTMLButtonElement>('[data-run]')
    .forEach((b) => (b.onclick = () => select(b.dataset.run as Run)));
  byId('fly-record').onclick = () => {
    stop();
    fly(run === 'hover' ? 'hover' : 'recovery');
    byId('lab').scrollIntoView();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  new ResizeObserver(draw).observe(graph);
  select('hover');
  return draw;
}
