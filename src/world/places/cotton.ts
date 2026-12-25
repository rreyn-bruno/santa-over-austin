import * as THREE from 'three';
import { Builder, type Color, type P } from '../../kit/Builder';
import { bulbMaterial, poolMaterial } from '../../kit/materials';
import { BEND_PARS, FOG_PARS, shared, worldUniforms } from '../../kit/shaders';
import { FONT_DISPLAY, FONT_SIGN, fitText } from '../../kit/signs';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { bus } from '../../core/bus';
import { clamp, lerp, makeRng, smooth, type Rng } from '../../core/rng';
import { DELIVERIES, FACE_CAMERA, SITES } from '../layout';
import { cedar, oak } from '../props/trees';
import type { WorldCtx } from '../types';
import { DogPack } from './dogs';

/**
 * The house on Cotton Street: the last and most important stop of the night.
 * Everything is modelled in a local frame turned to face the camera: +z runs from the front porch to the street.
 */
const SITE = SITES.cotton, RY = FACE_CAMERA, COS = Math.cos(RY), SIN = Math.sin(RY);
const toLocal = (x: number, z: number): [number, number] => { const dx = x - SITE.x, dz = z - SITE.z; return [dx * COS - dz * SIN, dx * SIN + dz * COS]; };
const toWorld = (x: number, z: number): [number, number] => [SITE.x + x * COS + z * SIN, SITE.z - x * SIN + z * COS];
const DROP = DELIVERIES.find((d) => d.id === 'cotton')!;
/** Landing spot in the local frame: roughly (0, 12). */
const [GX, GZ] = toLocal(DROP.x, DROP.z);

type V3 = [number, number, number];
type V2 = [number, number];

/* house massing */
const FLOOR = 1.4, WALL = 6, PORCH_X = -3.5, WING_X = 4.55, ROOM_Z = -5.7;
const WALLS = 0x55786f, TRIM = 0xd8cfbc, SHINGLE = 0x3a3b42, STONE = [0x8f7a62, 0x7c5a48, 0x77757a, 0x9c8a6c, 0x685447] as const, MORTAR = 0x4b4543, DOOR = 0x8a1c20;
const GREEN = 0x234a31, GREEN_DARK = 0x17341f, BRASS = 0xb0843f, CEDAR = 0x6d4a30;
/** Classic big bulbs, kept for a few special spots; everything else is warm white. */
const CLASSIC = BULBS, GLIM = [...WARM_BULBS] as const;
/** Snow-covered ground inside the fence. */
const YARD = 0.1;

/** Fence line, left to right, bulging out around the landing spot. The gap in the middle is the gate. */
const FENCE_L: V2[] = [[-16.6, -5], [-16.6, 9.3], [-9, 9.3], [-6.2, 14.3], [-2, 14.7]];
const FENCE_R: V2[] = [[2.1, 14.7], [6.3, 14.3], [9, 9.3], [16.6, 9.3], [16.6, -5]];
/** The lap the dogs run round the yard, in running order. */
const TRACK: V2[] = [[-9.2, 6.4], [-7.5, 8.2], [-3.5, 9.3], [0, 9.4], [3.5, 9.3], [7.5, 8.2], [9.2, 5.8], [6.8, 3.7], [2, 3.7], [-3.5, 4.1], [-6.8, 4.2]];
/** Front walk: from the porch steps, sweeping across to the landing spot. */
const pathX = (z: number) => lerp(PORCH_X, GX, smooth(2.2, 9.6, z));

/* ------------------------------------------------------------------ small helpers */

/** Soft coreless glows, collected per Builder and drawn as one extra set of points (the kit's halo has a hot white centre). */
const glows = new Map<Builder, number[]>();
function glow(b: Builder, x: number, y: number, z: number, color: number, size: number, strength: number) {
  const p = b.toWorld(x, y, z), c = new THREE.Color(color).multiplyScalar(strength);
  let l = glows.get(b); if (!l) glows.set(b, (l = []));
  l.push(p.x, p.y, p.z, c.r, c.g, c.b, size);
}
/** Turn what was collected for `b` into an object; `level` is its brightness uniform. */
function takeGlows(b: Builder, level: { value: number }): THREE.Points | null {
  const l = glows.get(b); glows.delete(b);
  if (!l) return null;
  const n = l.length / 7, g = new THREE.BufferGeometry(), pick = (at: number, k: number) => { const out: number[] = []; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out.push(l[i * 7 + at + j]); return new THREE.Float32BufferAttribute(out, k); };
  g.setAttribute('position', pick(0, 3)); g.setAttribute('aCol', pick(3, 3)); g.setAttribute('aSize', pick(6, 1)); g.computeBoundingSphere(); g.boundingSphere!.radius += 30;
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { ...worldUniforms(), uGlow: level }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `${BEND_PARS} uniform float uPixel; attribute vec3 aCol; attribute float aSize; varying vec3 vCol; varying float vFogD;
      void main(){ vec4 mv = viewMatrix * bendWorld(modelMatrix * vec4(position, 1.0)); vFogD = length(mv.xyz); vCol = aCol; gl_Position = projectionMatrix * mv; gl_PointSize = clamp(aSize * uPixel / -mv.z, 1.0, 400.0); }`,
    fragmentShader: /* glsl */ `${FOG_PARS} uniform float uGlow; varying vec3 vCol;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; float k = 1.0 - r; gl_FragColor = vec4(vCol * k * k * (1.0 - cityFog()) * uGlow, 1.0); }`,
  }));
  pts.renderOrder = 4;
  return pts;
}

/**
 * Strings that hang right against a wall or fence. They are drawn like any other bulb but left out of the baked light,
 * which would otherwise see all the light coming from the wall itself and leave its face black: the pools in the yard
 * and the street (light bounced off the snow) do that job.
 */
function against(b: Builder, loose: Builder, fn: () => void) {
  b.bulb = (x, y, z, color, size, twinkle, phase) => { const p = b.toWorld(x, y, z); loose.bulb(p.x, p.y, p.z, color, size, twinkle, phase); return b; };
  fn();
  delete (b as { bulb?: unknown }).bulb;
}
/** Lap-board wall facing +z, from x0 to x1 and y0 to y1, at depth z. */
function siding(b: Builder, x0: number, x1: number, y0: number, y1: number, z: number) {
  b.box(x1 - x0, y1 - y0, 0.14, WALLS, { x: (x0 + x1) / 2, y: y0, z, snow: 0, mat: 'siding' });
}
/** Lumps as a smooth function of place, to break up the outline of leaves, snow and garlands. */
const lumps = (f: number) => (x: number, y: number, z: number) => Math.sin(x * f + z * f * 0.7) * Math.cos(z * f * 1.1 - y * f * 0.6) * 0.6 + Math.sin(y * f * 1.7 + x * f * 1.3 + 1.7) * 0.4;
/** Push a smooth skin in and out along its normals, then add it. */
function rough(b: Builder, g: THREE.BufferGeometry, amp: number, f: number, color: Color, p: P = {}) {
  const at = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute, by = lumps(f), ox = (p.x ?? 0) * 1.7, oz = (p.z ?? 0) * 1.3;
  for (let i = 0; i < at.count; i++) { const x = at.getX(i), y = at.getY(i), z = at.getZ(i), k = by(x + ox, y, z + oz) * amp; at.setXYZ(i, x + n.getX(i) * k, y + n.getY(i) * k, z + n.getZ(i) * k); }
  b.mesh(g, color, { smooth: true, ...p }); g.dispose();
}
/** Chevron slab: a gable roof with ridge along z, sitting so its underside meets the eaves at y = 0. */
function chevron(b: Builder, half: number, rise: number, len: number, t: number, color: Color, x: number, y: number, z: number, ry = 0, snow = 0.25) {
  b.extrude([[-half, 0], [0, rise], [half, 0], [half, t], [0, rise + t], [-half, t]], len, color, { x, y, z, ry, snow, mat: color === SHINGLE ? 'shingle' : 'wood' });
}
/** A thick quilt of snow lying on a gable roof (ridge along z), with a soft, uneven lower edge. */
function quilt(b: Builder, half: number, rise: number, len: number, x: number, y: number, z: number, ry: number, rng: Rng, cut: [number, number] = [0, 0]) {
  const n = Math.max(6, Math.round(len / 0.85)), L = Math.hypot(half, rise), nx = rise / L, ny = half / L, rows = [0, 0.3, 0.68, 0.94, 1];
  for (const s of [-1, 1]) {
    const pos: number[] = [], idx: number[] = [], reach = 1 - cut[s < 0 ? 0 : 1];
    for (let i = 0; i <= n; i++) {
      const w = (i / n - 0.5) * len, drip = reach * (0.93 + 0.055 * Math.sin(i * 1.7 + rng() * 2)), end = i === 0 || i === n;
      rows.forEach((r, k) => {
        const d = r * drip, th = k === 4 ? 0.02 : (end ? 0.12 : 0.32) * (k === 3 ? 0.86 : 1) * (k === 0 ? 0.9 : 1);
        pos.push(s * (d * half + (k ? nx * th : 0)), rise * (1 - d) + ny * th, w);
      });
    }
    const m = rows.length;
    for (let i = 0; i < n; i++) for (let k = 0; k < m - 1; k++) { const a = i * m + k, c = a + m; if (s > 0) idx.push(a, c, c + 1, a, c + 1, a + 1); else idx.push(a, c + 1, c, a, a + 1, c + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    b.mesh(g, C.snow, { x, y, z, ry, smooth: true, snow: 0.9, glow: 0 }); g.dispose();
  }
}
/** Rubble-stone block: courses of mismatched stones around a dark core. The multicoloured fieldstone is an East Austin signature. */
function fieldstone(b: Builder, w: number, h: number, d: number, x: number, y: number, z: number, rng: Rng, taper = 0) {
  const rows = Math.max(1, Math.round(h / 0.42)), rh = h / rows;
  b.box(w - 0.08, h, d - 0.08, MORTAR, { x, y, z, snow: 0 });
  for (let r = 0; r < rows; r++) {
    const k = 1 - taper * (r / rows), W = w * k, D = d * k;
    let at = -W / 2;
    while (at < W / 2 - 0.05) {
      const sw = Math.min(W / 2 - at, rng.range(0.34, 0.72));
      b.box(sw - 0.05, rh - 0.05, D, rng.pick(STONE), { x: x + at + sw / 2, y: y + r * rh, z, snow: r === rows - 1 ? 0.8 : 0 });
      at += sw;
    }
  }
}
/** Evergreen swag through a list of points, fluffy enough to read from the air. */
function swag(b: Builder, a: V3, c: V3, sag: number, o: { bulbs?: readonly number[]; r?: number; size?: number; bow?: boolean } = {}) {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.max(3, Math.round(len / 0.55)), r = o.r ?? 0.15;
  const at = (t: number): V3 => [lerp(a[0], c[0], t), lerp(a[1], c[1], t) - sag * 4 * t * (1 - t), lerp(a[2], c[2], t)];
  const line = new THREE.CatmullRomCurve3(Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(...at(i / n))));
  rough(b, new THREE.TubeGeometry(line, Math.max(4, Math.round(n * 1.3)), r * 0.9, 5, false), r * 0.55, 2.1 / r, (x, y, z) => (lumps(5)(x, y, z) > 0 ? GREEN : GREEN_DARK), { mat: 'needles', snow: 0.35 });
  const m = Math.max(2, Math.round(len / 0.5)), bulbs = o.bulbs ?? GLIM;
  for (let i = 0; i <= m; i++) { const q = at(i / m); b.bulb(q[0], q[1] - r * 0.3, q[2] + r, bulbs[i % bulbs.length], (o.size ?? 0.55) * 0.72, 0.4, (i * 0.37) % 1); }
  if (o.bow) bow(b, a[0], a[1], a[2] + r, 0.3);
}
function bow(b: Builder, x: number, y: number, z: number, s: number, color: number = C.red) {
  const m = { snow: 0, mat: 'cloth' as const };
  for (const k of [-1, 1]) b.mesh(new THREE.TorusGeometry(s * 0.34, s * 0.12, 4, 9), color, { x: x + k * s * 0.42, y: y + s * 0.06, z, rz: k * 0.35, sy: 0.62, smooth: true, ...m }).box(s * 0.26, s * 1.15, 0.03, color, { x: x + k * s * 0.26, y: y - s * 1.2, z, rz: k * 0.22, ...m });
  b.sphere(s * 0.17, color, { x, y, z: z + 0.03, detail: 0, ...m });
}
function wreath(b: Builder, x: number, y: number, z: number, r: number) {
  rough(b, new THREE.TorusGeometry(r, r * 0.3, 6, 18), r * 0.16, 5 / r, (px, py, pz) => (lumps(7 / r)(px, py, pz) > 0 ? GREEN : GREEN_DARK), { x, y, z, mat: 'needles', snow: 0.3 });
  for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2; b.sphere(r * 0.075, i % 3 ? C.red : BRASS, { x: x + Math.cos(a) * r * (i % 2 ? 1.12 : 0.88), y: y + Math.sin(a) * r * (i % 2 ? 1.12 : 0.88), z: z + r * 0.3, detail: 0, snow: 0, mat: 'gloss' }); }
  bow(b, x, y - r * 0.9, z + r * 0.3, r * 0.6);
}
function giftBox(b: Builder, x: number, y: number, z: number, w: number, h: number, d: number, color: number, ribbon: number, ry = 0, glow = 0) {
  const paper = { snow: 0, glow, mat: 'cloth' as const }, silk = { snow: 0, glow: glow * 1.2, mat: 'plain' as const };
  b.push(x, y, z, ry).box(w, h, d, color, paper).box(w * 1.04, h * 0.18, d * 1.04, color, { y: h * 0.86, ...paper });
  b.box(w * 1.055, h * 1.055, d * 0.12, ribbon, silk).box(w * 0.12, h * 1.055, d * 1.055, ribbon, silk);
  for (const s of [-1, 1]) for (const q of [0, 1]) b.torus(w * 0.13, w * 0.035, ribbon, { x: q ? 0 : s * w * 0.13, z: q ? s * w * 0.13 : 0, y: h * 1.06 + w * 0.08, ry: q ? Math.PI / 2 : 0, rz: q ? 0 : s * -0.6, sy: 0.7, segs: 10, sides: 5, smooth: true, ...silk });
  b.sphere(w * 0.06, ribbon, { y: h * 1.06 + w * 0.07, detail: 1, ...silk }).pop();
}
function candyCane(b: Builder, x: number, y: number, z: number, h: number, ry = 0) {
  b.push(x, y, z, ry);
  const n = 9, r = h * 0.036, bend = h * 0.15, top = h - bend;
  for (let i = 0; i < n; i++) b.cyl(r, r, top / n, 6, i % 2 ? C.red : 0xe6dccb, { y: (i * top) / n, snow: 0, glow: 0.17, smooth: true, mat: 'gloss' });
  let p: V3 = [0, top, 0];
  for (let i = 1; i <= 5; i++) { const a = Math.PI - (i / 5) * Math.PI * 1.05, q: V3 = [bend + Math.cos(a) * bend, top + Math.sin(a) * bend, 0]; b.rod(p, q, r, i % 2 ? 0xe6dccb : C.red, { snow: 0, glow: 0.17, sides: 6, smooth: true, mat: 'gloss' }); p = q; }
  b.pop();
}
/** Paper-bag lantern with a candle in it. */
function luminaria(b: Builder, x: number, z: number, y = YARD, ry = 0) {
  b.push(x, y, z, ry).cyl(0.27, 0.2, 0.52, 4, 0xd98a4c, { glow: 0.27, flicker: 0.1 + ((x * 7.3 + z * 3.1) % 1 + 1) % 1 * 0.8, ry: Math.PI / 4 }).pop();
  glow(b, x, y + 0.35, z, C.amber, 1.4, 0.22);
}

