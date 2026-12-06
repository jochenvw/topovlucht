// Loads every playable area from src/provinces/<id>/: province.json plus its outlines.json.
const fs = require("node:fs");
const path = require("node:path");

const dir = path.join(__dirname, "..", "src", "provinces");
const read = (id, file) => JSON.parse(fs.readFileSync(path.join(dir, id, file), "utf8"));

module.exports = { dir };
module.exports.load = () => fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(({ name: id }) => {
  const def = read(id, "province.json");
  if (def.id !== id) throw new Error(`src/provinces/${id}/province.json has id "${def.id}"; it must match its folder`);
  return { ...def, outlines: read(id, "outlines.json") };
});
// The image file for one map layer, e.g. src/provinces/spain/roads.webp.
module.exports.layerFile = (id, layer) =>
  ["webp", "svg"].map(ext => path.join(dir, id, `${layer}.${ext}`)).find(file => fs.existsSync(file));
