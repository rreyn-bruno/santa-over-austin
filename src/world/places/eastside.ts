import { Builder } from '../../kit/Builder';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';
import { BOUNDS, EDGE, FACE_CAMERA } from '../layout';
import { SCHEMES, shade, siding } from '../props/houses';
import { awning, board, folk, picnicTable, shopWindow, snowman, strand, wisps, type BoardLine, type WindowScene } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';
import { chapel, Hood, kit } from './neighborhoods';

type V2 = [number, number];
type V3 = [number, number, number];

/* ------------------------------------------------ storefronts ------------------------------------------------ */

interface Shop {
  w: number; d: number; h: number; wall: number; trim: number;
  top: 'flat' | 'step' | 'curve' | 'peak';
  scenes: [WindowScene, WindowScene?]; door: number;
  awn?: [number, number];
  sign: { key: string; w: number; h: number; bg: number; lines: BoardLine[]; border?: number };
  siding?: 'boards' | 'battens'; bulbs?: readonly number[];
}
/** One-storey East Side storefront with a false front. Front wall at local z = 0, building extends north. */
function shop(b: Builder, rng: Rng, o: Shop) {
  const { w, d, h } = o, hw = w / 2, face = 0.25;
  b.box(w, h - 0.5, d, o.wall, { z: -d / 2, glow: 0.13 }).box(w - 0.5, 0.16, d - 0.6, C.snow, { y: h - 0.5, z: -d / 2 });
  for (const s of [-1, 1]) b.box(0.3, 0.5, d, shade(o.wall, 0.85), { x: s * (hw - 0.15), y: h - 0.5, z: -d / 2, glow: 0.1, snow: 1 });
  const outline: V2[] = o.top === 'step' ? [[-hw, 0], [hw, 0], [hw, h], [hw * 0.62, h], [hw * 0.62, h + 1], [-hw * 0.62, h + 1], [-hw * 0.62, h], [-hw, h]]
    : o.top === 'peak' ? [[-hw, 0], [hw, 0], [hw, h - 0.1], [0, h + 1.7], [-hw, h - 0.1]]
    : o.top === 'curve' ? [[-hw, 0], [hw, 0], [hw, h], ...Array.from({ length: 9 }, (_, i): V2 => { const a = (i / 8) * Math.PI; return [Math.cos(a) * hw * 0.66, h + Math.sin(a) * 1.35]; }), [-hw, h]]
    : [[-hw, 0], [hw, 0], [hw, h + 0.35], [-hw, h + 0.35]];
  b.extrude(outline, 0.5, o.wall, { glow: 0.15, snow: 1 });
  if (o.siding) siding(b, rng, 0, 0.1, face, 0, w, h - 0.4, o.siding === 'boards' ? 10 : Math.round(w * 1.1), o.wall, o.siding === 'battens');
  b.box(w + 0.16, 0.7, 0.62, shade(o.wall, 0.62), { glow: 0.08 });
  // trim course under the parapet
  b.box(w + 0.1, 0.24, 0.7, o.trim, { y: h - 0.2, glow: 0.14, snow: 1 });
  // door in the middle, a shop window each side
  const ww = (w - 3) / 2 - 0.5, wh = Math.min(2.5, h - 2.3), dx = o.scenes[1] ? 0 : -hw + 1.5;
  b.box(1.9, 3, 0.2, o.trim, { x: dx, z: face, glow: 0.14 }).box(1.4, 2.2, 0.14, o.door, { x: dx, z: face + 0.12, glow: 0.24 });
  b.windows({ x: dx, y: 0.95, z: face + 0.17, w: 0.9, h: 1.05, cols: 1, rows: 1, fillX: 1, fillY: 1, lit: 1, glow: 0.55, colors: [C.amber], rng }).windows({ x: dx, y: 2.3, z: face + 0.08, w: 1.4, h: 0.5, cols: 2, rows: 1, fillX: 0.9, fillY: 1, lit: 1, glow: 0.55, colors: [C.candle], rng });
  const panes: [number, number, WindowScene][] = o.scenes[1] ? [[-(1.5 + ww / 2), ww, o.scenes[0]], [1.5 + ww / 2, ww, o.scenes[1]]] : [[1.3, w - 4, o.scenes[0]]];
  for (const [x, pw, sc] of panes) {
    b.box(pw + 0.36, wh + 0.36, 0.2, o.trim, { x, y: 0.72, z: face, glow: 0.12 });
    shopWindow(b, sc, pw, wh, { x, y: 0.9, z: face + 0.08 });
    b.pool(x, 2.4, pw * 0.75, C.amber, 0.42, 0.15, 2.4);
  }
  if (o.awn) awning(b, 0, h - 1.05, face, w - 0.8, 1.7, o.awn[0], o.awn[1], 0.7);
  const s = o.sign;
  board(b, s.key, s.w, s.h, s.bg, s.lines, { y: h - 0.75 + (o.top === 'flat' ? 0.25 : 0), z: face + 0.42, border: s.border, glow: 0.5, ppu: 44 });
  if (o.bulbs) b.lights([-hw, h + 0.25, face + 0.3], [-s.w / 2 - 0.2, h + 0.25, face + 0.3], o.bulbs, { gap: 0.5, size: 0.6 }).lights([s.w / 2 + 0.2, h + 0.25, face + 0.3], [hw, h + 0.25, face + 0.3], o.bulbs, { gap: 0.5, size: 0.6 }).lights([hw + 0.05, h + 0.15, 0], [hw + 0.05, h + 0.15, -d], o.bulbs, { gap: 0.6, size: 0.55 });
  // east wall window and rooftop bits
  b.windows({ x: hw, y: 1.4, z: -d * 0.5, ry: Math.PI / 2, w: d * 0.6, h: 1.5, cols: 2, rows: 1, rng, lit: 0.85, glow: 0.5 });
  b.box(1.7, 0.9, 1.3, 0x8d93bd, { x: -hw * 0.4, y: h - 0.4, z: -d * 0.6 }).cyl(0.2, 0.2, 1.4, 6, 0x737aa8, { x: hw * 0.45, y: h - 0.4, z: -d * 0.45, snow: 0 }).cone(0.36, 0.3, 6, 0x737aa8, { x: hw * 0.45, y: h + 1, z: -d * 0.45 });
}