/* ------------------------------------------------------------------ the house */

function room(b: Builder) {
  // a warm shoebox behind the picture window: x 1.6..7.5, z ROOM_Z..-1.4
  const x0 = 1.6, x1 = 7.5, zf = -1.45, w = x1 - x0, cx = (x0 + x1) / 2, d = zf - ROOM_Z, cz = (zf + ROOM_Z) / 2;
  // kept just under the level at which a surface lights the street: the glass does that for the whole room
  const lit = (glow: number) => ({ snow: 0, glow: Math.min(0.196, glow) });
  b.box(w, 0.1, d, 0x7d4c2c, { x: cx, y: FLOOR, z: cz, ...lit(0.2) });
  b.box(w, WALL - FLOOR, 0.12, 0xd0955a, { x: cx, y: FLOOR, z: ROOM_Z, ...lit(0.26) });
  b.box(w, 0.8, 0.16, 0x7a4a2c, { x: cx, y: FLOOR, z: ROOM_Z + 0.04, ...lit(0.2) }); // wainscot
  for (const x of [x0, x1]) b.box(0.12, WALL - FLOOR, d, 0xc08550, { x, y: FLOOR, z: cz, ...lit(0.2) });
  b.box(3.4, 0.04, 2.0, 0x7c2229, { x: 5, y: FLOOR + 0.1, z: -3.5, ...lit(0.16) }).box(2.9, 0.05, 1.6, 0xb08a55, { x: 5, y: FLOOR + 0.1, z: -3.5, ...lit(0.2) });
  // fireplace
  const fx = 5.85, fz = ROOM_Z + 0.4;
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) b.box(0.5, 0.26, 0.6, i % 2 ? 0x8a4334 : 0x9c523e, { x: fx + s * 0.85, y: FLOOR + 0.1 + i * 0.27, z: fz, ...lit(0.2) });
  b.box(2.2, 0.42, 0.62, 0x8a4334, { x: fx, y: FLOOR + 1.75, z: fz, ...lit(0.2) }).box(2.7, 0.18, 0.86, TRIM, { x: fx, y: FLOOR + 2.15, z: fz + 0.05, ...lit(0.32) });
  b.box(1.3, 1.7, 0.1, 0x2a1016, { x: fx, y: FLOOR + 0.1, z: fz - 0.15, snow: 0 });
  for (const [x, h, c, k] of [[-0.3, 0.75, 0xff7a26, 0.3], [0.02, 1.15, 0xffa53a, 0.6], [0.32, 0.8, 0xff6a1e, 0.85], [0.03, 0.62, 0xffe28a, 0.45]] as const) b.cone(0.24, h, 5, c, { x: fx + x, y: FLOOR + 0.28, z: fz + (c === 0xffe28a ? 0.2 : 0.06), glow: 0.95, flicker: k });
  b.rod([fx - 0.5, FLOOR + 0.25, fz + 0.1], [fx + 0.5, FLOOR + 0.3, fz + 0.2], 0.11, C.bark, { snow: 0 });
  glow(b, fx, FLOOR + 0.8, fz + 0.5, 0xff8a34, 3.6, 0.5);
  [C.red, 0x2c5c3e, C.red, 0xc9b184].forEach((c, i) => {
    const x = fx - 0.92 + i * 0.6;
    b.box(0.26, 0.52, 0.12, c, { x, y: FLOOR + 1.62, z: fz + 0.46, ...lit(0.22) }).box(0.4, 0.2, 0.12, c, { x: x + 0.07, y: FLOOR + 1.48, z: fz + 0.46, ...lit(0.22) }).box(0.32, 0.15, 0.15, C.cream, { x, y: FLOOR + 2.06, z: fz + 0.46, ...lit(0.4) });
  });
  swag(b, [fx - 1.3, FLOOR + 2.42, fz + 0.4], [fx + 1.3, FLOOR + 2.42, fz + 0.4], 0.1, { r: 0.1, size: 0.35, bulbs: WARM_BULBS });
  // the tree, close to the glass so all of it shows
  const tx = 3.35, tz = -2.9, th = 3.15;
  b.cyl(0.3, 0.36, 0.3, 7, C.berry, { x: tx, y: FLOOR + 0.1, z: tz, ...lit(0.2) });
  for (let i = 0; i < 7; i++) rough(b, new THREE.CylinderGeometry(0.03, 1.2 - i * 0.165, 0.95, 12, 1, true), 0.09, 8, i % 2 ? 0x2c6a43 : 0x245a38, { x: tx, y: FLOOR + 0.8 + i * 0.36, z: tz, ry: i * 0.5, mat: 'needles', ...lit(0.2) });
  for (let i = 0; i < 46; i++) {
    const t = i / 46, a = i * 2.4, r = 1.2 * (1 - t) + 0.1;
    b.bulb(tx + Math.cos(a) * r, FLOOR + 0.55 + t * (th - 0.4), tz + Math.sin(a) * r, i % 3 ? GLIM[i % 3] : CLASSIC[i % 5], 0.3, 0.5, (i * 0.31) % 1);
    if (i % 3 === 0) b.sphere(0.09, i % 2 ? C.red : C.gold, { x: tx + Math.cos(a + 0.5) * r, y: FLOOR + 0.5 + t * (th - 0.4), z: tz + Math.sin(a + 0.5) * r, detail: 0, ...lit(0.5) });
  }
  star(b, tx, FLOOR + th + 0.42, tz, 0.26, 0.08, 0.7);
  glow(b, tx, FLOOR + th + 0.4, tz + 0.2, C.candle, 1.8, 0.4); glow(b, tx, FLOOR + 1.6, tz + 0.6, C.amber, 5, 0.16);
  giftBox(b, tx + 1.15, FLOOR + 0.1, tz + 0.7, 0.55, 0.5, 0.55, 0x24513a, BRASS, 0.3, 0.2); giftBox(b, tx - 0.9, FLOOR + 0.1, tz + 0.85, 0.6, 0.4, 0.5, C.red, C.cream, -0.2, 0.2); giftBox(b, tx + 0.35, FLOOR + 0.1, tz + 1.05, 0.42, 0.34, 0.42, 0x33486a, C.cream, 0.6, 0.2);
  // wing-back chair by the fire
  b.push(6.75, FLOOR + 0.1, -2.9, -0.95).box(1.0, 0.5, 0.9, 0x2f4f4a, lit(0.16)).box(1.0, 1.35, 0.25, 0x2f4f4a, { z: -0.4, ...lit(0.16) });
  for (const s of [-1, 1]) b.box(0.22, 0.85, 0.9, 0x385c56, { x: s * 0.48, ...lit(0.16) });
  b.pop();
  // pictures
  for (const [x, y, w2, h2, c] of [[2.4, 3.7, 0.8, 0.95, 0x5c748c], [3.8, 4.1, 0.95, 0.75, 0x9c6a5c], [5.85, 4.35, 1.25, 0.95, 0x5f7a4c]] as const) b.box(w2, h2, 0.08, 0x8a5a3c, { x, y, z: ROOM_Z + 0.1, ...lit(0.12) }).box(w2 - 0.2, h2 - 0.2, 0.1, c, { x, y: y + 0.1, z: ROOM_Z + 0.11, ...lit(0.26) });
}

