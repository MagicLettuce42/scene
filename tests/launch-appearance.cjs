// Run with the same compiled fixture directory and local Worker as mobile-flows.cjs.
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require(process.env.SCENE_PLAYWRIGHT_PATH || 'playwright');
const { fixture, origin, noOverflow } = require('./mobile-flows.cjs');
const lib = name => require(path.resolve(process.argv[2], 'lib', name + '.js'));
const { consentKey, policyVersion } = lib('privacy-consent');
const { applyOperations, emptyLibrary } = lib('library-state');
const { themes } = lib('themes');

async function member(browser) {
  const f = await fixture(browser, true);
  await f.page.addInitScript(([key, version]) => {
    localStorage.setItem(key, JSON.stringify({ version, savedAt: Date.now(), performance: false }));
  }, [consentKey, policyVersion]);
  return f;
}

async function applied(page, id) {
  const theme = themes.find(t => t.id === id);
  await page.waitForFunction(({id, background, accent}) => {
    const root = document.documentElement;
    const css = getComputedStyle(root);
    return root.dataset.theme === id && css.getPropertyValue('--bg').trim() === background &&
      css.getPropertyValue('--accent').trim() === accent &&
      document.querySelector('meta[name="theme-color"]')?.content === background;
  }, theme);
}

function saved(page, id) {
  return page.waitForResponse(r => new URL(r.url()).pathname === '/api/library' &&
    r.request().method() === 'POST' && r.request().postDataJSON().operations.some(
      op => op.type === 'theme' && op.value === id));
}

async function launchAndSettings(browser) {
  const f = await member(browser), page = f.page;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/api/account', async route => { await gate; return route.fallback(); });
  await page.goto(origin);
  const launch = page.locator('.scene-launch');
  await launch.getByRole('heading', { name: 'Scene' }).waitFor();
  assert.match(await launch.getByRole('status').innerText(), /Checking your account/);
  assert.equal(await page.locator('video, input[type=password]').count(), 0);
  const message = launch.locator('.launch-message');
  assert.equal(await message.evaluate(el => getComputedStyle(el).animationDelay), '1.6s');
  assert.equal(await launch.locator('.launch-shine').evaluate(el =>
    getComputedStyle(el, '::after').animationName), 'scene-logo-light');
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.launch-message')).opacity === '1');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => !document.getAnimations().some(a =>
    a.animationName?.startsWith('launch-') || a.animationName === 'scene-logo-light'));
  assert.equal(await message.evaluate(el => getComputedStyle(el).opacity), '1');
  for (const width of [320, 390, 820, 1440]) {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 844 });
    await noOverflow(page);
    assert.ok(await message.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight));
  }
  release();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.mobile-nav').waitFor();
  assert.equal(await launch.count(), 0);
  await page.locator('.daylight-header .daylight-settings').click();
  await page.locator('#settings-appearance-link').click();
  const picker = page.locator('#settings-appearance .theme-picker');
  await picker.waitFor();
  assert.equal(await picker.getByRole('radio').count(), themes.length);
  for (const width of [320, 375, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await noOverflow(page);
    assert.ok(await picker.evaluate(el => el.scrollWidth <= el.clientWidth &&
      [...el.querySelectorAll('strong')].every(text => text.scrollWidth <= text.clientWidth)));
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const { id, background, accent } of themes) {
    const radio = picker.locator('input[value="' + id + '"]');
    const sample = picker.locator('.theme-sample[data-theme="' + id + '"]');
    assert.deepEqual(await sample.evaluate(el => {
      const css = getComputedStyle(el);
      return ['--bg', '--accent'].map(key => css.getPropertyValue(key).trim());
    }), [background, accent]);
    const response = saved(page, id);
    await radio.check();
    await applied(page, id);
    assert.ok((await response).ok());
    assert.equal(f.document.preferences.theme, id);
    assert.equal(await picker.locator('.theme-check').count(), 1);
  }
  await page.reload();
  await page.locator('.mobile-nav').waitFor();
  await applied(page, f.document.preferences.theme);
  await f.context.close();
}

async function welcome(browser) {
  const f = await member(browser), page = f.page;
  f.document = applyOperations(emptyLibrary(), [{ type: 'service', key: 'netflix', value: true }]);
  await page.goto(origin);
  const card = page.locator('.welcome-card');
  const next = card.getByRole('button', { name: 'Continue' });
  await next.click();
  const writes = f.writes;
  await card.locator('input[value="ocean"]').check();
  await applied(page, 'ocean');
  await page.keyboard.press('ArrowRight');
  await applied(page, 'amethyst');
  await noOverflow(page);
  await next.click();
  assert.equal(f.writes, writes);
  const response = saved(page, 'amethyst');
  await card.getByRole('button', { name: 'Start browsing' }).click();
  assert.ok((await response).ok());
  await page.locator('.mobile-nav').waitFor();
  await applied(page, 'amethyst');
  assert.equal(f.document.preferences.theme, 'amethyst');
  await f.context.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.SCENE_CHROMIUM, args: ['--no-sandbox'] });
  try {
    await launchAndSettings(browser);
    await welcome(browser);
    console.log('PASS launch, reduced motion, theme previews, settings sync, reload and welcome setup.');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