/** Offset barrel smoker on wheels, with a glowing firebox. Barrel along x; returns nothing, smoke is added separately. */
function smoker(b: Builder, x: number, z: number, L: number) {
  const iron = 0x3a3450;
  b.push(x, 0, z).cyl(0.85, 0.85, L, 9, iron, { x: L / 2, y: 1.65, rz: Math.PI / 2, glow: 0.06, snow: 0.8 });
  b.box(1.3, 1.25, 1.4, iron, { x: -L / 2 - 0.55, y: 0.75, snow: 0.8 }).windows({ x: -L / 2 - 0.55, y: 0.95, z: 0.7, w: 0.85, h: 0.7, cols: 3, rows: 1, fillX: 0.7, fillY: 1, lit: 1, glow: 0.85, colors: [0xff7a28], rng: makeRng(3) });
  b.cyl(0.24, 0.24, 2.6, 6, iron, { x: L / 2 - 0.4, y: 2.2, snow: 0 }).cone(0.42, 0.3, 6, iron, { x: L / 2 - 0.4, y: 4.8 });
  for (const k of [-L * 0.3, L * 0.3]) b.cyl(0.5, 0.5, 1.8, 8, 0x17172e, { x: k, y: 0.5, z: -0.9, rx: Math.PI / 2, snow: 0 }).box(0.9, 0.1, 0.1, C.snowShade, { x: k, y: 1.55, z: 0.92, glow: 0.12 });
  b.halo(-L / 2 - 0.5, 1.2, 1, 0xff7a28, 3.4, 0.4).pool(-L / 2 - 0.5, 1.6, 2.6, 0xff7a28, 0.5).pop();
}
/** Neat stack of post oak. */
function woodpile(b: Builder, x: number, z: number, n: number) {
  for (let r = 0; r < 3; r++) for (let i = 0; i < n - r; i++) b.cyl(0.24, 0.24, 1.3, 5, i % 2 ? 0x9a6a4a : 0x83563f, { x: x + (i + r / 2) * 0.5, y: 0.24 + r * 0.42, z: z - 0.65, rx: Math.PI / 2, glow: 0.05 });
}
/** Someone small, round and extremely patient, waiting for brisket. */
function queuer(b: Builder, x: number, z: number, s: number, ry: number, scarf: number, hat: number) {
  b.push(x, 0, z, ry, s).sphere(0.72, C.snow, { y: 0.6, detail: 0, smooth: true, glow: 0.07, snow: 1 }).sphere(0.52, C.snow, { y: 1.5, detail: 0, smooth: true, glow: 0.07, snow: 1 });
  b.cyl(0.44, 0.48, 0.2, 7, scarf, { y: 1.08, glow: 0.25 }).cone(0.09, 0.42, 4, 0xff8a3c, { y: 1.5, z: 0.42, rx: Math.PI / 2, glow: 0.35 });
  if (hat === C.wood) b.cyl(0.8, 0.8, 0.07, 8, hat, { y: 1.88, sz: 0.72, glow: 0.12 }).cyl(0.3, 0.38, 0.4, 6, hat, { y: 1.9, glow: 0.12 });
  else b.cone(0.42, 0.75, 6, hat, { y: 1.82, glow: 0.22 }).sphere(0.13, C.cream, { y: 2.6, detail: 0, glow: 0.2 });
  b.pop();
}
/** Gravel beer garden, w x d, centred: posts and strands on all sides, tables, people. */
function patio(b: Builder, rng: Rng, w: number, d: number, tables: V2[], tree = false) {
  const hw = w / 2, hd = d / 2, H = 5;
  b.box(w, 0.08, d, 0xb59a88, { snow: 0.35 });
  const c: V3[] = [[-hw, H, -hd], [hw, H, -hd], [hw, H, hd], [-hw, H, hd]];
  for (const p of c) b.box(0.2, H, 0.2, C.wood, { x: p[0], z: p[2], snow: 0.5 });
  c.forEach((p, i) => strand(b, p, c[(i + 1) % 4], WARM_BULBS, { sag: 0.7, gap: 0.8 }));
  strand(b, c[0], c[2], BULBS, { sag: 1, gap: 0.8 }); strand(b, c[1], c[3], BULBS, { sag: 1, gap: 0.8 });
  for (const [x, z] of tables) {
    picnicTable(b, x, z, rng.range(-0.2, 0.2), rng.pick([C.teal, 0xc2453f, 0x9c6a4a, 0xd99a2f]), 2.8);
    if (rng() < 0.8) folk(b, x + rng.pick([-2.1, 2.1]), z + rng.range(-0.6, 0.6), rng() * 6.28, rng);
  }
  for (let x = -hw + 1; x < hw - 0.6; x += 2.1) b.box(1.9, 0.9, 0.7, 0x99a4cf, { x, z: -hd - 0.1, glow: 0.06, snow: 0.2 }).sphere(0.62, 0x3a7a5c, { x, y: 1, z: -hd - 0.1, detail: 0, sy: 0.7, glow: 0.07 });
  if (tree) oak(b, 0, 0, 0.78, rng, { wrapped: true });
  b.pool(0, 0, hw * 1.25, C.amber, 0.46, 0.17, hd * 1.25);
}

