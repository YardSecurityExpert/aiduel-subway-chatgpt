import * as T from "three";
import { stock, tunnel } from "./models.js";
const $ = (s) => document.querySelector(s),
  V = T.Vector3,
  clamp = T.MathUtils.clamp,
  now = () => Date.now() / 1000;
const icons = {
  info: "M12 11v6 M12 7v.3 M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0",
  close: "M6 6l12 12M6 18L18 6",
  layers: "M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5",
  fit: "M9 4H4v5 M15 4h5v5 M4 15v5h5 M15 20h5v-5",
  plus: "M5 12h14 M12 5v14",
  minus: "M5 12h14",
  camera:
    "M3 8l5 0 2-3h4l2 3h5v12H3z M15.5 14a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
  train:
    "M5 15V6q0-3 3-3h8q3 0 3 3v9q0 3-3 3H8q-3 0-3-3 M5 11h14 M12 4v7 M8 14.5h.2 M16 14.5h.2 M9 18l-3 3 M15 18l3 3",
};
const icon = (k) =>
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  icons[k] +
  '"/></svg>';
document
  .querySelectorAll("[data-icon]")
  .forEach((b) => (b.innerHTML = icon(b.dataset.icon) + b.innerHTML));
const colors = { A: "#17e59a", B: "#ffbb32", C: "#ff4659" },
  badge = (l) =>
    '<span class="badge" style="--line:' + colors[l] + '">' + l + "</span>";
const net = await fetch("/network.json").then((r) => r.json()),
  lines = Object.keys(net);
const point = (lat, lon) =>
  new V((lon - 14.43) * 71445, 0, (50.08 - lat) * 111230);
