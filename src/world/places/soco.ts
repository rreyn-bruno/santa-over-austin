import { Builder, type P } from '../../kit/Builder';
import { makeRng, type Rng } from '../../core/rng';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { EGGS, FACE_CAMERA } from '../layout';
import { awning, board, bulbFrame, car, folk, garland, gift, haze, lamp, neon, neonStroke, neonText, OUTLINES, picnicTable, shopWindow, skin, snowman, stetson, strand, wisps, wreath, type WindowScene } from '../props/street';
import { agave, oak, xmasTree } from '../props/trees';
import { fitText } from '../../kit/signs';
import type { WorldCtx } from '../types';

type V2 = [number, number];
type V3 = [number, number, number];
const WASH = 0.12, DARK = 0x23264f, STEEL = 0x3a3560;
const PANES = [0xffb65c, 0xffa246, 0xffc070, 0xff963e] as const;
/** Emissive finish for floodlit fibreglass and painted props. */
const LIT: P = { snow: 0, glow: 0.17 };

/** Cowboy boot, 1 tall, toe toward +x. Shared by the shop's roof giant and Santa's feet. */
function boot(b: Builder, shaft: number, foot: number, trim: number, o: P = LIT) {
  skin(b, [
    { x: 0, y: 1, a: 0.25, b: 0.19 }, { x: 0, y: 0.78, a: 0.215, b: 0.175 }, { x: 0, y: 0.56, a: 0.19, b: 0.16 }, { x: -0.01, y: 0.4, a: 0.18, b: 0.15 },
    { x: 0.02, y: 0.25, a: 0.235, b: 0.155, tilt: 0.4 }, { x: 0.14, y: 0.17, a: 0.2, b: 0.16, tilt: 0.95 }, { x: 0.32, y: 0.12, a: 0.115, b: 0.155, tilt: 1.35 }, { x: 0.49, y: 0.09, a: 0.07, b: 0.115, tilt: 1.52 }, { x: 0.62, y: 0.085, a: 0.03, b: 0.045, tilt: 1.57 },
  ], 14, (_x, y) => (y > 0.47 ? shaft : foot), o);
  b.cyl(0.26, 0.26, 0.05, 14, trim, { ...o, y: 0.965, sz: 0.78 }).cyl(0.215, 0.215, 0.02, 12, 0x3a1626, { y: 1.005, sz: 0.76, snow: 0 });
  b.extrude([[0, 0.03], [0.6, 0.03], [0.65, 0.07], [0.3, 0.07], [0.05, 0.11]], 0.27, 0x4a2430, { snow: 0 }).extrude([[-0.215, 0], [0.0, 0], [0.03, 0.13], [-0.2, 0.15]], 0.24, 0x4a2430, { snow: 0 });
  for (const s of [-1, 1]) b.box(0.07, 0.13, 0.03, trim, { ...o, y: 0.98, z: s * 0.17 });
}

/* ------------------------------------------------ Cowboy Santa ------------------------------------------------ */
const PEACH = 0xf2b48c, WHITE = 0xfff6ea, COAT = 0xdf2f3a;
const BIG = 1.12;
/** 9 tall roadside giant, facing +z, feet at y = 0. The waving arm and lasso are separate so they can move. */
function cowboySanta(b: Builder) {
  for (const s of [-1, 1]) {
    b.push(s * 0.88, 0, -0.05, -Math.PI / 2 - s * 0.32, 2.5); boot(b, 0x2fa39a, 0x237f80, C.gold); b.pop();
    b.push(s * 0.88 + s * 0.42, 1.95, 0.0, s * 0.8); b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 0.55, y * 0.55 - 0.3]), 0.08, C.gold, { ...LIT, glow: 0.3 }).pop();
    b.cyl(0.78, 0.62, 0.9, 10, COAT, { ...LIT, x: s * 0.82, y: 2.4 }).torus(0.62, 0.17, WHITE, { ...LIT, x: s * 0.86, y: 2.5, rx: Math.PI / 2, segs: 12 });
  }
  // coat over a proper belly
  skin(b, [{ y: 2.75, a: 1.72, b: 1.45 }, { y: 3.3, z: 0.08, a: 1.86, b: 1.66 }, { y: 4.0, z: 0.14, a: 1.86, b: 1.72 }, { y: 4.8, z: 0.06, a: 1.62, b: 1.42 }, { y: 5.6, a: 1.38, b: 1.05 }, { y: 6.1, a: 0.85, b: 0.7 }], 16, COAT, LIT);
  b.torus(1.62, 0.24, WHITE, { ...LIT, y: 2.86, rx: Math.PI / 2, sy: 0.86, segs: 18 });
  skin(b, [{ y: 3.62, z: 0.12, a: 1.92, b: 1.75 }, { y: 4.02, z: 0.14, a: 1.92, b: 1.78 }], 16, 0x3a2228, LIT);
  b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 1.45, y * 1.45 - 0.72]), 0.16, C.gold, { snow: 0, glow: 0.5, y: 3.82, z: 1.98 });
  b.box(0.34, 1.6, 0.16, WHITE, { ...LIT, y: 4.05, z: 1.5, rx: -0.22 });
  for (const y of [4.55, 5.1]) b.sphere(0.12, C.gold, { ...LIT, y, z: 1.72 - (y - 4.05) * 0.4, detail: 0 });
  // bandana, beard in tufts, big friendly face
  skin(b, [{ y: 5.75, z: 0.1, a: 1.05, b: 0.95 }, { y: 6.2, z: 0.06, a: 0.8, b: 0.76 }], 12, 0x2f6fb0, LIT);
  // chin up, so he smiles at passing sleighs
  b.pushR(0, 6, 0, -0.42, 0, 0).push(0, -6, 0);
  b.sphere(1.02, PEACH, { ...LIT, y: 6.92, z: 0.05, sy: 0.95, smooth: true, detail: 2 });
  for (const [x, y, z, r] of [[0, 6.0, 0.72, 0.6], [-0.5, 6.2, 0.62, 0.52], [0.5, 6.2, 0.62, 0.52], [-0.82, 6.62, 0.36, 0.4], [0.82, 6.62, 0.36, 0.4], [-0.25, 5.55, 0.84, 0.42], [0.25, 5.55, 0.84, 0.42], [0, 5.2, 0.92, 0.3], [-0.92, 7.05, 0.1, 0.28], [0.92, 7.05, 0.1, 0.28]] as [number, number, number, number][]) b.sphere(r, WHITE, { ...LIT, x, y, z, sz: 0.8, glow: 0.22 });
  for (const s of [-1, 1]) {
    b.sphere(0.32, WHITE, { ...LIT, x: s * 0.36, y: 6.57, z: 1.02, sx: 1.4, sy: 0.62, rz: -s * 0.32, glow: 0.26 });
    b.sphere(0.13, 0x2a1830, { x: s * 0.35, y: 7.16, z: 0.98, sy: 1.25, snow: 0, smooth: true, detail: 0 }).sphere(0.045, 0xffffff, { x: s * 0.35 + 0.05, y: 7.22, z: 1.1, snow: 0, glow: 0.6, detail: 0 });
    b.box(0.42, 0.13, 0.14, WHITE, { ...LIT, x: s * 0.38, y: 7.42, z: 0.96, rz: s * 0.2 });
    b.sphere(0.21, 0xf07a6e, { ...LIT, x: s * 0.62, y: 6.88, z: 0.8, sz: 0.5 });
  }
  b.sphere(0.23, 0xf08a72, { ...LIT, y: 6.86, z: 1.12, smooth: true }).torus(0.24, 0.07, 0x8a2436, { y: 6.44, z: 1.24, rz: Math.PI, arc: Math.PI, segs: 8, sides: 4, snow: 0, glow: 0.1 });
  stetson(b, 0, 7.66, -0.12, 1.12, 0xc98f52, COAT, { snow: 0.45, glow: 0.14 });
  b.sphere(0.13, COAT, { ...LIT, x: 0.15, y: 7.88, z: 0.72, glow: 0.4, detail: 0 }); for (const s of [-1, 1]) b.cone(0.16, 0.5, 4, 0x35a05f, { ...LIT, x: 0.15 + s * 0.1, y: 7.88, z: 0.7, rz: s * 1.3, sz: 0.4 });
  b.pop().pop();
  // rope arm, raised
  b.rod([-1.25, 5.55, 0.05], [-2.35, 6.1, 0.45], 0.52, COAT, { ...LIT, r2: 0.44, sides: 9 }).rod([-2.3, 6.0, 0.42], [-2.75, 7.4, 0.55], 0.44, COAT, { ...LIT, r2: 0.36, sides: 9 });
  b.torus(0.36, 0.15, WHITE, { ...LIT, x: -2.78, y: 7.45, z: 0.55, rx: Math.PI / 2, segs: 10 }).sphere(0.42, 0x3a2228, { ...LIT, x: -2.86, y: 7.9, z: 0.56 });
  b.sphere(0.5, COAT, { ...LIT, x: 1.3, y: 5.5, z: 0.05 });
}
/** Left arm, pivot at the shoulder. */
const waveArm = () => new Builder().rod([0, 0, 0], [1.15, 0.1, 0.25], 0.5, COAT, { ...LIT, r2: 0.44, sides: 9 }).rod([1.1, 0.05, 0.25], [1.75, 1.5, 0.5], 0.44, COAT, { ...LIT, r2: 0.36, sides: 9 })
  .torus(0.36, 0.15, WHITE, { ...LIT, x: 1.78, y: 1.55, z: 0.5, rx: Math.PI / 2, rz: 0.3, segs: 10 }).sphere(0.42, 0x3a2228, { ...LIT, x: 1.9, y: 2.05, z: 0.55, sy: 1.15, sz: 0.7 })
  .rod([1.72, 2.0, 0.6], [1.42, 2.35, 0.65], 0.14, 0x3a2228, { ...LIT, sides: 6 }).rod([1.8, 2.3, 0.55], [1.72, 2.8, 0.55], 0.13, 0x3a2228, { ...LIT, sides: 6 }).rod([1.95, 2.35, 0.55], [1.98, 2.9, 0.55], 0.13, 0x3a2228, { ...LIT, sides: 6 }).rod([2.1, 2.25, 0.55], [2.26, 2.72, 0.55], 0.13, 0x3a2228, { ...LIT, sides: 6 });