/* ------------------------------------------------ districts ------------------------------------------------ */

/** Positions along Cotton Street: s = distance from Navasota, n = offset (negative = north side). */
const onCotton = (s: number, n: number): V2 => [178 + 0.9133 * s + 0.4073 * n, -117.6 - 0.4073 * s + 0.9133 * n];

function cottonStreet(h: Hood) {
  const K = kit(), { rng } = h, S = FACE_CAMERA, N = FACE_CAMERA + Math.PI, own = { hand: true, front: 4 };
  // north side: fronts turned square to the street, dressed to the nines
  for (const [s, look, scene, z] of [[18.5, 0, 7, 0], [33, 9, 2, 0.4], [47, 1, 8, 0], [126, 7, 5, 0]] as const) h.lot(...onCotton(s, -14 - z), S, { ...own, look, scene, fence: s < 40 });
  // south side: back porches, yards and clotheslines
  for (const [s, look] of [[8, 5], [22.8, 2], [37.2, 11]] as const) h.lot(...onCotton(s, 13.8), N, { ...own, look });
  h.lot(270.5, -126.5, N, { ...own, look: 6 }); h.lot(286, -130.5, N, { ...own, look: 3 });
  h.lot(219.6, -89.5, Math.PI / 2, { ...own, look: 8, scene: 0 }); h.lot(190.4, -88.5, -Math.PI / 2, { ...own, look: 13, scene: 99, fence: false });
  // the block behind, backing on to East 12th
  for (const [x, look] of [[190.5, 12], [206, 14], [221, 4]] as const) h.lot(x, -192.6, Math.PI, { ...own, look, yard: false });
  h.lot(191, -166, -Math.PI / 2, { ...own, look: 5, scene: 99 }); h.lot(211, -171.5, 0.1, { ...own, look: 2, scene: 1 });

  // luminarias along both kerbs, leading the way to the last stop
  for (const side of [-1, 1]) for (let s = 7; s < 129; s += 1.9) {
    if (s > 50.5 && s < 119) continue;
    const [x, z] = onCotton(s, side * 5.1), b = h.at(x, z);
    b.box(0.42, 0.62, 0.36, 0xffc983, { x, z, ry: S, glow: 0.5 }).bulb(x, 0.45, z, C.amber, 1.2, 0.35, (s * 0.37) % 1);
  }
  // coloured strands across the street
  let last: V3[] | undefined;
  for (const [i, s] of [10.5, 25.5, 40.5].entries()) {
    const ends = [-6.3, 6.3].map((n): V3 => { const [x, z] = onCotton(s, n); return [x, 6.4, z]; });
    for (const e of ends) h.at(e[0], e[2]).cyl(0.13, 0.18, 6.6, 5, C.wood, { x: e[0], z: e[2], snow: 0 }).sphere(0.3, C.gold, { x: e[0], y: 6.7, z: e[2], detail: 0, glow: 0.8 });
    const b = h.at(ends[0][0], ends[0][2]);
    strand(b, ends[0], ends[1], SCHEMES[i], { sag: 0.9, gap: 0.6, size: 0.8 });
    if (last) { strand(b, last[0], ends[1], BULBS, { sag: 1.2, gap: 0.7, size: 0.75 }); strand(b, last[1], ends[0], WARM_BULBS, { sag: 1.2, gap: 0.7, size: 0.75 }); }
    b.pool(...onCotton(s, 0), 8, C.amber, 0.34, 0.16);
    last = ends;
  }
  for (const [s, n, i, t] of [[15.5, 2.5, 1, 0], [30, -2.5, 4, Math.PI], [121, 2.5, 3, 0]] as const) { const [x, z] = onCotton(s, n); h.stamp(K.cars[i].any, x, z, S + t); }
  for (const s of [66, 72.4, 78.8, 85.2]) h.stamp(K.litPickets, ...onCotton(s, 11.6), S);
  // neighbours out carolling
  for (const [s, n, r, k] of [[22, -4.9, 0.4, 1], [23.1, -4.6, 0.2, 0.72], [24, -5, 0.6, 1], [43, 4.9, 3.4, 1], [44, 4.6, 3.8, 0.7]] as const) { const [x, z] = onCotton(s, n); folk(h.at(x, z), x, z, r, rng, { s: k }); }
  // big yard behind the storefronts: the block's shared fire pit under a wrapped oak
  h.tree(205, -89, { kind: 'lit', s: 1.15, r: 3.4, hand: true }); h.stamp(K.yards[0], 205, -80.5, 0.3); h.claim(205, -80.5, 3);
  h.stamp(K.yards[1], 197.5, -99, 0.2); h.claim(198, -98.5, 3);
  for (const [x, z, kind] of [[212, -101, 'pecan'], [186.5, -152, 'oak'], [202, -157, 'pecan'], [183.5, -178, 'far'], [218, -183, 'oak'], [198.5, -180, 'oak'], [285, -194, 'oak'], [272, -195.5, 'pecan'], [258, -195.5, 'oak'], [243, -195.5, 'far'], [237.5, -196, 'oak'], [293, -146, 'oak'], [278, -139, 'pecan'], [238.5, -119, 'oak'], [293.6, -116, 'far'], [259.5, -118, 'cedar'], [222, -156.5, 'far']] as const) h.tree(x, z, { kind, r: 1.7, hand: true });
}

