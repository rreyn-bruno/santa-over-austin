import * as THREE from 'three';
import { Builder, type P } from '../../kit/Builder';
import { makeRng, type Rng } from '../../core/rng';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { EGGS, FACE_CAMERA } from '../layout';
import { awning, board, bulbFrame, car, folk, garland, gift, lamp, neon, neonStroke, neonText, OUTLINES, picnicTable, shopWindow, skin, snowman, stetson, strand, wisps, wreath, type WindowScene } from '../props/street';
import { agave, oak, xmasTree } from '../props/trees';
import type { Surf } from '../../kit/shaders';
import type { WorldCtx } from '../types';

type V2 = [number, number];
type V3 = [number, number, number];
const STEEL = 0x34383d, ZINC = 0x7c8288, TAR = 0x2a2c30, CANVAS = 0xcfc2a6, OX = 0x9c2a2a, BRASS = 0xc99a4c, WARMWHITE = 0xffd9a0;
const PANES = [0xffb65c, 0xffa246, 0xffc070, 0xff963e] as const;
/** Painted fibreglass that has stood outdoors for forty years. */
const LIT: P = { snow: 0.25, mat: 'gloss', smooth: true };

/* ------------------------------------------------ shared by the roadside districts ------------------------------------------------ */
/** An unseen lamp: puts light on whatever is near (x, y, z). Its pool faces down, so no haze is ever drawn. */
export function flood(b: Builder, x: number, y: number, z: number, r: number, color: number = WARMWHITE, k = 0.5) {
  b.pushR(x, y - 3.2, z, Math.PI, 0, 0).pool(0, 0, r, color, k, 0).pop();
}
/** Turn fresh poster paint into an old painted wall: duller, darker, scuffed, with the brick courses showing through. */
export function aged(g: CanvasRenderingContext2D, w: number, h: number, o: { dark?: number; grey?: number; courses?: number } = {}) {
  g.save();
  g.globalCompositeOperation = 'saturation'; g.fillStyle = `rgba(128,120,112,${o.grey ?? 0.36})`; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(30,24,20,${o.dark ?? 0.2})`; g.fillRect(0, 0, w, h);
  const n = o.courses ?? 0, c = h / Math.max(1, n);
  g.fillStyle = 'rgba(16,12,12,.2)';
  for (let i = 1; i < n; i++) g.fillRect(0, i * c, w, Math.max(1, c * 0.1));
  for (let i = 0; i < n; i++) for (let x = (i % 2) * c * 1.3; x < w; x += c * 2.6) g.fillRect(x, i * c, Math.max(1, c * 0.1), c);
  // flaking, sun-bleach and streaks under the coping
  for (let i = 0; i < 46; i++) { const x = ((i * 0.6180339) % 1) * w, y = ((i * 0.3819) % 1) * h, r = h * (0.02 + 0.07 * ((i * 0.271) % 1)); g.fillStyle = i % 3 ? 'rgba(24,18,16,.10)' : 'rgba(214,200,178,.09)'; g.beginPath(); g.ellipse(x, y, r * 2.1, r * 0.7, i, 0, 7); g.fill(); }
  for (let i = 0; i < 24; i++) { g.fillStyle = 'rgba(14,12,12,.13)'; g.fillRect(((i * 0.7548) % 1) * w, 0, w * 0.004, h * (0.1 + 0.3 * ((i * 0.57) % 1))); }
  g.restore();
}
/** Corrugated sheet, w x h, bottom-centre at the placement point, facing +z before ry. */
export function corrugated(b: Builder, w: number, h: number, color: number, p: P = {}) {
  const n = Math.max(4, Math.round(w / 0.42)), k = w / n, t: number[] = [];
  for (let i = 0; i < n; i++) { const x = -w / 2 + i * k, m = x + k / 2, e = x + k; for (const [a, za, c, zc] of [[x, 0, m, 0.1], [m, 0.1, e, 0]]) t.push(a, 0, za, c, 0, zc, c, h, zc, a, 0, za, c, h, zc, a, h, za); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals();
  b.mesh(g, color, { mat: 'metal', snow: 0, ...p }); g.dispose();
}
/** Raised rooflight: metal kerb, dim panes, snow drifted against one side. */
export function rooflight(b: Builder, x: number, y: number, z: number, w = 1.7, d = 2.6) {
  b.box(w + 0.36, 0.42, d + 0.36, ZINC, { x, y, z, mat: 'metal', snow: 0.8 }).pane(w, d, 0xffa850, { x, y: y + 0.44, z: z + d / 2, rx: -Math.PI / 2, glow: 0.2 });
}
/** The clutter every flat roof collects: air handler, condenser, vent stacks, a duct, a hatch, two rooflights. */
export function roofKit(b: Builder, w: number, d: number, y: number, flip = 1, light = true) {
  const m: P = { mat: 'metal', snow: 1 }, X = (k: number) => flip * w * k;
  // air handler on sleepers, with its fan
  b.box(2.7, 0.22, 0.24, TAR, { x: X(-0.28), y, z: -d * 0.2 - 0.6, snow: 0 }).box(2.7, 0.22, 0.24, TAR, { x: X(-0.28), y, z: -d * 0.2 + 0.6, snow: 0 });
  b.box(2.5, 1.15, 1.8, ZINC, { ...m, x: X(-0.28), y: y + 0.22, z: -d * 0.2 }).cyl(0.58, 0.58, 0.16, 14, TAR, { x: X(-0.28) - 0.5, y: y + 1.36, z: -d * 0.2, snow: 0, mat: 'metal', smooth: true });
  for (let i = 0; i < 4; i++) b.box(1.5, 0.07, 0.05, STEEL, { x: X(-0.28) + 0.3, y: y + 0.42 + i * 0.2, z: -d * 0.2 + 0.91, snow: 0 });
  b.box(0.7, 0.55, d * 0.3, ZINC, { ...m, x: X(-0.28) + 0.6, y: y + 0.1, z: d * 0.02 });
  // stacks and a hatch
  for (const [k, q, h] of [[-0.42, 0.26, 1.5], [-0.38, 0.3, 0.9], [0.4, -0.32, 1.1]]) b.cyl(0.13, 0.13, h, 7, ZINC, { x: X(k), y, z: d * q, snow: 0, mat: 'metal', smooth: true }).cone(0.26, 0.2, 8, ZINC, { x: X(k), y: y + h, z: d * q, mat: 'metal' });
  b.box(1.1, 0.5, 1, 0x4c4f53, { ...m, x: X(0.32), y, z: -d * 0.3 }).box(1.25, 0.1, 1.15, ZINC, { ...m, x: X(0.32), y: y + 0.5, z: -d * 0.3 });
  if (light) for (const k of [0, 0.17]) rooflight(b, X(k), y, -d * 0.12);
}
/** Parapet with a metal coping round a w x d flat roof at height y. */
export function parapet(b: Builder, w: number, d: number, y: number, color: number, mat: Surf, trim: number, h = 0.9) {
  for (const [a, c, x, z] of [[w + 0.3, 0.42, 0, d / 2 - 0.06], [w + 0.3, 0.42, 0, -d / 2 + 0.06], [0.42, d - 0.5, w / 2 - 0.06, 0], [0.42, d - 0.5, -w / 2 + 0.06, 0]]) b.box(a, h, c, color, { x, y, z, mat }).box(a + 0.2, 0.13, c + 0.2, trim, { x, y: y + h, z, mat: 'metal' });
}
/**
 * Gooseneck sign lamp at (x, y, z), hooked toward +z: thin arm and a small enamel shade. It stands high and close to the wall so that
 * from the game camera it never crosses the lettering below; the lamp itself is only seen from underneath, and flood() does the lighting.
 */
export function gooseneck(b: Builder, x: number, y: number, z: number, reach = 1.2, shade: number = 0x1f3a30, power = 1) {
  const r = Math.min(0.5, 0.22 + reach * 0.16), h = y + 0.72;
  b.rod([x, y - 0.1, z], [x, h + 0.34, z + 0.06], 0.04, STEEL, { snow: 0, sides: 4 }).rod([x, h + 0.34, z + 0.06], [x, h + 0.2, z + r], 0.04, STEEL, { snow: 0, sides: 4 });
  b.cone(0.25, 0.26, 10, shade, { x, y: h, z: z + r, mat: 'gloss', smooth: true, snow: 0.3 }).cyl(0.15, 0.15, 0.02, 8, C.candle, { x, y: h - 0.02, z: z + r, snow: 0, glow: 0.4 * power });
}
/** Wire star traced in small warm lamps, the kind a city works crew hangs. s = height. */
export function lampStar(b: Builder, s: number, z = 0, size = 0.55, colors: readonly number[] = WARM_BULBS) {
  const o = OUTLINES.star;
  o.forEach(([x, y], i) => { const [u, v] = o[(i + 1) % 10]; b.rod([x * s, y * s, z], [u * s, v * s, z], 0.05, BRASS, { snow: 0, sides: 3 }).bulb(x * s, y * s, z + 0.05, colors[i % colors.length], size, 0.25, i / 10).bulb((x + u) * s * 0.5, (y + v) * s * 0.5, z + 0.05, colors[(i + 1) % colors.length], size * 0.8, 0.25, i / 10); });
}

/** Cowboy boot, 1 tall, toe toward +x. Shared by the shop's roof giant and Santa's feet. */
function boot(b: Builder, shaft: number, foot: number, trim: number, o: P = LIT) {
  skin(b, [
    { x: 0, y: 1, a: 0.25, b: 0.19 }, { x: 0, y: 0.78, a: 0.215, b: 0.175 }, { x: 0, y: 0.56, a: 0.19, b: 0.16 }, { x: -0.01, y: 0.4, a: 0.18, b: 0.15 },
    { x: 0.02, y: 0.25, a: 0.235, b: 0.155, tilt: 0.4 }, { x: 0.14, y: 0.17, a: 0.2, b: 0.16, tilt: 0.95 }, { x: 0.32, y: 0.12, a: 0.115, b: 0.155, tilt: 1.35 }, { x: 0.49, y: 0.09, a: 0.07, b: 0.115, tilt: 1.52 }, { x: 0.62, y: 0.085, a: 0.03, b: 0.045, tilt: 1.57 },
  ], 18, (_x, y) => (y > 0.47 ? shaft : foot), o);
  b.cyl(0.257, 0.257, 0.035, 18, trim, { ...o, y: 0.972, sz: 0.77 }).cyl(0.215, 0.215, 0.02, 14, 0x16100f, { y: 1.0, sz: 0.76, snow: 0.6 });
  b.extrude([[0, 0.03], [0.6, 0.03], [0.65, 0.07], [0.3, 0.07], [0.05, 0.11]], 0.27, 0x2c1a16, { snow: 0, mat: 'wood' }).extrude([[-0.215, 0], [0.0, 0], [0.03, 0.13], [-0.2, 0.15]], 0.24, 0x2c1a16, { snow: 0, mat: 'wood' });
  for (const s of [-1, 1]) b.box(0.06, 0.13, 0.025, trim, { ...o, y: 0.96, z: s * 0.185, smooth: false });
}

/* ------------------------------------------------ Cowboy Santa ------------------------------------------------ */
const PEACH = 0xe0aa86, WHITE = 0xe9e3d6, COAT = 0xb8262a, GLOVE = 0x4a2f24, JADE = 0x3f7268;
const BIG = 1.12;
/** 9 tall roadside giant in painted fibreglass, facing +z, feet at y = 0. The waving arm and lasso are separate so they can move. */
function cowboySanta(b: Builder) {
  for (const s of [-1, 1]) {
    b.push(s * 0.88, 0, -0.05, -Math.PI / 2 - s * 0.32, 2.5); boot(b, JADE, 0x315a53, BRASS); b.pop();
    b.push(s * 0.88 + s * 0.42, 1.95, 0.0, s * 0.8); b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 0.55, y * 0.55 - 0.3]), 0.08, C.gold, { snow: 0 }).pop();
    b.cyl(0.8, 0.62, 0.95, 14, COAT, { ...LIT, x: s * 0.82, y: 2.35 }).torus(0.62, 0.15, WHITE, { ...LIT, x: s * 0.86, y: 2.46, rx: Math.PI / 2, segs: 14 });
  }
  // coat over a proper belly
  skin(b, [{ y: 2.75, a: 1.72, b: 1.45 }, { y: 3.3, z: 0.08, a: 1.86, b: 1.66 }, { y: 4.0, z: 0.14, a: 1.86, b: 1.72 }, { y: 4.8, z: 0.06, a: 1.64, b: 1.42 }, { y: 5.4, a: 1.44, b: 1.12 }, { y: 5.85, a: 1.12, b: 0.86 }, { y: 6.15, a: 0.7, b: 0.6 }], 18, COAT, LIT);
  b.torus(1.62, 0.22, WHITE, { ...LIT, y: 2.86, rx: Math.PI / 2, sy: 0.88, segs: 20 });
  skin(b, [{ y: 3.66, z: 0.12, a: 1.9, b: 1.73 }, { y: 4.0, z: 0.14, a: 1.9, b: 1.76 }], 18, GLOVE, LIT);
  b.box(1.15, 0.86, 0.14, C.gold, { y: 3.4, z: 1.88, snow: 0 }).extrude(OUTLINES.star.map(([x, y]): V2 => [x * 0.85, y * 0.85 - 0.42]), 0.12, 0xd8bd7a, { snow: 0, mat: 'metal', y: 3.84, z: 1.99 });
  b.box(0.36, 1.5, 0.14, WHITE, { ...LIT, y: 4.1, z: 1.54, rx: -0.24, smooth: false });
  for (const y of [4.5, 5.0]) b.sphere(0.12, C.gold, { snow: 0, y, z: 1.74 - (y - 4.05) * 0.38, detail: 0, smooth: true });
  // bandana
  skin(b, [{ y: 5.75, z: 0.1, a: 1.05, b: 0.92 }, { y: 6.2, z: 0.06, a: 0.8, b: 0.76 }], 14, 0x2f4c66, LIT);
  // chin up, so he watches passing sleighs
  b.pushR(0, 6, 0, -0.36, 0, 0).push(0, -6, 0);
  b.sphere(1, PEACH, { ...LIT, snow: 0, y: 6.92, z: 0.03, sy: 1, detail: 2 });
  // beard in one carved mass, moustache, sideburns
  skin(b, [{ y: 6.92, z: 0.02, a: 1.03, b: 0.9 }, { y: 6.6, z: 0.24, a: 1.03, b: 0.88 }, { y: 6.15, z: 0.46, a: 0.93, b: 0.74 }, { y: 5.7, z: 0.66, a: 0.72, b: 0.56 }, { y: 5.25, z: 0.82, a: 0.46, b: 0.36 }, { y: 4.9, z: 0.92, a: 0.18, b: 0.15 }], 16, WHITE, { ...LIT, snow: 0 });
  for (const s of [-1, 1]) {
    b.sphere(0.34, 0xd9d3c6, { ...LIT, mat: 'plaster', snow: 0, detail: 1, x: s * 0.31, y: 6.63, z: 1.03, sx: 1.35, sy: 0.46, sz: 0.7, rz: -s * 0.3 });
    b.sphere(0.085, 0x120d0c, { x: s * 0.33, y: 7.12, z: 0.94, snow: 0, smooth: true, detail: 0, mat: 'gloss' });
    b.sphere(0.2, WHITE, { ...LIT, mat: 'plaster', snow: 0, detail: 0, x: s * 0.36, y: 7.33, z: 0.9, sx: 1.25, sy: 0.4, sz: 0.6, rz: s * 0.16 });
    b.sphere(0.24, WHITE, { ...LIT, mat: 'plaster', snow: 0, detail: 0, x: s * 0.94, y: 7.08, z: 0, sy: 1.7, sx: 0.6 });
  }
  b.sphere(0.19, 0xc4705c, { ...LIT, snow: 0, y: 6.86, z: 1.06, detail: 0 });
  stetson(b, 0, 7.66, -0.12, 1.12, 0xb08a5c, OX, { snow: 0.5, smooth: false, mat: 'cloth' });
  b.pop().pop();
  // rope arm, raised
  b.rod([-1.2, 5.45, 0.05], [-2.35, 6.1, 0.45], 0.54, COAT, { ...LIT, r2: 0.43, sides: 12 }).sphere(0.43, COAT, { ...LIT, x: -2.35, y: 6.1, z: 0.45 }).rod([-2.35, 6.1, 0.45], [-2.75, 7.4, 0.55], 0.43, COAT, { ...LIT, r2: 0.35, sides: 12 });
  b.torus(0.36, 0.13, WHITE, { ...LIT, x: -2.78, y: 7.45, z: 0.55, rx: Math.PI / 2, segs: 12 }).sphere(0.4, GLOVE, { ...LIT, x: -2.86, y: 7.88, z: 0.56 });
  b.sphere(0.54, COAT, { ...LIT, x: 1.25, y: 5.44, z: 0.05 });
}
/** Left arm, pivot at the shoulder. */
const waveArm = () => new Builder().rod([0, 0, 0], [1.15, 0.1, 0.25], 0.52, 0x8c1e20, { ...LIT, r2: 0.43, sides: 12 }).sphere(0.43, 0x8c1e20, { ...LIT, x: 1.15, y: 0.1, z: 0.25 }).rod([1.15, 0.1, 0.25], [1.75, 1.5, 0.5], 0.43, 0x8c1e20, { ...LIT, r2: 0.35, sides: 12 })
  .torus(0.36, 0.13, WHITE, { ...LIT, x: 1.78, y: 1.55, z: 0.5, rx: Math.PI / 2, rz: 0.3, segs: 12 }).sphere(0.4, GLOVE, { ...LIT, x: 1.9, y: 2.05, z: 0.55, sy: 1.15, sz: 0.7 })
  .rod([1.72, 2.0, 0.6], [1.42, 2.35, 0.65], 0.13, GLOVE, { ...LIT, sides: 7 }).rod([1.8, 2.3, 0.55], [1.72, 2.8, 0.55], 0.12, GLOVE, { ...LIT, sides: 7 }).rod([1.95, 2.35, 0.55], [1.98, 2.9, 0.55], 0.12, GLOVE, { ...LIT, sides: 7 }).rod([2.1, 2.25, 0.55], [2.26, 2.72, 0.55], 0.12, GLOVE, { ...LIT, sides: 7 });
const ROPE = 0x8c6d45;
function lasso() {
  const b = new Builder(), n = 26, R = 2.3; let q: V3 = [R, 0, 0];
  for (let i = 1; i <= n; i++) { const a = (i / n) * 6.2832, k: V3 = [Math.cos(a) * R, Math.sin(a * 3) * 0.16, Math.sin(a) * R * 0.92]; b.rod(q, k, 0.07, ROPE, { snow: 0, sides: 5, mat: 'cloth' }); b.bulb(k[0], k[1] + 0.08, k[2], WARM_BULBS[i % 3], 0.7, 0.3, (i * 0.38) % 1); q = k; }
  return b;
}
function santaLot(ctx: WorldCtx, b: Builder, rng: Rng) {
  const e = EGGS.find((g) => g.id === 'cowboySanta')!, ry = FACE_CAMERA * 0.9, base = 1.1;
  b.push(e.x, 0, e.z, ry);
  b.cyl(3, 3.2, base, 20, C.limestone).cyl(3.14, 3.14, 0.16, 20, 0x8f8672, { y: base - 0.14, mat: 'stone' });
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; b.bulb(Math.cos(a) * 3.2, base + 0.04, Math.sin(a) * 3.2, WARM_BULBS[i % 3], 0.55, 0.3, (i % 4) / 4); }
  b.push(0, base, 0, 0, BIG); cowboySanta(b); b.pop();
  board(b, 'soco-howdy', 7, 1.75, 0x7a1f24, [{ t: 'Ho Ho Howdy!', px: 0.62, y: 0.7, color: 0xe6cf9f }], { y: 0.2, z: 4.1, rx: -0.16, border: BRASS, glow: 0.34, back: 0x2a1c16 });
  // two real floodlights in the snow, aimed up at him
  for (const s of [-1, 1]) { b.box(0.8, 0.45, 0.5, C.ink, { x: s * 4.6, z: 3.9, rx: -0.6 }).halo(s * 4.6, 0.62, 3.55, C.candle, 1.7, 0.5); }
  flood(b, 0, 7, 3.2, 4.2, WARMWHITE, 2.2); flood(b, 0, 4.2, 4.8, 4, WARMWHITE, 1.6); flood(b, 0, 8, -2.6, 3.4, WARMWHITE, 0.7); b.pop();
  // the tree lot around his boots
  for (const [x, z, h] of [[14.2, 216.5, 3.8], [17.6, 216, 4.6], [21, 216.8, 3.6], [24.5, 216, 5], [28, 216.6, 4], [31.4, 217, 4.7], [32, 221.4, 3.5], [32.2, 226, 4.2], [14.2, 235.8, 2.8], [17.4, 237, 3.4], [32, 231.4, 3.2]]) xmasTree(b, x, 0, z, h, { size: 0.34, star: h > 4.4, bulbs: h > 4.9 ? BULBS : WARM_BULBS });
  for (const [x, z] of [[13, 214], [33, 214], [33, 238], [13, 238]]) b.cyl(0.09, 0.13, 5, 6, C.wood, { x, z, snow: 0 });
  strand(b, [13, 4.9, 214], [33, 4.9, 214], WARM_BULBS, { size: 0.62 }); strand(b, [33, 4.9, 214], [33, 4.9, 238], WARM_BULBS, { size: 0.62 }); strand(b, [13, 4.9, 214], [13, 4.9, 238], WARM_BULBS, { size: 0.62 });
  // the lot's plank hut
  b.box(2.6, 2.4, 2, 0x8a6246, { x: 15.4, z: 222.4, mat: 'siding' }).gable(3.2, 1, 2.8, 0x4a4e52, { x: 15.4, y: 2.4, z: 222.4, mat: 'metal' }).box(1.95, 1.2, 0.08, 0x3b2a20, { x: 15.4, y: 1, z: 223.4, snow: 0 }).pane(1.65, 0.95, 0xffb65c, { x: 15.4, y: 1.12, z: 223.46, glow: 0.42 }).box(2, 0.1, 0.4, C.wood, { x: 15.4, y: 0.95, z: 223.6 });
  board(b, 'soco-trees', 4.4, 1.5, 0x24553d, [{ t: 'TREES', px: 0.72, y: 0.76, color: 0xd9cba9, font: 'sign' }], { x: 15.4, y: 3.5, z: 223.4, ry: 0.3, border: 0xb3a27c, glow: 0.32, back: 0x4a3324 });
  for (const s of [-1.3, 1.3]) gooseneck(b, 15.6 + s, 5.05, 223.4 - s * 0.3, 0.7, 0x1f3a30, 0.8);
  for (const [x, z, r] of [[17.6, 224.4, -0.6], [19.4, 232.6, 2.4], [18.6, 233.6, 2], [22, 234.4, 3], [30, 219.4, 1]]) folk(b, x, z, r, rng);
  folk(b, 20.6, 234.2, 2.8, rng, { s: 0.62, hat: 'cowboy' }); gift(b, 29.5, 0, 232, 1, C.red); gift(b, 30.8, 0, 233.2, 0.8, C.pine, C.cream);
  ctx.solid(e.x, e.z, 7, 5, 12, ry);
  // moving parts
  const g = (m: Builder, x: number, y: number, z: number) => { const o = m.build({ castShadow: false }); o.position.set(x, y, z); return o; };
  const arm = g(waveArm(), 1.35, 5.6, 0.05), rope = g(lasso(), -3.1, 10.1, 0.4), pivot = new Builder().rod([-2.86, 8.1, 0.56], [-3.1, 9.4, 0.5], 0.07, ROPE, { snow: 0, mat: 'cloth' }).rod([-3.1, 9.4, 0.5], [-2.1, 10.05, 1.6], 0.07, ROPE, { snow: 0, mat: 'cloth' }).build({ castShadow: false });
  pivot.position.set(e.x, base, e.z); pivot.rotation.y = ry; pivot.scale.setScalar(BIG); pivot.add(arm, rope); ctx.add(pivot);
  rope.userData.actor = true; // it spins: do not bake its light into the snow
  ctx.onFrame((f) => {
    if (Math.hypot(f.sleigh.x - e.x, f.sleigh.z - e.z) > (f.low ? 80 : 140) && f.sleigh.x < 9000) return;
    arm.rotation.z = -0.12 + Math.sin(f.t * 3.4) * 0.26; rope.rotation.set(0.42 + Math.sin(f.t * 1.3) * 0.07, f.t * 1.5, 0.12, 'XYZ');
  });
}

/* ------------------------------------------------ shops ------------------------------------------------ */
interface Shop { x: number; z: number; w: number; d: number; h: number; wall: number; mat: Surf; trim: number; accent: number; scene: WindowScene; side: 1 | -1; south?: WindowScene | 'none'; bulbs?: readonly number[]; plain?: boolean }
/** Glazed shopfront bay on a wall facing +z: tiled stall riser, frame, plate glass, transom lights and a snowy sill. */
function bay(b: Builder, x: number, z: number, w: number, scene: WindowScene, trim: number, riser: number) {
  b.box(w + 0.3, 0.72, 0.16, riser, { x, z: z + 0.06, snow: 0, mat: 'brick' }).box(w + 0.3, 3.5, 0.1, trim, { x, y: 0.7, z: z + 0.02, snow: 0, mat: 'wood' });
  shopWindow(b, scene, w, 2.4, { x, y: 0.86, z: z + 0.05, glow: 0.3 });
  const n = Math.max(2, Math.round(w / 1.1)); for (let i = 0; i < n; i++) b.pane((w / n) * 0.92, 0.62, PANES[i % 4], { x: x - w / 2 + (w / n) * (i + 0.5), y: 3.42, z: z + 0.09, glow: 0.3 });
  b.box(w + 0.42, 0.1, 0.34, trim, { x, y: 0.72, z: z + 0.16, mat: 'wood' });
}
/** One-storey avenue shop. w runs across (x), d along the avenue (z). side = +1 fronts east (west side of the street). */
function shop(b: Builder, s: Shop) {
  const roof = 0x55585c;
  b.push(s.x, 0, s.z);
  b.box(s.w, s.h, s.d, s.wall, { mat: s.mat }).box(s.w - 0.4, 0.05, s.d - 0.4, roof, { y: s.h, snow: 0.92 }).box(s.w + 0.14, 0.55, s.d + 0.14, 0x55504a, { mat: 'stone', snow: 0.7 });
  parapet(b, s.w, s.d, s.h, s.wall, s.mat, s.trim);
  // street front
  b.push((s.side * s.w) / 2, 0, 0, (s.side * Math.PI) / 2);
  const n = Math.round(s.d / 5), k = s.d / n;
  for (let i = 0; i < n; i++) {
    const x = -s.d / 2 + k * (i + 0.5);
    if (i === n >> 1) {
      b.box(2, 3.4, 0.14, s.trim, { x, z: 0.05, snow: 0, mat: 'wood' }).box(1.4, 2.6, 0.1, shadeOf(s.accent, 0.8), { x, y: 0.1, z: 0.12, snow: 0, mat: 'wood' }).pane(0.95, 1.5, C.amber, { x, y: 0.95, z: 0.18, glow: 0.42 }).pane(1.4, 0.5, C.amber, { x, y: 2.82, z: 0.14, glow: 0.36 });
      b.box(1.9, 0.14, 0.8, C.sidewalk, { x, z: 0.42 }); wreath(b, x, 2, 0.26, 0.36);
    } else bay(b, x, 0, k * 0.8, s.scene, s.trim, 0x3d3632);
  }
  for (let i = 0; i <= n; i++) b.box(0.42, s.h, 0.2, s.wall, { x: Math.max(-s.d / 2 + 0.21, Math.min(s.d / 2 - 0.21, -s.d / 2 + k * i)), z: 0.08, mat: s.mat, snow: 0 });
  b.box(s.d + 0.3, 0.2, 0.36, s.trim, { y: 4.22, z: 0.12, mat: 'wood' });
  awning(b, 0, 4.16, 0.12, s.d - 0.8, 1.8, s.accent, s.plain ? shadeOf(s.accent, 0.88) : CANVAS, 0.75);
  b.pool(0, 2.4, s.d * 0.46, C.amber, 0.3, 0.14, 3).pop();
  // south wall
  const sx = s.side * s.w * 0.2;
  if (s.south !== 'none') {
    const w = Math.min(7.4, s.w * 0.46); bay(b, sx, s.d / 2, w, s.south ?? s.scene, s.trim, 0x3d3632);
    awning(b, sx, 4.16, s.d / 2 + 0.05, w + 0.6, 1.4, s.accent, s.plain ? shadeOf(s.accent, 0.88) : CANVAS, 0.65); b.pool(sx, s.d / 2 + 2, 4.4, C.amber, 0.3, 0.14, 2.6);
    if (s.w > 15) { const x = -s.side * s.w * 0.27; b.box(2.3, 2, 0.12, s.trim, { x, y: 1.05, z: s.d / 2 + 0.02, snow: 0, mat: 'wood' }).pane(1.95, 1.7, 0xffb65c, { x, y: 1.2, z: s.d / 2 + 0.1, glow: 0.34 }).box(2.5, 0.13, 0.4, s.trim, { x, y: 1, z: s.d / 2 + 0.16 }); }
  }
  flood(b, -sx, 2.6, s.d / 2 + 2, s.w * 0.24, C.candle, 0.2); // what spills over from the street
  // downpipe, scupper and meter box at the back corner
  const bx = -s.side * (s.w / 2 - 0.5); b.box(0.5, 0.4, 0.4, ZINC, { x: bx, y: s.h - 0.5, z: s.d / 2 + 0.16, mat: 'metal' }).cyl(0.1, 0.1, s.h - 0.6, 6, ZINC, { x: bx, z: s.d / 2 + 0.18, mat: 'metal', snow: 0 }).box(0.55, 0.8, 0.26, 0x565b5e, { x: bx + s.side * 1.1, y: 1.2, z: s.d / 2 + 0.12, mat: 'metal' });
  // lamps along the street edges of the roof
  const y = s.h + 1.08, e = s.w / 2 + 0.3, zz = s.d / 2 + 0.24, cols = s.bulbs ?? WARM_BULBS;
  b.lights([-e, y, zz], [e, y, zz], cols, { gap: 1.0, size: 0.55, twinkle: 0.25 }).lights([s.side * e, y, zz], [s.side * e, y, -zz], cols, { gap: 1.0, size: 0.55, twinkle: 0.25 });
  roofKit(b, s.w, s.d, s.h, s.side);
  b.box(0.95, 1.7, 0.95, C.brick, { x: -s.side * s.w * 0.44, y: s.h, z: -s.d * 0.34 }).box(1.2, 0.2, 1.2, 0x6a645c, { x: -s.side * s.w * 0.44, y: s.h + 1.7, z: -s.d * 0.34, mat: 'stone' });
  b.pop();
}
/** Multiply a colour. */
const shadeOf = (c: number, k: number) => (Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k);
/** Rooftop scaffold legs for a sign w wide whose base sits h above the roof. */
function legs(b: Builder, w: number, h: number) { for (const s of [-1, 0, 1]) b.rod([s * w * 0.36, -h, -0.25], [s * w * 0.36, 0.4, -0.25], 0.09, STEEL, { snow: 0 }).rod([s * w * 0.36, 0.2, -0.25], [s * w * 0.36, -h, -1.8], 0.06, STEEL, { snow: 0, sides: 3 }); b.rod([-w * 0.36, -h * 0.5, -0.25], [w * 0.36, -h * 0.5, -0.25], 0.05, STEEL, { snow: 0, sides: 3 }); }
/** Row of gooseneck lamps over the top edge of a w x h board. */
function overLamps(b: Builder, w: number, h: number, n: number) { for (let i = 0; i < n; i++) gooseneck(b, (w * 0.72 * (i / (n - 1) - 0.5)), h + 0.1, 0, 1.15); flood(b, 0, h * 0.7, 1.6, w * 0.34, WARMWHITE, 0.5); }

function bootShop(ctx: WorldCtx, b: Builder) {
  shop(b, { x: -21.5, z: 211, w: 21, d: 17, h: 5.4, wall: 0x9e5c46, mat: 'brick', trim: 0x4b3527, accent: OX, scene: 'boots', side: 1 });
  // the boot: nine metres of oxblood enamel on a steel frame
  b.push(-22, 5.4, 211.5, -0.12);
  b.cyl(3.6, 3.8, 0.45, 20, 0x3d3f42, { x: 1.4, mat: 'metal' });
  b.push(-0.2, 0.45, 0, 0, 9.6); boot(b, 0xc02229, 0x9c1b22, 0xd0ab68, { ...LIT, snow: 0.6 }); b.pop();
  for (const s of [-1, 1]) {
    b.push(-0.25, 0.45, s * 1.76);
    b.push(0, 5.6, 0, s < 0 ? Math.PI : 0); b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 2.1, y * 2.1]), 0.2, C.gold, { snow: 0.4 }); lampStar(b, 2.35, 0.16, 0.5); b.pop();
    neon(b, [[-1.7, 4.8], [-0.9, 5.5], [0, 4.7], [0.9, 5.5], [1.65, 4.8]], 0xffb45e, { closed: false, r: 0.07, glow: 0.45 }); neon(b, [[-1.6, 4.1], [-0.8, 4.8], [0, 4.0], [0.8, 4.8], [1.55, 4.1]], 0xffe2b4, { closed: false, r: 0.05, glow: 0.4 }); b.pop();
  }
  // three roof floods in its shadow
  for (const [x, z] of [[-3.4, 3], [1.4, 3.8], [5.4, 2.6]]) b.box(0.7, 0.4, 0.45, C.ink, { x, y: 0, z, rx: -0.7 }).bulb(x, 0.42, z - 0.2, C.candle, 1.2, 0);
  flood(b, 0.2, 7, 3.2, 4.4, WARMWHITE, 4.5); flood(b, 4, 4, 2.6, 3.4, WARMWHITE, 2); flood(b, -0.6, 7, -3, 3.4, WARMWHITE, 1.4); b.pop();
  b.push(-17.4, 6.8, 219.9, FACE_CAMERA * 0.45); board(b, 'soco-boots', 12.8, 2.3, 0x5e1a1e, [{ t: 'JINGLE SPURS BOOT CO.', px: 0.56, y: 0.7, color: 0xe8cf9c }], { border: BRASS, glow: 0.36, back: STEEL }); legs(b, 12.8, 1.3); overLamps(b, 12.8, 2.3, 4); b.pop();
  ctx.solid(-21.5, 211, 21, 17, 6.4); ctx.solid(-20.5, 211.5, 8, 4.5, 16);
}
function club(ctx: WorldCtx, b: Builder) {
  const x = -21, z = 234, w = 20, d = 15, h = 5.2;
  b.push(x, 0, z);
  b.box(w, h, d, 0x6a353a).box(w - 0.4, 0.05, d - 0.4, 0x4a4c50, { y: h, snow: 0.92 }).box(w + 0.12, 0.8, d + 0.12, 0x24262a, { mat: 'gloss', snow: 0 }); parapet(b, w, d, h, 0x6a353a, 'plaster', 0x2c2a2c, 0.6);
  // glass block with the stage behind it, letterboard on the south wall
  for (const wx of [-7.4, -4.4]) { b.box(2.6, 1.9, 0.08, 0x1d1718, { x: wx, y: 1.6, z: d / 2 + 0.02, snow: 0 }); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.box(0.54, 0.5, 0.08, 0xd8713c, { x: wx - 0.88 + i * 0.585, y: 1.72 + j * 0.56, z: d / 2 + 0.06, glow: 0.19 + ((i * 3 + j * 5) % 4) * 0.03, snow: 0 }); }
  board(b, 'soco-letterboard', 10.4, 3.1, 0xe8d6ab, [{ t: 'TONITE  9PM', px: 0.27, y: 0.31, color: 0x7a1c22, font: 'sign' }, { t: 'THE POLAR BEAR CUBS', px: 0.32, y: 0.62, color: C.ink, font: 'sign' }, { t: '+ DANCER & PRANCER', px: 0.27, y: 0.91, color: C.ink, font: 'sign' }], { x: 3.6, y: 1.35, z: d / 2 + 0.12, glow: 0.3, back: STEEL });
  b.push(3.6, 1.2, d / 2 + 0.3); bulbFrame(b, 10.8, 3.4, 0, WARM_BULBS, 0.95, 0.5); b.pop(); b.pool(1, d / 2 + 2.4, 6, C.amber, 0.24, 0.14, 2.6);
  // door side
  b.push(w / 2, 0, 0, Math.PI / 2).box(3, 3.3, 0.08, 0x241a1a, { z: 0.03, snow: 0 }); for (const s of [-1, 1]) b.box(1.24, 2.8, 0.1, OX, { x: s * 0.66, y: 0.1, z: 0.08, snow: 0, mat: 'wood' }).cyl(0.34, 0.34, 0.04, 14, 0xffa850, { x: s * 0.66, y: 1.95, z: 0.13, rx: Math.PI / 2, glow: 0.4 });
  for (const s of [-1, 1]) b.box(3.3, 2, 0.08, 0x241a1a, { x: s * 4.6, y: 1.45, z: 0.02, snow: 0 }).pane(3, 1.7, 0xff9a4c, { x: s * 4.6, y: 1.6, z: 0.07, glow: 0.3 }).box(3.4, 0.12, 0.36, 0x2c2a2c, { x: s * 4.6, y: 1.42, z: 0.14 });
  awning(b, 0, 4.4, 0.1, d - 1, 1.9, 0x2a1c1e, 0x33211f, 0.7); b.pool(0, 2, 6, 0xff9a5a, 0.32, 0.14, 3).pop();
  // sign: tapered enamel fin crossed by a dark lozenge of script neon
  b.push(4.2, h + 0.6, 5.4, FACE_CAMERA * 0.95);
  b.extrude([[-1.3, 0], [1.3, 0], [2.4, 8.4], [0, 9.6], [-2.4, 8.4]], 0.7, 0xa02a2c, { mat: 'gloss' });
  neon(b, [[-1.05, 0.25], [1.05, 0.25], [2.1, 8.2], [0, 9.2], [-2.1, 8.2]], 0xff4a34, { z: 0.42, r: 0.055, glow: 0.42 });
  b.extrude(Array.from({ length: 28 }, (_, i): V2 => { const a = (i / 28) * 6.283, c = Math.cos(a), k = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), 0.55) * 7.4, 4.5 + Math.sign(k) * Math.pow(Math.abs(k), 0.8) * 1.95]; }), 0.8, 0x2b434b, { z: 0.3, mat: 'gloss' });
  b.sign('soco-tinsel', 13, 3.2, (g, W, H) => { g.fillStyle = '#121d22'; g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.5, H * 0.5, 0, 0, 7); g.fill(); neonText(g, 'Club Tinsel', W / 2, H * 0.67, W * 0.88, H * 0.68, 0xe89030); neonStroke(g, 0xd98838, H * 0.022, () => { g.beginPath(); g.moveTo(W * 0.16, H * 0.8); g.quadraticCurveTo(W * 0.5, H * 0.72, W * 0.8, H * 0.82); g.stroke(); }); }, { y: 2.9, z: 0.74, glow: 0.42, ppu: 40 });
  b.push(0, 8.1, 0.3); lampStar(b, 2.6, 0.1, 0.6); b.pop();
  for (const s of [-1, 1]) b.rod([s * 1.2, -0.6, -2.4], [s * 1.6, 5, -0.3], 0.07, STEEL, { snow: 0, sides: 4 });
  flood(b, 0, 5, 2.2, 4.6, 0xffb870, 0.9); b.pop();
  garland(b, [-w / 2, h + 0.3, d / 2 + 0.4], [0, h + 0.3, d / 2 + 0.4], 0.4, WARM_BULBS); garland(b, [0, h + 0.3, d / 2 + 0.4], [w / 2, h + 0.3, d / 2 + 0.4], 0.4, WARM_BULBS);
  roofKit(b, w, d, h, 1); b.pop();
  ctx.solid(x, z, w, d, h + 0.7); ctx.solid(x + 4.2, z + 5.4, 14, 2, 15, FACE_CAMERA);
}
function guitarShop(ctx: WorldCtx, b: Builder) {
  shop(b, { x: -22, z: 254, w: 19, d: 14, h: 5, wall: 0x4e6e60, mat: 'brick', trim: 0xa8987a, accent: 0x9a6a3a, scene: 'guitars', side: 1, plain: true });
  // giant dreadnought propped at the corner: spruce top, mahogany sides, ebony board
  b.pushR(-15.4, 0.15, 263.2, -0.13, FACE_CAMERA, 0.07);
  const o = OUTLINES.guitar.map(([x, y]): V2 => [x * 14, y * 15]), sm = new THREE.CatmullRomCurve3(o.map(([x, y]) => new THREE.Vector3(x, y, 0)).filter((p) => p.y < 7.9).sort((p, q) => Math.atan2(p.x, 4 - p.y) - Math.atan2(q.x, 4 - q.y)), true, 'catmullrom', 0.5).getPoints(44).slice(0, -1).map((p): V2 => [p.x, p.y]);
  const top = sm.map(([x, y]): V2 => [x * 0.95, 0.2 + y * 0.95]);
  b.extrude(sm, 1.7, 0x7c4128, { mat: 'wood', snow: 1 }).extrude(top, 0.1, 0xe2ad66, { z: 0.88, mat: 'wood', snow: 0 });
  b.extrude([[-0.5, 7.4], [0.5, 7.4], [0.48, 12.7], [0.98, 13.1], [0.98, 14.7], [0, 15], [-0.98, 14.7], [-0.98, 13.1], [-0.48, 12.7]], 0.7, 0x7c4128, { z: 0.4, mat: 'wood' });
  b.cyl(1.05, 1.05, 0.08, 24, 0x140d0b, { y: 5.6, z: 0.9, rx: Math.PI / 2, snow: 0 }).torus(1.28, 0.07, 0xd9c7a0, { y: 5.6, z: 0.95, segs: 28, sides: 4, snow: 0 }).torus(1.46, 0.035, 0x3a1c12, { y: 5.6, z: 0.95, segs: 28, sides: 3, snow: 0 });
  b.box(0.95, 6.8, 0.3, 0x1f1512, { y: 5.9, z: 0.92, snow: 0, mat: 'wood' }).box(2.5, 0.4, 0.32, 0x1f1512, { y: 2.4, z: 1.0, snow: 0.5, mat: 'wood' });
  b.extrude([[1, 0], [2.3, 0.6], [2.2, 2.4], [1.2, 1.9]], 0.05, 0x2a1210, { y: 3, z: 0.96, snow: 0, mat: 'gloss' });
  for (let i = 0; i < 9; i++) b.box(0.95, 0.05, 0.05, 0xb7b2a4, { y: 6.6 + i * (0.84 - i * 0.025), z: 1.09, snow: 0, mat: 'metal' });
  for (const s of [-0.3, -0.1, 0.1, 0.3]) b.rod([s, 2.7, 1.22], [s, 13.6, 1.1], 0.02, 0xb9b09a, { snow: 0, sides: 3, mat: 'metal' });
  for (const s of [-1, 1]) for (const y of [13.3, 13.9, 14.4]) b.cyl(0.16, 0.16, 0.5, 8, BRASS, { x: s * 1.2, y, z: 0.4, rz: s * Math.PI / 2, snow: 0, mat: 'metal' });
  // traced in small warm bulbs
  sm.forEach((p) => b.bulb(p[0], p[1], 0.95, WARM_BULBS[Math.floor(Math.abs(p[0]) * 7) % 3], 0.5, 0.2, (p[1] * 0.37) % 1));
  wreath(b, 0, 11.4, 1.3, 0.85);
  flood(b, 0, 6, 3.4, 4, WARMWHITE, 4); b.box(0.8, 0.4, 0.5, C.ink, { x: 3.4, z: 3.6, rx: -0.6 }).box(0.8, 0.4, 0.5, C.ink, { x: -3.4, z: 3.6, rx: -0.6 }).halo(3.4, 0.5, 3.4, C.candle, 1.5, 0.4).halo(-3.4, 0.5, 3.4, C.candle, 1.5, 0.4); b.pop();
  b.push(-25, 6.6, 261.4, FACE_CAMERA * 0.45); board(b, 'soco-guitars', 11.5, 2.7, 0x22384a, [{ t: 'Six & Twelve Days', px: 0.5, y: 0.5, color: 0xe8cf9c }, { t: 'GUITARS · PICKIN\' & GRINNIN\'', px: 0.27, y: 0.86, color: 0xb9b7a8, font: 'sign' }], { border: BRASS, glow: 0.36, back: STEEL }); legs(b, 11.5, 1.6); overLamps(b, 11.5, 2.7, 4); b.pop();
  ctx.solid(-22, 254, 19, 14, 6); ctx.solid(-15.4, 263.2, 6, 2, 15, FACE_CAMERA);
}

function motel(ctx: WorldCtx, b: Builder, rng: Rng) {
  const wall = 0xc0a582, teal = 0x3d6562, iron = 0x3b3e40, doors = [OX, teal, 0xb0863f, 0x4f6c8c, 0x8a4a3c];
  const room = (x: number, y: number, i: number, lit: boolean) => {
    b.box(1.5, 2.6, 0.1, 0xa39376, { x: x - 0.8, y, z: 0.03, snow: 0, mat: 'wood' }).box(1.15, 2.35, 0.12, doors[i % 5], { x: x - 0.8, y, z: 0.05, snow: 0, mat: 'wood' });
    b.box(1.95, 1.65, 0.1, 0xa39376, { x: x + 0.95, y: y + 0.66, z: 0.03, snow: 0, mat: 'wood' }).pane(1.65, 1.35, lit ? PANES[(i * 3) % 4] : 0x20242c, { x: x + 0.95, y: y + 0.8, z: 0.1, glow: lit ? 0.3 + (i % 3) * 0.05 : 0 }).box(2.05, 0.1, 0.26, 0xa39376, { x: x + 0.95, y: y + 0.62, z: 0.1 });
    b.cyl(0.13, 0.17, 0.26, 7, C.candle, { x: x + 0.02, y: y + 1.95, z: 0.18, glow: 0.45, snow: 0 });
    if (i % 4 === 1) wreath(b, x - 0.8, y + 1.55, 0.16, 0.26);
  };
  // north wing: two storeys of doors and a gallery, facing the courtyard
  b.push(-23, 0, 273.5);
  b.box(20, 7, 6, wall).box(20.1, 0.5, 6.1, 0x5e5549, { mat: 'stone', snow: 0 }).box(21, 0.36, 8.6, teal, { y: 7, z: 1, mat: 'wood' }).box(20.6, 0.22, 2.2, 0x6f675a, { y: 3.42, z: 3.9, mat: 'stone', snow: 0.5 });
  for (let f = 0; f < 2; f++) for (let i = 0; i < 5; i++) b.at(0, 0, 3, 0, () => room(-8 + i * 4, f * 3.6 + (f ? 0.04 : 0.1), i + f * 2, (i * 2 + f) % 5 !== 2));
  for (let i = 0; i < 6; i++) b.cyl(0.08, 0.08, 7, 7, iron, { x: -10 + i * 4, z: 4.9, snow: 0, mat: 'metal', smooth: true });
  b.box(20, 0.09, 0.12, iron, { y: 4.62, z: 4.9 }); for (let i = 0; i < 40; i++) b.box(0.05, 0.95, 0.05, iron, { x: -9.75 + i * 0.5, y: 3.67, z: 4.9, snow: 0 });
  // stair up to the gallery, roof clutter, eaves lights
  for (let i = 0; i < 9; i++) b.box(1.5, 0.09, 0.42, 0x6f675a, { x: 11.2, y: 0.36 + i * 0.38, z: 1.9 + i * 0.36 - 0.6, mat: 'stone' });
  for (const s of [-0.75, 0.75]) b.rod([11.2 + s, 0.2, 1], [11.2 + s, 3.5, 4.4], 0.08, iron, { snow: 0, sides: 4 });
  for (const [x, z] of [[-7, -0.6], [1, -0.8], [7, -0.4]]) b.box(1.5, 0.8, 1.2, ZINC, { x, y: 7.36, z, mat: 'metal' }).cyl(0.4, 0.4, 0.08, 12, TAR, { x, y: 8.16, z, snow: 0 }); b.cyl(0.12, 0.12, 1.1, 6, ZINC, { x: -3, y: 7.36, z: -1.2, snow: 0, mat: 'metal' });
  b.lights([-10.3, 6.95, 5.35], [10.3, 6.95, 5.35], WARM_BULBS, { gap: 0.9, size: 0.55, twinkle: 0.25 }).lights([-10.2, 3.4, 5.08], [10.2, 3.4, 5.08], BULBS, { gap: 1.0, size: 0.42, twinkle: 0.3 }).pop();
  // west wing
  b.push(-30.5, 0, 291);
  b.box(5.4, 3.7, 26, wall).box(5.5, 0.5, 26.1, 0x5e5549, { mat: 'stone', snow: 0 }).box(8, 0.32, 26.8, teal, { y: 3.7, x: 1, mat: 'wood' });
  b.push(2.7, 0, 0, Math.PI / 2); for (let i = 0; i < 6; i++) room(-10.6 + i * 4.2, 0.1, i + 1, i !== 2 && i !== 5); b.pop();
  for (let i = 0; i < 7; i++) b.cyl(0.08, 0.08, 3.7, 7, iron, { x: 4.5, z: -12.6 + i * 4.2, snow: 0, mat: 'metal', smooth: true });
  for (const z of [-8, 1, 9]) b.box(1.3, 0.75, 1.3, ZINC, { x: -0.4, y: 4.02, z, mat: 'metal' });
  b.lights([5.06, 3.66, -13.2], [5.06, 3.66, 13.3], WARM_BULBS, { gap: 0.95, size: 0.5, twinkle: 0.25 }); b.at(0, 0, 13, 0, () => b.box(2, 1.6, 0.1, 0xa39376, { y: 1.2, z: 0.03, snow: 0 }).pane(1.7, 1.3, 0xffb65c, { y: 1.35, z: 0.1, glow: 0.3 })); b.pop();
  // courtyard with a frozen kidney pool: grey ice, a snowy concrete lip, a few low lamps
  b.box(18.5, 0.1, 27, 0x5d5a58, { x: -18, z: 290.6, snow: 0.6, mat: 'stone' });
  const kid = (r: number): V2[] => Array.from({ length: 32 }, (_, i): V2 => { const a = (i / 32) * 6.283, k = 1 + 0.17 * Math.cos(2 * a) - 0.2 * Math.max(0, Math.sin(a)) ** 3; return [Math.cos(a) * 5.4 * r * k, Math.sin(a) * 4 * r * k]; });
  b.push(-19.6, 0, 287.5, 0.35).prism(kid(1.12), 0.32, 0x8d8474, { snow: 0.9, mat: 'stone' }).prism(kid(1), 0.03, 0x3f5a62, { y: 0.32, snow: 0.34, mat: 'gloss' });
  kid(1.08).forEach(([x, z], i) => { if (i % 2) b.bulb(x, 0.42, z, WARM_BULBS[i % 3], 0.5, 0.2); });
  // skate marks
  for (const [r, q, p] of [[2.1, 0.4, 0.3], [2.7, 2.6, -0.6], [1.5, 4.4, 0.8]]) b.torus(r, 0.03, 0x93a7ad, { x: p, y: 0.35, z: p * 0.5, rx: Math.PI / 2, rz: q, arc: 2.2, segs: 12, sides: 3, snow: 0 }); b.pop();
  folk(b, -21.4, 286.8, 1.1, rng, { y: 0.35, hat: 'santa' }); folk(b, -18.4, 288.8, -2, rng, { y: 0.35, hat: 'beanie' }); folk(b, -17.2, 285.9, 2.5, rng, { y: 0.35, s: 0.65, hat: 'santa' });
  flamingo(b, -14.2, 283.2, 1.15, 0.5); flamingo(b, -12.4, 284.6, 0.95, -0.6);
  palm(b, -25.2, 281.2, 8); palm(b, -24.6, 297.5, 6.6); palm(b, -12, 279.4, 6);
  car(b, -21, 300.6, -Math.PI / 2, 0x6d4a48, { tree: true }); car(b, -16.4, 300.6, -Math.PI / 2, 0x35504e, { rng });
  // roadside sign: starburst, boomerang, five discs. Nothing like the real one down the road.
  b.push(-12.4, 0, 294, FACE_CAMERA * 0.95);
  b.box(4.6, 0.9, 2.2, C.limestone); for (const s of [-1, 1]) agave(b, s * 1.6, 1.6, 1, rng);
  b.rod([-1.4, 0.8, 0], [-2.3, 14.6, 0], 0.2, 0x8d8474, { snow: 0, mat: 'metal', smooth: true, sides: 8 }).rod([1.5, 0.8, 0], [2.5, 12.2, 0], 0.2, 0x8d8474, { snow: 0, mat: 'metal', smooth: true, sides: 8 });
  b.extrude([[-6.4, 0.3], [4.4, 0], [6.2, 2], [4.8, 3.6], [-5, 3.9], [-4.3, 2.1]], 0.8, 0x2f6468, { y: 8.1, z: 0.1, mat: 'gloss' });
  neon(b, [[-6.1, 0.48], [4.25, 0.2], [5.85, 2], [4.65, 3.4], [-4.6, 3.68], [-3.95, 2.1]], 0xa9d6c4, { y: 8.1, z: 0.56, r: 0.05, glow: 0.36 });
  b.sign('soco-silverstar', 8.6, 2.7, (g, W, H) => { g.fillStyle = '#1b3336'; g.fillRect(0, 0, W, H); neonText(g, 'Silver Star', W / 2, H * 0.72, W * 0.94, H * 0.8, 0xd9b67e); }, { x: 0.35, y: 8.68, z: 0.5, glow: 0.25, ppu: 36 });
  [...'MOTEL'].forEach((ch, i) => { const x = -4.4 + i * 2.2, y = 5.4 + Math.abs(i - 2) * 0.12; b.cyl(1.08, 1.08, 0.5, 20, OX, { x, y: y + 1.05, z: -0.1, rx: Math.PI / 2, mat: 'gloss' }).sign(`soco-m-${ch}`, 1.9, 1.9, (g, W, H) => { g.fillStyle = '#d9cbae'; g.beginPath(); g.arc(W / 2, H / 2, W * 0.49, 0, 7); g.fill(); g.fillStyle = '#6e1b20'; g.textAlign = 'center'; g.font = `700 ${H * 0.86}px "Barlow Condensed"`; g.fillText(ch, W / 2, H * 0.8); }, { x, y: y + 0.1, z: 0.4, glow: 0.26, ppu: 36 }); });
  b.push(-2.3, 15, 0.1); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, r = i % 2 ? 1.7 : 2.6; b.rod([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], 0.09, BRASS, { r2: 0.03, sides: 4, mat: 'metal' }).bulb(Math.cos(a) * r, Math.sin(a) * r, 0.1, C.candle, 0.7, 0.4, i / 12); } b.sphere(0.6, 0xffb85a, { glow: 0.32, smooth: true }); b.pop();
  board(b, 'soco-inn', 7.2, 1.5, 0x17161c, [{ t: 'ROOM AT THE INN', px: 0.7, y: 0.76, neon: true, color: 0xf0402c, font: 'sign' }], { y: 3.2, z: 0.2, glow: 0.4 });
  flood(b, 0, 8.6, 2.8, 4.4, WARMWHITE, 0.7); b.pool(0, 3, 4.4, C.amber, 0.26).pop();
  ctx.solid(-23, 274, 20, 7, 7.4); ctx.solid(-30, 291, 7, 26, 4.2); ctx.solid(-12.4, 294, 12, 2, 16.5, FACE_CAMERA);
}
/** Plastic lawn flamingo in a winter scarf. */
function flamingo(b: Builder, x: number, z: number, s: number, ry: number) {
  const pink = 0xd0808a, deep = 0xa85560, o: P = { snow: 0.6, smooth: true };
  b.push(x, 0, z, ry, s).rod([0, 0, 0], [0.05, 1.3, 0], 0.03, STEEL, { snow: 0 }).rod([0.15, 1.3, 0], [0.2, 0, 0], 0.03, STEEL, { snow: 0 });
  b.sphere(0.5, pink, { ...o, y: 1.55, sx: 1.35, sy: 0.85, sz: 0.7, rz: 0.2 }).cone(0.25, 0.6, 8, deep, { ...o, x: -0.6, y: 1.5, rz: 1.3 });
  let q: V3 = [0.5, 1.65, 0]; for (const k of [[0.85, 1.95, 0], [0.8, 2.35, 0], [0.55, 2.65, 0], [0.62, 2.98, 0], [0.88, 3.02, 0]] as V3[]) { b.rod(q, k, 0.1, pink, { ...o, snow: 0, sides: 7 }); q = k; }
  b.sphere(0.17, pink, { ...o, x: 0.86, y: 3.02, detail: 0 }).cone(0.09, 0.4, 6, C.ink, { x: 1, y: 3, rz: -2.2, snow: 0 }).torus(0.17, 0.08, C.teal, { x: 0.72, y: 2.42, rx: Math.PI / 2, segs: 8, mat: 'cloth' }).box(0.14, 0.55, 0.07, C.teal, { x: 0.78, y: 1.88, z: 0.14, mat: 'cloth' });
  b.cone(0.17, 0.36, 8, C.red, { x: 0.8, y: 3.14, rz: 0.2, mat: 'cloth' }).sphere(0.06, C.cream, { x: 0.73, y: 3.51, detail: 0 }).pop();
}
/** One arching palm frond: a folded blade 2.9 long that droops at the tip, visible from both sides. */
const frondGeo = (() => {
  const t: number[] = [], P: [number, number, number][] = [[0, 0, 0.04], [0.8, 0.44, 0.13], [1.6, 0.44, 0.17], [2.3, -0.02, 0.13], [2.75, -0.62, 0.02]];
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const [x0, y0, w0] = P[i], [x1, y1, w1] = P[i + 1], a = [x0, y0, 0], b = [x1, y1, 0], c = [x1, y1 - w1 * 0.75, s * w1 * 1.35], d = [x0, y0 - w0 * 0.75, s * w0 * 1.35];
    t.push(...a, ...b, ...c, ...a, ...c, ...d, ...a, ...c, ...b, ...a, ...d, ...c);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals(); return g;
})();
/** Sabal palm, trunk wound with warm lights. */
function palm(b: Builder, x: number, z: number, h: number) {
  b.push(x, 0, z).cyl(0.24, 0.4, h, 9, 0x4e4038, { snow: 0, mat: 'bark', smooth: true });
  for (let i = 0; i < h * 4; i++) { const a = i * 0.95, y = 0.3 + i * 0.235; b.bulb(Math.cos(a) * 0.42, y, Math.sin(a) * 0.42, WARM_BULBS[i % 3], 0.42, 0.25); }
  for (let i = 0; i < 24; i++) { const up = i % 3; b.pushR(0, h, 0, 0, i * 2.4, up === 0 ? 0.55 : up === 1 ? 0.1 : -0.42).mesh(frondGeo, i % 2 ? 0x5a7a54 : 0x47663f, { s: 1 - up * 0.06, snow: up === 2 ? 0 : 0.42, mat: 'plain' }).pop(); }
  b.sphere(0.42, 0x4e4038, { y: h, mat: 'bark' }).pop();
}

function feedStore(ctx: WorldCtx, b: Builder, rng: Rng) {
  // old corrugated feed store at the south end, with an oak garden
  const rust = 0x944a38, tin = 0x848b90;
  b.push(-22, 0, 316);
  b.box(19, 5, 11, rust, { mat: 'siding' }).gable(20, 3.6, 12.4, tin, { y: 5, mat: 'metal' });
  corrugated(b, 19, 4.8, rust, { y: 0.1, z: 5.5, mat: 'plaster' }); b.at(9.5, 0, 0, Math.PI / 2, () => corrugated(b, 11, 4.9, rust, { y: 0.1, mat: 'plaster' }));
  b.box(8, 1.8, 3, tin, { y: 7.5, mat: 'metal' }).gable(8.6, 1.2, 3.8, tin, { y: 9.2, mat: 'metal' }).pane(1.4, 0.9, 0xffa850, { x: -2, y: 8, z: 1.53, glow: 0.24 }).pane(1.4, 0.9, 0xffa850, { x: 1.4, y: 8, z: 1.53, glow: 0.24 });
  for (const [x, w, sc] of [[5.4, 5, 'bar'], [-6.6, 2.6, 'tree']] as const) { b.box(w + 0.4, 2.8, 0.2, 0x665040, { x, y: 0.7, z: 5.58, snow: 0, mat: 'wood' }).box(w + 0.6, 0.12, 0.45, 0x665040, { x, y: 0.72, z: 5.8, mat: 'wood' }); shopWindow(b, sc, w, 2.4, { x, y: 0.9, z: 5.68, glow: 0.3 }); }
  // sliding barn door on its rail, loading dock
  b.box(3.4, 3.3, 0.16, 0x7a6044, { x: -1.8, z: 5.66, snow: 0, mat: 'wood' }).box(7.2, 0.14, 0.16, STEEL, { x: -0.6, y: 3.36, z: 5.68, snow: 0.5 }).rod([-3.4, 0.2, 5.78], [-0.2, 3.2, 5.78], 0.09, 0x3d2f22, { sides: 4, snow: 0, mat: 'wood' }); wreath(b, -1.8, 1.9, 5.84, 0.6);
  b.box(8, 0.5, 1.7, 0x7a6044, { x: -1.8, z: 6.5, mat: 'wood', snow: 0.8 });
  board(b, 'soco-feed', 17.2, 1.7, 0xd0bf9a, [{ t: 'FEED · SEED · SLEIGH REPAIR', px: 0.72, y: 0.76, color: 0x57191d, font: 'sign' }], { y: 4.3, z: 6.5, glow: 0.28, back: 0x3a2a20 }); // hung clear of the eave
  b.push(0, 5.95, 6.35); for (const x of [-6, -2, 2, 6]) gooseneck(b, x, 0, 0, 1.2, 0x5c181c); b.pop(); for (const x of [-4.4, 4.4]) flood(b, x, 4.8, 8, 4, WARMWHITE, 0.5);
  b.lights([-10, 4.02, 6.62], [10, 4.02, 6.62], WARM_BULBS, { gap: 1.0, size: 0.5, twinkle: 0.25 }).pool(0, 7.5, 8, C.amber, 0.26, 0.14, 3).pop();
  ctx.solid(-22, 316, 20, 12, 8.6); oak(b, -10.6, 309.4, 0.75, rng, { wrapped: true });
}

function eastSide(ctx: WorldCtx, b: Builder, rng: Rng) {
  // vintage shop, north end
  shop(b, { x: 22, z: 206, w: 20, d: 10.5, h: 4.7, wall: 0xa87468, mat: 'plaster', trim: 0xb8a98c, accent: 0x5a4660, scene: 'hats', side: -1, plain: true });
  b.push(17.5, 5.9, 211.6); board(b, 'soco-vintage', 10.5, 2, 0x43304a, [{ t: 'Second Noel Vintage', px: 0.6, y: 0.7, color: 0xe8cf9c }], { border: 0x9a6a62, glow: 0.36, back: STEEL }); legs(b, 10.5, 0.3); overLamps(b, 10.5, 2, 3); b.pop();
  ctx.solid(22, 206, 20, 10.5, 5.4);

  // record shop with a love note on its south wall
  shop(b, { x: 21.5, z: 247.6, w: 19, d: 11, h: 5, wall: 0xcdc1a2, mat: 'plaster', trim: 0x3d655d, accent: 0x3d655d, scene: 'records', side: -1, south: 'none' });
  b.sign('soco-queso', 13.5, 3.7, (out, W, H) => {
    // painted straight on the wall: aged on its own sheet so the plaster shows between the letters
    const sheet = document.createElement('canvas'), mask = document.createElement('canvas'); sheet.width = mask.width = Math.ceil(W); sheet.height = mask.height = Math.ceil(H);
    const g = mask.getContext('2d')!, s = sheet.getContext('2d')!;
    g.fillStyle = '#8f2a26'; g.textAlign = 'center'; g.save(); g.translate(W / 2, H * 0.44); g.rotate(-0.045); g.font = `italic ${H * 0.4}px Shrikhand`; g.fillText('you had me', 0, 0, W * 0.94); g.restore();
    g.save(); g.translate(W * 0.5, H * 0.9); g.rotate(-0.045); g.font = `italic ${H * 0.44}px Shrikhand`; g.fillText('at queso', -W * 0.06, 0, W * 0.8); g.beginPath(); const u = H * 0.13, x = W * 0.28, y = -H * 0.17; g.moveTo(x, y + u); g.bezierCurveTo(x - u * 1.8, y - u * 0.2, x - u * 0.8, y - u * 1.4, x, y - u * 0.5); g.bezierCurveTo(x + u * 0.8, y - u * 1.4, x + u * 1.8, y - u * 0.2, x, y + u); g.fill(); g.restore();
    s.fillStyle = '#8f2a26'; s.fillRect(0, 0, W, H); aged(s, W, H, { dark: 0.08, grey: 0.2, courses: 14 }); s.globalCompositeOperation = 'destination-in'; s.drawImage(mask, 0, 0);
    out.drawImage(sheet, 0, 0);
  }, { x: 23.6, y: 0.95, z: 253.13, glow: 0.05, ppu: 32 });
  for (const x of [18.6, 23.6, 28.6]) gooseneck(b, x, 5.3, 253.3, 1.4); flood(b, 26, 3.2, 255.6, 4.2, WARMWHITE, 0.9); flood(b, 20.4, 3.2, 255.6, 4.2, WARMWHITE, 0.9); b.pool(22.5, 255.4, 6, C.amber, 0.2, 0.14, 2.6); folk(b, 26.6, 254.8, 3.4, rng); folk(b, 14.6, 255.2, 0.3, rng, { hat: 'cowboy' });
  ctx.solid(21.5, 247.6, 19, 11, 6);

  // sno-cone stand: a painted plywood hut with its fibreglass cone
  b.push(15.8, 0, 266, 0);
  b.box(6.2, 3.1, 4.4, 0xc9bda0, { mat: 'siding' }).box(6.5, 0.3, 4.7, 0x665040, { snow: 0 }).box(6.6, 0.2, 4.8, 0x6d7378, { y: 3.1, mat: 'metal' });
  b.box(4.8, 1.7, 0.12, 0x665040, { y: 1.15, z: 2.2, snow: 0, mat: 'wood' }).box(4.4, 1.35, 0.1, 0xffb65c, { y: 1.32, z: 2.23, glow: 0.34, snow: 0 }).box(5, 0.12, 0.9, 0x7a6044, { y: 1.15, z: 2.6, mat: 'wood' }); awning(b, 0, 3.2, 2.2, 6.2, 1.5, 0x2c4b45, CANVAS, 0.6);
  for (let i = 0; i < 5; i++) b.cyl(0.09, 0.09, 0.42, 7, [0x9c2b28, 0xb07a2e, 0x35577d, 0x9c2b28, 0x4f7a4c][i], { x: -1.6 + i * 0.32, y: 1.27, z: 2.55, snow: 0, mat: 'gloss' });
  for (const x of [-2.6, 2.6]) b.box(0.6, 2.6, 0.06, OX, { x, y: 0.35, z: 2.22, snow: 0, mat: 'siding' });
  board(b, 'soco-sno', 6.4, 1.9, 0x264464, [{ t: 'SNO-CONES', px: 0.5, y: 0.5, color: 0xe0d2b2, font: 'sign' }, { t: 'yes, in December', px: 0.3, y: 0.85, color: 0xc99a4c }], { x: 0, y: 3.5, z: 1.9, glow: 0.34, back: STEEL });
  for (const x of [-1.8, 1.8]) gooseneck(b, x, 5.45, 1.9, 1, 0x5c181c, 0.8);
  // paper cone, three syrups
  b.push(0.2, 4.9, -0.6); b.cyl(0.09, 0.09, 1.4, 6, STEEL, { y: -1.6, snow: 0 }).cone(1.7, 3.6, 20, 0xe3dac6, { y: 3.6, sy: -1, snow: 0, smooth: true }).torus(1.7, 0.07, OX, { y: 3.55, rx: Math.PI / 2, segs: 24, snow: 0 });
  for (let i = 0; i < 3; i++) b.torus(1.2 - i * 0.32, 0.03, OX, { y: 2.5 - i * 0.68, rx: Math.PI / 2, segs: 18, sides: 3, snow: 0 });
  b.sphere(1.78, (x) => (x < -0.55 ? 0xc4393a : x < 0.55 ? 0xe0b060 : 0x4a7fb0), { y: 4.05, detail: 2, snow: 0.3, smooth: true, glow: 0.15 }); flood(b, 0, 6, 3, 3, WARMWHITE, 4); b.pop();
  b.pool(0, 4, 4.6, C.amber, 0.3).pop();
  for (const [x, z, r] of [[14.6, 270.8, 3.1], [16.2, 271.4, 3.3], [20.4, 269.6, 2.5]]) folk(b, x, z, r, rng); picnicTable(b, 27.6, 266.8, 0.2); folk(b, 27, 268, 3.2, rng); xmasTree(b, 13.6, 0, 260.4, 3.4, { size: 0.36, bulbs: WARM_BULBS });
  ctx.solid(15.8, 266, 6.4, 4.6, 10);

  // costume shop: mirror ball ornament on the roof
  shop(b, { x: 22, z: 281, w: 19.5, d: 12, h: 4.7, wall: 0x6d6876, mat: 'brick', trim: 0xb8985e, accent: 0x7e2f3c, scene: 'hats', side: -1 });
  b.push(24.6, 4.7, 280);
  b.cyl(0.9, 1.2, 0.8, 12, STEEL).sphere(2.6, (x, y, z) => [0xb9bec6, 0x8d949e, 0xd6d2c6, 0x6f7680, 0xa79f90][Math.floor(Math.abs(Math.sin(x * 5.1 + y * 9.7 + z * 7.3)) * 5) % 5], { y: 3.2, detail: 3, snow: 0.55, mat: 'gloss' }).torus(2.6, 0.1, BRASS, { y: 3.2, rx: Math.PI / 2, segs: 28, snow: 0.6, mat: 'metal', smooth: true });
  for (let i = 0; i < 16; i++) { const a = i * 2.4, u = -0.2 + (i / 16) * 1.05, r = Math.sqrt(1 - u * u) * 2.63; b.bulb(Math.cos(a) * r, 3.2 + u * 2.63, Math.sin(a) * r, i % 5 ? 0xfff0d8 : 0xffc88a, 0.5, 0.9, (i * 0.37) % 1); }
  b.cyl(0.6, 0.75, 0.6, 14, BRASS, { y: 5.6, mat: 'metal', smooth: true }).torus(0.42, 0.09, BRASS, { y: 6.5, segs: 14, snow: 0, mat: 'metal', smooth: true }); flood(b, 0, 3.6, 3.6, 3.2, WARMWHITE, 2.4); b.pop();
  // the light it throws about the roof
  for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 3.5 + (i % 4) * 1.5; b.pool(24.6 + Math.cos(a) * r * 0.9, 280 + Math.sin(a) * r * 0.5, 0.55, i % 3 ? 0xfff0d8 : 0xffd9a0, 0.6, 4.86); }
  b.push(17.6, 6, 287.2); board(b, 'soco-costume', 10.4, 2, 0x1c1720, [{ t: 'All Is Bright', px: 0.66, y: 0.72, color: 0xdcb277, neon: true }], { border: BRASS, glow: 0.28, back: STEEL }); legs(b, 10.4, 0.3); b.pop();
  ctx.solid(22, 281, 19.5, 12, 5.6); ctx.solid(24.6, 280, 5.4, 5.4, 11.4);

  // chrome diner
  const plan = (g: number): V2[] => { const p: V2[] = []; for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + (i / 12) * Math.PI; p.push([5.6 + Math.cos(a) * (3.8 + g), Math.sin(a) * (3.8 + g)]); } for (let i = 0; i <= 12; i++) { const a = Math.PI / 2 + (i / 12) * Math.PI; p.push([-5.6 + Math.cos(a) * (3.8 + g), Math.sin(a) * (3.8 + g)]); } return p; };
  const chrome: P = { mat: 'metal', snow: 0 }, steel = 0x9ba1a6;
  b.push(21.8, 0, 299.5);
  b.prism(plan(0.1), 0.5, 0x3b3835, { mat: 'stone', snow: 0 }).prism(plan(0), 1.2, steel, { ...chrome, y: 0.5 }).prism(plan(-0.1), 1.5, 0xffae58, { y: 1.7, glow: 0.27, snow: 0 }).prism(plan(0.04), 0.8, steel, { ...chrome, y: 3.2 }).prism(plan(0.36), 0.2, steel, { y: 4, mat: 'metal', snow: 1 }).prism(plan(-0.5), 0.3, 0x55585c, { y: 4.2 }).prism(plan(-1.2), 0.45, 0x6d7378, { y: 4.4, mat: 'metal', snow: 1 });
  for (const y of [0.72, 0.98, 1.24, 3.5]) b.prism(plan(0.05), 0.1, y === 0.98 || y === 3.5 ? OX : 0xc2c6c8, { y, mat: y === 0.98 || y === 3.5 ? 'gloss' : 'metal', snow: 0 });
  plan(-0.03).forEach(([x, z]) => b.box(0.14, 1.5, 0.14, steel, { ...chrome, x, y: 1.7, z }));
  shopWindow(b, 'diner', 10.6, 1.42, { y: 1.74, z: 3.8, glow: 0.3 });
  b.box(1.6, 0.9, 1.4, ZINC, { ...chrome, x: 3.4, y: 4.8, z: -1.2, snow: 1 }).cyl(0.26, 0.26, 1.1, 8, ZINC, { ...chrome, x: 5.4, y: 4.8, z: -0.8 }).cone(0.42, 0.3, 8, ZINC, { x: 5.4, y: 5.95, z: -0.8, mat: 'metal' });
  b.push(-1.5, 4.95, 1.4, FACE_CAMERA * 0.4); board(b, 'soco-diner', 11.4, 2.5, 0x15201f, [{ t: 'THREE KINGS', px: 0.46, y: 0.47, neon: true, color: 0xe89436 }, { t: 'DINER · PIE', px: 0.38, y: 0.88, neon: true, color: 0xf0e0c0, font: 'sign' }], { y: 0.5, glow: 0.38, back: STEEL }); legs(b, 11, 0.5);
  for (const [i, x] of [-3.4, 0, 3.4].entries()) { const k = i === 1 ? 1.25 : 1; b.push(x, 3.2, 0.05); neon(b, [[-1 * k, 0], [1 * k, 0], [1.15 * k, 1.3 * k], [0.5 * k, 0.65 * k], [0, 1.5 * k], [-0.5 * k, 0.65 * k], [-1.15 * k, 1.3 * k]], 0xffb04a, { r: 0.05, glow: 0.42 }); for (const j of [-1.15, 0, 1.15]) b.bulb(j * k, (j ? 1.4 : 1.6) * k, 0, [BULBS[0], C.candle, BULBS[1]][i], 0.7, 0.3); b.pop(); }
  b.pop(); b.pool(0, 5.6, 8, C.amber, 0.32, 0.14, 3).pop();
  ctx.solid(21.8, 299.5, 19, 7.8, 5);
  car(b, 17, 308.4, 0, OX, { rng }); car(b, 24, 309, Math.PI, 0x77684c, { tree: true }); snowman(b, 30.6, 306.6, 1.1, { hat: 'cowboy' }); oak(b, 25, 318, 0.95, rng, { wrapped: true }); xmasTree(b, 15, 0, 318, 5, { size: 0.44 });
  picnicTable(b, 19.6, 315.2, 0.3);
}

export default function soco(ctx: WorldCtx) {
  const rng = makeRng(704), north = new Builder(), south = new Builder();
  bootShop(ctx, north); club(ctx, north); guitarShop(ctx, north); santaLot(ctx, north, rng);
  motel(ctx, south, rng); feedStore(ctx, south, rng); eastSide(ctx, south, rng);
  // warm lights laced over the avenue, a wire star at the middle of every span
  // (the tip of the motel sign stands in for the west pole at span 7)
  const hook = (i: number, k: number): V3 => (i === 7 && k < 0 ? [-6.8, 10, 291.7] : [k * 9.6, 8, 201 + i * 13.4]);
  for (let i = 0; i <= 9; i++) {
    const z = 201 + i * 13.4, b = z < 260 ? north : south, s = i % 2 ? 1 : -1;
    for (const k of i === 7 ? [1] : [-1, 1]) b.cyl(0.09, 0.15, 8.2, 5, STEEL, { x: k * 9.6, z, snow: 0, mat: 'metal', smooth: true }).cone(0.2, 0.3, 8, STEEL, { x: k * 9.6, y: 8.2, z }).cyl(0.26, 0.32, 0.5, 8, STEEL, { x: k * 9.6, z });
    if (i < 9 && i % 2 === 0) strand(b, hook(i, -s), hook(i + 1, s), WARM_BULBS, { sag: 1.5, gap: 1.25, size: 0.62, twinkle: 0.2 });
    if (i === 4 || i === 5) continue; // keep the sky over the landing spot open
    strand(b, hook(i, -1), hook(i, 1), WARM_BULBS, { sag: 1.2, gap: 1.15, size: 0.66, twinkle: 0.2 });
    const [w, e] = [hook(i, -1), hook(i, 1)]; b.push((w[0] + e[0]) / 2, (w[1] + e[1]) / 2 - 3, (w[2] + e[2]) / 2, FACE_CAMERA * 0.5); lampStar(b, 1.8, 0, 0.55); b.pop();
  }
  for (const z of [208, 230, 246, 278, 306, 322]) for (const k of [-1, 1]) lamp(z < 260 ? north : south, k * 8.9, z + k * 3, { h: 4.8 });
  for (const [x, z, r] of [[-9.6, 214, 1.4], [-9.4, 236, 1.2], [-9.8, 237.4, 0.2], [-9.2, 252, 1.8], [-9.6, 256.8, 1.5], [-9.4, 268, 1.7], [9.6, 249, -1.4], [9.4, 262, -1.6], [9.9, 271, -1.3], [9.3, 284, -1.8], [-9.5, 311, 1.5], [9.6, 297, -1.5]]) folk(z < 260 ? north : south, x, z, r, rng);
  ctx.add(north); ctx.add(south);
  ctx.add(wisps([{ x: 15.5, y: 5.2, z: 300, n: 9 }], { rise: 5, size: 2, alpha: 0.2, speed: 0.16 }));
}