/** Five-pointed star, extruded; centre at (x,y,z). */
function star(b: Builder, x: number, y: number, z: number, r: number, depth: number, glow: number, color: number = C.gold) {
  const pts: V2[] = [];
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.46 : r; pts.push([Math.cos(a) * q, Math.sin(a) * q]); }
  b.extrude(pts, depth, color, { x, y, z, glow });
}

/** Sash window with frame, sill, a room behind it and a candle. (x,y) = bottom centre of the glass. */
function sash(b: Builder, x: number, y: number, z: number, w: number, h: number, glow = 0.42) {
  const o = { snow: 0, mat: 'wood' as const };
  for (const s of [-1, 1]) b.box(0.2, h + 0.3, 0.16, TRIM, { x: x + s * (w / 2 + 0.1), y: y - 0.1, z: z + 0.02, ...o });
  b.box(w + 0.66, 0.24, 0.22, TRIM, { x, y: y + h, z: z + 0.04, ...o, snow: 0.7 }).box(w + 0.7, 0.13, 0.36, TRIM, { x, y: y - 0.14, z: z + 0.1, ...o, snow: 0.9 }).box(w + 0.36, 0.16, 0.12, TRIM, { x, y: y - 0.3, z: z + 0.02, ...o });
  b.pane(w, h, 0xffac52, { x, y, z: z + 0.075, glow, flicker: 0.23 });
  b.cyl(0.035, 0.035, 0.32, 5, 0xe6dccb, { x, y: y + 0.02, z: z + 0.18, snow: 0, glow: 0.2 }).bulb(x, y + 0.42, z + 0.22, 0xffc873, 0.5, 0.25);
}

function columns(b: Builder, rng: Rng) {
  for (const x of [-7.75, -5.25, -1.75, 0.75]) {
    fieldstone(b, 0.96, 1.7, 0.96, x, FLOOR - 0.2, -0.05, rng, 0.06);
    b.box(1.12, 0.16, 1.12, TRIM, { x, y: FLOOR + 1.5, z: -0.05 });
    b.cyl(0.36, 0.56, 2.55, 4, TRIM, { x, y: FLOOR + 1.66, z: -0.05, ry: Math.PI / 4, snow: 0 }).box(0.86, 0.18, 0.86, TRIM, { x, y: FLOOR + 4.18, z: -0.05, snow: 0 });
    // garland wound up the column
    const wrap: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, a = t * 14.5 + x, r = lerp(0.47, 0.33, t), q: V3 = [x + Math.cos(a) * r, FLOOR + 1.75 + t * 2.35, -0.05 + Math.sin(a) * r];
      wrap.push(new THREE.Vector3(...q)); b.bulb(q[0], q[1], q[2] + 0.08, GLIM[i % 3], 0.36, 0.4, (i * 0.29) % 1);
    }
    rough(b, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wrap), 26, 0.07, 4, false), 0.04, 21, GREEN, { mat: 'needles', snow: 0.2 });
  }
}