/** The children of Cotton Street have been busy: a snow family, with sled, dog and one unfinished cousin. */
function snowFamily(h: Hood) {
  const x = 247, z = -127.5, b = h.at(x, z), { rng } = h;
  h.claim(x, z, 8);
  b.push(x, 0, z, 0.25);
  snowman(b, -2.4, 0, 1.3, { hat: 'cowboy', ry: 0.25 }); snowman(b, 0.8, 0.1, 1.08, { hat: 'top', ry: -0.05 });
  queuer(b, 3, 0.9, 0.95, -0.2, C.gold, C.red); queuer(b, 4.6, 1.5, 0.72, -0.4, C.teal, C.pine);
  // snow dog with a stick
  b.sphere(0.5, C.snow, { x: -4.9, y: 0.55, z: 1.2, sx: 1.5, detail: 1, glow: 0.06, snow: 1 }).sphere(0.36, C.snow, { x: -4.1, y: 1.05, z: 1.35, detail: 1, glow: 0.06, snow: 1 }).rod([-4.2, 1, 1.7], [-3.4, 0.98, 1.5], 0.05, C.bark, { snow: 0 }).cone(0.12, 0.35, 4, C.wood, { x: -4.25, y: 1.3, z: 1.2 }).cone(0.12, 0.35, 4, C.wood, { x: -4, y: 1.3, z: 1.2 }).rod([-5.6, 0.7, 1.2], [-6, 1.2, 1.1], 0.09, C.snow, { snow: 1 });
  // cousin in progress, kids and a sled
  b.sphere(0.75, C.snow, { x: 5.7, y: 0.6, z: 4, detail: 1, glow: 0.06, snow: 1 }).sphere(0.45, C.snow, { x: 3.8, y: 0.4, z: 4.8, detail: 1, glow: 0.06, snow: 1 });
  folk(b, 4.7, 4.9, 1.2, rng, { s: 0.7, hat: 'beanie' }); folk(b, 2.8, 4.9, 1.6, rng, { s: 0.62, hat: 'santa' }); folk(b, -1.2, 4.2, 3.1, rng, { s: 0.74, hat: 'beanie' });
  b.box(0.75, 0.1, 1.9, C.red, { x: -3.6, y: 0.35, z: 4.4, ry: 0.7, glow: 0.2 });
  for (const s of [-0.3, 0.3]) b.rod([-3.6 + s, 0.12, 3.5], [-4.6 + s * 0.6, 0.12, 5.2], 0.05, C.gold, { snow: 0 });
  for (const s of [-1, 1]) b.cyl(0.1, 0.14, 4.4, 5, C.wood, { x: s * 7, z: -2, snow: 0 });
  b.lights([-7, 4.4, -2], [7, 4.4, -2], BULBS, { gap: 0.55, sag: 0.9, size: 0.8 }).pool(0, 1.6, 7.5, C.amber, 0.44).pop();
  for (const s of [-1, 0, 1]) h.stamp(kit().pickets, x + s * 6.1, z + 9.6);
}