function lasso() {
  const b = new Builder(), n = 26, R = 2.3; let q: V3 = [R, 0, 0];
  for (let i = 1; i <= n; i++) { const a = (i / n) * 6.2832, k: V3 = [Math.cos(a) * R, Math.sin(a * 3) * 0.16, Math.sin(a) * R * 0.92]; b.rod(q, k, 0.09, 0xd9b27a, { ...LIT, glow: 0.35, sides: 5 }); b.bulb(k[0], k[1] + 0.1, k[2], BULBS[i % 5], 1.05, 0.6, (i * 0.38) % 1); q = k; }
  return b;
}
function santaLot(ctx: WorldCtx, b: Builder, rng: Rng) {
  const e = EGGS.find((g) => g.id === 'cowboySanta')!, ry = FACE_CAMERA * 0.9, base = 1.1;
  b.push(e.x, 0, e.z, ry);
  b.cyl(3, 3.3, base, 12, C.limestone, { glow: 0.1 }).cyl(3.12, 3.12, 0.2, 12, C.red, { y: base - 0.24, snow: 0, glow: 0.2 });
  for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; b.bulb(Math.cos(a) * 3.25, base + 0.05, Math.sin(a) * 3.25, WARM_BULBS[i % 3], 0.8, 0.8, (i % 4) / 4); }
  b.push(0, base, 0, 0, BIG); cowboySanta(b); b.pop();
  board(b, 'soco-howdy', 7, 1.75, 0x8e2438, [{ t: 'Ho Ho Howdy!', px: 0.62, y: 0.7, color: C.candle }], { y: 0.2, z: 4.1, rx: -0.16, border: C.gold, glow: 0.5 });
  for (const s of [-1, 1]) { b.box(0.8, 0.45, 0.6, C.ink, { x: s * 4.6, z: 3.9, rx: -0.6 }).halo(s * 4.6, 0.7, 3.6, C.candle, 1.8, 0.6); }
  haze(b, 0, 5.5, -1.7, 7.5, C.amber, 0.3); b.pool(0, 1, 9, C.amber, 0.5); b.pop();
  // the tree lot around his boots
  const cut = [C.red, C.teal, C.gold];
  for (const [x, z, h] of [[14.2, 216.5, 3.8], [17.6, 216, 4.6], [21, 216.8, 3.6], [24.5, 216, 5], [28, 216.6, 4], [31.4, 217, 4.7], [32, 221.4, 3.5], [32.2, 226, 4.2], [14.2, 235.8, 2.8], [17.4, 237, 3.4], [32, 231.4, 3.2]]) xmasTree(b, x, 0, z, h, { size: 0.4, bulbs: rng.chance(0.4) ? WARM_BULBS : BULBS });
  for (const [x, z] of [[13, 214], [33, 214], [33, 238], [13, 238]]) b.cyl(0.09, 0.13, 5, 5, 0x1f4a3c, { x, z, snow: 0 });
  strand(b, [13, 4.9, 214], [33, 4.9, 214], BULBS); strand(b, [33, 4.9, 214], [33, 4.9, 238], BULBS); strand(b, [13, 4.9, 214], [13, 4.9, 238], WARM_BULBS);
  b.box(2.6, 2.4, 2, 0xb5533c, { x: 15.4, z: 222.4, glow: WASH }).gable(3.2, 1, 2.8, 0x2f6f5a, { x: 15.4, y: 2.4, z: 222.4 }).box(1.7, 1, 0.1, C.candle, { x: 15.4, y: 1.1, z: 223.42, glow: 0.5 });
  board(b, 'soco-trees', 4.4, 1.5, 0x1f6b4a, [{ t: 'TREES', px: 0.72, y: 0.76, color: C.cream, font: 'sign' }], { x: 15.4, y: 3.5, z: 223.4, ry: 0.3, border: C.cream, glow: 0.45 });
  for (const [x, z, r] of [[17.6, 224.4, -0.6], [19.4, 232.6, 2.4], [18.6, 233.6, 2], [22, 234.4, 3], [30, 219.4, 1]]) folk(b, x, z, r, rng);
  folk(b, 20.6, 234.2, 2.8, rng, { s: 0.62, hat: 'cowboy' }); gift(b, 29.5, 0, 232, 1, cut[0]); gift(b, 30.8, 0, 233.2, 0.8, cut[1], C.cream);
  ctx.solid(e.x, e.z, 7, 5, 12, ry);
  // moving parts
  const g = (m: Builder, x: number, y: number, z: number) => { const o = m.build({ castShadow: false }); o.position.set(x, y, z); return o; };
  const arm = g(waveArm(), 1.35, 5.6, 0.05), rope = g(lasso(), -3.1, 10.1, 0.4), pivot = new Builder().rod([-2.86, 8.1, 0.56], [-3.1, 9.4, 0.5], 0.08, 0xd9b27a, { ...LIT, glow: 0.35 }).rod([-3.1, 9.4, 0.5], [-2.1, 10.05, 1.6], 0.08, 0xd9b27a, { ...LIT, glow: 0.35 }).build({ castShadow: false });
  pivot.position.set(e.x, base, e.z); pivot.rotation.y = ry; pivot.scale.setScalar(BIG); pivot.add(arm, rope); ctx.add(pivot);
  ctx.onFrame((f) => {
    if (Math.hypot(f.sleigh.x - e.x, f.sleigh.z - e.z) > (f.low ? 80 : 140) && f.sleigh.x < 9000) return;
    arm.rotation.z = -0.12 + Math.sin(f.t * 3.4) * 0.26; rope.rotation.set(0.42 + Math.sin(f.t * 1.3) * 0.07, f.t * 1.5, 0.12, 'XYZ');
  });
}

