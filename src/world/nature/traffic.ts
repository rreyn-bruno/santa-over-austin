import * as THREE from 'three';
import { Builder, type P } from '../../kit/Builder';
import { bulbMaterial } from '../../kit/materials';
import { BEND_PARS, FOG_PARS, patchMaterial, worldUniforms } from '../../kit/shaders';
import { FONT_SIGN } from '../../kit/signs';
import { C, WARM_BULBS } from '../../core/palette';
import { clamp, makeRng, smooth } from '../../core/rng';
import { ROADS, type V2 } from '../layout';
import { BRIDGES, deckY, type Bridge } from './bridges';
import type { WorldCtx } from '../types';

/* ------------ models: face +x. Pure white parts take each car's own paint colour. ------------ */
const PAINT = 0xffffff, GLASS = 0x10151c, TYRE = 0x0e0f11, HEAD = 0xffe3b4, TAIL = 0xd0140f, TRIM = 0x23262b, CHROME = 0x9aa0a6;
const gloss: P = { mat: 'gloss', smooth: true };
/**
 * Pressed-steel body: a run of rounded cross-sections along x. Each is [x, bottom, top, half width at the bottom, half width at the top].
 */
function shell(b: Builder, sec: [number, number, number, number, number][], color: number, p: P) {
  const ring = (s: typeof sec[number]) => { // sill, flank, shoulder, crown and back down the other side
    const [x, y0, y1, w0, w1] = s, h = y1 - y0, r = Math.min(0.16, h * 0.35);
    const half: [number, number][] = [[w0 * 0.92, y0], [w0, y0 + h * 0.2], [w1, y1 - r], [w1 - r * 0.9, y1 - r * 0.12], [w1 * 0.4, y1]];
    return [...half, ...half.slice().reverse().map(([z, y]): [number, number] => [-z, y])].map(([z, y]) => [x, y, z]);
  };
  const v: number[] = [], idx: number[] = [], n = 10, m = sec.length;
  for (const s of sec) for (const q of ring(s)) v.push(...q);
  for (let k = 0; k < m - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = k * n + i, c = k * n + j; idx.push(a, a + n, c, c, a + n, c + n); }
  for (let i = 1; i < n - 1; i++) { const e = (m - 1) * n; idx.push(0, i, i + 1, e, e + i + 1, e + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
  b.mesh(g, color, p); g.dispose();
}
/** Tread and outer face of a tyre, radius 1, face at z = 0 (nobody sees the inside). */
const tyre = new THREE.CylinderGeometry(1, 1, 0.24, 9, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.12), disc = new THREE.CircleGeometry(1, 8), bead = new THREE.OctahedronGeometry(0.06);
const wheels = (b: Builder, xs: number[], r = 0.42, hw = 0.98) => {
  for (const x of xs) for (const s of [-1, 1]) {
    b.mesh(tyre, TYRE, { x, y: r, z: s * (hw + 0.01), s: r, sz: s / r, snow: 0, mat: 'plain' }).mesh(disc, CHROME, { x, y: r, z: s * (hw + 0.02), s: r * 0.6, ry: s > 0 ? 0 : Math.PI, snow: 0, mat: 'metal' });
    b.mesh(disc, TRIM, { x, y: r * 1.02, z: s * hw, s: r * 1.22, ry: s > 0 ? 0 : Math.PI, snow: 0, mat: 'plain' }); // dark of the wheel arch
  }
};
const lampsOn = (b: Builder, xf: number, xr: number, y: number, w: number) => { for (const s of [-1, 1]) b.box(0.10, 0.17, 0.40, HEAD, { x: xf, y, z: s * w, ry: -s * 0.25, glow: 1 }).box(0.10, 0.15, 0.42, TAIL, { x: xr, y: y + 0.08, z: s * w, ry: s * 0.2, glow: 0.8 }); };
/** Netted tree lashed down with twine, trunk toward the front. */
const netTree = (b: Builder, x: number, y: number, r: number, len: number, tilt = 0) => {
  b.push(x, y, 0).pushR(0, 0, 0, 0, 0, tilt);
  b.rod([len * 0.5, 0, 0], [len * 0.62, 0, 0], 0.11, C.bark, { snow: 0 });
  b.rod([len * 0.5, 0, 0], [len * 0.18, 0, 0], r * 0.72, C.pineDark, { r2: r, sides: 7, snow: 0.55, smooth: true, mat: 'needles' }).rod([len * 0.18, 0, 0], [-len * 0.5, 0, 0], r, C.pine, { r2: 0.06, sides: 7, snow: 0.55, smooth: true, mat: 'needles' });
  for (const [k, q] of [[0.2, 1], [-0.16, 0.58]] as const) b.torus(r * q + 0.02, 0.025, 0x9b8c6c, { x: len * k, ry: Math.PI / 2, segs: 8, sides: 3, snow: 0 });
  b.pop().pop();
};
function sedan(b: Builder, tree: boolean) {
  const p: P = { ...gloss, snow: 0.35 };
  shell(b, [[-2.2, 0.42, 0.86, 0.84, 0.70], [-2.05, 0.32, 1.10, 0.95, 0.84], [-1.45, 0.28, 1.20, 1.0, 0.92], [0.9, 0.28, 1.18, 1.0, 0.92], [1.8, 0.30, 1.02, 0.97, 0.84], [2.15, 0.36, 0.84, 0.86, 0.70]], PAINT, p);
  shell(b, [[-1.85, 1.08, 1.20, 0.84, 0.76], [-1.15, 1.08, 1.74, 0.88, 0.64], [0.12, 1.08, 1.78, 0.88, 0.64], [1.12, 1.06, 1.18, 0.86, 0.76]], GLASS, { ...gloss, snow: 0 });
  shell(b, [[-1.28, 1.70, 1.80, 0.64, 0.58], [-0.9, 1.74, 1.87, 0.67, 0.60], [-0.1, 1.74, 1.87, 0.67, 0.60], [0.28, 1.68, 1.78, 0.64, 0.56]], PAINT, { ...gloss, snow: 1 });
  for (const s of [-1, 1]) b.rod([-0.42, 1.14, s * 0.90], [-0.48, 1.76, s * 0.66], 0.045, PAINT, { ...gloss, snow: 0, sides: 4 }).box(0.16, 0.12, 0.16, PAINT, { ...gloss, x: 0.78, y: 1.16, z: s * 0.99, snow: 0.6 });
  b.box(0.10, 0.16, 1.5, TRIM, { x: 2.14, y: 0.40, snow: 0 }).box(0.10, 0.16, 1.5, TRIM, { x: -2.17, y: 0.44, snow: 0 }).box(0.06, 0.13, 0.42, 0xb8b8b0, { x: -2.2, y: 0.62, snow: 0 });
  wheels(b, [-1.36, 1.36]); lampsOn(b, 2.10, -2.16, 0.62, 0.58);
  if (tree) { for (const x of [-0.95, 0.0]) b.box(0.07, 0.10, 1.3, TRIM, { x, y: 1.86, snow: 0 }); netTree(b, -0.45, 2.36, 0.48, 3.6); }
  else b.torus(0.21, 0.065, C.pine, { x: 2.17, y: 0.66, ry: Math.PI / 2, segs: 10, sides: 4, snow: 0.3, mat: 'needles', smooth: true }).sphere(0.06, C.red, { x: 2.24, y: 0.47, detail: 0, snow: 0 });
}
function pickup(b: Builder) {
  const p: P = { ...gloss, snow: 0.35 };
  shell(b, [[-2.6, 0.52, 1.22, 0.94, 0.94], [-2.5, 0.46, 1.32, 1.0, 1.0], [-0.75, 0.42, 1.34, 1.02, 1.0], [0.95, 0.42, 1.36, 1.02, 0.98], [2.2, 0.44, 1.26, 1.0, 0.90], [2.58, 0.52, 1.06, 0.92, 0.80]], PAINT, p);
  b.box(1.72, 0.05, 1.72, 0x17191d, { x: -1.66, y: 1.30, snow: 0.7, mat: 'plain' });
  for (const s of [-1, 1]) b.box(1.86, 0.14, 0.12, PAINT, { ...p, x: -1.66, y: 1.28, z: s * 0.95, snow: 0.9 });
  shell(b, [[-0.80, 1.28, 1.98, 0.94, 0.76], [-0.62, 1.28, 2.10, 0.94, 0.74], [0.42, 1.28, 2.10, 0.94, 0.72], [1.18, 1.28, 1.38, 0.92, 0.80]], GLASS, { ...gloss, snow: 0 });
  shell(b, [[-0.80, 2.00, 2.12, 0.76, 0.68], [-0.5, 2.06, 2.20, 0.78, 0.70], [0.32, 2.06, 2.20, 0.76, 0.68], [0.56, 1.98, 2.10, 0.72, 0.62]], PAINT, { ...gloss, snow: 1 });
  for (const s of [-1, 1]) b.rod([-0.1, 1.32, s * 0.96], [-0.1, 2.08, s * 0.76], 0.06, PAINT, { ...gloss, snow: 0, sides: 4 }).box(0.2, 0.22, 0.16, TRIM, { x: 0.86, y: 1.40, z: s * 1.08, snow: 0.5 });
  b.box(0.12, 0.2, 1.8, CHROME, { x: 2.58, y: 0.5, snow: 0.3, mat: 'metal' }).box(0.12, 0.2, 1.8, CHROME, { x: -2.62, y: 0.5, snow: 0.3, mat: 'metal' }).box(0.05, 0.3, 1.0, TRIM, { x: 2.55, y: 0.74, snow: 0 });
  wheels(b, [-1.62, 1.66], 0.50, 1.02); lampsOn(b, 2.53, -2.58, 0.84, 0.70);
  // bed full of tree and parcels
  netTree(b, -1.75, 1.94, 0.56, 3.3, -0.10);
  b.box(0.5, 0.5, 0.5, C.berry, { x: -1.0, y: 1.35, z: -0.62, snow: 0.4 }).box(0.52, 0.51, 0.09, 0xcdbb98, { x: -1.0, y: 1.35, z: -0.62, snow: 0 }).box(0.42, 0.6, 0.42, 0x8a6f4c, { x: -2.0, y: 1.35, z: 0.66, snow: 0.4 }).box(0.44, 0.61, 0.08, C.berry, { x: -2.0, y: 1.35, z: 0.66, snow: 0 });
}
function bus(b: Builder) {
  const p: P = { ...gloss, snow: 0.5 };
  shell(b, [[-4.5, 0.55, 2.90, 1.10, 0.98], [-4.38, 0.45, 3.02, 1.15, 1.08], [4.30, 0.45, 3.02, 1.15, 1.08], [4.5, 0.55, 2.86, 1.10, 0.98]], PAINT, p);
  b.box(8.7, 0.07, 2.32, 0xd8d2c2, { y: 1.42, snow: 0 }).box(2.0, 0.26, 1.5, 0x8d9094, { x: -2.4, y: 3.0 }).box(1.4, 0.22, 1.3, 0x8d9094, { x: 1.7, y: 3.0 });
  for (const s of [-1, 1]) {
    b.box(8.3, 0.98, 0.04, GLASS, { y: 1.62, z: s * 1.13, snow: 0, mat: 'gloss' });
    for (let i = 0; i < 6; i++) b.pane(1.2, 0.84, i % 3 === 1 ? 0xffe0b0 : 0xffcf90, { x: -3.55 + i * 1.40, y: 1.69, z: s * 1.165, ry: s > 0 ? 0 : Math.PI, glow: 0.30 + 0.03 * ((i * 5) % 4) });
  }
  b.box(0.06, 1.15, 1.9, GLASS, { x: 4.50, y: 1.42, snow: 0, mat: 'gloss' }).box(0.07, 0.26, 1.3, 0xffa63c, { x: 4.48, y: 2.62, glow: 0.42 }).box(0.06, 0.9, 1.6, GLASS, { x: -4.5, y: 1.7, snow: 0, mat: 'gloss' });
  b.box(0.14, 0.24, 2.1, TRIM, { x: 4.50, y: 0.5, snow: 0 }).box(0.14, 0.24, 2.1, TRIM, { x: -4.50, y: 0.5, snow: 0 });
  wheels(b, [-2.9, 2.9], 0.5, 1.14); lampsOn(b, 4.52, -4.52, 0.80, 0.82);
  b.torus(0.33, 0.10, C.pine, { x: 4.58, y: 1.12, ry: Math.PI / 2, segs: 11, sides: 5, snow: 0.3, mat: 'needles', smooth: true }).box(0.1, 0.16, 0.24, C.red, { x: 4.66, y: 0.74, snow: 0 });
  for (let i = 0; i < 12; i++) for (const s of [-1, 1]) b.mesh(bead, i % 2 ? WARM_BULBS[0] : WARM_BULBS[2], { x: -4.1 + i * 0.745, y: 2.92 - 0.07 * (i % 2), z: s * 1.13, glow: 0.8 });
}

/* ------------ routes ------------ */
interface Route { x: Float32Array; z: Float32Array; y: Float32Array; n: number; len: number; loop: boolean; cars: number; speed: number; bus?: number }
const STEP = 2;
const heightAt = (x: number, z: number) => { let y = 0.02; for (const b of Object.values(BRIDGES) as Bridge[]) if (Math.abs(x - b.x) < b.w / 2) y = Math.max(y, deckY(b, z) + 0.02); return y; };
function route(pts: V2[], loop: boolean, cars: number, speed: number, buses = 0): Route {
  const src = loop ? [...pts, pts[0]] : pts, xs: number[] = [], zs: number[] = [];
  for (let i = 0; i < src.length - 1; i++) {
    const [ax, az] = src[i], [bx, bz] = src[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / STEP));
    for (let k = 0; k < n; k++) { xs.push(ax + ((bx - ax) * k) / n); zs.push(az + ((bz - az) * k) / n); }
  }
  // relax the corners so nobody turns on the spot
  for (let pass = 0; pass < 5; pass++) for (let i = 1; i < xs.length - 1; i++) { xs[i] = (xs[i - 1] + 2 * xs[i] + xs[i + 1]) / 4; zs[i] = (zs[i - 1] + 2 * zs[i] + zs[i + 1]) / 4; }
  return { x: Float32Array.from(xs), z: Float32Array.from(zs), y: Float32Array.from(xs, (x, i) => heightAt(x, zs[i])), n: xs.length, len: xs.length * STEP, loop, cars, speed, bus: buses };
}
/** A road's centreline shifted to the right-hand lane. */
function lane(id: string, off: number, back: boolean): V2[] {
  const r = ROADS.find((q) => q.id === id)!, p = back ? [...r.pts].reverse() : r.pts;
  return p.map(([x, z], i): V2 => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [x - ((b[1] - a[1]) / l) * off, z + ((b[0] - a[0]) / l) * off];
  });
}
function routes(): Route[] {
  const out = [
    // Congress: up to the Capitol gates, round, and back over the bridge
    route([[5.5, 184], [3.9, 170], [3.9, 110], [5.55, 94], [5.55, -98], [3, -107], [-3, -107], [-5.55, -98], [-5.55, 94], [-3.9, 110], [-3.9, 170], [-5.5, 184], [-3, 191], [3, 191]], true, 11, 8.5, 1),
  ];
  for (const back of [false, true]) {
    out.push(route(lane('i35', 4.6, back), false, 6, 19), route(lane('i35', 8.7, back), false, 6, 15, 1));
    out.push(route(lane('cesar', 2.5, back), false, 7, 11, 1), route(lane('lamar', 2.5, back), false, 5, 11, back ? 1 : 0));
  }
  return out;
}

