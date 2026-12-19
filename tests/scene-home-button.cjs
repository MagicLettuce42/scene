// Run against a local Worker with the compiled fixtures used by mobile-flows.cjs.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || 'playwright');
const { fixture, origin, noOverflow } = require('./mobile-flows.cjs');

async function check(browser, width, reduced) {
  const { context, page } = await fixture(browser, true);
  const mobile = width <= 800;
  const home = page.getByRole('button', { name: 'Scene home', exact: true });
  const logo = home.locator('.scene-home-logo');
  const nav = page.locator(mobile ? '.mobile-nav' : '.desktop-nav');
  const settled = () => page.waitForFunction(() => {
    const mark = document.querySelector('.scene-home-logo');
    return getComputedStyle(mark).transform === 'none' && !mark.getAnimations({ subtree: true }).length;
  });
  try {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    // Check what happens to the rendered wordmark, including the initial load.
    await page.addInitScript(() => {
      window.turns = 0;
      document.addEventListener('animationstart', event => {
        if (event.animationName !== 'scene-logo-turn') return;
        const mark = event.target;
        function measure() {
          if (!mark.isConnected) return;
          if (mark.getBoundingClientRect().width < mark.offsetWidth * .95) window.turns++;
          else if (mark.getAnimations().length) requestAnimationFrame(measure);
        }
        requestAnimationFrame(measure);
      });
    });
    await page.goto(origin);
    await nav.waitFor();
    const consent = page.getByRole('button', { name: 'Essential only' });
    if (await consent.isVisible()) await consent.click();
    await logo.locator('img').evaluate(el => el.decode());
    await home.locator('[data-play="entry"]').waitFor();
    if (!reduced) await page.waitForFunction(() => window.turns === 1);
    await settled();
    const area = await home.boundingBox();
    assert.ok(area.height >= 44);
    assert.equal(await page.locator('.scene-home-logo').count(), 1);
    // Tapping while already home must replay even if the route does not change.
    if (mobile) await home.tap();
    else await home.click();
    if (!reduced) await page.waitForFunction(() => window.turns === 2);
    assert.deepEqual(await home.boundingBox(), area);
    await settled();
    await nav.getByRole('button', { name: 'Library', exact: true }).click();
    if (mobile) await home.tap();
    else await home.press('Enter');
    await nav.locator('[aria-current="page"]').getByText('Home', { exact: true }).waitFor();
    if (!reduced) {
      await page.waitForFunction(() => window.turns === 3);
      assert.deepEqual(await home.boundingBox(), area);
      await home.click();
      await page.waitForFunction(() => window.turns === 4);
      await page.waitForFunction(() => {
        const light = document.querySelector('.scene-home-shine');
        return getComputedStyle(light, '::after').animationName === 'scene-logo-light' &&
          getComputedStyle(light).maskImage.includes('scene-acid.svg');
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await settled();
    } else {
      assert.equal(await page.evaluate(() => window.turns), 0);
    }
    assert.equal(await logo.locator('img').isVisible(), true);
    assert.equal(await logo.evaluate(el => el.getAnimations({ subtree: true }).length), 0);
    await noOverflow(page);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.SCENE_CHROMIUM, args: ['--no-sandbox'] });
  try {
    await check(browser, 390, false);
    await check(browser, 1440, false);
    await check(browser, 320, true);
    const signedOut = await fixture(browser, false);
    await signedOut.page.goto(origin);
    await signedOut.page.getByLabel('Email address').waitFor();
    assert.equal(await signedOut.page.locator('.scene-home-logo').count(), 0);
    await signedOut.context.close();
    console.log('PASS visible logo turn, Home tap and keyboard replay, reduced motion and sign-in isolation.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