let scale = 1;
for (let l of lines) {
  let n = net[l],
    d = 0;
  n.points = n.path.map((p) => point(...p));
  n.ds = n.points.map((p, i) => (i ? (d += p.distanceTo(n.points[i - 1])) : 0));
  n.total = d;
  n.st = n.stops.map(([i, name, depth, loc]) => ({
    l,
    name,
    depth,
    d: n.ds[i],
    p: point(...loc),
    estimate: name === "Budějovická",
  }));
  n.dict = Object.fromEntries(n.st.map((s) => [s.name, s]));
  $("#filters").insertAdjacentHTML(
    "beforeend",
    '<button id="' +
      l +
      '" title="Line ' +
      l +
      '">' +
      badge(l) +
      "<b>–</b></button>",
  );
}
for (let l of lines) {
  let group = document.createElement("optgroup");
  group.label = "Line " + l;
  for (let s of net[l].st)
    group.append(
      new Option(
        s.name + " · " + s.depth + " m" + (s.estimate ? " est." : ""),
        l + s.name,
      ),
    );
  $("#stations").append(group);
}
$("#stations").onchange = (e) => {
  const value = e.target.value;
  if (!value) return;
  const l = value[0];
  if (!visible(l)) $("#" + l).click();
  clear();
  station = net[l].dict[value.slice(1)];
  center.copy(station.p);
  targetDist = 2400;
  details();
  $("#settings").hidden = true;
  e.target.value = "";
};
function elevations() {
  for (let n of Object.values(net)) {
    let j = 1;
    n.points.forEach((p, i) => {
      let d = n.ds[i];
      while (j < n.st.length - 1 && d > n.st[j].d) j++;
      let a = n.st[j - 1],
        b = n.st[j];
      p.y =
        -scale *
        T.MathUtils.lerp(
          a.depth,
          b.depth,
          clamp((d - a.d) / (b.d - a.d), 0, 1),
        );
    });
    n.st.forEach((s) => (s.p.y = -scale * s.depth));
  }
}
elevations();
function pos(l, d, offset = 0) {
  const n = net[l],
    a = n.ds;
  let i = 0,
    j = a.length - 1;
  while (j - i > 1) {
    let k = (i + j) >> 1;
    if (a[k] > d) j = k;
    else i = k;
  }
  let p = n.points[i],
    q = n.points[j],
    len = a[j] - a[i] || 1;
  let v = p.clone().lerp(q, (d - a[i]) / len);
  v.x -= ((q.z - p.z) * offset) / len;
  v.z += ((q.x - p.x) * offset) / len;
  return v;
}
function match(t) {
  const n = net[t.line],
    v = point(t.lat, t.lon);
  let error = Infinity,
    d = 0,
    dir = 1;
  for (let i = 1; i < n.points.length; i++) {
    let p = n.points[i - 1],
      q = n.points[i],
      x = q.x - p.x,
      z = q.z - p.z;
    const f = clamp(
      ((v.x - p.x) * x + (v.z - p.z) * z) / (x * x + z * z || 1),
      0,
      1,
    );
    let e = Math.hypot(v.x - p.x - f * x, v.z - p.z - f * z);
    if (e < error) {
      error = e;
      d = T.MathUtils.lerp(n.ds[i - 1], n.ds[i], f);
      let b = (t.bearing * Math.PI) / 180;
      dir = x * Math.sin(b) - z * Math.cos(b) > 0 ? 1 : -1;
    }
  }
  // Reports on reversing sidings can be outside the passenger shape.
  let extension = false;
  if ((d === 0 || Math.abs(n.total - d) < 0.01) && error > 35) {
    extension = true;
    d = d === 0 ? -error : n.total + error;
  }
  let stops = (t.schedule || [])
    .map(([name, a, b], i) => ({ name, a, b, d: n.dict[name]?.d, seq: i + 1 }))
    .filter((s) => s.d != null);
  if (stops.length > 1) dir = Math.sign(stops.at(-1).d - stops[0].d) || dir;
  else
    stops = (dir > 0 ? n.st : n.st.slice().reverse()).map((s, i) => ({
      ...s,
      seq: i + 1,
    }));
  return { ...t, extension, stops, dir, d, report: d, error };
}
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Prague",
  timeStyle: "medium",
});
function prediction(t) {
  if (t.extension) return t.report;
  let i = t.stops.findIndex((s) => (s.d - t.report) * t.dir > 20),
    b = t.stops[i],
    a = t.stops[i - 1];
  if (!a || !b) return t.report;
  const duration = b.a - a.b || Math.abs(b.d - a.d) / 13;
  let elapsed = clamp(now() - t.time, 0, 60);
  if (Math.abs(a.d - t.report) < 25) {
    const seconds = clock
      .format(t.time * 1000)
      .split(":")
      .reduce((n, x) => n * 60 + Number(x), 0);
    const delay = t.departures?.[a.seq] ?? t.delays[a.seq];
    if (!a.b || !Number.isFinite(delay) || now() - t.updated >= 120)
      return t.report;
    elapsed = clamp(
      elapsed +
        seconds +
        (a.b >= 86400 && seconds < 14400 ? 86400 : 0) -
        a.b -
        delay,
      0,
      elapsed,
    );
  }
  return (
    t.report +
    t.dir *
      Math.min(
        Math.abs(b.d - t.report),
        elapsed * clamp(Math.abs(b.d - a.d) / duration, 3, 21),
      )
  );
}
let trains = [],
  feed = {},
  filter = "all",
  selected,
  station,
  riding = false,
  choose = false,
  failed = false;
const visible = (l) => filter === "all" || filter === l;
async function poll() {
  try {
    const f = await fetch("/live", { signal: AbortSignal.timeout(13000) }).then(
      (r) => r.json(),
    );
    if (f.error) throw Error();
    failed = false;
    feed = f;
    trains = f.trains
      .map(match)
      .filter((t) => t.error < 1500)
      .map((t) => {
        const old = trains.find((v) => v.trip === t.trip);
        if (
          old &&
          old.time === t.time &&
          old.lat === t.lat &&
          old.lon === t.lon
        )
          return Object.assign(old, {
            updated: t.updated,
            delays: t.delays,
            delay: t.delay,
            departures: t.departures,
          });
        const dest = prediction(t);
        t.d = old && Math.abs(old.d - dest) < 1000 ? old.d : dest;
        t.delta = t.d - dest;
        t.start = now();
        t.offset = new V();
        if (t.extension) {
          const v = point(t.lat, t.lon),
            p = pos(t.line, t.report, t.dir * 2.65);
          v.y = p.y;
          t.offset.copy(v).sub(p);
        }
        t.previous = old?.shift?.clone() || t.offset;
        return t;
      });
  } catch {
    failed = true;
  }
  health();
}
function health() {
  const age = Math.floor(now() - feed.time),
    stale = age >= 120 || age < -10;
  trains = trains.filter((t) => !stale && now() - t.time < 120);
  if (selected && !current()) clear();
  let count = trains.length,
    off = feed.trains?.length - count + (feed.removed || 0);
  $("#status").classList.toggle("live", !!count && !failed);
  $("#state").textContent = failed
    ? "Feed offline"
    : stale
      ? "Stale feed"
      : count
        ? "Live · " + count + " trains"
        : feed.time
          ? "No reports"
          : "Connecting";
  $("time").textContent = clock.format(new Date());
  $("#health").textContent = feed.time
    ? "Last position feed " +
      age +
      " s ago. " +
      count +
      " fresh trains. " +
      (feed.updates ? "Trip updates received." : "Trip updates unavailable.")
    : "No feed received.";
  $("#notice").textContent = failed
    ? count
      ? "Refresh failed · showing last fresh reports"
      : "Live positions unavailable"
    : stale
      ? "Position feed over two minutes old · trains hidden"
      : !count && feed.time
        ? "No recent metro positions available"
        : choose
          ? "Click a train to ride along"
          : off
            ? off +
              " stale or unmatched report" +
              (off === 1 ? "" : "s") +
              " hidden"
            : "";
  for (let l of ["all", ...lines])
    $("#" + l + " b").textContent =
      l === "all" ? count : trains.filter((t) => t.line === l).length;
  if (selected) details();
}
poll();
setInterval(poll, 15000);
setInterval(health, 1000);
const renderer = new T.WebGLRenderer({ canvas: $("#world"), antialias: true }),
  scene = new T.Scene(),
  camera = new T.PerspectiveCamera(36, 1, 0.2, 85000);
