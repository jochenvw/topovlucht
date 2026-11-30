const fs = require("node:fs");
const path = require("node:path");

// Simplify geographic facts to a resolution appropriate for this game.
function segmentDistance(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function simplify(points, tolerance = 0.0007) {
  if (points.length <= 2) return points;
  let distance = 0, index = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = segmentDistance(points[i], points[0], points.at(-1));
    if (d > distance) { distance = d; index = i; }
  }
  return distance > tolerance
    ? [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)]
    : [points[0], points.at(-1)];
}
const source = JSON.parse(fs.readFileSync(process.argv[2], "utf8").replace(/^\uFEFF/, ""));
const names = ["Drenthe", "Groningen", "Fryslân", "Overijssel", "Flevoland", "Gelderland"];
const provinces = source.features.filter(f => names.includes(f.properties.pvnaam)).map(f => ({
  name: f.properties.pvnaam === "Fryslân" ? "Friesland" : f.properties.pvnaam,
  polygons: f.geometry.coordinates.map(polygon => polygon.map(ring => simplify(ring)))
}));
fs.mkdirSync(path.join(__dirname, "..", "src"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "..", "src", "map-data.js"),
  "// Simplified province outlines: DataLabEmmen/public-files, nederland_provincies.geojson.\n" +
  "globalThis.PROVINCES = " + JSON.stringify(provinces) + ";\n");