function house(b: Builder, rng: Rng) {
  /* pier-and-beam base: brick piers with dark crawl space behind lattice */
  b.box(15.2, FLOOR - 0.3, 8, 0x121014, { z: -9.6, snow: 0 }).box(6.2, FLOOR - 0.3, 3.2, 0x121014, { x: WING_X, z: -3.2, snow: 0 }).box(8.6, FLOOR - 0.3, 4, 0x121014, { x: PORCH_X, z: -2.2, snow: 0 });
  for (const x of [1.75, 4.55, 7.35]) fieldstone(b, 0.8, FLOOR - 0.3, 0.5, x, 0, -1.45, rng);
  for (const [x0, x1, z] of [[2.2, 4.1, -1.5], [5, 6.95, -1.5], [-7.3, -5.3, -0.05], [-1.7, 0.3, -0.05]]) for (let i = 0; i < 7; i++) { const x = lerp(x0, x1, (i + 0.5) / 7); for (const s of [-1, 1]) b.rod([x - s * 0.28, 0.12, z], [x + s * 0.28, FLOOR - 0.34, z], 0.03, 0x8f877c, { snow: 0, sides: 3 }); }
  for (const x of [-7.4, -4, 0, 4, 7.4]) b.box(0.6, FLOOR - 0.3, 0.6, C.brick, { x, z: -13.7, snow: 0 });
  b.box(15.9, 0.34, 10.3, TRIM, { y: FLOOR - 0.34, z: -9, snow: 0 }).box(6.6, 0.34, 3, TRIM, { x: WING_X, y: FLOOR - 0.34, z: -2.8, snow: 0 });

  /* main body, leaving the front room hollow */
  b.box(15.6, WALL - FLOOR, 14 + ROOM_Z - 0.1, WALLS, { y: FLOOR, z: (ROOM_Z - 14) / 2 - 0.05, snow: 0, mat: 'siding' }).box(9.2, WALL - FLOOR, 1.7, WALLS, { x: -3.2, y: FLOOR, z: -4.95, snow: 0, mat: 'siding' });
  siding(b, -7.8, 1.4, FLOOR, WALL, -4.05);
  for (const s of [-1, 1]) {
    b.push(s * 7.8, 0, -9, (s * Math.PI) / 2); siding(b, -5, 5, FLOOR, WALL, 0.02);
    sash(b, -2.4, 2.7, 0.1, 1.5, 2.3); sash(b, 1.8, 2.7, 0.1, 1.5, 2.3, 0.3); b.pop();
    b.box(0.34, WALL - FLOOR, 0.34, TRIM, { x: s * 7.8, y: FLOOR, z: -13.95, snow: 0 });
    // gable ends of the main roof, plain shingle
    b.gable(0.2, 3.85, 10, WALLS, { x: s * 7.75, y: WALL, z: -9, snow: 0, mat: 'siding' });
  }
  b.box(0.34, WALL - FLOOR, 0.34, TRIM, { x: -7.8, y: FLOOR, z: -4.05, snow: 0 });

  /* front room wing: walls built round the big window */
  const wx0 = 1.3, wx1 = 7.8, wz = -1.3, gw = 4.9, gy = FLOOR + 0.5, gh = 3.45;
  siding(b, wx0, wx1, FLOOR, gy - 0.1, wz); siding(b, wx0, wx1, gy + gh, WALL, wz); siding(b, wx0, WING_X - gw / 2, gy - 0.1, gy + gh, wz); siding(b, WING_X + gw / 2, wx1, gy - 0.1, gy + gh, wz);
  for (const x of [wx0, wx1]) { b.box(0.14, WALL - FLOOR, 4.4, WALLS, { x, y: FLOOR, z: -3.5, snow: 0, mat: 'siding' }).box(0.34, WALL - FLOOR, 0.34, TRIM, { x, y: FLOOR, z: wz + 0.04, snow: 0 }); }
  for (const s of [-1, 1]) b.box(0.3, gh + 0.3, 0.3, TRIM, { x: WING_X + s * (gw / 2 + 0.05), y: gy - 0.15, z: wz + 0.1, snow: 0 }).box(0.12, gh, 0.16, TRIM, { x: WING_X + s * 1.32, y: gy, z: wz + 0.08, snow: 0 });
  b.box(gw + 0.9, 0.3, 0.42, TRIM, { x: WING_X, y: gy + gh, z: wz + 0.14 }).box(gw + 0.9, 0.22, 0.62, TRIM, { x: WING_X, y: gy - 0.22, z: wz + 0.24 });
  b.box(gw, 0.12, 0.16, TRIM, { x: WING_X, y: gy + gh - 0.72, z: wz + 0.08, snow: 0 });
  for (let i = 1; i < 8; i++) b.box(0.07, 0.62, 0.1, TRIM, { x: WING_X - gw / 2 + (gw * i) / 8, y: gy + gh - 0.64, z: wz + 0.08, snow: 0 });
  for (const s of [-1, 1]) b.extrude([[0, 0], [0.5, 0], [0.3, 1.3], [0.55, 1.45], [1.0, gh], [0, gh]], 0.08, 0x7a1d22, { x: WING_X + s * (-gw / 2 + 0.05), y: gy, z: wz - 0.12, sx: s, snow: 0, glow: 0.16, mat: 'cloth' });
  // flower box full of evergreen and poinsettias
  b.box(4.4, 0.5, 0.6, DOOR, { x: WING_X, y: gy - 0.82, z: wz + 0.5, snow: 0.4 });
  for (let i = 0; i < 9; i++) { const x = WING_X - 1.95 + i * 0.49; rough(b, new THREE.SphereGeometry(0.31, 7, 5), 0.09, 9, i % 2 ? GREEN : GREEN_DARK, { x, y: gy - 0.24 + (i % 2) * 0.05, z: wz + 0.52, mat: 'needles', snow: 0.4 }); if (i % 2) b.cone(0.2, 0.09, 5, C.red, { x, y: gy + 0.04, z: wz + 0.74, rx: 0.7, snow: 0, mat: 'cloth' }); }
  room(b);
  b.pool(WING_X, 3.0, 5.4, 0xffb45e, 0.8, YARD + 0.04, 3.6); glow(b, WING_X, 3.6, wz + 0.5, C.amber, 8, 0.08);

  /* porch */
  b.box(8.9, 0.28, 4.4, 0x5f5a58, { x: PORCH_X, y: FLOOR - 0.28, z: -1.85, snow: 0.15, mat: 'wood' });
  for (let i = 0; i < 17; i++) b.box(0.49, 0.04, 4.3, i % 3 ? 0x6b6562 : 0x5e5856, { x: PORCH_X - 4.2 + i * 0.525, y: FLOOR, z: -1.85, snow: 0, mat: 'wood' });
  b.box(9.1, 0.3, 0.16, TRIM, { x: PORCH_X, y: FLOOR - 0.3, z: 0.42, snow: 0.5 });
  b.box(8.6, 0.08, 3.9, 0x93aeb0, { x: PORCH_X, y: WALL - 0.42, z: -1.9, snow: 0, mat: 'siding' }); // haint-blue ceiling
  b.box(9.3, 0.52, 0.5, TRIM, { x: PORCH_X, y: WALL - 0.44, z: -0.05, snow: 0 });
  // steps with fieldstone cheeks
  for (let i = 0; i < 4; i++) b.box(3.0, 0.3, 0.62, i % 2 ? 0x7d7773 : 0x86807b, { x: PORCH_X, y: FLOOR - 0.36 - i * 0.33, z: 0.72 + i * 0.46, snow: 0.45 });
  b.box(2.9, 0.9, 0.9, MORTAR, { x: PORCH_X, z: 0.7, snow: 0 });
  for (const s of [-1, 1]) {
    fieldstone(b, 0.62, 1.05, 1.1, PORCH_X + s * 1.86, 0, 0.95, rng); fieldstone(b, 0.62, 0.62, 0.9, PORCH_X + s * 1.86, 0, 1.92, rng);
    // potted rosemary trees
    b.cyl(0.36, 0.26, 0.5, 8, DOOR, { x: PORCH_X + s * 1.86, y: 1.05, z: 0.95, snow: 0.4 });
    for (let i = 0; i < 5; i++) rough(b, new THREE.CylinderGeometry(0.02, 0.46 - i * 0.08, 0.5, 9, 1, true), 0.05, 13, i % 2 ? GREEN : GREEN_DARK, { x: PORCH_X + s * 1.86, y: 1.72 + i * 0.25, z: 0.95, mat: 'needles', snow: 0.4 });
    for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.46 - i * 0.04; b.bulb(PORCH_X + s * 1.86 + Math.cos(a) * r, 1.62 + i * 0.12, 0.95 + Math.sin(a) * r, CLASSIC[i % 5], 0.34, 0.45, i / 9); }
  }
  columns(b, rng);
  for (const [x0, x1] of [[-7.3, -5.7], [-1.3, 0.3]]) {
    b.box(x1 - x0, 0.14, 0.2, TRIM, { x: (x0 + x1) / 2, y: FLOOR + 1.18, z: 0.05, snow: 0.6 }).box(x1 - x0, 0.1, 0.14, TRIM, { x: (x0 + x1) / 2, y: FLOOR + 0.22, z: 0.05, snow: 0 });
    for (let i = 0; i < 6; i++) b.box(0.11, 0.9, 0.11, TRIM, { x: lerp(x0, x1, (i + 0.5) / 6), y: FLOOR + 0.3, z: 0.05, snow: 0 });
    swag(b, [x0, FLOOR + 1.3, 0.22], [x1, FLOOR + 1.3, 0.22], 0.3, { r: 0.1, size: 0.5 });
  }
  for (const [x0, x1] of [[-7.4, -5.6], [-4.9, -2.1], [-1.4, 0.4]]) swag(b, [x0, WALL - 0.5, 0.28], [x1, WALL - 0.5, 0.28], x1 - x0 > 2 ? 0.5 : 0.36, { bow: true, bulbs: CLASSIC, size: 0.6 });
  bow(b, 0.4, WALL - 0.5, 0.42, 0.3);

  // front door, sidelights, wreath, lantern, mat
  b.box(3.3, 3.85, 0.2, TRIM, { x: PORCH_X, y: FLOOR, z: -3.96, snow: 0 }).box(1.7, 3.4, 0.16, DOOR, { x: PORCH_X, y: FLOOR + 0.05, z: -3.84, snow: 0, mat: 'wood' });
  for (const [y, h] of [[0.3, 0.95], [1.45, 1.75]]) b.box(1.2, h, 0.05, 0x761519, { x: PORCH_X, y: FLOOR + y, z: -3.74, snow: 0, mat: 'wood' });
  for (const s of [-1, 1]) b.box(0.46, 2.9, 0.06, 0xffb45e, { x: PORCH_X + s * 1.22, y: FLOOR + 0.6, z: -3.83, glow: 0.38, flicker: 0.4 }).box(0.5, 0.07, 0.08, TRIM, { x: PORCH_X + s * 1.22, y: FLOOR + 1.6, z: -3.8, snow: 0 }).box(0.5, 0.07, 0.08, TRIM, { x: PORCH_X + s * 1.22, y: FLOOR + 2.6, z: -3.8, snow: 0 });
  b.sphere(0.08, C.gold, { x: PORCH_X + 0.62, y: FLOOR + 1.5, z: -3.68, snow: 0, mat: 'metal' });
  wreath(b, PORCH_X, FLOOR + 2.25, -3.62, 0.56);
  b.box(1.9, 0.05, 0.95, 0x5f4630, { x: PORCH_X, y: FLOOR + 0.03, z: -2.9, snow: 0 }).box(1.6, 0.06, 0.65, C.red, { x: PORCH_X, y: FLOOR + 0.03, z: -2.9, snow: 0 });
  b.rod([PORCH_X, WALL - 0.4, -2], [PORCH_X, WALL - 0.85, -2], 0.03, C.ink, { snow: 0 }).cyl(0.17, 0.24, 0.5, 6, 0xffc476, { x: PORCH_X, y: WALL - 1.35, z: -2, glow: 0.7 }).cone(0.32, 0.24, 6, C.ink, { x: PORCH_X, y: WALL - 0.86, z: -2, snow: 0 });
  glow(b, PORCH_X, WALL - 1.4, -1.8, C.amber, 5, 0.26); b.pool(PORCH_X, -1.9, 4.2, C.amber, 0.42, FLOOR + 0.06, 1.7).pool(PORCH_X, 4.0, 5.2, C.amber, 0.8, YARD + 0.05, 3.6);
  sash(b, -6.45, FLOOR + 1.1, -3.95, 1.5, 2.45); sash(b, -0.65, FLOOR + 1.1, -3.95, 1.5, 2.45);

  /* roofs: shingle slab, cream rake boards, thick snow */
  chevron(b, 5.95, 4.15, 17, 0.26, SHINGLE, 0, WALL - 0.45, -9, Math.PI / 2);
  quilt(b, 5.95, 4.15, 16.5, 0, WALL - 0.18, -9, Math.PI / 2, rng);
  for (const s of [-1, 1]) chevron(b, 6.0, 4.2, 0.16, 0.42, TRIM, s * 8.5, WALL - 0.6, -9, Math.PI / 2);
  // wing gable
  chevron(b, 4.0, 3.15, 9, 0.24, SHINGLE, WING_X, WALL - 0.3, -4.9); quilt(b, 4.0, 3.15, 8.5, WING_X, WALL - 0.06, -4.95, 0, rng, [0.12, 0]);
  chevron(b, 4.06, 3.2, 0.18, 0.42, TRIM, WING_X, WALL - 0.44, -0.42);
  // porch gable, lower and further forward
  chevron(b, 4.95, 3.0, 10.6, 0.24, SHINGLE, PORCH_X, WALL - 0.16, -4.1); quilt(b, 4.95, 3.0, 10.1, PORCH_X, WALL + 0.08, -4.15, 0, rng, [0, 0.08]);
  chevron(b, 5.02, 3.05, 0.18, 0.44, TRIM, PORCH_X, WALL - 0.3, 1.18);

  /* gable faces */
  gableFace(b, WING_X, WALL, -1.22, 3.3, 2.6, 0x4c6d65);
  gableFace(b, PORCH_X, WALL + 0.06, 0.12, 4.35, 2.62, 0xb7a988);
  // attic window with a wreath over it
  b.box(1.3, 1.25, 0.14, TRIM, { x: WING_X, y: WALL + 0.42, z: -1.08, snow: 0 }).pane(0.98, 0.95, 0xffa850, { x: WING_X, y: WALL + 0.57, z: -0.99, glow: 0.4, flicker: 0.6 });
  wreath(b, WING_X, WALL + 1.72, -0.98, 0.26);
  // knee brackets under the eaves
  const bracket = (x: number, y: number, z: number, d: number) => b.box(0.16, 0.16, d, TRIM, { x, y, z: z + d / 2, snow: 0 }).rod([x, y - 0.62, z + 0.05], [x, y + 0.04, z + d * 0.86], 0.07, TRIM, { snow: 0, sides: 4 });
  for (const s of [-1, 1]) { bracket(WING_X + s * 3.25, WALL - 0.05, -1.2, 0.72); bracket(WING_X + s * 1.55, WALL + 1.3, -1.12, 0.64); bracket(PORCH_X + s * 4.25, WALL + 0.02, 0.18, 0.95); bracket(PORCH_X + s * 2.55, WALL + 1.05, 0.2, 0.92); }
  bracket(WING_X, WALL + 2.3, -1.12, 0.64); bracket(PORCH_X, WALL + 2.3, 0.2, 0.92);

  /* chimney in the same fieldstone, on the fireplace */
  fieldstone(b, 1.7, 5.6, 1.3, 6.1, 6.2, -7.4, rng, 0.05);
  b.box(2.0, 0.24, 1.6, 0x6f6a68, { x: 6.1, y: 11.7, z: -7.4 });
  for (const s of [-1, 1]) b.cyl(0.24, 0.3, 0.55, 7, 0x8a4a38, { x: 6.1 + s * 0.42, y: 11.92, z: -7.4, snow: 0.6 });
  wreath(b, 6.1, 10.9, -6.68, 0.42);
  // a few icicles where the porch and wing gutters drip
  for (let i = 0; i < 13; i++) { const left = i < 7, t = left ? i / 6 : (i - 7) / 5; b.cone(0.045, 0.28 + rng() * 0.4, 4, 0xbccbe0, { x: left ? -8.42 : 8.52, y: WALL - (left ? 0.14 : 0.5), z: left ? lerp(-3.6, 0.9, t) : lerp(-7.6, -1, t), rx: Math.PI, snow: 0, mat: 'gloss' }); }
}

/** Shingled gable triangle facing +z with a trim band at its foot. */
function gableFace(b: Builder, x: number, y: number, z: number, half: number, rise: number, color: number) {
  b.extrude([[-half, 0], [half, 0], [0, rise]], 0.16, color, { x, y, z: z - 0.04, snow: 0, mat: 'shingle' });
  b.box(half * 2 + 0.5, 0.26, 0.26, TRIM, { x, y: y - 0.2, z: z + 0.08, snow: 0.5, mat: 'wood' });
}