/* ------------------------------------------------ shops ------------------------------------------------ */
interface Shop { x: number; z: number; w: number; d: number; h: number; wall: number; trim: number; accent: number; scene: WindowScene; side: 1 | -1; south?: WindowScene | 'none'; stripes?: boolean }
/** One-storey avenue shop. w runs across (x), d along the avenue (z). side = +1 fronts east (west side of the street). */
function shop(b: Builder, s: Shop) {
  b.push(s.x, 0, s.z);
  b.box(s.w, s.h, s.d, s.wall, { glow: WASH, snow: 1 }).box(s.w + 0.1, 0.7, s.d + 0.1, s.trim, { glow: 0.08, snow: 0.5 });
  for (const [w, d, x, z] of [[s.w + 0.4, 0.5, 0, s.d / 2], [s.w + 0.4, 0.5, 0, -s.d / 2], [0.5, s.d, s.w / 2, 0], [0.5, s.d, -s.w / 2, 0]]) b.box(w, 0.9, d, s.wall, { x, y: s.h, z, glow: WASH, snow: 1 });
  b.box(s.w + 0.7, 0.28, 0.8, s.trim, { y: s.h + 0.75, z: s.d / 2, glow: WASH, snow: 1 }).box(0.8, 0.28, s.d + 0.7, s.trim, { x: (s.side * s.w) / 2, y: s.h + 0.75, glow: WASH, snow: 1 });
  // street front
  b.push((s.side * s.w) / 2, 0, 0, (s.side * Math.PI) / 2);
  const n = Math.round(s.d / 5);
  for (let i = 0; i < n; i++) { const k = s.d / n, x = -s.d / 2 + k * (i + 0.5); if (i === n >> 1) { b.box(1.5, 2.7, 0.12, s.accent, { x, y: 0.1, z: 0.06, glow: 0.22, snow: 0 }).box(0.9, 1.1, 0.08, C.candle, { x, y: 1.3, z: 0.12, glow: 0.5, snow: 0 }); wreath(b, x, 2, 0.24, 0.4); } else shopWindow(b, s.scene, k * 0.82, 2.6, { x, y: 0.75, z: 0.03 }); }
  awning(b, 0, 4.5, 0.1, s.d - 0.8, 2, s.accent, C.cream, 0.8);
  b.pool(0, 2.4, s.d * 0.6, C.amber, 0.45, 0.14, 3.6).pop();
  // south wall
  if (s.south !== 'none') { shopWindow(b, s.south ?? s.scene, Math.min(7.4, s.w * 0.46), 2.5, { x: s.side * s.w * 0.2, y: 0.8, z: s.d / 2 + 0.03 }); awning(b, s.side * s.w * 0.2, 4.2, s.d / 2 + 0.05, Math.min(8, s.w * 0.5), 1.5, s.accent, C.cream, 0.7); b.pool(s.side * s.w * 0.2, s.d / 2 + 2, 5.5, C.amber, 0.45, 0.14, 3); }
  const y = s.h + 1.12, e = s.w / 2 + 0.3, zz = s.d / 2 + 0.42;
  b.lights([-e, y, zz], [e, y, zz], BULBS, { gap: 0.85, size: 0.8 }).lights([s.side * (e + 0.15), y, zz], [s.side * (e + 0.15), y, -zz], BULBS, { gap: 0.85, size: 0.8 });
  if (s.south !== 'none' && s.w > 15) shopWindow(b, 'tree', 2.6, 2.4, { x: -s.side * s.w * 0.27, y: 0.85, z: s.d / 2 + 0.03 });
  for (const [k, q] of [[0.02, -0.12], [0.2, -0.12]]) b.box(2.1, 0.45, 3, 0x6a6f9f, { x: -s.side * s.w * k, y: s.h, z: s.d * q, snow: 0 }).box(1.8, 0.12, 2.7, C.candle, { x: -s.side * s.w * k, y: s.h + 0.45, z: s.d * q, glow: 0.34 });
  b.box(0.9, 1.9, 0.9, C.brick, { x: -s.side * s.w * 0.42, y: s.h, z: s.d * 0.22 }).box(1.15, 0.25, 1.15, s.trim, { x: -s.side * s.w * 0.42, y: s.h + 1.9, z: s.d * 0.22 });
  b.box(2.2, 1.1, 1.8, 0x7d83b4, { x: -s.side * s.w * 0.28, y: s.h, z: -s.d * 0.2 }).cyl(0.55, 0.55, 0.18, 9, DARK, { x: -s.side * s.w * 0.28, y: s.h + 1.1, z: -s.d * 0.2, snow: 0 });
  b.pop();
}
/** Rooftop scaffold legs for a sign w wide whose base sits h above the roof. */
function legs(b: Builder, w: number, h: number) { for (const s of [-1, 0, 1]) b.rod([s * w * 0.36, -h, -0.25], [s * w * 0.36, 0.4, -0.25], 0.09, STEEL, { snow: 0 }).rod([s * w * 0.36, 0.2, -0.25], [s * w * 0.36, -h, -1.8], 0.06, STEEL, { snow: 0, sides: 3 }); }

