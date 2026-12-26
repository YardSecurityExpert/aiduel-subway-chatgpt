import http from "node:http";
import fs from "node:fs";
import { execFile, spawn } from "node:child_process";
import { promisify } from "node:util";
import gtfs from "gtfs-realtime-bindings";
import { gzipSync } from "node:zlib";
const run = promisify(execFile),
  now = () => Date.now() / 1000;
let trips = JSON.parse(fs.readFileSync("trips.json"));
async function refresh() {
  if (Date.now() - fs.statSync("trips.json").mtimeMs < 86400000) return;
  const dir = fs.mkdtempSync("./pid-");
  try {
    await run("curl", [
      "-fsSL",
      "--max-time",
      "90",
      "https://data.pid.cz/PID_GTFS.zip",
      "-o",
      dir + "/feed.zip",
    ]);
    await run("python3", ["extract.py", dir + "/feed.zip", dir]);
    const next = JSON.parse(fs.readFileSync(dir + "/trips.json"));
    if (Object.keys(next).length > 100) {
      fs.renameSync(dir + "/trips.json", "trips.json");
      trips = next;
    }
  } catch (e) {
    console.warn("PID timetable refresh unavailable:", e.message);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
refresh();
setInterval(refresh, 3600000);
let cache, pending;
async function feed(type) {
  const { stdout } = await run(
    "curl",
    [
      "-fsSL",
      "--max-time",
      "10",
      "https://api.golemio.cz/v2/vehiclepositions/gtfsrt/" + type + ".pb",
    ],
    { encoding: "buffer", maxBuffer: 16000000 },
  );
  const f = gtfs.transit_realtime.FeedMessage.decode(stdout).toJSON();
  if (!Number(f.header.timestamp)) throw Error("Missing timestamp");
  if (f.header.incrementality === "DIFFERENTIAL") throw Error("Partial feed");
  return {
    time: Number(f.header.timestamp),
    rows: (f.entity || [])
      .map((e) => e.vehicle || e.tripUpdate)
      .filter((v) => /^L99[123]$/.test(v?.trip?.routeId)),
  };
}
const fresh = (t) => now() - t < 120 && now() - t >= -10;
const key = (v) => v.trip.startDate + "-" + v.trip.tripId;
async function fetchLive() {
  const [p, u] = await Promise.all([
    feed("vehicle_positions"),
    feed("trip_updates").catch(() => null),
  ]);
  const updates = new Map(
    u && fresh(u.time)
      ? u.rows
          .filter((v) => fresh(v.timestamp || u.time))
          .map((v) => [key(v), v])
      : [],
  );
  const trains = [];
  for (const v of p.rows) {
    const t = v.trip,
      a = trips[t.tripId],
      update = updates.get(key(v));
    if (
      !fresh(v.timestamp) ||
      !v.position ||
      update?.trip.scheduleRelationship === "CANCELED"
    )
      continue;
    const delays = Object.fromEntries(
      (update?.stopTimeUpdate || []).map((s) => [
        s.stopSequence,
        s.arrival?.delay ?? s.departure?.delay,
      ]),
    );
    const departures = Object.fromEntries(
      (update?.stopTimeUpdate || []).map((s) => [
        s.stopSequence,
        s.departure?.delay ?? s.arrival?.delay,
      ]),
    );
    trains.push({
      departures,
      id: v.vehicle?.id || key(v),
      trip: t.tripId,
      line: "ABC"[t.routeId.at(-1) - 1],
      lat: v.position.latitude,
      lon: v.position.longitude,
      bearing: v.position.bearing,
      time: +v.timestamp,
      seq: v.currentStopSequence,
      head: a?.[1],
      schedule: a?.slice(2),
      delays,
      delay: update?.delay,
      updated: +(update?.timestamp || u?.time),
    });
  }
  return (cache = {
    time: p.time,
    trains,
    removed: p.rows.length - trains.length,
    updates: !!u && fresh(u.time),
    at: now(),
  });
}
const assets = {};
for (let file of [
  "index.html",
  "app.js",
  "models.js",
  "style.css",
  "network.json",
  "map.json",
  "three.module.js",
  "three.core.js",
  "RoundedBoxGeometry.js",
]) {
  let path = file.startsWith("three.")
    ? "node_modules/three/build/"
    : file.endsWith("Geometry.js")
      ? "node_modules/three/examples/jsm/geometries/"
      : "public/";
  assets["/" + file] = path + file;
}
assets["/BufferGeometryUtils.js"] = "node_modules/three/examples/jsm/utils/BufferGeometryUtils.js";
const port = Number(process.env.PORT || 4173);
http
  .createServer(async (req, res) => {
    const url = req.url.split("?")[0];
    if (url === "/live") {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Type", "application/json");
      try {
        if (!cache || now() - cache.at > 10)
          await (pending ??= fetchLive().finally(() => (pending = null)));
        res.end(JSON.stringify(cache));
      } catch {
        res.end(JSON.stringify({ error: true }));
      }
      return;
    }
    const file = assets[url === "/" ? "/index.html" : url];
    if (!file || !fs.existsSync(file)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader(
      "Content-Type",
      {
        js: "text/javascript",
        css: "text/css",
        json: "application/json",
        html: "text/html",
      }[file.split(".").pop()] + "; charset=utf-8",
    );
    if (url === "/map.json") {
      res.setHeader("Content-Encoding", "gzip");
      res.end(map);
    } else fs.createReadStream(file).pipe(res);
  })
  .listen(port, "127.0.0.1", () => {
    let url = "http://127.0.0.1:" + port;
    console.log(url);
    if (!process.env.NO_OPEN) spawn("open", ["-a", "Google Chrome", url]);
  });
const map = gzipSync(fs.readFileSync("public/map.json"));
