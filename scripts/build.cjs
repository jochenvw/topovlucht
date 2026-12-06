// Inlines styles, scripts, every area in src/provinces/* and its map layers into one offline speel.html.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { LAYERS } = require("../src/core.js");
const areas = require("./areas.cjs");

const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, "src", file), "utf8");
const provinces = areas.load();

const imagery = provinces.flatMap(({ id }) => LAYERS.map(({ id: layer }) => {
  const file = areas.layerFile(id, layer);
  if (!file) throw new Error(`src/provinces/${id} needs ${layer}.webp or ${layer}.svg`);
  const mime = file.endsWith(".svg") ? "image/svg+xml" : "image/webp";
  return `<img hidden alt="" data-province="${id}" data-layer="${layer}" src="data:${mime};base64,${fs.readFileSync(file).toString("base64")}">`;
})).join("\n");
const scripts = [
  read("core.js"),
  ...provinces.map(def => `Topo.register(${JSON.stringify(def)});`),
  read("render.js"), read("app.js"),
].join("\n");
new vm.Script(scripts, { filename: "speel.html" }); // Fails the build on any syntax error in the bundle.

const html = read("index.html")
  .replace("/* INLINE_STYLES */", () => read("styles.css"))
  .replace("<!-- INLINE_IMAGERY -->", () => imagery)
  .replace("/* INLINE_SCRIPTS */", () => scripts);
fs.writeFileSync(path.join(root, "speel.html"), html);
console.log(`Built speel.html: ${provinces.map(p => p.name).join(", ")} (${Math.round(Buffer.byteLength(html) / 1024)} KB, no network dependencies)`);
