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
    return getComputedStyle(mark).transform === 'none' && getComputedStyle(mark.querySelector('img')).filter === 'none';
  });
  try {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
    // Observe from first render, even if the rest of the dashboard is slow.
    await page.addInitScript(() => {
      window.sawTurn = false;
      new MutationObserver(changes => {
        if (changes.some(c => c.target.matches('.scene-home-logo') && c.target.style.transform)) window.sawTurn = true;
      }).observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] });
    });
    await page.goto(origin);
    await nav.waitFor();
    const consent = page.getByRole('button', { name: 'Essential only' });
    if (await consent.isVisible()) await consent.click();
    await logo.locator('img').evaluate(el => el.decode());
    if (!reduced) await page.waitForFunction(() => window.sawTurn);
    await settled();
    const area = await home.boundingBox();
    assert.ok(area.height >= 44);
    assert.equal(await page.locator('.scene-home-logo').count(), 1);
    if (!reduced) assert.ok(await logo.locator('svg use').evaluate(el => el.getBBox().width > 0));
    await nav.getByRole('button', { name: 'Library', exact: true }).click();
    if (mobile) await home.tap();
    else await home.press('Enter');
    await nav.locator('[aria-current="page"]').getByText('Home', { exact: true }).waitFor();
    if (!reduced) {
      await page.waitForFunction(() => document.querySelector('.scene-home-logo').style.transform);
      assert.deepEqual(await home.boundingBox(), area);
      await home.click();
      await page.waitForFunction(() => {
        const gradient = document.querySelector('.scene-home-logo linearGradient');
        const x = gradient.gradientTransform.baseVal.getItem(0).matrix.e;
        return x > 0 && x < 1000;
      });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await settled();
    } else {
      assert.equal(await page.evaluate(() => window.sawTurn), false);
    }
    assert.equal(await logo.locator('svg').isVisible(), false);
    assert.ok(await logo.locator('img').isVisible());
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
    console.log('PASS signed-in logo entrance, Home tap and keyboard replay, reduced motion and sign-in isolation.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
