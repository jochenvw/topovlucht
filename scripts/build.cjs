const fs = require("node:fs");
const path = require("node:path");
const root = path.join(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, "src", file), "utf8");
let html = read("index.html").replace("/* INLINE_STYLES */", () => read("styles.css"));
html = html.replace("INLINE_AERIAL", fs.readFileSync(path.join(root, "src", "drenthe-2025.webp")).toString("base64"));
html = html.replace("INLINE_ROADS", fs.readFileSync(path.join(root, "src", "drenthe-roads.webp")).toString("base64"));
for (const name of ["map-data", "core", "app"]) {
  html = html.replace(`/* INLINE_${name.toUpperCase().replace("-", "_")} */`, () => read(`${name}.js`));
}
fs.writeFileSync(path.join(root, "speel.html"), html);
console.log(`Built speel.html (${Math.round(Buffer.byteLength(html) / 1024)} KB, no network dependencies)`);