scene.background = new T.Color(0x080f1c);
scene.add(new T.HemisphereLight(0xe4f0ff, 0x697599, 1.35));
const sun = new T.DirectionalLight(0xfff0db, 1.85);
sun.position.set(6, 9, 4);
scene.add(sun);
const map = new T.Group();
scene.add(map);
async function cityMap() {
  const layers = await fetch("/map.json").then((r) => r.json());
  const tile = document.createElement("canvas"),
    c = tile.getContext("2d");
  tile.width = tile.height = 6144;
  c.translate(3072, 3072);
  c.scale(6144 / 36000, 6144 / 36000);
  c.fillStyle = "#0c1523";
  c.fillRect(-18000, -18000, 36000, 36000);
  c.lineJoin = c.lineCap = "round";
  for (let i of [0, 1, 2, 3, 4]) {
    c.strokeStyle = c.fillStyle = [
      "#101e29",
      "#1d2b3c",
      "#26364b",
      "#35485e",
      "#092e50",
    ][i];
    c.lineWidth = i === 3 ? 10 : 4;
    for (let p of layers[i]) {
      c.beginPath();
      for (let j = 0; j < p.length; j += 2) c.lineTo(p[j], p[j + 1]);
      if (i === 2 || i === 3) c.stroke();
      else c.fill();
      if (i === 4) {
        c.strokeStyle = "#174567";
        c.stroke();
      }
    }
  }
  const tex = new T.CanvasTexture(tile);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const ground = new T.Mesh(
    new T.PlaneGeometry(36000, 36000),
    new T.MeshBasicMaterial({ map: tex }),
  );
  ground.rotation.x = -Math.PI / 2;
  map.add(ground);
  const vertices = [],
    colors = [];
  for (let p of layers[1]) {
    if (Math.abs(p[0]) > 13000 || Math.abs(p[1]) > 9500 || p.length < 8)
      continue;
    const h = 12 + Math.abs(p[0] % 35),
      poly = [];
    for (let i = 0; i < p.length - 2; i += 2) {
      let [x, z, u, v] = p.slice(i, i + 4);
      poly.push(new T.Vector2(x, z));
      vertices.push(x, 0, z, x, h, z, u, h, v, x, 0, z, u, h, v, u, 0, v);
      let col = new T.Color((x + z) % 2 ? "#152030" : "#0a1422");
      for (let j = 0; j < 6; j++) colors.push(...col);
    }
    const col = new T.Color(h > 35 ? "#24354a" : "#1c2a3c");
    for (let tri of T.ShapeUtils.triangulateShape(poly, []))
      for (let k of tri) {
        vertices.push(p[k * 2], h, p[k * 2 + 1]);
        colors.push(...col);
      }
  }
  let g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  map.add(
    new T.Mesh(
      g,
      new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
    ),
  );
}
cityMap();
const hud = $("#hud"),
  ctx = hud.getContext("2d");
