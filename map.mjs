import { VectorTile } from "@mapbox/vector-tile";
import { PbfReader } from "pbf";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const url = JSON.parse(
  execFileSync("curl", ["-fsSL", "https://tiles.openfreemap.org/planet"]),
).tiles[0];
const x0 = (14.43 / 360) * 8192 + 4096,
  y0 = 4096 - (4096 * Math.asinh(Math.tan((50.08 * Math.PI) / 180))) / Math.PI;
let data = [[], [], [], [], []];
for (let i = Math.floor(x0) - 6; i <= x0 + 6; i++)
  for (let j = Math.floor(y0) - 5; j <= y0 + 5; j++) {
    let f = "/tmp/pt-" + url.split("/")[4] + "-" + i + "-" + j;
    if (!fs.existsSync(f))
      execFileSync("curl", [
        "--compressed",
        "--retry",
        "3",
        "-fsSL",
        url.replace("{z}", 13).replace("{x}", i).replace("{y}", j),
        "-o",
        f,
      ]);
    let t = new VectorTile(new PbfReader(fs.readFileSync(f)));
    for (let key of ["water", "transportation", "landcover", "building"]) {
      let l = t.layers[key];
      if (!l) continue;
      for (let k = 0; k < l.length; k++) {
        let a = l.feature(k),
          c = a.properties.class;
        let n =
          key == "water"
            ? 4
            : key == "landcover"
              ? 0
              : key == "building"
                ? 1
                : [
                      "motorway",
                      "primary",
                      "trunk",
                      "secondary",
                      "tertiary",
                    ].includes(c)
                  ? 3
                  : 2;
        for (let p of a.loadGeometry())
          data[n].push(
            p.flatMap((v) => [
              Math.round((i + v.x / l.extent - x0) * 3139),
              Math.round((j + v.y / l.extent - y0) * 3139),
            ]),
          );
      }
    }
  }
console.log(data.map((l) => l.length));
fs.writeFileSync("public/map.json", JSON.stringify(data));