/** Changeable message sign over the highway. */
function gantry(ctx: WorldCtx) {
  const b = new Builder(), x = 152, z = 66;
  for (const s of [-1, 1]) b.cyl(0.3, 0.42, 10.5, 8, 0x6d7175, { x: x + s * 14.4, z, snow: 0 }).box(1.4, 0.5, 1.4, 0x8a8a88, { x: x + s * 14.4, z });
  for (const [y, dz] of [[9.2, -0.4], [9.2, 0.4], [10.3, 0]] as const) b.rod([x - 14.4, y, z + dz], [x, y, z + dz], 0.12, 0x6d7175).rod([x, y, z + dz], [x + 14.4, y, z + dz], 0.12, 0x6d7175);
  for (let i = -9; i < 9; i++) b.rod([x + i * 1.6, 9.2, z + 0.4], [x + (i + 1) * 1.6, 10.3, z], 0.06, 0x6d7175, { sides: 4, snow: 0 });
  b.box(12.6, 4.2, 0.6, 0x17191c, { x: x + 6.6, y: 7.6, z: z + 0.8 });
  b.sign('i35-dms', 12, 3.7, (g, w, h) => {
    g.fillStyle = '#08080a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffa63c'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.27}px "${FONT_SIGN}"`;
    ['NAUGHTY LIST AHEAD', 'USE YER BLINKER', 'NICE LIST KEEP RIGHT'].forEach((t, i) => g.fillText(t, w / 2, h * (0.2 + i * 0.305)));
    g.fillStyle = '#08080a'; // cut the letters into lamps
    for (let i = 0; i < w; i += 4) g.fillRect(i, 0, 1, h);
    for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1);
  }, { x: x + 6.6, y: 7.85, z: z + 1.06, glow: 0.55 });
  b.box(6.4, 3.4, 0.4, 0x1d4a38, { x: x - 6.8, y: 7.9, z: z + 0.7 });
  b.sign('i35-guide', 6.1, 3.1, (g, w, h) => {
    g.fillStyle = '#174a36'; g.fillRect(0, 0, w, h); g.strokeStyle = '#dcd8cc'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#dcd8cc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.3}px "${FONT_SIGN}"`;
    g.fillText('North Pole', w / 2, h * 0.31); g.font = `600 ${h * 0.24}px "${FONT_SIGN}"`; g.fillText('3,800 MILES  ↑', w / 2, h * 0.68);
  }, { x: x - 6.8, y: 8.05, z: z + 0.92, glow: 0.16 });
  b.lights([x - 14.4, 10.5, z + 0.3], [x, 10.5, z + 0.3], WARM_BULBS, { gap: 1.1, sag: 0.25, size: 0.55, twinkle: 0.3 }).lights([x, 10.5, z + 0.3], [x + 14.4, 10.5, z + 0.3], WARM_BULBS, { gap: 1.1, sag: 0.25, size: 0.55, twinkle: 0.3 });
  ctx.add(b); ctx.solid(x, z, 30, 2, 12);
}