let w,
  h,
  dpr,
  dist,
  targetDist,
  yaw,
  pitch,
  center = new V(),
  followYaw = 0;
function fit() {
  center.set(70, -15, 540);
  yaw = 0;
  pitch = 0.91;
  targetDist = dist = Math.max(18300, (37700 * h) / w);
}
function resize() {
  w = innerWidth;
  h = innerHeight;
  dpr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  hud.width = w * dpr;
  hud.height = h * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (!riding) fit();
}
resize();
window.onresize = resize;
let hits = [],
  hover,
  mouse = [-1, -1],
  drag;
function screen(p) {
  const q = p.clone().project(camera);
  return [((1 + q.x) * w) / 2, ((1 - q.y) * h) / 2, q.z < 1 && q.z > -1];
}
function current() {
  return trains.find((t) => t.trip === selected);
}
function clear() {
  if (riding) fit();
  riding = choose = false;
  selected = station = null;
  $("aside").hidden = true;
  $("#free").classList.add("active");
  $("#ride").classList.remove("active");
}
function enter(t) {
  if (!t) return;
  riding = true;
  choose = false;
  selected = t.trip;
  station = null;
  yaw = 0;
  pitch = 0.29;
  dist = targetDist = 42;
  followYaw = undefined;
  $("#ride").classList.add("active");
  $("#free").classList.remove("active");
  details();
}
const row = (k, v) => "<p>" + k + "<b>" + v + "</b></p>";
const esc = (v) => String(v).replaceAll("&", "&amp;").replaceAll("<", "&lt;");
function details() {
  const t = current(),
    a = $("aside");
  let content = "",
    action = "";
  if (t) {
    const next = t.stops.find((s) => (s.d - t.d) * t.dir > 15);
    const delay =
      now() - t.updated < 120 ? (t.delays[next?.seq] ?? t.delay) : null;
    content =
      "<h3>" +
      badge(t.line) +
      (t.line === "C" ? "Siemens M1" : "81-71M") +
      "</h3>" +
      row("Direction", esc(t.head || t.stops.at(-1).name)) +
      row("Next station", next?.name || "Terminus") +
      row(
        "Delay",
        delay == null
          ? "Unavailable"
          : delay === 0
            ? "On time"
            : Math.abs(delay) + " s " + (delay > 0 ? "late" : "early"),
      ) +
      row("Position report", Math.floor(now() - t.time) + " s ago");
    if (!t.schedule)
      content += "<p>Direction and stops inferred from track</p>";
    if (!t.extension) content += "<p>Motion estimated since last report</p>";
    if (t.extension) content += "<p>Beyond terminal · estimated track</p>";
    action = riding ? "Exit ride" : "Ride this train";
  } else if (station) {
    content =
      "<h3>" +
      badge(station.l) +
      station.name +
      "</h3>" +
      row(
        "Platform depth",
        station.depth + " m" + (station.estimate ? " · estimated" : ""),
      );
    action = "Zoom to station";
  } else return;
  a.hidden = false;
  if (!a.children.length)
    a.innerHTML =
      '<button class="close">' +
      icon("close") +
      '</button><div></div><button class="action"></button>';
  a.querySelector("div").innerHTML = content;
  a.querySelector(".action").textContent = action;
  a.querySelector(".close").onclick = clear;
  a.querySelector(".action").onclick = () => {
    if (t) riding ? clear() : enter(t);
    else {
      center.copy(station.p);
      targetDist = 1050;
    }
  };
}
for (let l of ["all", ...lines])
  $("#" + l).onclick = () => {
    clear();
    filter = l;
    for (let k of ["all", ...lines])
      $("#" + k).classList.toggle("active", k === l);
  };
