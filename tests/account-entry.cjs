// Use the local Worker and compiled fixture directory from mobile-flows.cjs.
// All account calls are served by the fixture, including reset email and password updates.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || 'playwright');
const { fixture, origin, noOverflow } = require('./mobile-flows.cjs');

async function check(browser, width) {
  const { page, context } = await fixture(browser, false);
  const button = name => page.getByRole('button', { name, exact: true });
  const field = name => page.getByLabel(name, { exact: true });
  const requests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname.startsWith('/fixture-auth/')) requests.push(request);
  });
  try {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await page.goto(origin + '/signup');
    await field('Display name').waitFor();
    const consent = button('Essential only');
    if (await consent.isVisible()) await consent.click();
    const entry = page.locator('.scene-entry[data-theme="electric-yellow"]');
    const size = width <= 900 ? 'mobile' : 'desktop';
    const video = entry.locator('.entry-panorama video');
    await entry.locator('video[src="/branding/scene-rain-' + size + '.mp4"]').waitFor({ state: 'attached' });
    await noOverflow(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await video.waitFor({ state: 'detached' });
    await entry.locator('.entry-panorama img').evaluate(img => img.decode());
    assert.equal(await field('Choose a password').getAttribute('autocomplete'), 'new-password');
    await button('Show password').click();
    assert.equal(await field('Confirm password').getAttribute('type'), 'password');

    await page.goto(origin + '/reset-password?error=expired');
    await entry.getByRole('alert').filter({ hasText: 'could not be verified' }).waitFor();
    assert.equal(new URL(page.url()).search, '');
    assert.equal(await video.count(), 0);
    await noOverflow(page);
    await field('Email').fill('qa@example.invalid');
    await button('Email me a reset link').click();
    await entry.getByRole('heading', { name: 'Check your email.' }).waitFor();
    assert.equal(requests.filter(r => new URL(r.url()).pathname.endsWith('/recover')).length, 1);
    await page.evaluate(() => localStorage.setItem('scene.auth.v1-code-verifier', JSON.stringify('fixture-verifier')));
    await page.goto(origin + '/reset-password?code=fixture-valid');
    await field('New password').fill('fixture-only-password');
    assert.equal(new URL(page.url()).search, '');
    await field('Confirm password').fill('different-password');
    await button('Save new password').click();
    await entry.getByRole('alert').filter({ hasText: 'don’t match' }).waitFor();
    const updates = () => requests.filter(r => r.method() === 'PUT' && new URL(r.url()).pathname.endsWith('/user'));
    assert.equal(updates().length, 0);
    await field('Confirm password').fill('fixture-only-password');
    await button('Save new password').click();
    await entry.getByRole('heading', { name: 'Password updated.' }).waitFor();
    assert.equal(updates().length, 1);
    assert.equal(await entry.getByRole('link', { name: 'Back to sign in' }).getAttribute('href'), '/');
    await noOverflow(page);
  } finally {
    await context.close();
  }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.SCENE_CHROMIUM, args: ['--no-sandbox'] });
  try {
    for (const width of [320, 390, 1440]) await check(browser, width);
    console.log('PASS account layouts, motion preferences, reset link recovery and new password confirmation.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
