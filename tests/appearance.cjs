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

const css = fs.readFileSync(path.join(__dirname, "../app/themes.css"), "utf8");
const block = css.split(`[data-theme="${id}"] {`)[1].split("}")[0];
const colours = Object.fromEntries([...block.matchAll(/--([a-z-]+): (#[a-f0-9]{6});/g)].map(([, k, v]) => [k, v]));
assert.equal(colours.bg, theme.background);
assert.equal(colours.accent, theme.accent);
function luminance(key) {
  const [r, g, b] = colours[key].slice(1).match(/../g).map((hex) => {
    const c = parseInt(hex, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(fg, bg, minimum = 4.5) {
  const a = luminance(fg), b = luminance(bg);
  assert.ok((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= minimum, fg + " on " + bg);
}
for (const bg of ["bg", "surface", "surface-raised", "surface-hover", "accent-soft"]) {
  for (const fg of ["text", "muted", "accent"]) contrast(fg, bg);
  contrast("border-strong", bg, 3);
}
for (const bg of ["accent", "accent-hover"]) contrast("on-accent", bg);
for (const kind of ["success", "warning", "notice"]) contrast(kind + "-text", kind + "-bg");
console.log("PASS Electric Yellow selection, sync validation, reload, defaults and palette contrast.");