/** Rooftop greeting for the one visitor who will see it from above. */
function howdy(b: Builder) {
  const y = 9.35, z = -7.1, x = -0.6;
  b.lights([-8.45, WALL + 3.98, -9], [8.45, WALL + 3.98, -9], WARM_BULBS, { gap: 0.6, size: 0.46, twinkle: 0.35 });
  b.sign('cottonHowdy', 9.6, 1.7, (g, w, h) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.font = `400 ${h * 0.86}px "${FONT_DISPLAY}", sans-serif`; g.lineWidth = h * 0.17; g.strokeStyle = '#5e1218'; g.strokeText('Howdy, Santa!', w / 2, h * 0.5, w * 0.95);
    g.fillStyle = '#f5d9a2'; g.fillText('Howdy, Santa!', w / 2, h * 0.5, w * 0.95);
  }, { x, y, z, glow: 0.4, ppu: 60 });
  for (const k of [-4.1, -1.4, 1.4, 4.1]) b.rod([x + k, 8.2, z - 0.05], [x + k, y + 0.7, z - 0.05], 0.06, C.ink, { snow: 0 });
  b.rod([x - 4.5, y + 0.12, z - 0.05], [x + 4.5, y + 0.12, z - 0.05], 0.06, C.ink, { snow: 0.5 });
}

/** Storybook name plates: one on the porch gable, one by the fence. */
function namePlates(b: Builder) {
  const plate = (g: CanvasRenderingContext2D, w: number, h: number, top: string, bottom: string) => {
    // hand-lettered in worn gilt on a dark green board
    g.fillStyle = '#1b2f26'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.10)' : 'rgba(255,240,210,.035)'; g.fillRect(0, ((i * 37) % 97) / 97 * h, w, h * 0.018); }
    g.lineWidth = h * 0.022; g.strokeStyle = '#a9854a'; g.strokeRect(h * 0.07, h * 0.07, w - h * 0.14, h - h * 0.14);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ead9ae';
    fitText(g, top, w / 2, h * 0.33, w * 0.82, h * 0.44);
    g.fillStyle = '#d3ab66'; fitText(g, bottom, w / 2, h * 0.71, w * 0.82, h * 0.44);
  };
  // painted board hung on the porch gable, proud of the eaves so it reads from high up
  const y = WALL - 0.02, z = 1.42, w = 5.0, h = 2.06;
  b.box(w + 0.14, h + 0.14, 0.16, CEDAR, { x: PORCH_X, y: y - 0.07, z, snow: 0.8, mat: 'wood' });
  b.sign('cottonGable', w, h, (g, pw, ph) => plate(g, pw, ph, 'Cotton', 'Street'), { x: PORCH_X, y, z: z + 0.05, glow: 0.36, ppu: 80 });
  // two gooseneck lamps over it
  for (const s of [-1, 1]) {
    const lx = PORCH_X + s * 1.35;
    b.rod([lx, y + h, z - 0.05], [lx, y + h + 0.34, z + 0.3], 0.03, C.ink, { snow: 0, sides: 4 }).rod([lx, y + h + 0.34, z + 0.3], [lx, y + h + 0.24, z + 0.62], 0.03, C.ink, { snow: 0, sides: 4 });
    b.cone(0.2, 0.17, 9, C.ink, { x: lx, y: y + h + 0.1, z: z + 0.66, snow: 0.6 }).bulb(lx, y + h + 0.08, z + 0.7, C.candle, 0.5, 0);
    glow(b, lx, y + h - 0.35, z + 0.45, C.amber, 2.6, 0.16);
  }

  // yard sign by the fence
  b.push(-12.6, YARD, 9.75, 0.06, 1.12);
  for (const s of [-1, 1]) b.box(0.24, 3.1, 0.24, CEDAR, { x: s * 2.0, snow: 0.8, mat: 'wood' }).cone(0.22, 0.2, 4, CEDAR, { x: s * 2.0, y: 3.1, ry: Math.PI / 4 });
  b.box(3.9, 1.86, 0.14, CEDAR, { y: 0.98, mat: 'wood' }).sign('cottonYard', 3.7, 1.74, (g, w, h) => plate(g, w, h, 'Merry', 'Christmas'), { y: 1.04, z: 0.03, glow: 0.3, ppu: 84 });
  swag(b, [-2.0, 3.0, 0.1], [2.0, 3.0, 0.1], 0.14, { r: 0.13, bow: true }); bow(b, 2.0, 3.0, 0.26, 0.3);
  b.pool(0, 0.9, 3.2, C.amber, 0.4, 0.06, 1.6).pop();
}

/* ------------------------------------------------------------------ the yard */

function yard(b: Builder, rng: Rng) {
  // lawn, with a kerbed bulge into the street around the landing spot
  const lawn: V2[] = [[-17.2, -15], [17.2, -15], [17.2, 9.75], [9.35, 9.75], [6.7, 14.8], [2.2, 15.25], [-2.2, 15.25], [-6.6, 14.8], [-9.35, 9.75], [-17.2, 9.75]];
  b.prism([...lawn].reverse(), YARD + 0.3, C.snow, { y: -0.3 });
  const kerb: V2[] = [[-17.2, 9.75], [-9.35, 9.75], [-6.6, 14.8], [-2.2, 15.25], [2.2, 15.25], [6.7, 14.8], [9.35, 9.75], [17.2, 9.75]];
  for (let i = 0; i < kerb.length - 1; i++) {
    const [ax, az] = kerb[i], [bx, bz] = kerb[i + 1], len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 1.1));
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; b.box(len / n - 0.07, 0.36, 0.34, k % 2 ? 0x7f8288 : 0x8b8e94, { x: lerp(ax, bx, t), y: -0.14, z: lerp(az, bz, t), ry: -Math.atan2(bz - az, bx - ax), snow: 0.6 }); }
  }
  // brick walk
  for (let i = 0; i < 17; i++) {
    const z = 2.75 + i * 0.44, x = pathX(z), sl = (pathX(z + 0.2) - pathX(z - 0.2)) / 0.4;
    for (let k = 0; k < 4; k++) b.box(0.52, 0.1, 0.39, rng.pick([0x8a4a3a, 0x7a4033, 0x96573f, 0x6d3a30]), { x: x - 0.84 + k * 0.56 + (i % 2 ? 0.07 : -0.07), y: YARD - 0.05, z, ry: -Math.atan(sl) * 0.4, snow: 0.22 });
  }
  // landing medallion: compass rose in brick and limestone. Its top is flush so the present sits right.
  const M = 2.55;
  b.cyl(M, M, 0.1, 28, 0x7a4335, { x: GX, y: YARD - 0.06, z: GZ, snow: 0.12 }).cyl(M - 0.35, M - 0.35, 0.1, 28, 0xa3957c, { x: GX, y: YARD - 0.045, z: GZ, snow: 0.12, mat: 'stone' });
  for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? 1.35 : 2.05; b.push(GX, YARD - 0.03, GZ, a).prism([[0, r], [0.34, 0.36], [0, 0], [-0.34, 0.36]], 0.1, i % 2 ? 0x2f5550 : 0x7a2a26, { snow: 0.08 }).pop(); }
  b.pool(GX, GZ, 4.6, C.amber, 0.3, YARD + 0.1);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; b.bulb(GX + Math.cos(a) * 2.62, YARD + 0.12, GZ + Math.sin(a) * 2.62, WARM_BULBS[i % 3], 0.42, 0.4, i / 16); }
  // luminarias along the walk, leaving gaps where the dogs run through
  for (const [z, s] of [[5.3, -1], [6.4, -1], [6.4, 1], [7.5, -1]]) { luminaria(b, pathX(z) + s * 1.62, z); b.pool(pathX(z) + s * 1.62, z, 1.5, C.amber, 0.32, YARD + 0.06); }
  for (const s of [-1, 1]) { luminaria(b, GX + s * 1.75, 14.0); luminaria(b, GX + s * 3.4, 13.85); luminaria(b, PORCH_X + s * 2.5, 1.9); }
  // drifts against fence and house
  for (const [x, z, r] of [[-15.6, 7.8, 1.3], [15.4, 8.2, 1.4], [12.8, -0.6, 1.5], [9.3, -1.2, 1.1], [-15.6, -3, 1.6], [15.5, -3, 1.5], [-9.9, -1.6, 0.8]]) rough(b, new THREE.SphereGeometry(r * 1.7, 18, 9), r * 0.3, 1.35 / r, C.snow, { x, y: YARD - r * 0.3, z, sy: 0.32, sx: Math.abs(x) > 15 ? 0.72 : 1.15, sz: Math.abs(x) > 15 ? 1.35 : 0.8 });
  // trodden snow: paw prints along the dogs' favourite lap, and one line of boots to the swing
  const print = new THREE.CircleGeometry(1, 6).rotateX(-Math.PI / 2), shade = 0xa7b1c4, run = new THREE.CatmullRomCurve3(TRACK.map(([x, z]) => new THREE.Vector3(x, 0, z)), true);
  for (let i = 0; i < 66; i++) { const q = run.getPointAt((i / 66 + rng() * 0.004) % 1), k = 0.9 * (rng() - 0.5); if (Math.abs(q.x + k - pathX(q.z)) < 1.35 && q.z > 2.6) continue; b.mesh(print, shade, { x: q.x + k, y: YARD + 0.012, z: q.z + 0.9 * (rng() - 0.5), s: 0.07 + rng() * 0.04, sz: 1.35, ry: rng() * 3, snow: 0 }); }
  for (let i = 0; i < 15; i++) { const t = i / 14, x = lerp(-5.8, -10.6, t), z = lerp(3.0, 2.2, t) + Math.sin(t * 5) * 0.4; b.mesh(print, shade, { x, y: YARD + 0.013, z: z + (i % 2 ? 0.17 : -0.17), sx: 0.2, sz: 0.1, snow: 0 }); }
  print.dispose();
}