/** East 11th: barbecue with a line, supper club, record shop; then a bakery and a barber past Comal. */
function eleventhStreet(h: Hood, ctx: WorldCtx, smoke: { x: number; y: number; z: number; n?: number; r?: number }[]) {
  const { rng } = h, z = -61.6, b = h.at(200, z), east = h.at(320, z);
  const put = (q: Builder, x: number, s: Shop) => { q.at(x, 0, z, 0, () => shop(q, rng, s)); ctx.solid(x, z - s.d / 2, s.w, s.d, s.h + 1); };
  put(b, 190, {
    w: 13, d: 10, h: 5.2, wall: 0xd8b9bd, trim: 0x2a2444, top: 'curve', scenes: ['bar', 'tree'], door: C.berry, awn: [0x2a2444, 0x3a3158],
    sign: { key: 'east-supper', w: 8.6, h: 2, bg: 0x241c40, border: 0xf6c453, lines: [{ t: 'The Evergreen', px: 0.5, y: 0.52, color: 0xffd58a }, { t: 'SUPPER CLUB', px: 0.32, y: 0.86, color: 0xff9ac0, font: 'sign' }] }, bulbs: WARM_BULBS,
  });
  put(b, 202.2, {
    w: 8.4, d: 9, h: 4.9, wall: 0x3f8f98, trim: C.cream, top: 'step', scenes: ['records'], door: C.gold,
    sign: { key: 'east-records', w: 5.2, h: 1.5, bg: 0xf0e2c4, border: 0xd8323c, lines: [{ t: 'Snow Groove', px: 0.5, y: 0.55, color: 0xb3262b }, { t: 'RECORDS & TAPES', px: 0.27, y: 0.86, color: 0x1f5f68, font: 'sign' }] }, bulbs: BULBS,
  });
  put(b, 213.2, {
    w: 11, d: 9, h: 4.8, wall: 0xf0e2c4, trim: 0xb3262b, top: 'peak', scenes: ['diner', 'bar'], door: 0x3f6fc0, awn: [0xc9343c, 0xf4e8d4], siding: 'boards',
    sign: { key: 'east-bbq', w: 7.6, h: 2, bg: 0x9e1b32, border: 0xffd58a, lines: [{ t: 'Sleigh & Smoke', px: 0.5, y: 0.52, color: 0xfff1d6 }, { t: 'BBQ  ·  SOLD OUT BY NOON', px: 0.3, y: 0.86, color: 0xffd27a, font: 'sign' }] }, bulbs: BULBS,
  });
  // smoker yard on the east side
  b.box(8.6, 0.08, 9, 0xa8909a, { x: 223.8, z: z - 3.4, snow: 0.4 });
  smoker(b, 224.4, z - 1.2, 4.6); smoker(b, 224.2, z - 4.6, 4.6); woodpile(b, 221.6, z - 6.6, 9);
  smoke.push({ x: 226.3, y: 5, z: z - 1.2, n: 12, r: 0.5 }, { x: 226.1, y: 5, z: z - 4.6, n: 12, r: 0.5 });
  folk(b, 222.4, z + 0.8, 0.8, rng, { hat: 'cowboy' });
  for (const s of [-1, 1]) b.box(0.18, 4.6, 0.18, C.wood, { x: 223.8 + s * 4.2, z: z + 1, snow: 0 });
  strand(b, [219.6, 4.6, z + 1], [228, 4.6, z + 1], BULBS, { gap: 0.6 });
  // the line: out of the door, past the record shop, and it has been here since 6 a.m.
  const scarves = [C.red, C.teal, C.gold, 0x7fb4ff, 0xff7fae, C.pine], hats = [C.wood, C.red, C.pine, C.wood, 0x3f6fc0, C.berry];
  for (let i = 0; i < 13; i++) queuer(b, 211.8 - i * 1.42, z + 2.5 + Math.sin(i * 1.3) * 0.22, 0.66 + ((i * 7) % 5) * 0.07, Math.PI / 2 - 0.55 + Math.sin(i * 2.2) * 0.35, scarves[i % 6], hats[(i * 5) % 6]);
  b.box(0.85, 0.35, 0.6, C.gold, { x: 196, z: z + 3.3, glow: 0.14 }).box(0.7, 0.06, 0.5, 0xc4a0ff, { x: 197.6, y: 0.55, z: z + 3.2, glow: 0.16 }).box(0.7, 0.6, 0.06, 0xc4a0ff, { x: 197.6, y: 0.55, z: z + 2.95, glow: 0.16 });

  put(east, 312.5, {
    w: 11, d: 9, h: 5, wall: 0xf08aa8, trim: C.cream, top: 'curve', scenes: ['diner', 'tree'], door: C.teal, awn: [0x2f9c95, 0xf4e8d4],
    sign: { key: 'east-bakery', w: 7, h: 1.8, bg: 0x1f6f72, border: 0xffd58a, lines: [{ t: 'Estrella', px: 0.55, y: 0.54, color: 0xffd58a }, { t: 'PANADERIA', px: 0.32, y: 0.87, color: 0xfff1d6, font: 'sign' }] }, bulbs: WARM_BULBS,
  });
  put(east, 324.4, {
    w: 9, d: 9, h: 4.8, wall: 0x5f7fc0, trim: C.cream, top: 'step', scenes: ['hats'], door: C.red, siding: 'boards',
    sign: { key: 'east-barber', w: 5.8, h: 1.5, bg: 0xfff1d6, border: 0x3f6fc0, lines: [{ t: 'Beard & Bough', px: 0.5, y: 0.55, color: 0xb3262b }, { t: 'BARBER SHOP', px: 0.28, y: 0.86, color: 0x24408a, font: 'sign' }] }, bulbs: BULBS,
  });
  for (let i = 0; i < 6; i++) east.cyl(0.24, 0.24, 0.26, 8, [C.red, C.cream, 0x3f6fc0][i % 3], { x: 321.6, y: 1.2 + i * 0.26, z: z + 0.62, glow: 0.4 });
  xmasTree(east, 332.5, 0, z - 1, 5.4);
  folk(east, 316.6, z + 2.4, 0.3, rng); folk(east, 317.6, z + 2.7, -0.6, rng); folk(east, 327, z + 2.3, 1.2, rng);
}

