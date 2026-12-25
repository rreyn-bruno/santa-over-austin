import { Builder, type P } from '../../kit/Builder';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';
import { BOUNDS, EDGE, FACE_CAMERA } from '../layout';
import { SCHEMES, shade } from '../props/houses';
import { awning, board, folk, picnicTable, shopWindow, snowman, strand, wisps, type BoardLine, type WindowScene } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';
import { chapel, Hood, kit } from './neighborhoods';
import { corrugated, flood, gooseneck, rooflight } from './soco';
import type { Surf } from '../../kit/shaders';

type V2 = [number, number];
type V3 = [number, number, number];
const ZINC = 0x7c8288, IRON = 0x3a3c40, TIMBER = 0x6d4e3a, KRAFT = 0xb98a56, PACKED = 0xe2e8ef;

/* ------------------------------------------------ storefronts ------------------------------------------------ */

interface Shop {
  w: number; d: number; h: number; wall: number; trim: number;
  top: 'flat' | 'step' | 'curve' | 'peak';
  scenes: [WindowScene, WindowScene?]; door: number;
  awn?: [number, number];
  sign: { key: string; w: number; h: number; bg: number; lines: BoardLine[]; border?: number };
  skin: Surf; bulbs?: readonly number[];
}
/** One-storey East Side storefront with a false front. Front wall at local z = 0, building extends north. */
function shop(b: Builder, rng: Rng, o: Shop) {
  const { w, d, h, skin } = o, hw = w / 2, face = 0.25, tin = skin === 'metal', masonry = skin === 'brick', wallMat: Surf = tin ? 'gloss' : skin;
  const cap: P = { mat: masonry ? 'stone' : 'metal' }, coping = masonry ? 0x8d8474 : ZINC;
  b.box(w, h - 0.5, d, o.wall, { z: -d / 2, mat: wallMat }).box(w - 0.5, 0.16, d - 0.6, 0x8e9298, { y: h - 0.5, z: -d / 2 });
  for (const s of [-1, 1]) b.box(0.3, 0.6, d, o.wall, { x: s * (hw - 0.15), y: h - 0.5, z: -d / 2, mat: wallMat }).box(0.46, 0.1, d + 0.1, coping, { ...cap, x: s * (hw - 0.15), y: h + 0.1, z: -d / 2 });
  b.box(w, 0.6, 0.3, o.wall, { y: h - 0.5, z: -d + 0.15, mat: wallMat });
  const top: V2[] = o.top === 'step' ? [[hw, h], [hw * 0.62, h], [hw * 0.62, h + 1], [-hw * 0.62, h + 1], [-hw * 0.62, h], [-hw, h]]
    : o.top === 'peak' ? [[hw, h - 0.1], [0, h + 1.7], [-hw, h - 0.1]]
    : o.top === 'curve' ? [[hw, h], ...Array.from({ length: 11 }, (_, i): V2 => { const a = (i / 10) * Math.PI; return [Math.cos(a) * hw * 0.66, h + Math.sin(a) * 1.35]; }), [-hw, h]]
    : [[hw, h + 0.35], [-hw, h + 0.35]];
  b.extrude([[-hw, 0], [hw, 0], ...top], 0.5, o.wall, { mat: wallMat });
  if (tin) corrugated(b, w - 0.1, h - 0.5, o.wall, { y: 0.1, z: face, mat: 'gloss' });
  // coping follows the false front, with a thin cornice below it
  for (let i = 1; i < top.length; i++) {
    const [x0, y0] = top[i - 1], [x1, y1] = top[i], len = Math.hypot(x1 - x0, y1 - y0);
    b.box(len + 0.12, 0.13, 0.72, coping, { ...cap, x: (x0 + x1) / 2, y: (y0 + y1) / 2, rz: Math.atan2(y0 - y1, x0 - x1) });
  }
  b.box(w + 0.16, 0.6, 0.62, masonry ? 0x6d665c : shade(o.wall, 0.55), { mat: 'stone' });
  b.box(w + 0.06, 0.16, 0.66, o.trim, { y: h - 0.2 }).box(w - 0.1, 0.1, 0.58, shade(o.trim, 0.8), { y: h - 0.42, snow: 0 });
  // downpipe on the east corner
  b.rod([hw - 0.3, 0.3, face + 0.12], [hw - 0.3, h - 0.5, face + 0.12], 0.07, ZINC, { sides: 6, snow: 0, mat: 'metal' }).box(0.3, 0.3, 0.24, ZINC, { x: hw - 0.3, y: h - 0.6, z: face + 0.12, mat: 'metal' });
  // door in the middle, a shop window each side
  const ww = (w - 3) / 2 - 0.5, wh = Math.min(2.5, h - 2.3), dx = o.scenes[1] ? 0 : -hw + 1.5;
  b.box(1.9, 3, 0.2, o.trim, { x: dx, z: face, snow: 0 }).box(1.4, 2.2, 0.14, o.door, { x: dx, z: face + 0.12, snow: 0, mat: 'gloss' }).box(1.9, 0.14, 1, 0x8d8474, { x: dx, z: face + 0.5, mat: 'stone' }).sphere(0.06, C.gold, { x: dx + 0.52, y: 1.05, z: face + 0.24, detail: 0, snow: 0 });
  b.pane(0.9, 1.05, 0xffb65c, { x: dx, y: 0.95, z: face + 0.21, glow: 0.3 }).pane(1.3, 0.46, 0xffc070, { x: dx, y: 2.36, z: face + 0.13, glow: 0.32 });
  const panes: [number, number, WindowScene][] = o.scenes[1] ? [[-(1.5 + ww / 2), ww, o.scenes[0]], [1.5 + ww / 2, ww, o.scenes[1]]] : [[1.3, w - 4, o.scenes[0]]];
  for (const [x, pw, sc] of panes) {
    b.box(pw + 0.36, wh + 0.36, 0.2, o.trim, { x, y: 0.72, z: face, snow: 0 }).box(pw + 0.5, 0.12, 0.4, o.trim, { x, y: 0.66, z: face + 0.1 });
    shopWindow(b, sc, pw, wh, { x, y: 0.9, z: face + 0.08, glow: 0.3 });
    for (let k = 1; k < 3; k++) b.box(0.07, wh, 0.08, o.trim, { x: x - pw / 2 + (pw * k) / 3, y: 0.9, z: face + 0.16, snow: 0 });
    b.pool(x, 2.3, pw * 0.62, C.amber, 0.24, 0.15, 2); flood(b, x, 2, 2.6, pw * 0.7, C.amber, 0.3);
  }
  if (o.awn) awning(b, 0, h - 1.05, face, w - 0.8, 1.7, o.awn[0], o.awn[1], 0.7);
  const s = o.sign, sy = h - 0.75 + (o.top === 'flat' ? 0.25 : 0);
  board(b, s.key, s.w, s.h, s.bg, s.lines, { y: sy, z: face + 0.42, border: s.border, glow: 0.3, ppu: 44 });
  for (const k of [-0.28, 0.28]) { gooseneck(b, k * s.w, sy + s.h + 0.1, face + 0.3, 1.3); flood(b, k * s.w, sy + s.h * 0.5, face + 2.2, s.w * 0.36, C.candle, 0.75); }
  if (o.bulbs) b.lights([-hw, h + 0.25, face + 0.3], [-s.w / 2 - 0.2, h + 0.25, face + 0.3], o.bulbs, { gap: 0.7, size: 0.48, twinkle: 0.15 }).lights([s.w / 2 + 0.2, h + 0.25, face + 0.3], [hw, h + 0.25, face + 0.3], o.bulbs, { gap: 0.7, size: 0.48, twinkle: 0.15 });
  // east wall window and rooftop bits
  b.box(d * 0.6 + 0.3, 1.7, 0.12, o.trim, { x: hw, y: 1.3, z: -d * 0.5, ry: Math.PI / 2, snow: 0 }).box(0.36, 0.12, d * 0.6 + 0.5, o.trim, { x: hw + 0.06, y: 1.22, z: -d * 0.5 });
  b.windows({ x: hw + 0.06, y: 1.4, z: -d * 0.5, ry: Math.PI / 2, w: d * 0.6, h: 1.5, cols: 3, rows: 1, fillX: 0.92, fillY: 0.94, rng, lit: 0.7, glow: 0.3 });
  const m: P = { mat: 'metal', snow: 1 }, ry = h - 0.34;
  b.box(1.9, 0.95, 1.4, ZINC, { ...m, x: -hw * 0.45, y: ry + 0.15, z: -d * 0.62 }).cyl(0.46, 0.46, 0.12, 12, IRON, { x: -hw * 0.45, y: ry + 1.1, z: -d * 0.62, snow: 0, mat: 'metal' });
  b.cyl(0.18, 0.18, 1.3, 8, ZINC, { x: hw * 0.5, y: ry, z: -d * 0.4, snow: 0, mat: 'metal', smooth: true }).cone(0.36, 0.26, 8, ZINC, { x: hw * 0.5, y: ry + 1.3, z: -d * 0.4, mat: 'metal' }).cyl(0.1, 0.1, 0.8, 6, ZINC, { x: hw * 0.62, y: ry, z: -d * 0.72, snow: 0, mat: 'metal' });
  rooflight(b, 0.3, ry, -d * 0.5, 1.3, 2);
}

