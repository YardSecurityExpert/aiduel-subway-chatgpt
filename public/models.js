import * as T from "three";
import { RoundedBoxGeometry } from "./RoundedBoxGeometry.js";
import { mergeGeometries } from "./BufferGeometryUtils.js";
const paint = new T.MeshStandardMaterial({
  vertexColors: true,
  metalness: 0.28,
  roughness: 0.43,
});
const luminous = new T.MeshBasicMaterial({ vertexColors: true });
const cache = {};
function carriage(m, kind) {
  const key = m + ":" + kind;
  if (cache[key]) return cache[key].clone();
  const group = new T.Group(),
    parts = [[], []],
    cab = kind !== 0,
    L = m ? 19.1 : 18.8;
  function add(g, x, y, z, c, lit = false, rx = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed();
    g.rotateX(rx);
    g.rotateZ(rz);
    g.translate(x, y, z);
    let color = new T.Color(c),
      a = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) color.toArray(a, i);
    g.setAttribute("color", new T.BufferAttribute(a, 3));
    parts[+lit].push(g);
  }
  function box(x, y, z, w, h, d, c, r = 0, lit = false, tilt = 0) {
    add(
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      x,
      y,
      z,
      c,
      lit,
      0,
      tilt,
    );
  }
  const silver = 0xd4d8dc,
    red = 0xe11729,
    black = 0x101822,
    steel = 0x536171;
  box(0, 2.25, 0, L, 2.92, 2.7, silver, m ? 0.36 : 0.2);
  box(0, 0.88, 0, L - 0.35, 0.4, 2.54, steel, 0.1);
  box(0, 0.48, 0, 8.7, 0.58, 2.1, black, 0.05);
  box(0, 3.69, 0, L - 1, 0.15, 2.15, steel, 0.07);
  for (let x of [-6.4, 6.4]) {
    box(x, 0.57, 0, 3.4, 0.46, 2.15, 0x293340, 0.09);
    box(x, 3.81, 0, 3.8, 0.24, 1.65, 0x8895a4, 0.09);
    for (let i = -7; i <= 7; i++)
      box(x + i * 0.18, 3.94, 0, 0.08, 0.025, 1.28, steel);
    for (let d of [-1, 1])
      for (let s of [-1, 1]) {
        for (let [r, c, o] of [
          [0.41, black, 0.78],
          [0.28, steel, 0.9],
          [0.16, black, 0.95],
        ])
          add(
            new T.CylinderGeometry(r, r, 0.15, 24),
            x + d,
            0.41,
            s * o,
            c,
            false,
            Math.PI / 2,
          );
        box(x, 0.55, s * 1.07, 2.5, 0.18, 0.16, steel, 0.05);
      }
  }
  for (let s of [-1, 1]) {
    const side = (x, y, w, h, c, offset = 0, r = 0, lit = false) =>
      box(x, y, s * (1.34 + offset), w, h, 0.044, c, r, lit);
    side(0, 1.38, L - 0.45, m ? 0.31 : 0.23, red);
    side(0, 2.56, L - 0.47, 1.25, m ? black : 0x9ca6af);
    side(0, 3.29, L - 0.55, m ? 0.14 : 0.24, red);
    if (!m)
      for (let y of [1.01, 1.12, 1.68, 1.78, 1.88])
        side(0, y, L - 0.52, 0.03, 0x8996a3, 0.015);
    function glass(x, w, o) {
      side(x, 2.54, w, 1.14, black, o, 0.02);
      side(x, 2.54, w - 0.105, 1.01, 0x526c78, o + 0.024);
      side(
        x,
        2.67,
        w - 0.14,
        0.68,
        m ? 0xffebc3 : 0xffe6b5,
        o + 0.028,
        0,
        true,
      );
      side(x, 2.96, w - 0.16, 0.045, 0xfffcdf, o + 0.03, 0, true);
      side(x, 2.36, w - 0.14, 0.13, 0x7f847d, o + 0.031);
      side(x, 2.62, 0.038, 0.9, steel, o + 0.04);
    }
    for (let i = 0; i < 4; i++) {
      let x = (i - 1.5) * 4.28 - (cab ? 0.54 : 0);
      side(x, 2.08, 1.62, 2.49, black, 0.03);
      for (let d of [-1, 1]) {
        let a = x + 0.394 * d;
        side(a, 2.09, 0.765, 2.39, m ? red : silver, 0.05);
        if (!m) side(a, 1.38, 0.765, 0.23, red, 0.08);
        glass(a, 0.58, 0.085);
      }
      side(x, 0.91, 1.59, 0.07, 0xc0c8cc, 0.1);
      side(x, 3.4, 0.27, 0.055, 0xffaa44, 0.04, 0, true);
      if (i < 3) for (let d of [-1, 1]) glass(x + 2.14 + d * 0.605, 1.19, 0.03);
    }
    glass(-8.37, 1.04, 0.03);
    if (cab) {
      side(7.84, 2.15, 1.1, 2.32, steel, 0.03);
      glass(7.84, 0.93, 0.055);
      side(8.82, 2.53, 0.81, 1.31, black, 0.035);
    } else glass(8.37, 1.04, 0.03);
  }
  if (cab) {
    let x = L / 2;
    box(x - 0.17, 2.19, 0, 0.84, 2.84, 2.69, m ? red : silver, 0.31);
    box(
      x + 0.19,
      2.65,
      0,
      0.22,
      1.71,
      2.49,
      black,
      0.105,
      false,
      m ? 0.146 : 0.06,
    );
    box(
      x + 0.29,
      2.54,
      0,
      0.09,
      1.14,
      2.23,
      0x223843,
      0.044,
      false,
      m ? 0.146 : 0.06,
    );
    box(x + 0.28, 3.27, 0, 0.08, 0.23, 1.58, black);
    for (let i = 0; i < 22; i++)
      box(
        x + 0.33,
        3.27,
        (i - 11) * 0.057,
        0.025,
        0.055 + (i % 3) * 0.025,
        0.039,
        0xffaf3f,
        0,
        true,
      );
    for (let s of [-1, 1]) {
      box(x + 0.4, 2.31, s * 0.52, 0.034, 0.55, 0.033, black, 0, false, -0.26);
      box(x + 0.25, 1.49, s * 0.9, 0.14, 0.36, 0.61, black, 0.069);
      for (let k of [-1, 1])
        add(
          new T.CylinderGeometry(0.104, 0.104, 0.09, 24),
          x + 0.32,
          1.49,
          s * 0.9 + k * 0.125,
          kind === 1 ? 0xfff9df : 0xff2130,
          true,
          0,
          Math.PI / 2,
        );
    }
    box(x + 0.24, 1.39, 0, 0.1, 0.35, 1.1, m ? red : 0xdb1826, 0.04);
    box(x + 0.26, 0.94, 0, 0.22, 0.21, 2.52, black, 0.085);
    box(x + 0.43, 0.73, 0, 0.58, 0.22, 0.41, steel, 0.045);
  }
  box(-L / 2, 1.99, 0, 0.45, 2, 1.45, black, 0.06);
  parts.forEach((g, i) =>
    group.add(new T.Mesh(mergeGeometries(g), i ? luminous : paint)),
  );
  const shadow = new T.Mesh(
    new T.PlaneGeometry(L, 3.2),
    new T.MeshBasicMaterial({
      color: 0x020407,
      transparent: true,
      opacity: 0.67,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.018;
  group.add(shadow);
  if (kind === 1) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 96;
    const c = canvas.getContext("2d"),
      g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, "#fffaeaff");
    g.addColorStop(0.14, "#fff5cd88");
    g.addColorStop(0.46, "#ffda9525");
    g.addColorStop(1, "#ffca8000");
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 96);
    const glow = new T.SpriteMaterial({
      map: new T.CanvasTexture(canvas),
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    for (let side of [-1, 1]) {
      const light = new T.Sprite(glow);
      light.position.set(L / 2 + 0.43, 1.49, side * 0.9);
      light.scale.set(2.2, 1.6, 1);
      group.add(light);
    }
  }
  cache[key] = group;
  return group.clone();
}
export function stock(line) {
  const group = new T.Group();
  for (let i = 0; i < 5; i++)
    group.add(carriage(line === "C", i === 0 ? 1 : i === 4 ? 2 : 0));
  return group;
}

// An inward-facing shell keeps the near side open for an external camera.
export function tunnel(points) {
  const xyz = [],
    uv = [],
    indices = [];
  for (let i = 0; i < points.length; i++) {
    const { p, q, d, station } = points[i];
    const n = q.clone().sub(p);
    n.y = 0;
    n.normalize();
    for (let j = 0; j <= 40; j++) {
      let a = (Math.PI * j) / 40,
        z = Math.cos(a) * 9.4;
      xyz.push(p.x - n.z * z, p.y + Math.sin(a) * 9.4 - 0.7, p.z + n.x * z);
      uv.push(d, a * 9.4, station);
      let k = i * 41 + j;
      if (i && j) indices.push(k - 42, k - 1, k, k - 42, k, k - 41);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute("param", new T.Float32BufferAttribute(uv, 3));
  g.setIndex(indices);
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    uniforms: { accent: { value: new T.Color(points[0].color) } },
    vertexShader: `
 attribute vec3 param;
 varying vec3 v;
 varying float depth;
 void main(){
 v=param;
 vec4 p=modelViewMatrix*vec4(position,1.);
 depth=-p.z;
 gl_Position=projectionMatrix*p;
 }`,
    fragmentShader: `
 uniform vec3 accent;
 varying vec3 v;
 varying float depth;
 float strip(float x,float width){return 1.-smoothstep(width,width+max(.01,fwidth(x)),abs(x));}
 void main(){
 float x=v.x,y=min(v.y,29.531-v.y);
 float station=smoothstep(.15,.85,v.z);
 float grain=fract(sin(dot(floor(v.xy*34.),vec2(23.4,51.3)))*3856.);
 float section=mod(x+1.5,3.)-1.5;
 float panel=mod(y+.65,1.3)-.65;
 float seam=max(strip(section,.035),strip(panel,.018));
 float rib=strip(section,.18);
 vec3 c=mix(vec3(.026,.037,.055),vec3(.11,.14,.18),station);
 c*=.64+.35*grain+.23*cos(x*2.0944);
 c*=1.-.7*seam-.25*rib;
 float lamp=strip(mod(x+6.,12.)-6.,mix(2.,5.,station));
 float l=abs(y-6.15);
 c+=vec3(.055,.078,.11)*exp(-l*.78)*(.55+.45*cos(x*.524));
 c+=vec3(.67,.87,1.)*lamp*(strip(l,.081)+.34*exp(-l*5.));
 c+=accent*(.5*strip(y-3.15,.095)+.07*exp(-abs(y-3.15)*4.));
 c*=1.-.62*strip(mod(y,.21)-.105,.056)*strip(y-2.1,.42);
 c*=.73+.27*cos(y*.24);
 c=mix(c,vec3(.0024,.0048,.0116),1.-exp(-.000039*depth*depth));
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
  });
  return new T.Mesh(g, material);
}