/** East 6th past the interstate: low, loose bars with big patios. */
function eastSixth(h: Hood, ctx: WorldCtx, smoke: { x: number; y: number; z: number; n?: number; r?: number }[]) {
  const { rng } = h, z = -9.6, b = h.at(220, z), c = h.at(270, z);
  // The Jingle Inn: barn-red boards, stepped front, tin lean-to
  b.at(191, 0, z, 0, () => {
    shop(b, rng, {
      w: 12, d: 10, h: 5.4, wall: 0xb5382f, trim: 0xf0d9a8, top: 'step', scenes: ['bar', 'guitars'], door: 0x2f6f5a, siding: 'battens',
      sign: { key: 'east-jingle', w: 7.4, h: 1.9, bg: 0x4a2a22, border: 0xf6c453, lines: [{ t: 'The Jingle Inn', px: 0.54, y: 0.56, color: 0xffe2a6 }, { t: 'BEER GARDEN  ·  EST. LAST TUESDAY', px: 0.24, y: 0.86, color: 0xf6c453, font: 'sign' }] }, bulbs: BULBS,
    });
    b.pushR(0, 3.75, 1.5, 0.16, 0, 0).box(12.4, 0.16, 2.8, 0xa9b3dc, { snow: 0.6 }).pop();
    for (const x of [-5.8, -2, 2, 5.8]) b.box(0.24, 3.55, 0.24, C.wood, { x, z: 2.7, snow: 0 });
  });
  ctx.solid(191, z - 5, 12, 10, 6.5);
  b.at(204, 0, z - 4.2, 0, () => patio(b, rng, 12, 10, [[-3, -2.6], [3, -2.4], [-2.8, 2.4], [3.1, 2.6]]));

  // Blitzen Brewing: corrugated shed and three steel tanks
  b.at(219, 0, z, 0, () => {
    shop(b, rng, {
      w: 13, d: 13, h: 6.4, wall: 0x6f7fb8, trim: 0xf6a23c, top: 'peak', scenes: ['bar', 'bar'], door: 0xf6a23c, siding: 'battens',
      sign: { key: 'east-blitzen', w: 8.6, h: 2.1, bg: 0x1f2a5c, border: 0xf6a23c, lines: [{ t: 'Blitzen', px: 0.6, y: 0.58, color: 0xffc25a }, { t: 'BREWING CO.', px: 0.28, y: 0.87, color: 0xfff1d6, font: 'sign' }] }, bulbs: WARM_BULBS,
    });
    for (const [i, x] of [8.2, 10.6].entries()) { b.cyl(1.05, 1.05, 4.6, 10, 0xb9c3ea, { x, y: 1, z: -2.4 - i, glow: 0.07 }).cone(1.05, 0.9, 10, 0xb9c3ea, { x, y: 5.6, z: -2.4 - i }).cyl(1.09, 1.09, 0.2, 10, 0xf6a23c, { x, y: 3.4, z: -2.4 - i, glow: 0.3 }); for (const k of [-0.6, 0.6]) b.box(0.18, 1.1, 0.18, C.ink, { x: x + k, z: -1.8 - i, snow: 0 }); }
    b.lights([8.2, 6.6, -2.4], [10.6, 6.6, -3.4], BULBS, { gap: 0.4, sag: 0.4 });
  });
  ctx.solid(219, z - 6.5, 13, 13, 7.5); smoke.push({ x: 228, y: 6.6, z: z - 3, n: 8 });

  // Mistletoe Lounge: a bungalow that never quite became an office
  const mx = 243.5, K = kit();
  h.stamp(K.houses[3].s, mx, z - 6, 0); ctx.solid(mx, z - 6, 9, 10, 7);
  board(c, 'east-mistletoe', 6, 1.6, 0x1f5b46, [{ t: 'Mistletoe', px: 0.52, y: 0.55, color: 0xffd58a }, { t: 'LOUNGE', px: 0.3, y: 0.87, color: 0xfff1d6, font: 'sign' }], { x: mx, y: 3.7, z: z + 0.6, border: 0xffd58a, glow: 0.5, ppu: 44 });
  for (const s of [-1, 1]) c.box(0.16, 3.8, 0.16, C.wood, { x: mx + s * 2.6, z: z + 0.5, snow: 0 });
  c.at(256.4, 0, z - 4, 0, () => patio(c, rng, 13, 10.5, [[-4, -2.8], [4.1, -2.6], [-4, 2.9], [4, 3]], true));
  ctx.solid(256.4, z - 4, 6, 6, 6);

  // Honky Tonk Noel: long, low, and loud
  c.at(276.5, 0, z, 0, () => {
    shop(c, rng, {
      w: 17, d: 11, h: 5, wall: 0x7a3f7a, trim: 0xffb648, top: 'curve', scenes: ['guitars', 'boots'], door: C.red, awn: [0x2a2444, 0xd99a2f],
      sign: { key: 'east-honky', w: 10.6, h: 2.1, bg: 0x2a1440, border: 0xff6fc0, lines: [{ t: 'Honky Tonk Noel', px: 0.56, y: 0.56, color: 0xffd58a }, { t: 'TWO-STEPPING  ·  COCOA  ·  FIDDLES', px: 0.25, y: 0.86, color: 0x9fe8ff, font: 'sign' }] }, bulbs: BULBS,
    });
  });
  ctx.solid(276.5, z - 5.5, 17, 11, 6.5);
  for (const [x, dz, r] of [[214, 2.2, 0.4], [215, 2.6, -0.5], [248.6, 2.4, 1], [270, 3, 0.2], [271, 2.6, -0.8], [284, 2.6, 0.5]] as const) folk(h.at(x, z), x, z + dz, r, rng);
  h.stamp(K.cars[0].s, 236, -3.2, 0);
}