function fence(b: Builder) {
  const run = (line: V2[]) => {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1], len = Math.hypot(bx - ax, bz - az), side = Math.abs(bx - ax) < 0.5;
      b.push(ax, YARD, az, -Math.atan2(bz - az, bx - ax));
      const bays = Math.max(1, Math.round(len / 2.6)), bw = len / bays;
      b.box(len, 0.12, 0.08, TRIM, { x: len / 2, y: 0.28, snow: 0 }).box(len, 0.12, 0.08, TRIM, { x: len / 2, y: 0.78, snow: 0 });
      for (let k = 0; k <= bays; k++) if (k < bays || line === FENCE_R || i === line.length - 2) b.box(0.3, 1.36, 0.3, TRIM, { x: k * bw, snow: 0 }).cone(0.3, 0.26, 4, C.snow, { x: k * bw, y: 1.36, ry: Math.PI / 4 });
      for (let k = 0; k < bays; k++) for (let q = 1; q < 6; q++) b.extrude([[-0.13, 0], [0.13, 0], [0.13, 0.95], [0, 1.14], [-0.13, 0.95]], 0.07, TRIM, { x: (k + q / 6) * bw, y: 0.06, z: 0.07, snow: 0 });
      if (!side) for (let k = 0; k < bays; k++) swag(b, [k * bw, 1.2, 0.17], [(k + 1) * bw, 1.2, 0.17], 0.3, { r: 0.09, size: 0.5, bow: k === 0 });
      b.pop();
    }
  };
  run(FENCE_L); run(FENCE_R);
  // the street lamps' light reaching the front of the fence
  for (const [x, z] of [[-12.6, 12.4], [-5, 17], [5, 17], [12.6, 12.4]]) b.pool(x, z, 4.4, C.amber, 0.3, 0.06, 2.6);
  // side returns to the house
  for (const s of [-1, 1]) { b.push(s * 12.3, YARD, -5).box(8.6, 0.12, 0.08, TRIM, { y: 0.28, snow: 0 }).box(8.6, 0.12, 0.08, TRIM, { y: 0.78, snow: 0.4 }); for (let i = 0; i < 20; i++) b.box(0.24, 1.08, 0.07, TRIM, { x: -4.1 + i * 0.43, y: 0.06, z: 0.07, snow: 0.3 }); b.pop(); }
  // gate, standing open toward the street
  for (const s of [-1, 1]) {
    b.box(0.42, 1.9, 0.42, TRIM, { x: GX + s * 2.05, y: YARD, z: 14.7, snow: 0 }).cone(0.42, 0.3, 4, TRIM, { x: GX + s * 2.05, y: YARD + 1.9, z: 14.7, ry: Math.PI / 4 });
    b.sphere(0.24, 0xffbc68, { x: GX + s * 2.05, y: YARD + 2.34, z: 14.7, smooth: true, detail: 1, glow: 0.4, s: 0.8 }); glow(b, GX + s * 2.05, YARD + 2.34, 14.7, C.amber, 2.2, 0.18); b.pool(GX + s * 2.4, 17.6, 3.6, C.amber, 0.5, 0.06);
    wreath(b, GX + s * 2.05, YARD + 1.25, 14.98, 0.3);
  }
}

/** Live oak, its trunk and limbs wound in warm lights, with a tyre swing. */
const OAK: V2 = [-13.2, 0.4];
function liveOak(b: Builder) {
  oak(b, OAK[0], OAK[1], 1.3, makeRng(31), { wrapped: true, y: YARD });
  b.push(OAK[0], YARD, OAK[1]);
  // tyre swing with a bow
  b.rod([2.3, 5.0, 1.0], [2.3, 2.1, 1.0], 0.03, 0x8f7a58, { snow: 0, sides: 4 }).torus(0.46, 0.15, 0x1b1b1f, { x: 2.3, y: 1.6, z: 1.0, ry: 0.5, segs: 16, sides: 7, snow: 0.8, smooth: true }); bow(b, 2.3, 2.1, 1.12, 0.2);
  b.pop();
}

/** Snowman in a proper Stetson, with bandana, sheriff star and stick arms raised. */
function snowman(b: Builder, x: number, z: number, ry: number) {
  b.push(x, YARD, z, ry);
  const s = { smooth: true, detail: 2, snow: 0, mat: 'plain' as const };
  b.sphere(1.12, C.snow, { y: 0.92, sy: 0.92, ...s }).sphere(0.82, C.snow, { y: 2.35, ...s }).sphere(0.6, C.snow, { y: 3.48, ...s });
  b.cone(0.11, 0.62, 6, 0xc46a2c, { y: 3.44, z: 0.52, rx: Math.PI / 2, snow: 0, smooth: true });
  for (const k of [-1, 1]) b.sphere(0.085, C.ink, { x: k * 0.2, y: 3.62, z: 0.55, snow: 0 }).rod([k * 0.7, 2.6, 0], [k * 1.65, 3.2 + k * 0.25, 0.15], 0.065, C.bark, { r2: 0.045, snow: 0.2 }).rod([k * 1.4, 3.02 + k * 0.2, 0.1], [k * 1.55, 3.55, 0.15], 0.04, C.bark, { snow: 0 });
  for (let i = 0; i < 5; i++) { const a = -0.6 + i * 0.3; b.sphere(0.05, C.ink, { x: Math.sin(a) * 0.4, y: 3.3 - Math.cos(a) * 0.12, z: 0.53, detail: 0, snow: 0 }); }
  for (const y of [2.1, 2.5]) b.sphere(0.08, C.ink, { y, z: 0.8, detail: 0, snow: 0 });
  b.torus(0.52, 0.14, C.red, { y: 2.98, rx: Math.PI / 2, segs: 14, sides: 6, snow: 0, smooth: true, mat: 'cloth' }).extrude([[-0.45, 0.1], [0, -0.6], [0.45, 0.1]], 0.05, C.red, { y: 2.92, z: 0.62, rx: -0.25, snow: 0, mat: 'cloth' });
  star(b, -0.42, 2.4, 0.74, 0.17, 0.05, 0, BRASS);
  // Stetson: curled brim and creased crown
  b.push(0, 3.92, 0, 0.1);
  const brim: number[] = [], bi: number[] = [];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283, c = Math.cos(a), d = Math.sin(a); for (const [r, h] of [[0.42, 0], [1.12, 0.34 * c * c - 0.08 * d * d]]) brim.push(c * r, h, d * r * 0.82); }
  for (let i = 0; i < 24; i++) { const a = i * 2, c = ((i + 1) % 24) * 2; bi.push(a, c + 1, a + 1, a, c, c + 1, a, a + 1, c + 1, a, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(brim, 3)); g.setIndex(bi); g.computeVertexNormals();
  b.mesh(g, 0x7d5a3a, { snow: 0.25 }); g.dispose();
  b.cyl(0.4, 0.47, 0.62, 10, 0x7d5a3a, { sz: 0.86, snow: 0 }).cyl(0.485, 0.5, 0.13, 10, C.red, { y: 0.04, sz: 0.88, snow: 0, mat: 'cloth' });
  for (const k of [-1, 1]) b.sphere(0.26, 0x7d5a3a, { x: k * 0.17, y: 0.6, sy: 0.6, sz: 1.3, detail: 1, smooth: true, snow: 0.5 });
  b.pop().pop();
}

function decorations(b: Builder) {
  snowman(b, 12.6, 3.4, -0.25);
  b.pool(12.6, 6.6, 4.2, C.amber, 0.5, YARD + 0.05);
  // three plastic flamingos hitched to a tiny sleigh
  for (let i = 0; i < 3; i++) {
    b.push(12.1 + i * 1.35, YARD, 7.3 - i * 0.15, 0.2);
    // faded lawn plastic on wire legs
    const PINK = 0xe08a92, o = { snow: 0, glow: 0.13, mat: 'gloss' as const, smooth: true };
    for (const q of [-0.09, 0.09]) b.rod([q, 0, 0], [q, 1.0, 0], 0.022, 0x24242a, { snow: 0, sides: 4 });
    b.sphere(0.42, PINK, { y: 1.2, sx: 1.35, sy: 0.82, sz: 0.68, detail: 1, ...o, snow: 0.35 });
    b.cone(0.2, 0.55, 7, 0xa2525c, { x: 0.46, y: 1.22, rz: -1.35, sz: 0.6, ...o });
    b.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(([[-0.36, 1.26, 0], [-0.66, 1.42, 0], [-0.72, 1.72, 0], [-0.58, 1.98, 0], [-0.68, 2.22, 0], [-0.86, 2.24, 0]] as V3[]).map((q) => new THREE.Vector3(...q))), 12, 0.075, 6, false), PINK, o);
    b.sphere(0.14, PINK, { x: -0.84, y: 2.24, detail: 1, ...o }).cone(0.07, 0.28, 6, C.ink, { x: -0.98, y: 2.18, rz: 2.3, snow: 0, smooth: true });
    b.cone(0.14, 0.38, 8, C.red, { x: -0.8, y: 2.34, rz: -0.35, snow: 0, smooth: true, mat: 'cloth' }).sphere(0.055, 0xe6dccb, { x: -0.67, y: 2.72, detail: 0, snow: 0, mat: 'fur' }).torus(0.135, 0.042, 0xe6dccb, { x: -0.81, y: 2.35, rx: Math.PI / 2, segs: 9, sides: 5, snow: 0, smooth: true, mat: 'fur' });
    b.pop();
  }
  for (let i = 0; i < 2; i++) b.rod([12.4 + i * 1.35, YARD + 1.35, 7.35], [13.0 + i * 1.35, YARD + 1.35, 7.25], 0.025, 0x4a2c1c, { snow: 0 });

  // mailbox by the gate, flag up, stuffed with cards
  b.push(10.6, 0, 10.05, 0.0);
  b.box(0.26, 1.7, 0.26, CEDAR, { snow: 0, mat: 'wood' }).box(0.9, 0.16, 1.1, CEDAR, { y: 1.66, snow: 0, mat: 'wood' });
  b.box(0.78, 0.5, 1.2, DOOR, { y: 1.82, snow: 0, mat: 'gloss' }).cyl(0.39, 0.39, 1.2, 14, DOOR, { y: 2.32, z: -0.6, rx: Math.PI / 2, snow: 0.8, smooth: true });
  b.sign('cottonMail', 0.74, 0.44, (g, w, h) => { g.fillStyle = '#8a1c20'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff3cf'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'Mail', w / 2, h * 0.56, w * 0.92, h * 0.95); }, { y: 1.92, z: 0.56, glow: 0.2, ppu: 130 });
  b.box(0.05, 0.62, 0.1, BRASS, { x: 0.44, y: 2.2, z: 0.1, snow: 0, mat: 'metal' }).box(0.05, 0.22, 0.34, BRASS, { x: 0.44, y: 2.72, z: 0.24, snow: 0, mat: 'metal' });
  swag(b, [-0.45, 1.72, 0.55], [0.45, 1.72, 0.55], 0.2, { r: 0.08, size: 0.36 }); bow(b, 0, 1.45, 0.7, 0.24);
  b.pop();

  // street sign on the corner
  b.push(17.6, 0, 10.0, 0);
  b.cyl(0.1, 0.13, 4.5, 7, 0x5d6068, { snow: 0 }).cyl(0.4, 0.46, 0.18, 8, 0x5d6068, {});
  b.box(5.0, 1.3, 0.1, 0x1d4d38, { x: -1.7, y: 4.4, snow: 1 }).sign('cottonStSign', 4.9, 1.22, (g, w, h) => {
    g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, h * 0.14); g.fillStyle = '#17553c'; g.fill(); g.lineWidth = h * 0.05; g.strokeStyle = '#f5f4e8'; g.stroke();
    g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.textAlign = 'center'; fitText(g, 'COTTON ST', w * 0.5, h * 0.55, w * 0.84, h * 0.86, FONT_SIGN, '700');
  }, { x: -1.7, y: 4.44, z: 0.01, glow: 0.26, ppu: 76, both: false });
  b.cone(0.31, 0.6, 9, C.red, { x: 0, y: 5.75, rz: -0.2, snow: 0, smooth: true, mat: 'cloth' }).torus(0.29, 0.08, 0xe6dccb, { y: 5.74, rx: Math.PI / 2, segs: 12, sides: 6, snow: 0, smooth: true, mat: 'fur' }).sphere(0.1, 0xe6dccb, { x: 0.13, y: 6.36, detail: 1, snow: 0, smooth: true, mat: 'fur' });
  wreath(b, 0, 3.2, 0.2, 0.42);
  b.pop();

  // winter-dark junipers behind the house, so its lights have something to shine against
  for (const [x, z, h] of [[-12.2, -11.5, 8.4], [-9.6, -16.6, 10], [11.4, -12.6, 9], [8.6, -17, 7.6], [14.3, -8.4, 6.6], [-15, -7.6, 6.4]]) cedar(b, x, z, h / 7, makeRng(Math.round(x * 10 + 400)));
}