function bootShop(ctx: WorldCtx, b: Builder) {
  shop(b, { x: -21.5, z: 211, w: 21, d: 17, h: 5.4, wall: 0xe0bd82, trim: 0x8a3a2c, accent: C.red, scene: 'boots', side: 1 });
  // the boot: nine metres of patent red
  b.push(-22, 5.4, 211.5, -0.12);
  b.cyl(3.8, 4.1, 0.6, 14, 0x7a2c3a, { x: 1.4, glow: 0.12 });
  b.push(-0.2, 0.6, 0, 0, 9.6); boot(b, 0xe0303a, 0xc4222f, C.gold, { snow: 0.3, glow: 0.24 }); b.pop();
  for (const s of [-1, 1]) {
    b.push(-0.25, 0.6, s * 1.72);
    b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 2.4, y * 2.4]), 0.3, C.gold, { y: 5.6, glow: 0.45, snow: 0.5 });
    neon(b, [[-1.7, 4.8], [-0.9, 5.5], [0, 4.7], [0.9, 5.5], [1.65, 4.8]], C.gold, { closed: false, r: 0.1, glow: 0.7 }); neon(b, [[-1.6, 4.1], [-0.8, 4.8], [0, 4.0], [0.8, 4.8], [1.55, 4.1]], C.cream, { closed: false, r: 0.08, glow: 0.6 }); b.pop();
  }
  b.pop(); haze(b, -20.5, 11, 208.6, 8, 0xff5a4a, 0.16, FACE_CAMERA);
  b.push(-17.4, 6.8, 219.9, FACE_CAMERA * 0.45); board(b, 'soco-boots', 12.8, 2.3, 0x7a1f33, [{ t: 'JINGLE SPURS BOOT CO.', px: 0.56, y: 0.7, color: C.candle }], { border: C.gold, glow: 0.5 }); legs(b, 12.8, 1.3); b.pop();
  ctx.solid(-21.5, 211, 21, 17, 6.4); ctx.solid(-20.5, 211.5, 8, 4.5, 16);
}
function club(ctx: WorldCtx, b: Builder) {
  const x = -21, z = 234, w = 20, d = 15, h = 5.2;
  b.push(x, 0, z);
  b.box(w, h, d, 0x6a2432, { glow: 0.14, snow: 1 }).box(w + 0.6, 0.6, d + 0.6, 0x3a1626, { y: h, glow: 0.06, snow: 1 }).box(w + 0.1, 0.9, d + 0.1, 0x8fd0d8, { glow: 0.16, snow: 0 });
  // glass block, red-lit windows, letterboard on the south wall
  for (const wx of [-7.4, -4.4]) b.box(2.4, 1.7, 0.1, 0xff5a4a, { x: wx, y: 1.7, z: d / 2 + 0.03, glow: 0.4, snow: 0 }).box(0.1, 1.7, 0.1, 0x3a1626, { x: wx, y: 1.7, z: d / 2 + 0.1, snow: 0 });
  board(b, 'soco-letterboard', 10.4, 3.1, 0xf6c453, [{ t: 'TONITE  9PM', px: 0.27, y: 0.31, color: C.berry, font: 'sign' }, { t: 'THE POLAR BEAR CUBS', px: 0.32, y: 0.62, color: C.ink, font: 'sign' }, { t: '+ DANCER & PRANCER', px: 0.27, y: 0.91, color: C.ink, font: 'sign' }], { x: 3.6, y: 1.35, z: d / 2 + 0.12, glow: 0.42 });
  b.push(3.6, 1.2, d / 2 + 0.3); bulbFrame(b, 10.8, 3.4, 0, WARM_BULBS, 0.75, 0.7); b.pop();
  // door side
  b.push(w / 2, 0, 0, Math.PI / 2).box(2.6, 3, 0.1, 0xf08a3c, { y: 0.1, z: 0.05, glow: 0.45, snow: 0 }).box(0.12, 3, 0.1, 0x3a1626, { y: 0.1, z: 0.12, snow: 0 });
  for (const s of [-1, 1]) b.box(3, 1.7, 0.1, 0xff5a4a, { x: s * 4.6, y: 1.6, z: 0.04, glow: 0.4, snow: 0 });
  awning(b, 0, 4.4, 0.1, d - 1, 1.9, 0x3a1626, 0x9e1b32, 0.7); b.pool(0, 2, 8, 0xff7a4a, 0.5, 0.14, 3.6).pop();
  // sign: tapered red fin crossed by a pale lozenge of script neon
  b.push(4.2, h + 0.6, 5.4, FACE_CAMERA * 0.95);
  b.extrude([[-1.3, 0], [1.3, 0], [2.4, 8.4], [0, 9.6], [-2.4, 8.4]], 0.7, 0xb01f33, { glow: 0.16, snow: 1 });
  neon(b, [[-1.05, 0.25], [1.05, 0.25], [2.1, 8.2], [0, 9.2], [-2.1, 8.2]], 0xff5a4a, { z: 0.42, r: 0.08 });
  b.extrude(Array.from({ length: 24 }, (_, i): V2 => { const a = (i / 24) * 6.283, c = Math.cos(a), k = Math.sin(a); return [Math.sign(c) * Math.pow(Math.abs(c), 0.55) * 7.4, 4.5 + Math.sign(k) * Math.pow(Math.abs(k), 0.8) * 1.95]; }), 0.8, 0x14556a, { z: 0.3, glow: 0.14, snow: 1 });
  b.sign('soco-tinsel', 13, 3.2, (g, W, H) => { g.fillStyle = '#0f4256'; g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.5, H * 0.5, 0, 0, 7); g.fill(); neonText(g, 'Club Tinsel', W / 2, H * 0.67, W * 0.88, H * 0.68, 0xffb42e); neonStroke(g, 0xffb648, H * 0.03, () => { g.beginPath(); g.moveTo(W * 0.16, H * 0.8); g.quadraticCurveTo(W * 0.5, H * 0.72, W * 0.8, H * 0.82); g.stroke(); }); }, { y: 2.9, z: 0.74, glow: 0.5, ppu: 40 });
  b.push(0, 8.1, 0.3).extrude(OUTLINES.star.map(([px, py]): V2 => [px * 2.6, py * 2.6]), 0.3, C.gold, { glow: 0.6, snow: 0.5 }).pop();
  haze(b, 0, 4.6, 0.2, 9, C.amber, 0.26, 0, 5); b.pop();
  garland(b, [-w / 2, h + 0.3, d / 2 + 0.4], [0, h + 0.3, d / 2 + 0.4], 0.4); garland(b, [0, h + 0.3, d / 2 + 0.4], [w / 2, h + 0.3, d / 2 + 0.4], 0.4);
  b.box(2.4, 1.2, 2, 0x7d83b4, { x: -6, y: h + 0.6, z: -2 }).pop();
  ctx.solid(x, z, w, d, h + 0.7); ctx.solid(x + 4.2, z + 5.4, 14, 2, 15, FACE_CAMERA);
}
function guitarShop(ctx: WorldCtx, b: Builder) {
  shop(b, { x: -22, z: 254, w: 19, d: 14, h: 5, wall: 0x2f8f8a, trim: 0xf0d9b4, accent: 0xe98a3c, scene: 'guitars', side: 1 });
  // giant dreadnought propped at the corner
  b.pushR(-15.4, 0.15, 263.2, -0.13, FACE_CAMERA, 0.07);
  const o = OUTLINES.guitar.map(([x, y]): V2 => [x * 14, y * 15]);
  b.extrude(o, 1.7, 0x7a3420, { glow: 0.14, snow: 1 }).extrude(o.filter(([, y]) => y < 8).map(([x, y]): V2 => [x * 0.92, 0.28 + y * 0.96]), 0.12, 0xf0a63e, { z: 0.9, glow: 0.36, snow: 0 });
  b.cyl(1.05, 1.05, 0.1, 18, 0x4a1f1c, { y: 5.6, z: 0.92, rx: Math.PI / 2, snow: 0 }).torus(1.25, 0.11, C.cream, { y: 5.6, z: 0.98, segs: 20, sides: 4, snow: 0, glow: 0.4 });
  b.box(0.95, 8, 0.35, 0x3a1c22, { y: 5.9, z: 0.95, snow: 0 }).box(2.5, 0.4, 0.4, 0x3a1c22, { y: 2.4, z: 1.05, snow: 0 });
  b.extrude([[1, 0], [2.3, 0.6], [2.2, 2.4], [1.2, 1.9]], 0.06, C.berry, { y: 3, z: 0.99, snow: 0, glow: 0.2 });
  for (let i = 0; i < 7; i++) b.box(0.95, 0.07, 0.05, C.snowShade, { y: 7.2 + i * (0.98 - i * 0.05), z: 1.14, snow: 0, glow: 0.2 });
  for (const s of [-0.3, -0.1, 0.1, 0.3]) b.rod([s, 2.7, 1.28], [s, 14, 1.18], 0.025, C.cream, { snow: 0, glow: 0.4, sides: 3 });
  for (const s of [-1, 1]) for (const y of [13.3, 14.1]) b.cyl(0.24, 0.24, 0.5, 7, C.gold, { x: s * 1.15, y, z: 0.1, rz: s * Math.PI / 2, glow: 0.3, snow: 0 });
  // traced in bulbs
  o.forEach((p, i) => { const q = o[(i + 1) % o.length]; if (p[1] < 8 && q[1] < 8.2) b.lights([p[0], p[1], 0.95], [q[0], q[1], 0.95], WARM_BULBS, { gap: 0.75, size: 0.65 }); });
  wreath(b, 0, 11.6, 1.35, 1.05);
  haze(b, 0, 5, -1, 8, C.amber, 0.28); b.pop();
  b.push(-25, 6.6, 261.4, FACE_CAMERA * 0.45); board(b, 'soco-guitars', 11.5, 2.7, 0x1a2a5c, [{ t: 'Six & Twelve Days', px: 0.5, y: 0.5, color: C.candle }, { t: 'GUITARS · PICKIN\' & GRINNIN\'', px: 0.27, y: 0.86, color: C.ice, font: 'sign' }], { border: C.gold, glow: 0.48 }); legs(b, 11.5, 1.6); b.pop();
  b.pool(-15, 265.5, 6, C.amber, 0.5);
  ctx.solid(-22, 254, 19, 14, 6); ctx.solid(-15.4, 263.2, 6, 2, 15, FACE_CAMERA);
}