/** Offset barrel smoker on wheels, with a glowing firebox. Barrel along x; returns nothing, smoke is added separately. */
function smoker(b: Builder, x: number, z: number, L: number) {
  const iron = IRON;
  b.push(x, 0, z).cyl(0.85, 0.85, L, 14, iron, { x: L / 2, y: 1.65, rz: Math.PI / 2, mat: 'metal', smooth: true, snow: 0.6 });
  b.box(1.3, 1.25, 1.4, iron, { x: -L / 2 - 0.55, y: 0.75, mat: 'metal', snow: 0.5 }).windows({ x: -L / 2 - 0.55, y: 0.95, z: 0.7, w: 0.85, h: 0.7, cols: 3, rows: 1, fillX: 0.7, fillY: 1, lit: 1, glow: 0.6, colors: [0xff7a28], rng: makeRng(3) });
  b.cyl(0.24, 0.24, 2.6, 9, iron, { x: L / 2 - 0.4, y: 2.2, snow: 0 }).cone(0.42, 0.3, 9, iron, { x: L / 2 - 0.4, y: 4.8 });
  for (const k of [-L * 0.3, L * 0.3]) b.cyl(0.5, 0.5, 1.8, 12, 0x17181a, { x: k, y: 0.5, z: -0.9, rx: Math.PI / 2, snow: 0 }).box(0.9, 0.1, 0.1, ZINC, { x: k, y: 1.55, z: 0.92, mat: 'metal' });
  b.halo(-L / 2 - 0.5, 1.2, 1, 0xff7a28, 2.6, 0.26).pool(-L / 2 - 0.5, 1.6, 2.4, 0xff8a3c, 0.36).pop();
}
/** Neat stack of post oak. */
function woodpile(b: Builder, x: number, z: number, n: number) {
  for (let r = 0; r < 3; r++) for (let i = 0; i < n - r; i++) b.cyl(0.24, 0.24, 1.3, 6, i % 2 ? 0x7d5a42 : 0x6a4c38, { x: x + (i + r / 2) * 0.5, y: 0.24 + r * 0.42, z: z - 0.65, rx: Math.PI / 2, mat: 'bark' });
}
/** Someone small, round and extremely patient, waiting for brisket. */
function queuer(b: Builder, x: number, z: number, s: number, ry: number, scarf: number, hat: number) {
  const wool: P = { mat: 'cloth', snow: 0.3, smooth: true }, pack: P = { mat: 'plain', snow: 1, smooth: true };
  b.push(x, 0, z, ry, s).sphere(0.72, PACKED, { ...pack, y: 0.58, sy: 0.9, detail: 0 }).sphere(0.52, PACKED, { ...pack, y: 1.46, detail: 0 });
  b.cyl(0.44, 0.48, 0.2, 9, scarf, { ...wool, y: 1.04 }).box(0.17, 0.5, 0.08, scarf, { ...wool, smooth: false, x: 0.2, y: 0.62, z: 0.6, rx: -0.12 }).cone(0.07, 0.36, 5, 0xc26a2c, { y: 1.48, z: 0.44, rx: Math.PI / 2, snow: 0 });
  for (const k of [-1, 1]) b.box(0.09, 0.09, 0.06, 0x17181a, { x: k * 0.17, y: 1.58, z: 0.46, snow: 0 });
  if (hat === C.wood) b.cyl(0.74, 0.74, 0.06, 12, TIMBER, { ...wool, y: 1.84, sz: 0.74 }).cyl(0.29, 0.37, 0.4, 9, TIMBER, { ...wool, y: 1.86 });
  else b.dome(0.47, hat, { ...wool, y: 1.62, sides: 9, rings: 3 }).cyl(0.48, 0.5, 0.15, 9, shade(hat, 0.7), { ...wool, y: 1.6 }).sphere(0.13, 0xcfc3aa, { ...wool, y: 2.14, detail: 0 });
  b.pop();
}
/** Gravel beer garden, w x d, centred: posts and strands on all sides, tables, people. */
function patio(b: Builder, rng: Rng, w: number, d: number, tables: V2[], tree = false) {
  const hw = w / 2, hd = d / 2, H = 5;
  b.box(w, 0.08, d, 0x6a6058, { snow: 0.5, mat: 'stone' });
  const c: V3[] = [[-hw, H, -hd], [hw, H, -hd], [hw, H, hd], [-hw, H, hd]];
  for (const p of c) b.box(0.2, H, 0.2, TIMBER, { x: p[0], z: p[2], snow: 0.5, mat: 'wood' });
  c.forEach((p, i) => strand(b, p, c[(i + 1) % 4], WARM_BULBS, { sag: 0.7, gap: 1, size: 0.6, twinkle: 0.1 }));
  strand(b, c[0], c[2], WARM_BULBS, { sag: 1, gap: 1.05, size: 0.62, twinkle: 0.1 }); strand(b, c[1], c[3], WARM_BULBS, { sag: 1, gap: 1.05, size: 0.62, twinkle: 0.1 });
  for (const [x, z] of tables) {
    picnicTable(b, x, z, rng.range(-0.2, 0.2), rng.pick([0x5c4636, 0x6d3a30, 0x7d5a42, 0x5a5048]), 2.8);
    if (rng() < 0.8) folk(b, x + rng.pick([-2.1, 2.1]), z + rng.range(-0.6, 0.6), rng() * 6.28, rng);
  }
  for (let x = -hw + 1; x < hw - 0.6; x += 2.1) b.box(1.9, 0.9, 0.7, 0x7f868a, { x, z: -hd - 0.1, mat: 'metal', snow: 0.2 }).sphere(0.62, C.oak, { x, y: 1, z: -hd - 0.1, detail: 0, sy: 0.7, mat: 'foliage' });
  if (tree) oak(b, 0, 0, 0.78, rng, { wrapped: true });
  b.pool(0, 0, hw * 1.05, C.amber, 0.24, 0.17, hd * 1.05);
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
    b.box(0.42, 0.62, 0.36, KRAFT, { x, z, ry: S, snow: 0, glow: 0.24 }).bulb(x, 0.5, z, C.amber, 0.95, 0.35, (s * 0.37) % 1);
  }
  // strands of lamps across the street
  let last: V3[] | undefined;
  for (const [i, s] of [10.5, 25.5, 40.5].entries()) {
    const ends = [-6.3, 6.3].map((n): V3 => { const [x, z] = onCotton(s, n); return [x, 6.4, z]; });
    for (const e of ends) h.at(e[0], e[2]).cyl(0.13, 0.18, 6.6, 7, TIMBER, { x: e[0], z: e[2], snow: 0, mat: 'bark' }).cone(0.2, 0.2, 7, ZINC, { x: e[0], y: 6.6, z: e[2], mat: 'metal' });
    const b = h.at(ends[0][0], ends[0][2]);
    strand(b, ends[0], ends[1], SCHEMES[i], { sag: 0.9, gap: 0.75, size: 0.62, twinkle: 0.2 });
    if (last) { strand(b, last[0], ends[1], WARM_BULBS, { sag: 1.2, gap: 0.9, size: 0.58, twinkle: 0.15 }); strand(b, last[1], ends[0], WARM_BULBS, { sag: 1.2, gap: 0.9, size: 0.58, twinkle: 0.15 }); }
    b.pool(...onCotton(s, 0), 7, C.amber, 0.2, 0.16);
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
  b.sphere(0.5, PACKED, { x: -4.9, y: 0.55, z: 1.2, sx: 1.5, detail: 1, mat: 'plain', smooth: true, snow: 1 }).sphere(0.36, PACKED, { x: -4.1, y: 1.05, z: 1.35, detail: 1, mat: 'plain', smooth: true, snow: 1 }).rod([-4.2, 1, 1.7], [-3.4, 0.98, 1.5], 0.05, C.bark, { snow: 0 }).cone(0.12, 0.35, 4, C.wood, { x: -4.25, y: 1.3, z: 1.2 }).cone(0.12, 0.35, 4, C.wood, { x: -4, y: 1.3, z: 1.2 }).rod([-5.6, 0.7, 1.2], [-6, 1.2, 1.1], 0.09, C.snow, { snow: 1 });
  // cousin in progress, kids and a sled
  b.sphere(0.75, PACKED, { x: 5.7, y: 0.6, z: 4, detail: 1, mat: 'plain', smooth: true, snow: 1 }).sphere(0.45, PACKED, { x: 3.8, y: 0.4, z: 4.8, detail: 1, mat: 'plain', smooth: true, snow: 1 });
  folk(b, 4.7, 4.9, 1.2, rng, { s: 0.7, hat: 'beanie' }); folk(b, 2.8, 4.9, 1.6, rng, { s: 0.62, hat: 'santa' }); folk(b, -1.2, 4.2, 3.1, rng, { s: 0.74, hat: 'beanie' });
  b.box(0.75, 0.1, 1.9, C.red, { x: -3.6, y: 0.35, z: 4.4, ry: 0.7, mat: 'wood', snow: 0.3 });
  for (const s of [-0.3, 0.3]) b.rod([-3.6 + s, 0.12, 3.5], [-4.6 + s * 0.6, 0.12, 5.2], 0.05, C.gold, { snow: 0 });
  for (const s of [-1, 1]) b.cyl(0.1, 0.14, 4.4, 7, TIMBER, { x: s * 7, z: -2, snow: 0, mat: 'bark' });
  b.lights([-7, 4.4, -2], [7, 4.4, -2], BULBS, { gap: 0.8, sag: 0.9, size: 0.62, twinkle: 0.25 }).pool(0, 1.6, 6.5, C.amber, 0.26); for (const k of [-4, 0, 4]) flood(b, k, 2, 5.5, 4.4, C.candle, 0.55); b.pop();
  for (const s of [-1, 0, 1]) h.stamp(kit().pickets, x + s * 6.1, z + 9.6);
}

