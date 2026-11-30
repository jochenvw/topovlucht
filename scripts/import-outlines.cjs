// Usage: node scripts/import-outlines.cjs nederland_provincies.geojson
// Source: https://github.com/DataLabEmmen/public-files (nederland_provincies.geojson).
const fs = require("node:fs");
const path = require("node:path");

const toSegment = ([x, y], [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
// Douglas–Peucker, tuned to game resolution.
function simplify(points, tolerance = 0.0007) {
  if (points.length <= 2) return points;
  let far = 0, index = 0;
  points.slice(1, -1).forEach((p, i) => {
    const d = toSegment(p, points[0], points.at(-1));
    if (d > far) [far, index] = [d, i + 1];
  });
  return far > tolerance
    ? [...simplify(points.slice(0, index + 1), tolerance).slice(0, -1), ...simplify(points.slice(index), tolerance)]
    : [points[0], points.at(-1)];
}

const { features } = JSON.parse(fs.readFileSync(process.argv[2], "utf8").replace(/^\uFEFF/, ""));
const outlines = features.map(({ properties: { pvnaam }, geometry }) => ({
  name: pvnaam === "Fryslân" ? "Friesland" : pvnaam,
  polygons: geometry.coordinates.map(polygon => polygon.map(ring => simplify(ring))),
}));
fs.writeFileSync(path.join(__dirname, "..", "src", "outlines.js"),
  "// Simplified Dutch province outlines: DataLabEmmen/public-files, nederland_provincies.geojson.\n" +
  `globalThis.OUTLINES = ${JSON.stringify(outlines)};\n`);
console.log(`Imported ${outlines.length} provinces: ${outlines.map(o => o.name).join(", ")}`);