export default function traffic(ctx: WorldCtx) {
  gantry(ctx);
  const rng = makeRng(512), rs = routes();
  const models = [(b: Builder) => sedan(b, false), (b: Builder) => sedan(b, true), pickup, bus];
  interface Car { r: Route; s: number; kind: number; slot: number; half: number; k: number }
  const cars: Car[] = [], counts = [0, 0, 0, 0];
  for (const r of rs) for (let i = 0; i < r.cars; i++) {
    const kind = i < (r.bus ?? 0) ? 3 : rng.pick([0, 0, 0, 1, 1, 2, 2]);
    cars.push({ r, s: ((i + rng.range(-0.28, 0.28)) / r.cars + 1) * r.len, kind, slot: counts[kind]++, half: kind === 3 ? 4.5 : 2.3, k: cars.length });
  }

  const mat = patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), { fx: true, cut: false, key: 'car' });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `vColor = color;
      #ifdef USE_INSTANCING_COLOR
        if (color.r + color.g + color.b > 2.98) vColor.rgb = instanceColor.rgb;
      #endif`);
  };
  const paints = [0x7e1d20, 0x1f3c3c, 0xb9b2a2, 0x3d4a58, 0x2a2d33, 0x9ea4a8, 0x5e1a20, 0x1d2c4a, 0x33423a, 0x6b5f52], col = new THREE.Color();
  const meshes = models.map((make, kind) => {
    const b = new Builder(); make(b);
    const g = (b.build({ actor: true }).children[0] as THREE.Mesh).geometry, m = new THREE.InstancedMesh(g, mat, counts[kind]);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true;
    ctx.root.add(m);
    return m;
  });
  for (const c of cars) meshes[c.kind].setColorAt(c.slot, col.setHex(c.kind === 3 ? 0x8a2024 : rng.pick(paints)));

  // light thrown on the road (instanced) and the glint of each lamp (points)
  const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const beams = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
    uniforms: worldUniforms(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `${BEND_PARS} varying vec2 vUv; varying vec2 vW; varying float vFogD;
      void main(){ vUv = uv; vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xz; vec4 mv = viewMatrix * bendWorld(w); vFogD = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `${FOG_PARS} uniform float uGlow; varying vec2 vUv; varying vec2 vW;
      void main(){
        float x = vUv.x, y = (vUv.y - 0.5) * 2.0;
        // two dipped beams that merge a car's length ahead, brightest just in front of the bumper
        float u = clamp((x - 0.62) / 0.38, 0.0, 1.0), wd = 0.13 + u * 0.55, o = 0.26 - u * 0.06;
        float ya = (y - o) / wd, yb = (y + o) / wd, lobes = exp(-ya * ya) + exp(-yb * yb), gr = fract(sin(dot(floor(vW * 7.0), vec2(12.9898, 78.233))) * 43758.5453);
        float head = smoothstep(0.60, 0.67, x) * pow(1.0 - u, 1.7) * lobes * (0.86 + 0.28 * gr);
        float yt = (abs(y) - 0.26) / 0.13, tail = smoothstep(0.42, 0.38, x) * pow(smoothstep(0.26, 0.40, x), 2.0) * exp(-yt * yt);
        float edge = smoothstep(1.0, 0.7, abs(y)); head *= edge;
        gl_FragColor = vec4((vec3(1.0, 0.72, 0.40) * head * 0.34 + vec3(0.85, 0.045, 0.03) * tail * 0.13) * uGlow * (1.0 - cityFog()), 1.0);
      }`,
  }), cars.length);
  beams.instanceMatrix.setUsage(THREE.DynamicDrawUsage); beams.frustumCulled = false; beams.renderOrder = 2;
  ctx.root.add(beams);
  const lampPos = new Float32Array(cars.length * 4 * 3), lampCol = new Float32Array(cars.length * 4 * 4), lampInfo = new Float32Array(cars.length * 4 * 2);
  for (let i = 0; i < cars.length * 4; i++) { const front = i % 4 < 2; col.setHex(front ? 0xffd9a0 : 0xff2a20).multiplyScalar(front ? 0.42 : 0.34); lampCol.set([col.r, col.g, col.b, 0], i * 4); lampInfo.set([front ? 1.35 : 1.0, 0], i * 2); }
  const lg = new THREE.BufferGeometry(), lp = new THREE.BufferAttribute(lampPos, 3).setUsage(THREE.DynamicDrawUsage);
  lg.setAttribute('position', lp); lg.setAttribute('aCol', new THREE.BufferAttribute(lampCol, 4)); lg.setAttribute('aInfo', new THREE.BufferAttribute(lampInfo, 2));
  const glints = new THREE.Points(lg, bulbMaterial); glints.frustumCulled = false; glints.renderOrder = 4;
  glints.userData.actor = true; ctx.root.add(glints); // moving, so not part of the baked light

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3();
  const at = (a: Float32Array, r: Route, s: number) => {
    const u = s / STEP, i = Math.floor(u), f = u - i, n = r.n, j = r.loop ? ((i % n) + n) % n : clamp(i, 0, n - 1), k = r.loop ? (j + 1) % n : Math.min(j + 1, n - 1);
    return a[j] + (a[k] - a[j]) * f;
  };
  ctx.onFrame((f) => {
    for (const c of cars) {
      const { r } = c, h = c.half * 0.62;
      c.s = (c.s + r.speed * f.dt) % r.len;
      const x0 = at(r.x, r, c.s - h), z0 = at(r.z, r, c.s - h), y0 = at(r.y, r, c.s - h), x1 = at(r.x, r, c.s + h), z1 = at(r.z, r, c.s + h), y1 = at(r.y, r, c.s + h);
      E.set(0, Math.atan2(z0 - z1, x1 - x0), Math.atan2(y1 - y0, Math.hypot(x1 - x0, z1 - z0) || 1));
      const grow = r.loop ? 1 : smooth(2, 26, Math.min(c.s, r.len - c.s)); // slip in and out beyond the horizon
      P.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); Q.setFromEuler(E);
      meshes[c.kind].setMatrixAt(c.slot, M.compose(P, Q, S.setScalar(Math.max(0.001, grow))));
      for (let i = 0; i < 4; i++) { V.set(i < 2 ? c.half : -c.half, 0.74, i % 2 ? 0.62 : -0.62).applyMatrix4(M); lampPos.set([V.x, V.y, V.z], (c.k * 4 + i) * 3); }
      P.y += 0.1; beams.setMatrixAt(c.k, M.compose(P, Q, S.set((c.half + 8.5) * grow + 0.001, 1, 2.6 * grow + 0.001)));
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    beams.instanceMatrix.needsUpdate = true; lp.needsUpdate = true;
  });
}