$("#home").onclick = () => {
  clear();
  fit();
};
$("#free").onclick = clear;
$("#ride").onclick = () => {
  if (riding) return;
  if (current()) return enter(current());
  clear();
  choose = true;
  $("#ride").classList.add("active");
  $("#free").classList.remove("active");
  health();
};
$("#layers").onclick = () => ($("#settings").hidden = !$("#settings").hidden);
$("#info").onclick = () => $("dialog").showModal();
$("dialog button").onclick = () => $("dialog").close();
$("#scale").onchange = (e) => {
  scale = +e.target.value;
  elevations();
  trackKey = "";
};
$("#north").onclick = () => (yaw = 0);
const keys = new Set();
window.onkeyup = (e) => keys.delete(e.code);
window.onblur = () => keys.clear();
window.onkeydown = (e) => {
  if (!$("dialog").open && e.target.tagName !== "SELECT") keys.add(e.code);
  if (e.key === "Escape") {
    clear();
    $("#settings").hidden = true;
  }
};
function zoom(f, x = w / 2, y = h / 2) {
  const next = clamp(
    targetDist * f,
    9,
    riding ? 540 : Math.max(47000, (43000 * h) / w),
  );
  if (!riding) {
    let a = ((x - w / 2) * 0.65) / h,
      b = ((y - h / 2) * 0.65) / h;
    let k = (targetDist - next) / Math.max(0.35, 1 + b / Math.tan(pitch));
    b /= Math.sin(pitch);
    center.x += k * (a * Math.cos(yaw) + b * Math.sin(yaw));
    center.z += k * (-a * Math.sin(yaw) + b * Math.cos(yaw));
  }
  targetDist = next;
}
$("#plus").onclick = () => zoom(0.65);
$("#minus").onclick = () => zoom(1 / 0.65);
hud.onwheel = (e) => {
  e.preventDefault();
  zoom(Math.exp(clamp(e.deltaY * 0.002, -0.5, 0.5)), e.clientX, e.clientY);
};
hud.oncontextmenu = (e) => e.preventDefault();
hud.onpointerdown = (e) => {
  hud.setPointerCapture(e.pointerId);
  drag = {
    x: e.clientX,
    y: e.clientY,
    m: 0,
    orbit: e.button === 2 || e.shiftKey || riding,
  };
};
hud.onpointermove = (e) => {
  const x = e.clientX,
    y = e.clientY;
  mouse = [x, y];
  if (!drag) return;
  const dx = x - drag.x,
    dy = y - drag.y;
  drag.x = x;
  drag.y = y;
  drag.m += Math.hypot(dx, dy);
  if (drag.orbit) {
    yaw -= dx * 0.006;
    pitch = clamp(pitch + dy * 0.005, 0.055, 1.56);
  } else {
    const k = (0.65 * dist) / h;
    center.x -=
      k * (dx * Math.cos(yaw) + (dy * Math.sin(yaw)) / Math.sin(pitch));
    center.z -=
      k * (-dx * Math.sin(yaw) + (dy * Math.cos(yaw)) / Math.sin(pitch));
  }
};
hud.onpointerup = (e) => {
  const click = drag && drag.m < 5;
  drag = null;
  if (!click || e.button !== 0) return;
  let o = pick(e.clientX, e.clientY);
  if (o?.trip) {
    if (choose || riding) enter(o);
    else {
      station = null;
      selected = o.trip;
      details();
    }
  } else if (o && !riding && !choose) {
    station = o;
    selected = null;
    details();
  } else if (!riding && !choose) clear();
};
function pick(x, y) {
  let best,
    score = Infinity;
  for (const [a, b, r, o] of hits) {
    const d = Math.hypot(a - x, b - y);
    if (d < r && (!choose || o.trip) && d - (o.trip ? 3 : 0) < score) {
      score = d - (o.trip ? 3 : 0);
      best = o;
    }
  }
  return best;
}
let trackKey = "",
  track = new T.Group(),
  fleet = new Map();
