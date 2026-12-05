// Inlines styles, scripts, every province in src/provinces/* and its imagery into one offline speel.html.
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const src = (...parts) => path.join(root, "src", ...parts);
const read = (...parts) => fs.readFileSync(src(...parts), "utf8");
const provinces = fs.readdirSync(src("provinces"), { withFileTypes: true }).filter(d => d.isDirectory()).map(({ name: id }) => {
  const def = JSON.parse(read("provinces", id, "province.json"));
  if (def.id !== id) throw new Error(`src/provinces/${id}/province.json has id "${def.id}"; it must match its folder`);
  const outlines = src("provinces", id, "outlines.json");
  if (fs.existsSync(outlines)) def.outlines = JSON.parse(fs.readFileSync(outlines, "utf8"));
  return def;
});

const imagery = provinces.flatMap(({ id }) => ["aerial", "roads"].map(layer => {
  const extension = ["webp", "svg"].find(ext => fs.existsSync(src("provinces", id, `${layer}.${ext}`)));
  if (!extension) throw new Error(`src/provinces/${id} needs ${layer}.webp or ${layer}.svg`);
  const data = fs.readFileSync(src("provinces", id, `${layer}.${extension}`)).toString("base64");
  const mime = extension === "svg" ? "image/svg+xml" : "image/webp";
  return `<img hidden alt="" data-province="${id}" data-layer="${layer}" src="data:${mime};base64,${data}">`;
})).join("\n");
const scripts = [
  read("outlines.js"), read("core.js"),
  ...provinces.map(def => `Topo.register(${JSON.stringify(def)});`),
  read("render.js"), read("app.js"),
].join("\n");

const html = read("index.html")
  .replace("/* INLINE_STYLES */", () => read("styles.css"))
  .replace("<!-- INLINE_IMAGERY -->", () => imagery)
  .replace("/* INLINE_SCRIPTS */", () => scripts);
fs.writeFileSync(path.join(root, "speel.html"), html);
console.log(`Built speel.html: ${provinces.map(p => p.name).join(", ")} (${Math.round(Buffer.byteLength(html) / 1024)} KB, no network dependencies)`);