function motel(ctx: WorldCtx, b: Builder, rng: Rng) {
  const wall = 0xf0c9a8, teal = 0x2f9c95;
  // north wing: two storeys of doors and a gallery, facing the courtyard
  b.push(-23, 0, 273.5);
  b.box(20, 7, 6, wall, { glow: WASH, snow: 1 }).box(21, 0.4, 8.6, teal, { y: 7, z: 1, glow: 0.12, snow: 1 }).box(20.6, 0.24, 2.2, C.cream, { y: 3.4, z: 3.9, glow: 0.14, snow: 0.4 });
  for (let f = 0; f < 2; f++) for (let i = 0; i < 5; i++) {
    const x = -8 + i * 4, y = f * 3.6 + (f ? 0.04 : 0.1);
    b.box(1.15, 2.3, 0.12, [C.red, teal, 0xe9b44c, 0xd6678f, 0x4f7fc0][(i + f * 2) % 5], { x: x - 0.8, y, z: 3.04, glow: 0.24, snow: 0 }).box(1.5, 1.25, 0.1, PANES[(i * 3 + f) % 4], { x: x + 0.85, y: y + 0.85, z: 3.03, glow: (i + f) % 4 === 2 ? 0.06 : 0.44, snow: 0 }).box(0.07, 1.25, 0.1, C.cream, { x: x + 0.85, y: y + 0.85, z: 3.07, snow: 0 });
    b.sphere(0.14, C.candle, { x: x - 0.8, y: y + 2.62, z: 3.2, glow: 0.8, detail: 0 }); wreath(b, x - 0.8, y + 1.5, 3.2, 0.3);
  }
  for (let i = 0; i < 6; i++) b.cyl(0.1, 0.1, 7, 5, C.cream, { x: -10 + i * 4, z: 4.9, snow: 0, glow: 0.1 });
  b.box(20, 0.12, 0.12, C.cream, { y: 4.6, z: 4.9, snow: 1 }); for (let i = 0; i < 40; i++) b.box(0.06, 0.95, 0.06, C.cream, { x: -9.75 + i * 0.5, y: 3.65, z: 4.9, snow: 0 });
  b.lights([-10.3, 6.9, 5.35], [10.3, 6.9, 5.35], BULBS, { gap: 0.7, size: 0.8 }).lights([-10.2, 3.4, 5.1], [10.2, 3.4, 5.1], WARM_BULBS, { gap: 0.7, size: 0.7 }).pop();
  // west wing
  b.push(-30.5, 0, 291);
  b.box(5.4, 3.7, 26, wall, { glow: WASH, snow: 1 }).box(8, 0.35, 26.8, teal, { y: 3.7, x: 1, glow: 0.12, snow: 1 });
  b.push(2.7, 0, 0, Math.PI / 2); for (let i = 0; i < 6; i++) { const x = -10.6 + i * 4.2; b.box(1.15, 2.3, 0.12, [0xe9b44c, C.red, teal, 0xd6678f][i % 4], { x: x - 0.8, y: 0.1, z: 0.04, glow: 0.24, snow: 0 }).box(1.6, 1.25, 0.1, PANES[i % 4], { x: x + 0.9, y: 0.95, z: 0.03, glow: i === 2 ? 0.05 : 0.44, snow: 0 }); } b.pop();
  for (let i = 0; i < 7; i++) b.cyl(0.09, 0.09, 3.7, 5, C.cream, { x: 4.5, z: -12.6 + i * 4.2, snow: 0, glow: 0.1 });
  b.lights([5.1, 3.65, -13.2], [5.1, 3.65, 13.3], BULBS, { gap: 0.75, size: 0.75 }).box(5.5, 1.3, 0.1, 0xd6678f, { y: 1.2, z: 13.03, glow: 0.18, snow: 0 }).pop();
  // courtyard with a frozen kidney pool
  b.box(18.5, 0.1, 27, 0xa58f9c, { x: -18, z: 290.6, snow: 0.45, glow: 0.04 });
  const kid = (r: number): V2[] => Array.from({ length: 28 }, (_, i): V2 => { const a = (i / 28) * 6.283, k = 1 + 0.17 * Math.cos(2 * a) - 0.2 * Math.max(0, Math.sin(a)) ** 3; return [Math.cos(a) * 5.4 * r * k, Math.sin(a) * 4 * r * k]; });
  b.push(-19.6, 0, 287.5, 0.35).prism(kid(1.1), 0.34, C.cream, { glow: 0.12, snow: 0.6 }).prism(kid(1), 0.06, 0x6fe0e8, { y: 0.34, glow: 0.42, snow: 0 });
  kid(1.1).forEach(([x, z], i) => b.bulb(x, 0.5, z, BULBS[i % 5], 0.65)); b.pool(0, 0, 9, 0x4fd0e0, 0.35, 0.16, 7).pop();
  folk(b, -21.4, 286.8, 1.1, rng, { y: 0.4, hat: 'santa' }); folk(b, -18.4, 288.8, -2, rng, { y: 0.4, hat: 'beanie' }); folk(b, -17.2, 285.9, 2.5, rng, { y: 0.4, s: 0.65, hat: 'santa' });
  flamingo(b, -14.2, 283.2, 1.35, 0.5); flamingo(b, -12.4, 284.6, 1.1, -0.6);
  palm(b, -25.2, 281.2, 8); palm(b, -24.6, 297.5, 6.6); palm(b, -12, 279.4, 6);
  car(b, -21, 300.6, -Math.PI / 2, 0xe38fa3, { tree: true }); car(b, -16.4, 300.6, -Math.PI / 2, C.teal, { rng });
  // roadside sign: starburst, boomerang, five discs. Nothing like the real one down the road.
  b.push(-12.4, 0, 294, FACE_CAMERA * 0.95);
  b.box(4.6, 0.9, 2.2, C.limestone, { glow: 0.08 }); for (const s of [-1, 1]) agave(b, s * 1.6, 1.6, 1, rng);
  b.rod([-1.4, 0.8, 0], [-2.3, 14.6, 0], 0.22, C.cream, { snow: 0, glow: 0.16 }).rod([1.5, 0.8, 0], [2.5, 12.2, 0], 0.22, C.cream, { snow: 0, glow: 0.16 });
  b.extrude([[-6.4, 0.3], [4.4, 0], [6.2, 2], [4.8, 3.6], [-5, 3.9], [-4.3, 2.1]], 0.8, 0x238a94, { y: 8.1, z: 0.1, glow: 0.18, snow: 1 });
  neon(b, [[-6.1, 0.48], [4.25, 0.2], [5.85, 2], [4.65, 3.4], [-4.6, 3.68], [-3.95, 2.1]], 0x7ff0e6, { y: 8.1, z: 0.56, r: 0.07 });
  b.sign('soco-silverstar', 8.6, 2.7, (g, W, H) => { g.fillStyle = '#125a66'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff1d6'; g.textAlign = 'center'; fitText(g, 'Silver Star', W / 2, H * 0.72, W * 0.94, H * 0.8); }, { x: 0.35, y: 8.68, z: 0.5, glow: 0.5, ppu: 36 });
  [...'MOTEL'].forEach((ch, i) => { const x = -4.4 + i * 2.2, y = 5.4 + Math.abs(i - 2) * 0.12; b.cyl(1.08, 1.08, 0.5, 16, 0xc62f42, { x, y: y + 1.05, z: -0.1, rx: Math.PI / 2, glow: 0.18, snow: 1 }).sign(`soco-m-${ch}`, 1.9, 1.9, (g, W, H) => { g.fillStyle = '#fff1d6'; g.beginPath(); g.arc(W / 2, H / 2, W * 0.49, 0, 7); g.fill(); g.fillStyle = '#9e1b32'; g.textAlign = 'center'; g.font = `700 ${H * 0.86}px "Barlow Condensed"`; g.fillText(ch, W / 2, H * 0.8); }, { x, y: y + 0.1, z: 0.4, glow: 0.46, ppu: 36 }); });
  b.push(-2.3, 15, 0.1); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, r = i % 2 ? 1.7 : 2.6; b.rod([0, 0, 0], [Math.cos(a) * r, Math.sin(a) * r, 0], 0.13, C.gold, { r2: 0.03, glow: 0.5, sides: 4 }).bulb(Math.cos(a) * r, Math.sin(a) * r, 0.1, C.candle, 0.8, 0.8, i / 12); } b.sphere(0.75, C.amber, { glow: 0.55 }); haze(b, 0, 0, 0.1, 4.5, C.amber, 0.24); b.pop();
  board(b, 'soco-inn', 7.2, 1.5, 0x1a1838, [{ t: 'ROOM AT THE INN', px: 0.7, y: 0.76, neon: true, color: 0xff5a8a, font: 'sign' }], { y: 3.2, z: 0.2, glow: 0.6 });
  b.pool(0, 3, 6, C.amber, 0.45).pop();
  haze(b, -12.4, 9.8, 293.4, 9, 0x5fe0dc, 0.16, FACE_CAMERA);
  ctx.solid(-23, 274, 20, 7, 7.4); ctx.solid(-30, 291, 7, 26, 4.2); ctx.solid(-12.4, 294, 12, 2, 16.5, FACE_CAMERA);
}
/** Lawn flamingo in a winter scarf. */
function flamingo(b: Builder, x: number, z: number, s: number, ry: number) {
  const pink = 0xff7fa2, o: P = { snow: 0, glow: 0.24 };
  b.push(x, 0, z, ry, s).rod([0, 0, 0], [0.05, 1.3, 0], 0.045, 0xe0567e, o).rod([0.15, 1.3, 0], [0.32, 0.85, 0], 0.045, 0xe0567e, o).rod([0.32, 0.85, 0], [0.1, 0.72, 0], 0.045, 0xe0567e, o);
  b.sphere(0.5, pink, { ...o, y: 1.55, sx: 1.35, sy: 0.85, sz: 0.8, rz: 0.2, snow: 0.6 }).cone(0.25, 0.6, 5, 0xe0567e, { ...o, x: -0.6, y: 1.5, rz: 1.3 });
  let q: V3 = [0.5, 1.65, 0]; for (const k of [[0.85, 1.95, 0], [0.8, 2.35, 0], [0.55, 2.65, 0], [0.62, 2.98, 0], [0.88, 3.02, 0]] as V3[]) { b.rod(q, k, 0.12, pink, { ...o, sides: 6 }); q = k; }
  b.sphere(0.19, pink, { ...o, x: 0.86, y: 3.02 }).cone(0.11, 0.42, 5, C.ink, { x: 1, y: 3, rz: -2.2, snow: 0 }).torus(0.2, 0.1, C.teal, { ...o, x: 0.72, y: 2.42, rx: Math.PI / 2, segs: 8 }).box(0.16, 0.6, 0.08, C.teal, { ...o, x: 0.78, y: 1.85, z: 0.16 });
  b.cone(0.2, 0.4, 6, C.red, { ...o, x: 0.8, y: 3.14, rz: 0.2 }).sphere(0.08, C.cream, { ...o, x: 0.72, y: 3.56, detail: 0 }).pop();
}
/** Sabal palm wound with lights. */
function palm(b: Builder, x: number, z: number, h: number) {
  b.push(x, 0, z).cyl(0.26, 0.42, h, 7, 0x8a6a58, { snow: 0, glow: 0.06 });
  for (let i = 0; i < h * 5; i++) { const a = i * 0.9, y = 0.3 + i * 0.19; b.bulb(Math.cos(a) * 0.42, y, Math.sin(a) * 0.42, WARM_BULBS[i % 3], 0.6); }
  for (let i = 0; i < 11; i++) { const a = i * 0.571 * 2, up = i % 2 ? 0.75 : 0.1; b.push(0, h, 0, a).rod([0, 0, 0], [1.4, up, 0], 0.09, 0x3f8a5c, { sides: 3, snow: 0.5, glow: 0.07 }).loft([[1.2, up - 0.05, 0.34], [1.2, up - 0.05, -0.34], [0.2, 0, -0.1], [0.2, 0, 0.1]], [[2.7, up - 0.75, 0.05], [2.7, up - 0.75, -0.05], [1.3, up + 0.1, -0.12], [1.3, up + 0.1, 0.12]], i % 2 ? 0x3f9a62 : 0x2c7a54, { snow: 0.6, glow: 0.07 }).pop(); }
  b.sphere(0.5, 0x3f8a5c, { y: h, glow: 0.07 }).pop();
}

function feedStore(ctx: WorldCtx, b: Builder, rng: Rng) {
  // old corrugated feed store at the south end, with an oak garden
  b.push(-22, 0, 316);
  b.box(19, 5, 11, 0xa8433a, { glow: WASH, snow: 1 }).gable(20, 3.6, 12.4, 0x8f95c0, { y: 5 });
  b.box(8, 1.8, 3, 0x8f95c0, { y: 7.5 }).gable(8.6, 1.2, 3.8, 0x8f95c0, { y: 9.2 });
  shopWindow(b, 'bar', 5, 2.4, { x: 5.4, y: 0.9, z: 5.53 }); shopWindow(b, 'tree', 2.6, 2.4, { x: -6.6, y: 0.9, z: 5.53 }); b.box(3, 3.2, 0.12, C.cream, { x: -1.8, z: 5.54, glow: 0.14, snow: 0 }); wreath(b, -1.8, 2, 5.7, 0.7);
  board(b, 'soco-feed', 17.2, 1.7, 0xf0e2c4, [{ t: 'FEED · SEED · SLEIGH REPAIR', px: 0.72, y: 0.76, color: C.berry, font: 'sign' }], { y: 3.75, z: 5.62, glow: 0.36, back: 0x6a2430 });
  b.lights([-10, 5.05, 6.3], [10, 5.05, 6.3], BULBS, { gap: 0.8, size: 0.8 }).pool(0, 7.5, 11, C.amber, 0.45, 0.14, 3.6).pop();
  ctx.solid(-22, 316, 20, 12, 8.6); oak(b, -10.6, 309.4, 0.75, rng, { wrapped: true });
}

function eastSide(ctx: WorldCtx, b: Builder, rng: Rng) {
  // vintage shop, north end
  shop(b, { x: 22, z: 206, w: 20, d: 10.5, h: 4.4, wall: 0xc47a9a, trim: C.cream, accent: 0x6a4a9c, scene: 'hats', side: -1 });
  board(b, 'soco-vintage', 10.5, 2, 0x4a2a6a, [{ t: 'Second Noel Vintage', px: 0.6, y: 0.7, color: C.candle }], { x: 17.5, y: 4.9, z: 211.6, border: C.pink, glow: 0.48 });
  ctx.solid(22, 206, 20, 10.5, 5.4);

  // record shop with a love note on its south wall
  shop(b, { x: 21.5, z: 247.6, w: 19, d: 11, h: 5, wall: 0xbfe0d2, trim: 0x2f7d74, accent: 0x2f7d74, scene: 'records', side: -1, south: 'none' });
  b.sign('soco-queso', 13.5, 3.7, (g, W, H) => {
    g.strokeStyle = '#c8283c'; g.fillStyle = '#c8283c'; g.textAlign = 'center'; g.save(); g.translate(W / 2, H * 0.44); g.rotate(-0.045); g.font = `italic ${H * 0.4}px Shrikhand`; g.fillText('you had me', 0, 0, W * 0.94); g.restore();
    g.save(); g.translate(W * 0.5, H * 0.9); g.rotate(-0.045); g.font = `italic ${H * 0.44}px Shrikhand`; g.fillText('at queso', -W * 0.06, 0, W * 0.8); g.beginPath(); const u = H * 0.13, x = W * 0.28, y = -H * 0.17; g.moveTo(x, y + u); g.bezierCurveTo(x - u * 1.8, y - u * 0.2, x - u * 0.8, y - u * 1.4, x, y - u * 0.5); g.bezierCurveTo(x + u * 0.8, y - u * 1.4, x + u * 1.8, y - u * 0.2, x, y + u); g.fill(); g.restore();
  }, { x: 23.6, y: 0.95, z: 253.13, glow: 0.32, ppu: 32 });
  haze(b, 23.6, 3, 253.3, 7.5, C.candle, 0.2, 0, 3); b.pool(20.5, 255.4, 8, C.amber, 0.4, 0.14, 3); folk(b, 26.6, 254.8, 3.4, rng); folk(b, 14.6, 255.2, 0.3, rng, { hat: 'cowboy' });
  ctx.solid(21.5, 247.6, 19, 11, 6);

  // sno-cone stand
  b.push(15.8, 0, 266, 0);
  b.box(6.2, 3.1, 4.4, C.cream, { glow: WASH }); for (let i = 0; i < 6; i++) b.box(0.52, 3.1, 0.06, C.red, { x: -2.6 + i * 1.04, z: 2.22, snow: 0, glow: 0.2 });
  b.box(4.4, 1.3, 0.12, C.candle, { y: 1.3, z: 2.27, glow: 0.5, snow: 0 }).box(5, 0.16, 0.9, C.teal, { y: 1.15, z: 2.6, glow: 0.14 }); awning(b, 0, 3.3, 2.2, 6.4, 1.6, C.teal, C.cream, 0.6);
  board(b, 'soco-sno', 6.4, 1.9, 0x274a8a, [{ t: 'SNO-CONES', px: 0.5, y: 0.5, color: C.cream, font: 'sign' }, { t: 'yes, in December', px: 0.3, y: 0.85, color: C.gold }], { x: 0, y: 3.5, z: 1.9, glow: 0.46 });
  // paper cone, three syrups
  b.push(0.2, 4.9, -0.6); b.cone(1.75, 3.6, 12, 0xfff1d6, { y: 3.6, sy: -1, glow: 0.24, snow: 0 }).torus(1.72, 0.1, C.red, { y: 3.55, rx: Math.PI / 2, segs: 16, glow: 0.3, snow: 0 });
  b.sphere(1.85, (x) => (x < -0.55 ? 0xff4a5a : x < 0.55 ? 0xffc23d : 0x37a7f0), { y: 4.15, detail: 2, glow: 0.34, snow: 0.35 }); haze(b, 0, 4, 1.7, 3.6, C.pink, 0.3); b.pop();
  b.pool(0, 4, 6, C.amber, 0.5).pop();
  for (const [x, z, r] of [[14.6, 270.8, 3.1], [16.2, 271.4, 3.3], [20.4, 269.6, 2.5]]) folk(b, x, z, r, rng); picnicTable(b, 27.6, 266.8, 0.2, C.teal); folk(b, 27, 268, 3.2, rng); xmasTree(b, 13.6, 0, 260.4, 3.4, { size: 0.4 });
  ctx.solid(15.8, 266, 6.4, 4.6, 10);

  // costume shop: mirrored ornament on the roof
  shop(b, { x: 22, z: 281, w: 19.5, d: 12, h: 4.6, wall: 0x5a4aa0, trim: 0xf6c453, accent: 0xe0478a, scene: 'hats', side: -1 });
  b.push(24.6, 4.6, 280);
  b.cyl(0.9, 1.2, 0.8, 10, STEEL, {}).sphere(2.6, (x, y, z) => [0xd8dcff, 0xa9b4e6, 0xf6b0d0, 0x9fd8ff, 0xfff1d6][Math.floor(Math.abs(Math.sin(x * 5.1 + y * 9.7 + z * 7.3)) * 5) % 5], { y: 3.2, detail: 3, glow: 0.24, snow: 0.25 }).torus(2.62, 0.16, C.gold, { y: 3.2, rx: Math.PI / 2, segs: 22, glow: 0.35, snow: 0 });
  b.cyl(0.6, 0.75, 0.6, 10, C.gold, { y: 5.6, glow: 0.35 }).torus(0.42, 0.11, C.gold, { y: 6.5, segs: 10, glow: 0.35, snow: 0 }); haze(b, 0, 3.2, 1, 5, 0xc79bff, 0.3, FACE_CAMERA); b.pop();
  for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 3.5 + (i % 4) * 1.5; b.pool(24.6 + Math.cos(a) * r * 0.9, 280 + Math.sin(a) * r * 0.55, 0.7, [C.pink, C.ice, C.gold][i % 3], 0.8, 4.68); }
  board(b, 'soco-costume', 10.4, 2, 0x2a1a5a, [{ t: 'All Is Bright', px: 0.66, y: 0.72, color: 0xff66b0, neon: true }], { x: 17.6, y: 5.0, z: 287.2, border: C.gold, glow: 0.48 });
  ctx.solid(22, 281, 19.5, 12, 5.6); ctx.solid(24.6, 280, 5.4, 5.4, 11.4);

  // chrome diner
  const plan = (g: number): V2[] => { const p: V2[] = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + (i / 10) * Math.PI; p.push([5.6 + Math.cos(a) * (3.8 + g), Math.sin(a) * (3.8 + g)]); } for (let i = 0; i <= 10; i++) { const a = Math.PI / 2 + (i / 10) * Math.PI; p.push([-5.6 + Math.cos(a) * (3.8 + g), Math.sin(a) * (3.8 + g)]); } return p; };
  b.push(21.8, 0, 299.5);
  b.prism(plan(0.1), 0.5, 0x574a78, { snow: 0 }).prism(plan(0), 1.2, 0xc3cbe8, { y: 0.5, glow: 0.16, snow: 0 }).prism(plan(0.06), 0.22, C.red, { y: 0.95, glow: 0.35, snow: 0 }).prism(plan(-0.06), 1.5, 0xffb65c, { y: 1.7, glow: 0.45, snow: 0 }).prism(plan(0.04), 0.8, 0xc3cbe8, { y: 3.2, glow: 0.16, snow: 0 }).prism(plan(0.34), 0.25, C.red, { y: 4, glow: 0.3, snow: 1 }).prism(plan(-0.7), 0.7, 0xc3cbe8, { y: 4.25, glow: 0.08, snow: 1 });
  plan(-0.03).forEach(([x, z]) => b.box(0.14, 1.5, 0.14, 0xc3cbe8, { x, y: 1.7, z, snow: 0, glow: 0.1 }));
  shopWindow(b, 'diner', 10.6, 1.42, { y: 1.74, z: 3.8 });
  b.push(-1.5, 4.95, 1.4, FACE_CAMERA * 0.4); board(b, 'soco-diner', 11.4, 2.5, 0x163a4a, [{ t: 'THREE KINGS', px: 0.46, y: 0.47, neon: true, color: 0xffb52a }, { t: 'DINER · PIE', px: 0.38, y: 0.88, neon: true, color: 0xff6f8a, font: 'sign' }], { y: 0.5, glow: 0.48 }); legs(b, 11, 0.5);
  for (const [i, x] of [-3.4, 0, 3.4].entries()) { const k = i === 1 ? 1.25 : 1; b.push(x, 3.2, 0.05); neon(b, [[-1 * k, 0], [1 * k, 0], [1.15 * k, 1.3 * k], [0.5 * k, 0.65 * k], [0, 1.5 * k], [-0.5 * k, 0.65 * k], [-1.15 * k, 1.3 * k]], C.gold, { r: 0.09 }); for (const j of [-1.15, 0, 1.15]) b.bulb(j * k, (j ? 1.4 : 1.6) * k, 0, [C.red, 0x57c8ff, 0x46e07a][i], 1, 0.6); b.pop(); }
  b.pop(); b.pool(0, 6, 11, C.amber, 0.5, 0.14, 4).pop();
  ctx.solid(21.8, 299.5, 19, 7.8, 5);
  car(b, 17, 308.4, 0, C.red, { rng }); car(b, 24, 309, Math.PI, 0xe9b44c, { tree: true }); snowman(b, 30.6, 306.6, 1.1, { hat: 'cowboy' }); oak(b, 25, 318, 0.95, rng, { wrapped: true }); xmasTree(b, 15, 0, 318, 5, { size: 0.5 });
  picnicTable(b, 19.6, 315.2, 0.3, 0xb5533c);
}