scene.add(track);
function rails(l, d) {
  const key = l + Math.floor(d / 180);
  if (key === trackKey) return;
  trackKey = key;
  for (const m of track.children) {
    m.geometry.dispose();
    m.material.dispose();
  }
  track.clear();
  const obj = new T.Object3D();
  function batch(w, y, z, color, arr, lit = false) {
    const mesh = new T.InstancedMesh(
      new T.BoxGeometry(w, y, z),
      lit
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshStandardMaterial({ color, roughness: 0.65 }),
      arr.length,
    );
    arr.forEach(([s, o, h], i) => {
      obj.position.copy(pos(l, s, o));
      obj.position.y += h;
      const v = pos(l, s + 2)
        .sub(pos(l, s - 2))
        .normalize();
      obj.quaternion.setFromUnitVectors(new V(1, 0, 0), v);
      obj.updateMatrix();
      mesh.setMatrixAt(i, obj.matrix);
    });
    track.add(mesh);
  }
  let shell = [],
    bed = [],
    sleepers = [],
    rail = [],
    lights = [],
    posts = [],
    walls = [],
    platforms = [],
    stripe = [];
  for (let i = Math.floor(d / 4) * 4 - 660; i < d + 660; i += 4) {
    bed.push([i, 0, -0.55]);
    shell.push({
      p: pos(l, i),
      q: pos(l, i + 4),
      d: i,
      color: colors[l],
      station: +net[l].st.some((t) => Math.abs(t.d - i) < 54),
    });
    for (let s of [-1, 1]) {
      const near = net[l].st.some((t) => Math.abs(t.d - i) < 54);
      if (near) {
        platforms.push([i, s * 6.4, 0.15]);
        stripe.push([i, s * 4.38, 1.04]);
      } else {
        walls.push([i, s * 8, -0.25]);
      }
      for (let j = 0; j < 5; j++) sleepers.push([i + j * 0.8, s * 2.65, -0.22]);
      for (let r of [-1, 1]) rail.push([i, s * 2.65 + r * 0.718, -0.07]);
    }
  }
  track.add(tunnel(shell));
  batch(4.15, 0.52, 16, 0x263344, bed);
  batch(0.27, 0.18, 2.35, 0x111722, sleepers);
  batch(4.14, 0.16, 0.13, 0x9ca9be, rail);
  batch(4.1, 0.7, 0.5, 0x40516a, walls);
  batch(4.06, 1.7, 4.4, 0x607185, platforms);
  batch(4.1, 0.04, 0.16, colors[l], stripe, true);
  batch(
    4.1,
    0.08,
    0.23,
    colors[l],
    walls.map(([s, o]) => [s, o, 0.14]),
    true,
  );
}
const fog = new T.FogExp2(0x080f1c, 0.004);
function closeup() {
  const close = dist < 650;
  track.visible = close;
  scene.fog = close ? fog : null;
  if (close) {
    let nearest = Infinity,
      line,
      d;
    for (let l of lines)
      if (visible(l))
        net[l].points.forEach((p, i) => {
          let e = p.distanceTo(center);
          if (e < nearest) {
            nearest = e;
            line = l;
            d = net[l].ds[i];
          }
        });
    if (riding) {
      line = current().line;
      d = current().d;
    }
    rails(line, d);
    track.position.copy(riding ? current().shift : new V());
  }
  for (let [k, g] of fleet)
    if (
      !trains.some(
        (t) =>
          t.trip === k &&
          visible(t.line) &&
          t.p.distanceTo(center) < 1050 &&
          dist < 1550,
      )
    ) {
      scene.remove(g);
      fleet.delete(k);
    }
  for (let t of trains) {
    if (
      riding &&
      t !== current() &&
      (t.line !== current().line || current().extension || t.extension)
    ) {
      if (fleet.has(t.trip)) {
        scene.remove(fleet.get(t.trip));
        fleet.delete(t.trip);
      }
      continue;
    }
    if (!visible(t.line) || dist >= 1550 || t.p.distanceTo(center) > 1050)
      continue;
    let g = fleet.get(t.trip);
    if (!g) {
      g = stock(t.line);
      fleet.set(t.trip, g);
      scene.add(g);
    }
    g.children.forEach((car, i) => {
      let d = t.d + (2 - i) * t.dir * (t.line === "C" ? 19.55 : 19.25);
      let a = pos(t.line, d - 8 * t.dir, t.dir * 2.65),
        b = pos(t.line, d + 8 * t.dir, t.dir * 2.65);
      car.position.copy(a).lerp(b, 0.5).add(t.shift);
      car.rotation.order = "YXZ";
      car.rotation.y =
        Math.atan2(a.z - b.z, b.x - a.x) + (i === 4 ? Math.PI : 0);
      car.rotation.z =
        Math.asin((b.y - a.y) / a.distanceTo(b)) * (i === 4 ? -1 : 1);
      let [x, y, v] = screen(car.position);
      if (v) hits.push([x, y, Math.max(14, (3 * h) / dist), t]);
    });
  }
}
function circle(x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}
function rect(x, y, w, h, r, c) {
  ctx.fillStyle = c;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}