/** East 11th: barbecue with a line, supper club, record shop; then a bakery and a barber past Comal. */
function eleventhStreet(h: Hood, ctx: WorldCtx, smoke: { x: number; y: number; z: number; n?: number; r?: number }[]) {
  const { rng } = h, z = -61.6, b = h.at(200, z), east = h.at(320, z);
  const put = (q: Builder, x: number, s: Shop) => { q.at(x, 0, z, 0, () => shop(q, rng, s)); ctx.solid(x, z - s.d / 2, s.w, s.d, s.h + 1); };
  put(b, 190, {
    w: 13, d: 10, h: 5.2, wall: 0x9c6a56, trim: 0x2f2a28, top: 'curve', scenes: ['bar', 'tree'], skin: 'brick', door: C.berry, awn: [0x1f3a30, 0x2c4a3e],
    sign: { key: 'east-supper', w: 8.6, h: 2, bg: 0x16281f, border: 0xb08a48, lines: [{ t: 'The Evergreen', px: 0.5, y: 0.52, color: 0xffd58a }, { t: 'SUPPER CLUB', px: 0.32, y: 0.86, color: 0xd8b070, font: 'sign' }] }, bulbs: WARM_BULBS,
  });
  put(b, 202.2, {
    w: 8.4, d: 9, h: 4.9, wall: 0x4a6e6a, trim: 0xcfc3aa, top: 'step', scenes: ['records'], skin: 'plaster', door: 0x8a5a30,
    sign: { key: 'east-records', w: 5.2, h: 1.5, bg: 0xf0e4c8, border: 0x8e2a28, lines: [{ t: 'Snow Groove', px: 0.5, y: 0.55, color: 0x8c1a1c }, { t: 'RECORDS & TAPES', px: 0.27, y: 0.86, color: 0x2c4a4a, font: 'sign' }] }, bulbs: WARM_BULBS,
  });
  put(b, 213.2, {
    w: 11, d: 9, h: 4.8, wall: 0xc4b698, trim: 0x7d2a26, top: 'peak', scenes: ['diner', 'bar'], skin: 'siding', door: 0x33506e, awn: [0x8e2a28, 0xc4b698],
    sign: { key: 'east-bbq', w: 7.6, h: 2, bg: 0x74201f, border: 0xb08a48, lines: [{ t: 'Sleigh & Smoke', px: 0.5, y: 0.52, color: 0xfff1d6 }, { t: 'BBQ  ·  SOLD OUT BY NOON', px: 0.3, y: 0.86, color: 0xe0b468, font: 'sign' }] }, bulbs: WARM_BULBS,
  });
  // smoker yard on the east side
  b.box(8.6, 0.08, 9, 0x6a6058, { x: 223.8, z: z - 3.4, snow: 0.5, mat: 'stone' });
  smoker(b, 224.4, z - 1.2, 4.6); smoker(b, 224.2, z - 4.6, 4.6); woodpile(b, 221.6, z - 6.6, 9);
  smoke.push({ x: 226.3, y: 5, z: z - 1.2, n: 12, r: 0.5 }, { x: 226.1, y: 5, z: z - 4.6, n: 12, r: 0.5 });
  folk(b, 222.4, z + 0.8, 0.8, rng, { hat: 'cowboy' });
  for (const s of [-1, 1]) b.box(0.18, 4.6, 0.18, TIMBER, { mat: 'wood', x: 223.8 + s * 4.2, z: z + 1, snow: 0 });
  strand(b, [219.6, 4.6, z + 1], [228, 4.6, z + 1], WARM_BULBS, { gap: 0.9, size: 0.6, twinkle: 0.1 });
  // the line: out of the door, past the record shop, and it has been here since 6 a.m.
  const scarves = [C.red, 0x3f5a50, 0xa88040, 0x4a6a88, 0x8a4a48, C.pine], hats = [C.wood, C.red, C.pine, C.wood, 0x33506e, C.berry];
  for (let i = 0; i < 13; i++) queuer(b, 211.8 - i * 1.42, z + 2.5 + Math.sin(i * 1.3) * 0.22, 0.66 + ((i * 7) % 5) * 0.07, Math.PI / 2 - 0.55 + Math.sin(i * 2.2) * 0.35, scarves[i % 6], hats[(i * 5) % 6]);
  for (let i = 0; i < 8; i++) flood(b, 194.4 + i * 2.6, 1.4, z + 4.6, 3.4, C.candle, 0.42);
  b.box(0.85, 0.35, 0.6, 0x8e2a28, { x: 196, z: z + 3.3, mat: 'gloss' }).box(0.7, 0.06, 0.5, 0x5a6a58, { x: 197.6, y: 0.55, z: z + 3.2, mat: 'cloth' }).box(0.7, 0.6, 0.06, 0x5a6a58, { x: 197.6, y: 0.55, z: z + 2.95, mat: 'cloth' });

  put(east, 312.5, {
    w: 11, d: 9, h: 5, wall: 0xa87a68, trim: 0xcfc3aa, top: 'curve', scenes: ['diner', 'tree'], skin: 'plaster', door: 0x2c504c, awn: [0x2f5f58, 0xc4b698],
    sign: { key: 'east-bakery', w: 7, h: 1.8, bg: 0x1f4a48, border: 0xffd58a, lines: [{ t: 'Estrella', px: 0.55, y: 0.54, color: 0xffd58a }, { t: 'PANADERIA', px: 0.32, y: 0.87, color: 0xfff1d6, font: 'sign' }] }, bulbs: WARM_BULBS,
  });
  put(east, 324.4, {
    w: 9, d: 9, h: 4.8, wall: 0x5c7084, trim: 0xcfc3aa, top: 'step', scenes: ['hats'], skin: 'siding', door: C.red,
    sign: { key: 'east-barber', w: 5.8, h: 1.5, bg: 0xf0e4c8, border: 0x33506e, lines: [{ t: 'Beard & Bough', px: 0.5, y: 0.55, color: 0x8c1a1c }, { t: 'BARBER SHOP', px: 0.28, y: 0.86, color: 0x26405e, font: 'sign' }] }, bulbs: WARM_BULBS,
  });
  for (let i = 0; i < 6; i++) east.cyl(0.22, 0.22, 0.26, 12, [0xb03028, 0xe0d6c0, 0x3a5a8a][i % 3], { x: 321.6, y: 1.2 + i * 0.26, z: z + 0.62, snow: 0, smooth: true, mat: 'gloss', glow: 0.17 });
  xmasTree(east, 332.5, 0, z - 1, 5.4);
  folk(east, 316.6, z + 2.4, 0.3, rng); folk(east, 317.6, z + 2.7, -0.6, rng); folk(east, 327, z + 2.3, 1.2, rng);
}