export default function soco(ctx: WorldCtx) {
  const rng = makeRng(704), north = new Builder(), south = new Builder();
  bootShop(ctx, north); club(ctx, north); guitarShop(ctx, north); santaLot(ctx, north, rng);
  motel(ctx, south, rng); feedStore(ctx, south, rng); eastSide(ctx, south, rng);
  // lights laced over the avenue, a gold star at the middle of every span
  // (the tip of the motel sign stands in for the west pole at span 7)
  const hook = (i: number, k: number): V3 => (i === 7 && k < 0 ? [-6.8, 10, 291.7] : [k * 9.6, 8, 201 + i * 13.4]);
  for (let i = 0; i <= 9; i++) {
    const z = 201 + i * 13.4, b = z < 260 ? north : south, s = i % 2 ? 1 : -1;
    for (const k of i === 7 ? [1] : [-1, 1]) b.cyl(0.1, 0.16, 8.2, 6, 0x1f4a3c, { x: k * 9.6, z, snow: 0 }).sphere(0.26, C.gold, { x: k * 9.6, y: 8.35, z, detail: 0 }).torus(0.4, 0.07, C.gold, { x: k * 9.6, y: 7.6, z, segs: 8, sides: 3 });
    if (i < 9) { strand(b, hook(i, -s), hook(i + 1, s), i % 2 ? BULBS : WARM_BULBS, { sag: 1.5, gap: 1.05, size: 1 }); }
    if (i === 4 || i === 5) continue; // keep the sky over the landing spot open
    strand(b, hook(i, -1), hook(i, 1), WARM_BULBS, { sag: 1.2, gap: 1.05, size: 0.9 });
    const [w, e] = [hook(i, -1), hook(i, 1)]; b.push((w[0] + e[0]) / 2, (w[1] + e[1]) / 2 - 2.9, (w[2] + e[2]) / 2, FACE_CAMERA * 0.5).extrude(OUTLINES.star.map(([x, y]): V2 => [x * 1.7, y * 1.7]), 0.2, C.gold, { glow: 0.55, snow: 0.6 }).halo(0, 0.85, 0.2, C.candle, 2.6, 0.35).pop();
  }
  for (const z of [208, 230, 246, 278, 306, 322]) for (const k of [-1, 1]) lamp(z < 260 ? north : south, k * 8.9, z + k * 3, { h: 4.8 });
  for (const [x, z, r] of [[-9.6, 214, 1.4], [-9.4, 236, 1.2], [-9.8, 237.4, 0.2], [-9.2, 252, 1.8], [-9.6, 256.8, 1.5], [-9.4, 268, 1.7], [9.6, 249, -1.4], [9.4, 262, -1.6], [9.9, 271, -1.3], [9.3, 284, -1.8], [-9.5, 311, 1.5], [9.6, 297, -1.5]]) folk(z < 260 ? north : south, x, z, r, rng);
  north.pool(0, 258, 9, C.candle, 0.25); south.pool(0, 266, 9, C.candle, 0.25);
  ctx.add(north); ctx.add(south);
  ctx.add(wisps([{ x: 15.5, y: 5.2, z: 300, n: 9 }], { rise: 5, size: 2, alpha: 0.24, speed: 0.16 }));
}