const important = [
  "Florenc",
  "Muzeum",
  "Můstek",
  "Anděl",
  "Dejvická",
  "Palmovka",
  "Vyšehrad",
  "Kobylisy",
  "Smíchovské nádraží",
  "Chodov",
  "Karlovo náměstí",
  "Skalka",
  "Ládví",
  "Lužiny",
  "Náměstí Míru",
  "Hlavní nádraží",
];
function overlay() {
  ctx.clearRect(0, 0, w, h);
  const labels = [],
    boxes = [];
  for (let l of lines)
    if (visible(l)) {
      const n = net[l],
        color = colors[l];
      if (dist >= 650) {
        let path = new Path2D(),
          go = false;
        for (let p of n.points) {
          let [x, y, v] = screen(p);
          if (v) go ? path.lineTo(x, y) : path.moveTo(x, y);
          go = v;
        }
        ctx.lineJoin = ctx.lineCap = "round";
        let k = clamp(26000 / dist, 0.85, 2);
        for (let [width, c] of [
          [19, color + "12"],
          [11, color + "28"],
          [6, "#090e19"],
          [4.4, color],
          [1.2, "#ffffff60"],
        ]) {
          ctx.lineWidth = width * k;
          ctx.strokeStyle = c;
          ctx.stroke(path);
        }
      }
      for (let s of n.st) {
        const [x, y, v] = screen(s.p);
        if (!v || x < 0 || y < 0 || x > w || y > h || dist < 350) continue;
        const terminal = s === n.st[0] || s === n.st.at(-1),
          rank = important.indexOf(s.name);
        let r = terminal ? 7 : rank >= 0 && rank < 3 ? 6 : 4.2;
        if (hover === s || station === s) r += 3;
        circle(x, y, r + 2, "#08101a");
        circle(x, y, r, color);
        circle(x, y, r - 1.6, "#fcffff");
        hits.push([x, y, r + 6, s]);
        labels.push({
          s,
          x,
          y,
          terminal,
          rank: terminal ? -1 : rank < 0 ? 100 : rank,
        });
        boxes.push([x - 6, y - 6, x + 6, y + 6]);
      }
    }
  for (let t of trains)
    if (visible(t.line) && dist >= 650) {
      let [x, y, v] = screen(t.p);
      if (!v || x < 0 || x > w || y < 0 || y > h) continue;
      let [a, b] = screen(
          pos(t.line, t.d + 30 * t.dir, t.dir * 2.65).add(t.shift),
        ),
        color = colors[t.line];
      let k =
        t.trip === hover?.trip || t === current()
          ? 1.35
          : dist < 10000
            ? 1.12
            : 1;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(b - y, a - x));
      ctx.scale(k, k);
      ctx.shadowBlur = 10;
      ctx.shadowColor = color;
      rect(-10, -5.5, 20, 11, 5, "#030815");
      ctx.shadowBlur = 0;
      rect(-9, -4.5, 18, 9, 4, color);
      ctx.fillStyle = "#101523";
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(0, -3.3);
      ctx.lineTo(0, 3.3);
      ctx.fill();
      rect(-6, -2, 4, 4, 1, "#ffffffef");
      ctx.restore();
      hits.push([x, y, 12 * k, t]);
      boxes.push([x - 10, y - 7, x + 10, y + 7]);
    }
  let used = new Set();
  for (let { s, x, y, terminal, rank } of labels.sort(
    (a, b) => a.rank - b.rank,
  )) {
    if (
      (!$("#names").checked && !$("#depth").checked) ||
      (used.has(s.name) && !$("#depth").checked)
    )
      continue;
    if (dist > 16000 && rank >= 100 && filter === "all" && !$("#depth").checked)
      continue;
    const size = terminal ? 15 : dist < 12000 ? 14 : 13;
    ctx.font =
      (terminal ? "650 " : "500 ") + size + "px -apple-system, sans-serif";
    const label =
      ($("#names").checked ? s.name : "") +
      ($("#depth").checked
        ? "  " + s.depth + " m" + (s.estimate ? " est." : "")
        : "");
    let width = ctx.measureText(label).width + (terminal ? 27 : 0),
      ht = terminal ? 24 : 17;
    let options = [
      [0, -25],
      [0, 26],
      [width / 2 + 15, 0],
      [-width / 2 - 15, 0],
      [width / 2 + 10, -21],
      [-width / 2 - 10, 23],
      [0, -39],
      [0, 40],
    ];
    if (["Háje", "Depo Hostivař", "Anděl", "Muzeum"].includes(s.name))
      options.unshift([0, 28]);
    if (s.name === "Letňany") options.unshift([0, -45], [35, -34]);
    if (s.name === "Zličín") options.unshift([-15, -35], [-18, 38]);
    if (s.name === "Nemocnice Motol") options.unshift([-width / 2 - 15, 0]);
    for (let [dx, dy] of options) {
      let left = x + dx - width / 2,
        top = y + dy - ht / 2,
        right = left + width,
        bottom = top + ht;
      if (
        left < 6 ||
        right > w - 6 ||
        top < 6 ||
        bottom > h - 9 ||
        boxes.some(
          ([a, b, c, d]) =>
            left < c + 4 && right > a - 4 && top < d + 3 && bottom > b - 3,
        )
      )
        continue;
      boxes.push([left, top, right, bottom]);
      used.add(s.name);
      ctx.textBaseline = "middle";
      if (terminal) {
        rect(left, top + 2, 20, 20, 5, colors[s.l]);
        ctx.fillStyle = "#071420";
        ctx.fillText(s.l, left + 5, top + 12);
        left += 26;
      }
      ctx.strokeStyle = "#060b15ee";
      ctx.lineWidth = 4;
      ctx.strokeText(label, left, y + dy);
      ctx.fillStyle = terminal ? "#fff" : "#c6d2e2";
      ctx.fillText(label, left, y + dy);
      hits.push([(left + right) / 2, y + dy, 10, s]);
      break;
    }
  }
}
let last = now();
function frame() {
  const dt = Math.min(0.1, now() - last);
  last = now();
  if (
    trains.length &&
    (last - feed.time >= 120 || trains.some((t) => last - t.time >= 120))
  )
    health();
  hits = [];
  for (let t of trains) {
    const f = clamp((last - t.start) / 10, 0, 1);
    t.d = prediction(t) + t.delta * (1 - f * f * (3 - 2 * f));
    t.p = pos(t.line, t.d, t.dir * 2.65);
    t.shift = t.previous.clone().lerp(t.offset, f * f * (3 - 2 * f));
    t.p.add(t.shift);
  }
  dist += (targetDist - dist) * (1 - Math.exp(-dt * 10));
  let angle = yaw;
  if (!riding && keys.size) {
    let k = dist * dt * 0.56,
      x = keys.has("KeyD") - keys.has("KeyA"),
      z = keys.has("KeyS") - keys.has("KeyW");
    center.x += k * (x * Math.cos(yaw) + z * Math.sin(yaw));
    center.z += k * (-x * Math.sin(yaw) + z * Math.cos(yaw));
    center.y += k * (keys.has("KeyE") - keys.has("KeyQ"));
  }
  if (riding) {
    let t = current(),
      p = pos(t.line, t.d + 38 * t.dir, t.dir * 2.65).add(t.shift),
      v = pos(t.line, t.d + 56 * t.dir).sub(pos(t.line, t.d + 18 * t.dir));
    center.copy(p);
    center.y += 1.75;
    let a = Math.atan2(v.x, v.z) + 0.68;
    if (followYaw == null) followYaw = a;
    followYaw +=
      Math.atan2(Math.sin(a - followYaw), Math.cos(a - followYaw)) *
      (1 - Math.exp(-dt * 5));
    angle += followYaw;
  }
  camera.position
    .set(
      Math.sin(angle) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(angle) * Math.cos(pitch),
    )
    .multiplyScalar(dist)
    .add(center);
  camera.far = Math.max(85000, dist * 2);
  camera.near = Math.max(0.12, dist * 0.001);
  camera.updateProjectionMatrix();
  camera.lookAt(center);
  camera.updateMatrixWorld();
  $("#north svg").style.transform = "rotate(" + -angle + "rad)";
  map.visible = $("#city").checked && dist > 650;
  closeup();
  renderer.render(scene, camera);
  overlay();
  hover = drag ? null : pick(...mouse);
  hud.style.cursor = drag ? "grabbing" : hover ? "pointer" : "grab";
  const tip = $("#tip");
  tip.textContent =
    hover && !riding
      ? hover.trip
        ? hover.line + "  →  " + (hover.head || hover.stops.at(-1).name)
        : hover.name +
          " · " +
          hover.depth +
          " m" +
          (hover.estimate ? " estimated" : "")
      : "";
  tip.style.left = clamp(mouse[0] + 14, 6, w - tip.offsetWidth - 6) + "px";
  tip.style.top = Math.max(8, mouse[1] - 45) + "px";
  requestAnimationFrame(frame);
}
frame();
