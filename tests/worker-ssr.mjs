import assert from "node:assert/strict";

// Run against the final production build under `wrangler dev --local`.
// No credentials or authenticated requests are needed for this regression.
const origin = process.argv[2];
assert.ok(origin, "Pass the local production Worker origin");
assert.ok(["127.0.0.1", "localhost"].includes(new URL(origin).hostname));
for (const route of ["/", "/signup"]) {
  const response = await fetch(new URL(route, origin));
  const html = await response.text();
  assert.equal(response.status, 200, `${route} must survive Worker SSR module initialization`);
  if (route === "/") {
    assert.match(html, /<main[^>]+class="scene-launch"/);
    assert.match(html, /<h1>.*?alt="Scene".*?<\/h1>/s);
    assert.ok(!html.includes("<video"), "The loading view must not fetch sign-in video");
  } else {
    assert.ok(html.includes("<h1>Create your Scene account.</h1>"));
  }
  assert.ok(html.includes("Checking your account"), `${route} must retain the normal auth gate`);
  assert.ok(!html.includes('id="__next_error__"'), `${route} must not return the framework error shell`);
  const script = html.match(/<script[^>]*src="([^"]+)"/);
  assert.ok(script, `${route} must include hydration JavaScript`);
  assert.equal((await fetch(new URL(script[1], origin))).status, 200);
}
console.log("Production Worker sign-in/signup SSR and hydration asset regression checks passed");