/** The lights that are always on: small warm bulbs along every eave and rake. */
function roofLights(b: Builder) {
  const o = { gap: 0.62, size: 0.56, twinkle: 0.3 }, py = WALL - 0.16, wy = WALL - 0.3;
  const rake = (x: number, half: number, y: number, rise: number, z: number, clear = 0) => {
    const n = Math.round(Math.hypot(half, rise) / 0.62);
    for (let i = -n; i <= n; i++) { const t = 1 - Math.abs(i) / n, dx = (i / n) * half; if (Math.abs(dx) < clear && t < 0.72) continue; b.bulb(x + dx, y + t * rise, z, GLIM[(i + n) % 3], 0.56, 0.3, (i * 0.381 + 9) % 1); }
  };
  rake(PORCH_X, 4.95, py, 3.0, 1.32, 2.75); rake(WING_X, 4.0, wy, 3.15, -0.28);
  b.lights([-8.45, WALL + 0.1, -4], [-8.45, WALL + 0.1, 1.2], GLIM, o);
  b.lights([-8.5, WALL - 0.3, -2.95], [-8.4, WALL - 0.3, -3.05], GLIM, o);
  b.lights([8.5, WALL - 0.2, -8.5], [8.5, WALL - 0.2, -0.4], GLIM, o);
  for (const s of [-1, 1]) b.lights([s * 8.55, WALL - 0.4, -3], [s * 8.55, WALL + 3.8, -9], GLIM, o);
  b.lights([PORCH_X, WALL + 3.15, 1.2], [PORCH_X, WALL + 3.15, -4.7], WARM_BULBS, { gap: 0.6, size: 0.42, twinkle: 0.35 }).lights([WING_X, WALL + 3.2, -0.4], [WING_X, WALL + 3.2, -4.6], WARM_BULBS, { gap: 0.6, size: 0.42, twinkle: 0.35 });
  // warm outline round the picture window
  for (const s of [-1, 1]) b.lights([WING_X + s * 2.6, FLOOR + 0.5, -1.0], [WING_X + s * 2.6, FLOOR + 4.1, -1.0], WARM_BULBS, { gap: 0.45, size: 0.34 });
  b.lights([WING_X - 2.6, FLOOR + 4.1, -1.0], [WING_X + 2.6, FLOOR + 4.1, -1.0], WARM_BULBS, { gap: 0.45, size: 0.34 });
}

/* ------------------------------------------------------------------ the big switch-on */

/** One step of the light show. Its bulbs and pools share a private brightness so they can swell and pulse. */
interface Wave { group: THREE.Group; at: number; level: { value: number }; pop?: 'y' | 'all' }

function makeWave(at: number, make: (b: Builder) => void, parent: THREE.Group, o: { pop?: 'y' | 'all'; origin?: V3 } = {}): Wave {
  const b = new Builder(); make(b);
  const group = b.build({ actor: true }), level = { value: 0 };
  if (o.origin) group.position.set(...o.origin);
  const soft = takeGlows(b, level);
  const own = (m: THREE.ShaderMaterial) => new THREE.ShaderMaterial({ uniforms: { ...worldUniforms(), uGlow: level }, vertexShader: m.vertexShader, fragmentShader: m.fragmentShader, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits });
  let bulbs: THREE.ShaderMaterial | null = null, pools: THREE.ShaderMaterial | null = null;
  for (const c of group.children as THREE.Mesh[]) { if (c.material === bulbMaterial) c.material = bulbs ??= own(bulbMaterial); else if (c.material === poolMaterial) c.material = pools ??= own(poolMaterial); }
  if (soft) group.add(soft);
  group.visible = false; parent.add(group);
  return { group, at, level, pop: o.pop };
}

function lightShow(parent: THREE.Group): Wave[] {
  const waves: Wave[] = [], ICE = [0xfff0d6, 0xf4f2ee, 0xd8e6ff] as const, add = (at: number, make: (b: Builder) => void, o?: { pop?: 'y' | 'all'; origin?: V3 }) => waves.push(makeWave(at, make, parent, o));
  const arch = (b: Builder, x: number, z: number, half: number, h: number, cols: readonly number[]) => {
    let p: V3 = [x - half, YARD, z];
    for (let i = 1; i <= 16; i++) { const a = Math.PI - (i / 16) * Math.PI, q: V3 = [x + Math.cos(a) * half, YARD + (h - half) + Math.sin(a) * half, z]; if (i === 1) { b.rod(p, [x - half, YARD + h - half, z], 0.09, GREEN, { snow: 0, mat: 'needles' }); p = [x - half, YARD + h - half, z]; } b.rod(p, q, 0.09, GREEN, { snow: 0.3, mat: 'needles' }); p = q; }
    b.rod(p, [x + half, YARD, z], 0.09, GREEN, { snow: 0, mat: 'needles' });
    const n = Math.round((Math.PI * half + 2 * (h - half)) / 0.32), leg = h - half, tot = Math.PI * half + 2 * leg;
    for (let i = 0; i <= n; i++) { const d = (i / n) * tot; let q: V2; if (d < leg) q = [x - half, YARD + d]; else if (d > tot - leg) q = [x + half, YARD + tot - d]; else { const a = Math.PI - (d - leg) / half; q = [x + Math.cos(a) * half, YARD + leg + Math.sin(a) * half]; } b.bulb(q[0], q[1], z + 0.12, cols[i % cols.length], 0.5, 0.4, i / n * 3 % 1); }
  };
  // 1. candy canes march up the walk and along the front of the bulge
  const canes: [number, number, number][] = [];
  for (const [z, s] of [[5.8, -1], [5.8, 1], [7.0, -1], [8.2, -1]]) canes.push([pathX(z) + s * 1.7, z, s]);
  for (const s of [-1, 1]) for (const [x, z] of [[3.6, 15.0], [5.2, 14.85], [7.7, 12.9], [8.9, 10.7]]) canes.push([s * x, z, s]);
  add(0.05, (b) => canes.forEach(([x, z, s], i) => { if (i < 4) return; candyCane(b, x, 0.12, z, 1.75, s < 0 ? 0 : Math.PI); b.bulb(x, 2.0, z + 0.1, WARM_BULBS[0], 0.55, 0.4).pool(x, z, 1.5, C.amber, 0.3, YARD + 0.08); }), { pop: 'y' });
  add(0.3, (b) => canes.forEach(([x, z, s], i) => { if (i >= 4) return; candyCane(b, x, YARD, z, 1.6, s < 0 ? 0 : Math.PI); b.bulb(x, 1.85, z + 0.1, WARM_BULBS[0], 0.55, 0.4).pool(x, z, 1.5, C.amber, 0.28, YARD + 0.08); }), { pop: 'y' });
  // 2. arches over the gate and the steps
  add(0.5, (b) => { arch(b, GX, 14.7, 2.05, 5.0, BULBS); star(b, GX, YARD + 5.35, 14.75, 0.5, 0.14, 0.42); glow(b, GX, YARD + 5.35, 14.9, C.candle, 2.8, 0.28); });
  add(0.75, (b) => { arch(b, PORCH_X, 2.55, 2.1, 5.1, WARM_BULBS); b.pool(PORCH_X, 3, 5, C.candle, 0.25, YARD + 0.07); });
  // 3. icicles race along the eaves
  const ice = (b: Builder, a: V3, c: V3) => {
    const len = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]), n = Math.round(len / 0.5);
    for (let i = 0; i <= n; i++) { const t = i / n, m = 2 + ((i * 7) % 4); for (let k = 0; k < m; k++) b.bulb(lerp(a[0], c[0], t), lerp(a[1], c[1], t) - 0.12 - k * 0.27, lerp(a[2], c[2], t) + 0.05, ICE[(i + k) % 3], 0.4 - k * 0.03, 0.85, (i * 0.13 + k * 0.2) % 1); }
  };
  add(0.95, (b) => { ice(b, [-8.4, WALL - 0.2, 1.3], [-6.4, WALL + 1.02, 1.3]); ice(b, [-8.55, WALL - 0.4, -4], [-8.55, WALL - 0.3, 1.2]); });
  add(1.15, (b) => ice(b, [-0.6, WALL + 1.02, 1.3], [1.45, WALL - 0.2, 1.3]));
  add(1.35, (b) => { ice(b, [WING_X - 3.9, WALL - 0.3, -0.3], [WING_X, WALL + 2.75, -0.3]); ice(b, [WING_X, WALL + 2.75, -0.3], [WING_X + 4, WALL - 0.3, -0.3]); });
  // 4. net over the oak
  add(1.2, (b) => {
    for (let i = 0; i < 200; i++) { const v = 1 - (i + 0.5) / 200 * 1.12, a = i * 2.39996, q = Math.sqrt(1 - v * v), k = 0.93 + 0.1 * Math.sin(i * 1.7); b.bulb(Math.cos(a) * q * 4.75 * k, 5.4 + v * 2.75 * k, Math.sin(a) * q * 4.75 * k, WARM_BULBS[i % 3], 0.5, 0.5, (i * 0.37) % 1); }
    b.pool(0.5, 2, 7, C.candle, 0.4, 0.1);
  }, { origin: [OAK[0], YARD, OAK[1]] });
  // 5. a tent of lights from the porch peak out to the fence corners, clear of the view of the present
  add(1.55, (b) => {
    const peak: V3 = [PORCH_X, WALL + 3.3, 1.3], wing: V3 = [WING_X, WALL + 3.2, -0.3], o = { gap: 0.8, size: 0.7, sag: 0.8, twinkle: 0.35, wire: true };
    for (const [from, x, z] of [[peak, -16.6, 9.3], [wing, 16.6, 9.3]] as [V3, number, number][]) b.rod([x, 1.2, z], [x, 4.3, z], 0.07, TRIM, { snow: 0 }).lights(from, [x, 4.3, z], WARM_BULBS, o).bulb(x, 4.4, z, C.candle, 1.4, 0.2);
  });
  // 6. rows of warm lights over the snowy roofs
  add(1.8, (b) => {
    const slope = (x: number, half: number, y: number, rise: number, z0: number, z1: number, n: number) => { for (let i = 0; i < n; i++) { const z = lerp(z0, z1, i / (n - 1)); for (const s of [-1, 1]) b.lights([x, y + rise + 0.5, z], [x + s * half * 0.92, y + rise * 0.08 + 0.5, z], GLIM, { gap: 0.62, size: 0.5, twinkle: 0.5 }); } };
    slope(PORCH_X, 4.95, WALL, 3.0, 0.2, -3.4, 3); slope(WING_X, 4.0, WALL - 0.1, 3.15, -1.6, -4, 2);
  });
  // 7. fairy lights over lawn and hedge line
  add(2.0, (b) => {
    const rng = makeRng(77);
    for (let i = 0; i < 90; i++) { const x = rng.range(-16, 16), z = rng.range(-2.5, 9); if (Math.abs(x - pathX(z)) < 1.6 || (x > -9.2 && x < 8.8 && z < 1)) continue; b.bulb(x, YARD + 0.12, z, i % 2 ? ICE[i % 3] : GLIM[i % 3], 0.42, 0.8, rng()); }
    b.pool(0, 7, 13, C.amber, 0.12, YARD + 0.12, 7);
  });
  // 8. the star over the house
  add(2.25, (b) => {
    b.rod([0, -3.3, 0], [0, -1.1, 0], 0.06, C.ink, { snow: 0 });
    star(b, 0, 0, 0, 1.45, 0.22, 0.34, 0xffc45c); star(b, 0, 0, 0.1, 0.85, 0.22, 0.42, 0xffdc92);
    for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.7 : 1.5; b.bulb(Math.cos(a) * r, Math.sin(a) * r, 0.25, 0xffe2a6, i % 2 ? 0.42 : 0.6, 0.35, i / 10); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283 + 0.26; for (let k = 0; k < 3; k++) b.bulb(Math.cos(a) * (2.0 + k * 0.45), Math.sin(a) * (2.0 + k * 0.45), 0, 0xffd89a, 0.4 - k * 0.09, 0.9, (k * 0.24) % 1); }
    glow(b, 0, 0, 0.6, C.candle, 13, 0.28);
  }, { pop: 'all', origin: [0.6, 13.5, -9] });
  return waves;
}

