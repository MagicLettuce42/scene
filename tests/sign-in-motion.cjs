// Use the same local worker, fixture compilation and Playwright setup as mobile-flows.cjs.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || 'playwright');
const { fixture, origin, noOverflow } = require('./mobile-flows.cjs');

async function check(browser, mode, width = 390) {
  const { context, page } = await fixture(browser, mode === 'signed-in');
  const requests = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('.mp4')) requests.push(path);
  });
  try {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference' });
    if (mode === 'save-data') await page.addInitScript(() => {
      Object.defineProperty(navigator, 'connection', { value: Object.assign(new EventTarget(), { saveData: true }) });
    });
    if (mode === 'offline-video') await page.route('**/*.mp4', route => route.abort());
    if (mode === 'blocked-play') await page.addInitScript(() => {
      HTMLVideoElement.prototype.play = () => {
        window.playBlocked = true;
        return Promise.reject(new DOMException('Autoplay blocked', 'NotAllowedError'));
      };
    });
    const failed = mode === 'offline-video' && page.waitForEvent('requestfailed', r => r.url().endsWith('.mp4'));
    await page.goto(origin);
    if (mode === 'signed-in') {
      await page.locator('.mobile-nav').waitFor();
      assert.deepEqual(requests, []);
      return;
    }
    const email = page.getByLabel('Email address');
    await email.waitFor();
    await page.locator('.entry-panorama img').evaluate(image => image.decode());
    const clip = page.locator('.entry-panorama video');
    if (mode === 'play') {
      const size = width <= 900 ? 'mobile' : 'desktop';
      await page.waitForFunction(() => {
        const v = document.querySelector('.entry-panorama video');
        return v && !v.paused && v.currentTime > 0.1 && getComputedStyle(v).opacity === '1';
      });
      assert.deepEqual([...new Set(requests)], [`/branding/scene-rain-${size}.mp4`]);
      assert.ok(await clip.evaluate(v => v.videoWidth && v.muted && v.loop && v.playsInline));
      await noOverflow(page);
      const consent = page.getByRole('button', { name: 'Essential only' });
      if (await consent.isVisible()) await consent.click();
      await page.getByRole('button', { name: 'Pause background animation' }).click();
      await page.getByRole('button', { name: 'Play background animation' }).waitFor();
      assert.ok(await clip.evaluate(v => v.paused));
      if (width === 390) {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await clip.waitFor({ state: 'detached' });
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.getByRole('button', { name: 'Play background animation' }).waitFor();
        assert.ok(await clip.evaluate(v => v.paused));
      }
      await page.getByRole('button', { name: 'Play background animation' }).click();
      await page.waitForFunction(() => !document.querySelector('.entry-panorama video').paused);
      await page.emulateMedia({ reducedMotion: 'reduce' });
    } else {
      if (failed) await failed;
      if (mode === 'blocked-play') await page.waitForFunction(() => window.playBlocked);
      if (mode === 'reduced' || mode === 'save-data') {
        await page.getByRole('button', { name: 'Show password', exact: true }).click();
        await page.getByRole('button', { name: 'Hide password', exact: true }).waitFor();
        assert.deepEqual(requests, []);
      }
    }
    await clip.waitFor({ state: 'detached' });
    assert.equal(await page.locator('.entry-playback').count(), 0);
    assert.ok(await page.locator('.entry-panorama img').isVisible());
    assert.ok(await email.isEditable());
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.SCENE_CHROMIUM, args: ['--no-sandbox'] });
  try {
    for (const width of [320, 390, 900, 1024, 1440]) await check(browser, 'play', width);
    for (const mode of ['reduced', 'save-data', 'offline-video', 'blocked-play', 'signed-in']) await check(browser, mode);
    console.log('PASS sign-in animation, media selection, pause/resume, static fallbacks and signed-in session.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
