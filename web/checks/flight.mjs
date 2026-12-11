import assert from 'node:assert/strict';
import { checkFjord } from './fjord.mjs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer, preview } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const reference = JSON.parse(
  await readFile(new URL('./action-reference.json', import.meta.url)),
);
const prod = await preview({
  root,
  base: '/hover-school/',
  logLevel: 'error',
  preview: { host: '127.0.0.1', port: 0 },
});
let browser, dev;
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const url = prod.resolvedUrls.local[0];
  const mobile = await browser.newPage({
    viewport: { width: 375, height: 812 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  mobile.on('pageerror', (err) => errors.push(err.message));
  await mobile.goto(url);
  await mobile
    .getByRole('heading', { name: /Welcome to.*Hover Flight.*School/i })
    .waitFor();
  await mobile.locator('.dispatch.loaded').waitFor();
  const demo = mobile.getByRole('link', { name: 'Straight to demo' });
  assert.equal(
    new URL(await demo.getAttribute('href'), url).pathname,
    '/hover-school/fjord.html',
  );
  const paper = mobile.getByRole('link', { name: 'Study results / Paper' });
  await paper.click();
  await mobile
    .getByRole('heading', {
      name: 'Hover accuracy and recovery in a simulated quadcopter',
    })
    .waitFor();
  assert.ok(
    await mobile
      .locator('figure img')
      .evaluate((img) => img.complete && img.naturalWidth > 0),
  );
  assert.ok(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  const pdf = await mobile.request.get(
    new URL(
      await mobile.locator('.mast .pdf').getAttribute('href'),
      mobile.url(),
    ).href,
  );
  assert.equal((await pdf.body()).subarray(0, 5).toString(), '%PDF-');
  const source = mobile.getByRole('link', { name: 'Download LaTeX source' });
  const tex = await mobile.request.get(
    new URL(await source.getAttribute('href'), mobile.url()).href,
  );
  assert.match(await tex.text(), /\\documentclass\[/);
  await mobile.goto(url);
  const portrait = mobile.locator('#team img');
  await portrait.scrollIntoViewIfNeeded();
  await portrait.evaluate((image) => image.decode());
  assert.equal(await portrait.evaluate((image) => image.naturalWidth), 1440);
  assert.equal(
    new URL(
      await mobile
        .getByRole('link', { name: 'View full-size photo' })
        .getAttribute('href'),
      mobile.url(),
    ).href,
    await portrait.evaluate((image) => image.currentSrc),
  );
  await mobile.getByRole('link', { name: 'Explore the build' }).click();
  await mobile.getByRole('heading', { name: 'The drone we built.' }).waitFor();
  assert.match(
    await mobile.locator('.build-hero').innerText(),
    /Polihack Cluj-Napoca/,
  );
  const clips = mobile.locator('#flight-footage video');
  assert.equal(await clips.count(), 2);
  for (const clip of await clips.all()) {
    await clip.evaluate(async (video) => {
      video.muted = true;
      await video.play();
      await new Promise((resolve) =>
        video.addEventListener('timeupdate', resolve, { once: true }),
      );
      video.pause();
    });
    assert.ok(await clip.evaluate((video) => video.currentTime > 0));
  }
  assert.ok(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await mobile.goto(url);
  await mobile.locator('.dispatch.loaded').waitFor();
  const motion = mobile.locator('#motion');
  assert.equal(await motion.getAttribute('aria-pressed'), 'true');
  await motion.click();
  assert.equal(await motion.getAttribute('aria-pressed'), 'false');
  await motion.click();
  await mobile.getByRole('link', { name: 'Scroll to explore' }).click();
  await mobile.locator('.specimen.loaded').waitFor();
  await mobile.getByRole('link', { name: 'To the lab' }).click();
  assert.ok(new URL(mobile.url()).pathname.endsWith('/lab.html'));
  await mobile.getByRole('button', { name: 'Play', exact: true }).waitFor();
  await mobile.waitForFunction(
    () => document.getElementById('mode').textContent === 'Paused',
  );
  assert.equal(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await mobile.getByRole('button', { name: 'Play', exact: true }).click();
  await mobile.getByRole('button', { name: 'Send gust' }).click();
  await mobile.waitForFunction(
    () => document.querySelector('#outcome').textContent !== 'Ready for a gust',
  );
  await mobile.getByRole('button', { name: 'Pause', exact: true }).click();
  const pausedTime = await mobile.locator('#clock').innerText();
  await mobile.waitForTimeout(150);
  assert.equal(await mobile.locator('#clock').innerText(), pausedTime);
  await mobile.getByRole('button', { name: 'Reset flight' }).click();
  await mobile.waitForFunction(
    () => document.querySelector('#clock').textContent === '00:00.0',
  );
  await mobile.selectOption('#pilot', 'recovery');
  await mobile.waitForFunction(
    () => document.querySelector('#mode').textContent === 'Paused',
  );
  await mobile.getByRole('button', { name: 'Play', exact: true }).click();
  for (const kind of ['rookie', 'recovery', 'hover']) {
    await mobile.selectOption('#pilot', kind);
    await mobile.waitForFunction(
      () =>
        document.querySelector('#mode').textContent === 'Live inference' &&
        document.querySelector('#clock').textContent !== '00:00.0',
    );
  }
  assert.equal(
    await mobile.locator('.target-tools').getAttribute('open'),
    null,
  );
  await mobile.getByText('Move target', { exact: true }).click();
  await mobile.getByRole('button', { name: 'Move target right' }).click();
  assert.match(await mobile.locator('#target-pos').innerText(), /X 0.25 m/);
  await mobile.getByRole('button', { name: 'Pause', exact: true }).click();
  const frozen = await mobile.locator('#clock').innerText();
  for (const key of ['fjord', 'circuit', 'tunnel']) {
    await mobile.locator('[data-space=' + key + ']').click();
    assert.equal(await mobile.locator('body').getAttribute('data-theme'), key);
    assert.ok(
      await mobile.getByRole('link', { name: 'Fly it yourself' }).isVisible(),
    );
    assert.equal(await mobile.locator('#clock').innerText(), frozen);
    assert.match(await mobile.locator('#target-pos').innerText(), /X 0.25 m/);
  }
  assert.equal(await mobile.locator('#training').getAttribute('open'), null);
  await mobile.locator('#training > summary').click();
  await mobile.locator('[data-run=v4]').click();
  assert.equal(await mobile.locator('#aux').innerText(), 'Full orientation');
  await mobile.locator('#step').fill('0');
  assert.equal(await mobile.locator('#step-value').innerText(), '2,048');
  await mobile.locator('#replay').click();
  await mobile.waitForFunction(
    () => Number(document.querySelector('#step').value) > 0,
  );
  await mobile.locator('#replay').click();
  assert.equal(await mobile.locator('#clock').innerText(), frozen);
  await mobile.locator('#fly-record').click();
  assert.equal(await mobile.locator('#pilot').inputValue(), 'recovery');
  await mobile.locator('[data-run=hover]').click();
  await mobile.locator('#step').fill('0');
  assert.equal(await mobile.locator('#measure').innerText(), '8.08 cm');
  assert.equal(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  assert.deepEqual(errors, []);
  await mobile.close();

  const failPage = await browser.newPage();
  await failPage.route('**/*.onnx', (route) => route.abort());
  await failPage.goto(url + 'lab.html');
  await failPage.getByRole('button', { name: 'Retry loading' }).waitFor();
  await failPage.unroute('**/*.onnx');
  await failPage.getByRole('button', { name: 'Retry loading' }).click();
  await failPage.waitForFunction(
    () => document.querySelector('#mode').textContent === 'Live inference',
  );
  await failPage.close();

  // Exercise the same policy/physics modules in Chromium without the display clock.
  dev = await createServer({
    root,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0 },
  });
  await dev.listen();
  await checkFjord(browser, url, dev.resolvedUrls.local[0]);
  const page = await browser.newPage();
  await page.goto(dev.resolvedUrls.local[0] + 'lab.html');
  await page.waitForFunction(
    () => document.querySelector('#mode').textContent === 'Live inference',
  );
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  const results = await page.evaluate(async (reference) => {
    const { Flight } = await import('/src/flight.ts');
    const { loadPolicy, infer } = await import('/src/policy.ts');
    const rows = [];
    for (const [kind, fixture] of Object.entries(reference)) {
      const session = await loadPolicy(kind);
      let maxDifference = 0;
      for (let i = 0; i < fixture.observations.length; i++) {
        const out = await infer(
          session,
          Float32Array.from(fixture.observations[i]),
        );
        out.forEach((v, j) => {
          maxDifference = Math.max(
            maxDifference,
            Math.abs(v - fixture.actions[i][j]),
          );
        });
      }
      for (const push of [false, true]) {
        const f = new Flight(kind);
        let sumError = 0,
          peakError = 0,
          peakSpeedAfterGust = 0;
        while (f.ticks < 750 && !f.ended) {
          if (f.ticks === 150 && push) f.gust();
          if (f.ticks % 2 === 0)
            f.actuate(await infer(session, f.observations()));
          f.step();
          if (f.ticks > 150 && f.ticks <= 165)
            peakSpeedAfterGust = Math.max(
              peakSpeedAfterGust,
              f.velocity.length(),
            );
          sumError += f.error;
          peakError = Math.max(peakError, f.error);
        }
        rows.push({
          kind,
          push,
          maxDifference,
          seconds: f.time,
          ended: f.ended,
          meanError: sumError / f.ticks,
          peakError,
          peakSpeedAfterGust,
          recoverySeconds: f.recoveredAt,
        });
      }
    }
    return rows;
  }, reference);
  console.table(results);
  for (const row of results) {
    assert.ok(
      row.maxDifference < 0.0001,
      'Deterministic actions must match the full ML-Agents ONNX graph',
    );
    assert.ok(Number.isFinite(row.meanError) && Number.isFinite(row.peakError));
  }
  const quiet = results.find((r) => r.kind === 'hover' && !r.push);
  const gust = results.find((r) => r.kind === 'hover' && r.push);
  assert.equal(quiet.seconds, 15);
  assert.ok(
    quiet.meanError < 0.15,
    'Evaluated hover checkpoint drifted in the browser port',
  );
  assert.ok(gust.peakSpeedAfterGust > quiet.peakSpeedAfterGust + 0.15);
  console.log(
    'Production controls, mobile layout, load retry, ONNX parity and closed-loop trials passed.',
  );
} finally {
  await browser?.close();
  await dev?.close();
  await prod.close();
}
