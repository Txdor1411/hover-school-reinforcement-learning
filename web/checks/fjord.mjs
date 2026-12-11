import assert from 'node:assert/strict';

export async function checkFjord(browser, base, devBase) {
  const page = await browser.newPage({
    viewport: { width: 720, height: 570 },
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(base + 'lab.html');
  await page.getByRole('link', { name: 'Fly it yourself' }).click();
  await page.waitForURL('**/fjord.html');
  await page.getByRole('button', { name: 'Take off', exact: true }).click();
  await page.keyboard.down('w');
  await page.waitForFunction(
    () => parseFloat(document.querySelector('#range').textContent) < 31,
  );
  await page.keyboard.up('w');
  await page.keyboard.press('p');
  await page.waitForFunction(
    () => document.querySelector('#flight-state').textContent === 'Paused',
  );
  const range = await page.locator('#range').innerText();
  await page.waitForTimeout(140);
  assert.equal(await page.locator('#range').innerText(), range);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelector('#flight-state').textContent ===
      'Landed · Fjord Deck',
  );
  await page.getByRole('link', { name: 'RL flight lab' }).click();
  await page.waitForFunction(
    () => document.querySelector('#mode')?.textContent === 'Paused',
  );
  assert.equal(await page.locator('body').getAttribute('data-theme'), 'fjord');
  assert.deepEqual(errors, []);
  await page.close();

  const mobile = await browser.newPage({
    viewport: { width: 390, height: 820 },
    hasTouch: true,
    isMobile: true,
  });
  await mobile.goto(base + 'fjord.html');
  await mobile.getByRole('button', { name: 'Take off', exact: true }).tap();
  const turn = await mobile
    .getByRole('button', { name: 'Turn right', exact: true })
    .boundingBox();
  assert.ok(turn);
  const cdp = await mobile.context().newCDPSession(mobile);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: turn.x + turn.width / 2, y: turn.y + turn.height / 2 }],
  });
  await mobile.waitForFunction(
    () => parseInt(document.querySelector('#heading').textContent) > 10,
  );
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  assert.equal(
    await mobile.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await mobile.close();

  // Exercise actual modeled terrain, landing pads and bridge volumes at fixed simulation time.
  const test = await browser.newPage();
  await test.goto(devBase + 'fjord.html');
  const results = await test.evaluate(async () => {
    const { makeFjordRegion } = await import('/src/fjord-region.ts');
    const { FreeFlight } = await import('/src/free-flight.ts');
    const { sites, blocks, supportAt } = await import('/src/fjord-ground.ts');
    const region = makeFjordRegion(() => {}),
      f = new FreeFlight(region);
    function run(seconds, ...actions) {
      const held = new Set(actions);
      for (let i = 0; i < Math.round(seconds * 50); i++) f.step(0.02, held);
    }
    function travel(key, axis, coord, direction) {
      let steps = 0;
      // Let the flight coast the last three metres as the key is released.
      while ((coord - f.position[axis]) * direction > 2.9 && ++steps < 1200)
        run(0.02, key);
      run(1.6);
      if (steps >= 1200) throw Error('Could not reach ' + key + ' ' + coord);
    }
    function launchToCruise() {
      f.takeOff();
      for (let i = 0; i < 800 && f.position.y < 30; i++) run(0.02, 'rise');
      run(0.9);
    }
    const landings = [];
    for (const id of [1, 2, 3]) {
      const site = sites[id];
      launchToCruise();
      travel(
        site.x > f.position.x ? 'right' : 'left',
        'x',
        site.x,
        site.x > f.position.x ? 1 : -1,
      );
      travel(
        site.z > f.position.z ? 'back' : 'forward',
        'z',
        site.z,
        site.z > f.position.z ? 1 : -1,
      );
      run(10, 'lower');
      landings.push({ id: f.location, landed: f.grounded, status: f.status });
    }
    // Approach the navigable span from the north side and fly through at four metres.
    f.position.set(0, 4, -105);
    f.velocity.set(0, 0, 0);
    f.grounded = false;
    run(1.55, 'back');
    return {
      landings,
      visits: f.visited.size,
      underBridge: f.position.z > -90 && f.position.y === 4,
      deckBlocks: blocks(region, 0, -96, 10.4, 0.1),
      bridgeFloor: supportAt(region, 0, -96, 12),
      islandBlocks: blocks(region, 5, -47, 0, 0.1),
    };
  });
  assert.deepEqual(
    results.landings.map((l) => [l.id, l.landed]),
    [
      [1, true],
      [2, true],
      [3, true],
    ],
  );
  assert.equal(results.visits, 4);
  assert.ok(results.underBridge && results.deckBlocks && results.islandBlocks);
  assert.ok(Math.abs(results.bridgeFloor - 10.74) < 0.01);
  await test.close();
  console.log(
    'Fjord takeoff, keyboard flight, touch turning, three landings and passage under the bridge passed.',
  );
}