/** Historic East Austin: everything east of the interstate that isn't a landmark in its own right. */
export default function eastside(ctx: WorldCtx) {
  const h = new Hood(ctx, 1225), { rng } = h, N = BOUNDS.minZ - EDGE, E = BOUNDS.maxX + EDGE, smoke: { x: number; y: number; z: number; n?: number; r?: number }[] = [];
  h.reserve(182, -203, 296, -57); h.reserve(182, -26, 296, -4); h.reserve(304, -74, 337, -56);

  cottonStreet(h); snowFamily(h);
  eleventhStreet(h, ctx, smoke); eastSixth(h, ctx, smoke);
  // white church closing the view at the end of Cotton Street
  const cx = 313.6, cz = -176; h.claim(cx, cz + 1, 9.5); h.claim(cx + 1.5, cz + 14, 6);
  h.at(cx, cz).at(cx, 0, cz, 0.12, () => chapel(h.at(cx, cz), rng)); ctx.solid(cx, cz, 8.5, 14, 9, 0.12); ctx.solid(cx + 0.6, cz + 5.2, 3.6, 3.6, 17, 0.12);
  h.stamp(kit().litOak, 324, -184, 0.4, 0.95); h.claim(324, -184, 3);

  // the front lawn of the Carver library, down to 11th Street
  const lawn = h.at(268, -64);
  for (let i = 0; i < 9; i++) lawn.box(2.5, 0.06, 2.5, [0xb98d5c, 0xb4b1cc, 0x5c5a80, 0xb06a4a][(i * 3) % 4], { x: 265.45 + (i % 3) * 2.55, z: -67.1 + Math.floor(i / 3) * 2.55, snow: 0.35 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) lawn.box(0.42, 0.62, 0.36, 0xffc983, { x: 268 + s * 4.6, z: -61 - i * 1.7, glow: 0.5 }).bulb(268 + s * 4.6, 0.45, -61 - i * 1.7, C.amber, 1.2, 0.35, i / 6);
  for (const s of [-1, 1]) for (const k of [0, 1, 2]) h.stamp(kit().litPickets, 268 + s * (9.5 + k * 6.6), -60.6);
  for (const [x, z] of [[242, -65.5], [236.5, -78]]) h.tree(x, z, { kind: 'pecan', hand: true, s: 0.85, r: 1.5 });

  h.row(183, 295, -36.4, Math.PI, 1, 5);
  h.block(304, 367.5, -203.5, -57); h.block(376.5, E, -203.5, -57, 0.95);
  h.block(304, 367.5, -47, -5); h.block(376.5, E, -47, -5, 0.95);
  h.block(182, 296, 5, 129); h.block(304, 367.5, 5, 129); h.block(376.5, E, 5, 129, 0.95);
  h.block(182, 296, N, -212.5); h.block(304, 367.5, N, -212.5); h.block(376.5, E, N, -212.5, 0.9);
  for (let z = N; z < 128; z += 9) h.tree(169.5 + rng.range(-1.2, 1.6), z + rng.range(-2, 2), { r: 1.4 });
  h.finish();

  for (const [x, z] of [onCotton(18.5, -14), onCotton(47, -14), onCotton(126, -14), [270.5, -126.5], [286, -130.5]] as V2[]) smoke.push({ x: x + 0.6, y: 7.4, z, n: 7 });
  ctx.add(wisps(smoke, { rise: 6, size: 1.7, alpha: 0.26 }));
}