/** East 6th past the interstate: low, loose bars with big patios. */
function eastSixth(h: Hood, ctx: WorldCtx, smoke: { x: number; y: number; z: number; n?: number; r?: number }[]) {
  const { rng } = h, z = -9.6, b = h.at(220, z), c = h.at(270, z);
  // The Jingle Inn: barn-red boards, stepped front, tin lean-to
  b.at(191, 0, z, 0, () => {
    shop(b, rng, {
      w: 12, d: 10, h: 5.4, wall: 0x8a3a30, trim: 0xc4b698, top: 'step', scenes: ['bar', 'guitars'], skin: 'siding', door: 0x2c504c,
      sign: { key: 'east-jingle', w: 7.4, h: 1.9, bg: 0x4a2a22, border: 0xf6c453, lines: [{ t: 'The Jingle Inn', px: 0.54, y: 0.56, color: 0xffe2a6 }, { t: 'BEER GARDEN  ·  EST. LAST TUESDAY', px: 0.24, y: 0.86, color: 0xf6c453, font: 'sign' }] }, bulbs: WARM_BULBS,
    });
    b.pushR(0, 3.75, 1.5, 0.16, 0, 0).box(12.4, 0.12, 2.8, 0x7a6a60, { snow: 0.9, mat: 'metal' }).pop().box(12.4, 0.2, 0.14, TIMBER, { y: 3.42, z: 2.84, mat: 'wood' });
    for (const x of [-5.8, -2, 2, 5.8]) b.box(0.24, 3.55, 0.24, TIMBER, { mat: 'wood', x, z: 2.7, snow: 0 });
  });
  ctx.solid(191, z - 5, 12, 10, 6.5);
  b.at(204, 0, z - 4.2, 0, () => patio(b, rng, 12, 10, [[-3, -2.6], [3, -2.4], [-2.8, 2.4], [3.1, 2.6]]));

  // Blitzen Brewing: corrugated shed and three steel tanks
  b.at(219, 0, z, 0, () => {
    shop(b, rng, {
      w: 13, d: 13, h: 6.4, wall: 0x6a7680, trim: 0xa8743c, top: 'peak', scenes: ['bar', 'bar'], skin: 'metal', door: 0xa8743c,
      sign: { key: 'east-blitzen', w: 8.6, h: 2.1, bg: 0x202c3a, border: 0xa8743c, lines: [{ t: 'Blitzen', px: 0.6, y: 0.58, color: 0xffc25a }, { t: 'BREWING CO.', px: 0.28, y: 0.87, color: 0xfff1d6, font: 'sign' }] }, bulbs: WARM_BULBS,
    });
    for (const [i, x] of [8.2, 10.6].entries()) { b.cyl(1.05, 1.05, 4.6, 16, 0x9aa2a8, { mat: 'metal', smooth: true, x, y: 1, z: -2.4 - i }).cone(1.05, 0.9, 16, 0x9aa2a8, { mat: 'metal', smooth: true, x, y: 5.6, z: -2.4 - i }).cyl(1.09, 1.09, 0.12, 16, ZINC, { x, y: 3.4, z: -2.4 - i, snow: 0, mat: 'metal' }); for (const k of [-0.6, 0.6]) b.box(0.18, 1.1, 0.18, C.ink, { x: x + k, z: -1.8 - i, snow: 0 }); }
    b.lights([8.2, 6.6, -2.4], [10.6, 6.6, -3.4], WARM_BULBS, { gap: 0.6, sag: 0.4, size: 0.5 });
    flood(b, 9.4, 3, 0.8, 4, C.candle, 0.7);
  });
  ctx.solid(219, z - 6.5, 13, 13, 7.5); smoke.push({ x: 228, y: 6.6, z: z - 3, n: 8 });

  // Mistletoe Lounge: a bungalow that never quite became an office
  const mx = 243.5, K = kit();
  h.stamp(K.houses[3].s, mx, z - 6, 0); ctx.solid(mx, z - 6, 9, 10, 7);
  board(c, 'east-mistletoe', 6, 1.6, 0x1f4636, [{ t: 'Mistletoe', px: 0.52, y: 0.55, color: 0xffd58a }, { t: 'LOUNGE', px: 0.3, y: 0.87, color: 0xfff1d6, font: 'sign' }], { x: mx, y: 3.7, z: z + 0.6, border: 0xb08a48, glow: 0.26, ppu: 44 }); flood(c, mx, 4.4, z + 3, 3.4, C.candle, 0.7);
  for (const s of [-1, 1]) c.box(0.16, 3.8, 0.16, TIMBER, { mat: 'wood', x: mx + s * 2.6, z: z + 0.5, snow: 0 });
  c.at(256.4, 0, z - 4, 0, () => patio(c, rng, 13, 10.5, [[-4, -2.8], [4.1, -2.6], [-4, 2.9], [4, 3]], true));
  ctx.solid(256.4, z - 4, 6, 6, 6);

  // Honky Tonk Noel: long, low, and loud
  c.at(276.5, 0, z, 0, () => {
    shop(c, rng, {
      w: 17, d: 11, h: 5, wall: 0x6a4448, trim: 0xa8803c, top: 'curve', scenes: ['guitars', 'boots'], skin: 'brick', door: C.red, awn: [0x2c2a2a, 0x8a6a34],
      sign: { key: 'east-honky', w: 10.6, h: 2.1, bg: 0x2a1a1c, border: 0xa83a2e, lines: [{ t: 'Honky Tonk Noel', px: 0.56, y: 0.56, color: 0xffd58a }, { t: 'TWO-STEPPING  ·  COCOA  ·  FIDDLES', px: 0.25, y: 0.86, color: 0xe6d8b8, font: 'sign' }] }, bulbs: WARM_BULBS,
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
  for (let i = 0; i < 9; i++) lawn.box(2.5, 0.06, 2.5, [0x8f7556, 0x8c8b88, 0x4c4d50, 0x84563f][(i * 3) % 4], { x: 265.45 + (i % 3) * 2.55, z: -67.1 + Math.floor(i / 3) * 2.55, snow: 0.5, mat: 'stone' });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) lawn.box(0.42, 0.62, 0.36, KRAFT, { x: 268 + s * 4.6, z: -61 - i * 1.7, snow: 0, glow: 0.24 }).bulb(268 + s * 4.6, 0.5, -61 - i * 1.7, C.amber, 0.95, 0.35, i / 6);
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