/* ------------------------------------------------------------------ moving bits */

function swingSeat() {
  const b = new Builder();
  // pivot at the ceiling
  for (const s of [-1, 1]) for (const k of [-1, 1]) b.rod([s * 0.72, 0, 0], [s * 0.72, -2.85, k * 0.32], 0.02, 0x3a3a40, { snow: 0 });
  for (let i = 0; i < 4; i++) b.box(1.7, 0.07, 0.17, CEDAR, { y: -2.9, z: -0.3 + i * 0.2, snow: 0, mat: 'wood' });
  for (let i = 0; i < 6; i++) b.box(0.16, 0.85, 0.06, CEDAR, { x: -0.68 + i * 0.272, y: -2.85, z: -0.42, rx: -0.12, snow: 0, mat: 'wood' });
  b.box(0.5, 0.42, 0.16, C.red, { x: -0.45, y: -2.8, z: -0.28, rx: -0.25, snow: 0, mat: 'cloth' }).box(0.5, 0.42, 0.16, 0x2c5c3e, { x: 0.4, y: -2.8, z: -0.28, rx: -0.25, snow: 0, mat: 'cloth' });
  return b.build({ actor: true });
}
function rocker() {
  const b = new Builder(), w = TRIM, o = { snow: 0, mat: 'wood' as const };
  for (const s of [-1, 1]) {
    let p: V3 = [s * 0.4, 0.2, -0.75];
    for (let i = 1; i <= 6; i++) { const t = -0.75 + i * 0.25, q: V3 = [s * 0.4, 0.05 + t * t * 0.26, t]; b.rod(p, q, 0.05, w, o); p = q; }
    b.rod([s * 0.4, 0.1, 0.42], [s * 0.42, 1.12, 0.38], 0.05, w, o).rod([s * 0.4, 0.1, -0.35], [s * 0.4, 2.05, -0.62], 0.05, w, o).box(0.14, 0.07, 0.95, w, { x: s * 0.43, y: 1.1, z: -0.02, ...o });
  }
  b.box(0.86, 0.09, 0.82, w, { y: 0.68, ...o }).box(0.86, 0.16, 0.08, w, { y: 1.95, z: -0.6, rx: -0.13, ...o });
  for (let i = 0; i < 4; i++) b.box(0.1, 1.2, 0.05, w, { x: -0.27 + i * 0.18, y: 0.75, z: -0.44, rx: -0.13, ...o });
  b.box(0.9, 0.6, 0.12, 0x6d2226, { y: 1.45, z: -0.42, rx: -0.13, snow: 0, mat: 'cloth' }).box(0.9, 0.12, 0.13, 0xb99a62, { y: 1.6, z: -0.41, rx: -0.13, snow: 0, mat: 'cloth' }); // blanket
  return b.build({ actor: true });
}

/** Chimney smoke: a handful of soft puffs rising, swelling and thinning out. */
function smoke(parent: THREE.Group, x: number, y: number, z: number) {
  const n = 7, mat = new THREE.ShaderMaterial({
    uniforms: worldUniforms(), transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `${BEND_PARS} uniform float uTime, uPixel; attribute float aK; varying float vA; varying float vFogD; varying float vK;
      void main(){ float t = fract(uTime * 0.11 + aK); vK = aK;
        vec3 p = position + vec3(t * t * 3.2 + sin(uTime * 0.5 + aK * 9.0) * 0.3 * t, t * 6.2, -t * 0.8);
        vec4 mv = viewMatrix * bendWorld(modelMatrix * vec4(p, 1.0)); vFogD = length(mv.xyz);
        vA = smoothstep(0.0, 0.12, t) * pow(1.0 - t, 1.4); gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((0.9 + t * 3.0) * uPixel / -mv.z, 1.0, 200.0); }`,
    fragmentShader: /* glsl */ `${FOG_PARS} varying float vA; varying float vK;
      void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0; r += 0.09 * sin(atan(q.y, q.x) * 5.0 + vK * 40.0);
        float a = smoothstep(1.0, 0.25, r) * vA * 0.42 * (1.0 - cityFog()); if (a < 0.01) discard;
        gl_FragColor = vec4(mix(vec3(0.10, 0.12, 0.17), vec3(0.30, 0.29, 0.31), clamp(0.6 - q.y - q.x * 0.6, 0.0, 1.0)), a); }`,
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => [x, y, z]).flat(), 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => i / n), 1));
  const p = new THREE.Points(g, mat); p.frustumCulled = false; p.renderOrder = 3; parent.add(p);
}

/* ------------------------------------------------------------------ assembly */

export default function cotton(ctx: WorldCtx) {
  const rng = makeRng(1225), b = new Builder();
  b.push(SITE.x, 0, SITE.z, RY);
  const loose = new Builder();
  yard(b, rng); against(b, loose, () => { house(b, rng); namePlates(b); fence(b); roofLights(b); }); howdy(b); liveOak(b); decorations(b);
  b.pop();
  ctx.add(b); const strings = loose.build(); strings.userData.actor = true; ctx.add(strings);
  const always = takeGlows(b, shared.uGlow); if (always) ctx.add(always);

  const solid = (x: number, z: number, w: number, d: number, h: number) => { const [wx, wz] = toWorld(x, z); ctx.solid(wx, wz, w, d, h, RY); };
  solid(0, -9, 17, 11, 11); solid(-3.5, -1.5, 9.5, 5.5, 8.6); solid(4.55, -2.5, 8, 3.6, 8.8); solid(OAK[0], OAK[1], 8, 8, 8.4);

  /* everything that moves lives in one group sharing the local frame */
  const live = new THREE.Group();
  live.position.set(SITE.x, 0, SITE.z); live.rotation.y = RY; ctx.root.add(live);
  const swing = swingSeat(); swing.position.set(-6.45, WALL - 0.4, -1.9); live.add(swing);
  const chair = rocker(); chair.position.set(-0.45, FLOOR + 0.05, -1.9); chair.rotation.y = -0.3; live.add(chair);
  smoke(live, 6.1, 12.4, -7.4);

  const pack = new DogPack({
    ground: YARD, gift: new THREE.Vector3(GX, 1.2, GZ),
    track: TRACK,
    finish: [{ exit: [-9.1, 6.7], at: [-4.0, 11.1], yaw: 0.5 }, { exit: [1.2, 9.4], at: [4.75, 11.4], yaw: -0.5 }, { exit: [-1.6, 3.9], at: [1.75, 9.5], yaw: -0.12 }],
  });
  live.add(pack.group);

  // the present that stays in the yard, dropped in the moment Santa's lands
  const gb = new Builder();
  giftBox(gb, 0, 0, 0, 1.75, 1.35, 1.75, C.red, 0xd8c08a, 0.35, 0.13);
  glow(gb, 0, 1.1, -0.8, C.candle, 5, 0.12);
  const gift = gb.build({ actor: true }), gleam = takeGlows(gb, shared.uGlow); if (gleam) gift.add(gleam); gift.position.set(GX, YARD + 0.07, GZ); gift.visible = false; live.add(gift);

  const waves = lightShow(live);
  let lit = -1; // seconds since switch-on, or -1
  bus.on('delivered', (e) => { if (e.id !== 'cotton') return; if (lit < 0) lit = 0; gift.visible = true; pack.delivered(); });
  bus.on('reset', () => { lit = -1; gift.visible = false; for (const w of waves) w.group.visible = false; pack.reset(); });

  const sleigh = new THREE.Vector3(), camera = new THREE.Vector3();
  const localise = (v: THREE.Vector3, out: THREE.Vector3) => { const [x, z] = toLocal(v.x, v.z); return out.set(x, v.y, z); };
  ctx.onFrame((f) => {
    if (lit >= 0) lit += f.dt;
    localise(f.sleigh, sleigh); localise(f.camera.position, camera);
    const far = sleigh.length() > 140 && camera.length() > 200;
    live.visible = !far;
    if (far) return;
    pack.update(f.dt, f.t, sleigh, Math.hypot(sleigh.x, sleigh.z) < 75, camera);
    swing.rotation.x = Math.sin(f.t * 1.5) * 0.13; chair.rotation.x = Math.sin(f.t * 1.9 + 1) * 0.1;
    if (lit < 0) return;
    const k = smooth(0, 0.4, lit); gift.scale.set(k, k * (1 + 0.25 * Math.exp(-lit * 4) * Math.sin(lit * 16)), k);
    for (const w of waves) {
      const t = lit - w.at; w.group.visible = t > 0;
      if (t <= 0) continue;
      // snap on bright, then settle into a slow breath
      const breath = 1 + 0.13 * Math.sin(f.t * 1.6 - w.at * 1.8);
      w.level.value = shared.uGlow.value * (0.72 * smooth(0, 0.18, t) * breath + 0.9 * Math.exp(-t * 2.4) * smooth(0, 0.1, t));
      if (w.pop) { const p = clamp(1 - Math.exp(-t * 7) * Math.cos(t * 13), 0.02, 1.4); w.group.scale.set(w.pop === 'all' ? p : 1, p, w.pop === 'all' ? p : 1); }
    }
  });
}
