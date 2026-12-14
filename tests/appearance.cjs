// Run with the compiled application directory, as for tests/account-settings.cjs.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const lib = (file) => require(path.resolve(process.argv[2], "lib", file + ".js"));
const { themes, defaultTheme, resolveTheme } = lib("themes");
const { effectiveTheme } = lib("seasonal");
const { emptyLibrary, applyOperations, projectLibrary, setupOperations, validateMutation } = lib("library-state");
const id = "electric-yellow";
const theme = themes.find((t) => t.id === id);
assert.equal(theme.name, "Electric Yellow");
assert.equal(new Set(themes.map((t) => t.id)).size, themes.length);
assert.equal(defaultTheme, "daylight");
assert.equal(resolveTheme("yellow"), "yellow");
assert.equal(effectiveTheme(id), id);
const validate = (operations) => validateMutation({ id: "fixture-appearance", revision: 0, operations });
const fresh = emptyLibrary();
function save(doc, operations) {
  const { mutation } = validate(operations);
  return JSON.parse(JSON.stringify(applyOperations(doc, mutation.operations)));
}
const initial = save(fresh, setupOperations(["netflix"], id, false));
assert.equal(projectLibrary(initial).theme, id);
const warm = save(initial, [{ type: "theme", value: "yellow" }]);
assert.equal(projectLibrary(warm).theme, "yellow");
assert.equal(projectLibrary(save(warm, [{ type: "theme", value: id }])).theme, id);
assert.equal(projectLibrary(fresh).theme, defaultTheme);
assert.equal(validate([{ type: "theme", value: "not-a-theme" }]), null);

// Read the palette overrides in layout order. Daylight and Midnight have
// additional declarations after themes.css, including shorthand hex colours.
const css = ["themes", "daylight", "scene", "collection"].map(name =>
  fs.readFileSync(path.join(__dirname, "../app", name + ".css"), "utf8")
).join("\n");
function palette(name) {
  const colours = {};
  const blocks = new RegExp('\\[data-theme="' + name + '"\\](?:,[^{]*)?\\s*\\{([^{}]*)\\}', "g");
  for (const [, body] of css.matchAll(blocks)) {
    for (const [, key, value] of body.matchAll(/--([a-z-]+):\s*(#[a-f0-9]{3,8})\s*;/gi)) {
      colours[key] = value.length === 4 ? value.replace(/[a-f0-9]/gi, "$&$&") : value;
    }
  }
  return colours;
}
function luminance(colour) {
  const [r, g, b] = colour.slice(1).match(/../g).map((hex) => {
    const c = parseInt(hex, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
for (const current of themes) {
  const colours = palette(current.id);
  assert.equal(colours.bg, current.background, current.id);
  assert.equal(colours.accent, current.accent, current.id);
  function contrast(fg, bg, minimum = 4.5) {
    const a = luminance(colours[fg]), b = luminance(colours[bg]);
    assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= minimum,
      current.id + " " + fg + " on " + bg);
  }
  for (const bg of ["bg", "surface", "surface-raised", "surface-hover", "accent-soft"]) {
    for (const fg of ["text", "muted", "accent"]) contrast(fg, bg);
    if (current.id === id) contrast("border-strong", bg, 3);
  }
  for (const bg of ["accent", "accent-hover"]) contrast("on-accent", bg);
  if (current.id === id) {
    for (const kind of ["success", "warning", "notice"]) contrast(kind + "-text", kind + "-bg");
  }
}
console.log("PASS Electric Yellow selection, sync validation, reload, defaults and control contrast across all themes.");
