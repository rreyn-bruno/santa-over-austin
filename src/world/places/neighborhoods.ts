import { Builder } from '../../kit/Builder';
import { BULBS, BUNGALOW, C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';
import { BOUNDS, DELIVERIES, EDGE, inSite, isFree, roadDist, shoreDist, SITES } from '../layout';
import { gableRoof, house, miniWreath, SCHEMES, shade, siding, type HouseStyle } from '../props/houses';
import { board, car, folk, gift, lamp, picnicTable, strand, wisps } from '../props/street';
import { agave, cedar, oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';

type V2 = [number, number];
type V3 = [number, number, number];
const CEDAR_FENCE = 0xb8794c, IRON = 0x2b2748;

/* ------------------------------------------------ light sculptures (bulbs only, so nearly free) ------------------------------------------------ */

const FIGURES = {
  deer: [[[-0.9, 0], [-0.75, 1.3], [-0.95, 1.95], [0.6, 1.9], [1.05, 2.85], [1.65, 2.6], [1.1, 2.3], [0.7, 1.3], [0.85, 0]], [[-0.75, 1.3], [0.7, 1.3]], [[0.75, 3.75], [1.05, 2.95], [1.45, 3.7]]],
  star: [[[0, 3.2], [0.42, 2.1], [1.55, 2.05], [0.65, 1.35], [0.98, 0.25], [0, 0.9], [-0.98, 0.25], [-0.65, 1.35], [-1.55, 2.05], [-0.42, 2.1], [0, 3.2]]],
  cactus: [[[-0.4, 0], [-0.4, 3], [0, 3.4], [0.4, 3], [0.4, 0]], [[-0.45, 1.1], [-1.3, 1.2], [-1.3, 2.3]], [[0.45, 1.5], [1.25, 1.6], [1.25, 2.6]]],
  cane: [[[0, 0], [0, 2.2], [0.25, 2.75], [0.7, 2.8], [1, 2.3]]],
  boot: [[[-0.7, 3], [0.6, 3], [0.45, 1.2], [1.6, 0.7], [1.6, 0], [-0.6, 0], [-0.5, 1.2], [-0.7, 3]]],
} as const satisfies Record<string, V2[][]>;
/** Outline figure made of bulbs, standing upright on the lawn. */
export function lightFigure(b: Builder, kind: keyof typeof FIGURES, x: number, z: number, ry: number, colors: readonly number[], s = 1) {
  b.push(x, 0, z, ry, s);
  for (const line of FIGURES[kind] as readonly (readonly V2[])[]) for (let i = 0; i < line.length - 1; i++)
    b.lights([line[i][0], line[i][1] + 0.15, 0], [line[i + 1][0], line[i + 1][1] + 0.15, 0], colors, { gap: 0.36, size: 0.5, twinkle: 0.4 });
  b.pool(0, 0.3, 2.6, colors[0], 0.22).pop();
}

/* ------------------------------------------------ stampable kit, modelled once ------------------------------------------------ */

const LOOKS: [HouseStyle, number, number][] = [
  ['cottage', 0x6fb7a8, 1], ['craftsman', 0x86b06b, 0.9], ['shotgun', 0xe38fa3, 1], ['cottage', 0xf0e2c4, 0.7], ['modern', 0xe9b44c, 0.8],
  ['craftsman', 0x7fa3d1, 1], ['shotgun', 0xe9b44c, 0.8], ['cottage', 0xd97b66, 0.95], ['craftsman', 0xc9d6df, 0.6], ['shotgun', 0x4fb0ae, 1],
  ['modern', 0x6fb7a8, 1], ['cottage', 0x9c86c4, 0.9], ['craftsman', 0xe9b44c, 0.9], ['shotgun', 0xb65a4a, 0.7], ['cottage', 0x7fa3d1, 0.5], ['craftsman', 0xd97b66, 0.8],
];
/** Simplified house for the edges of the map: right silhouette, right light, a fifth of the triangles. */
function farHouse(b: Builder, rng: Rng, wall: number, side: boolean) {
  const w = side ? 8.4 : 6.6, d = side ? 6.4 : 8.6, roof = rng.pick([0x4d5488, 0x7d4552, 0x3f6070]);
  b.box(w, 3.7, d, wall, { z: -1, glow: 0.14 });
  gableRoof(b, { y: 3.7, z: -1, span: side ? d : w, len: side ? w : d, rise: 2.6, side, color: roof, trim: C.cream, fill: shade(wall, 0.85), plain: true });
  b.box(w, 0.25, 2.2, roof, { y: 2.95, z: d / 2 });
  for (const x of [-w / 2 + 0.3, w / 2 - 0.3]) b.box(0.24, 2.9, 0.24, C.cream, { x, z: d / 2 + 0.9, glow: 0.1 });
  b.box(0.9, 2.4, 0.9, C.brick, { x: w * 0.22, y: 5, z: -1.6 });
  // windows: a pale surround with the pane laid just in front
  const panes = (x: number, z: number, ry: number, ww: number, cols: number, lit: number) => {
    b.windows({ x, y: 1.05, z, ry, w: ww, h: 1.9, cols, rows: 1, fillX: 0.62, fillY: 0.98, lit: 1, glow: 0.14, colors: [C.cream], rng });
    b.push(x, 0, z, ry).windows({ y: 1.05, z: 0.05, w: ww, h: 1.9, cols, rows: 1, fillX: 0.46, fillY: 0.76, lit, rng }).pop();
  };
  panes(0, d / 2 - 1, 0, w * 0.96, 3, 1); panes(w / 2, -1, Math.PI / 2, d * 0.8, 2, 0.85); panes(0, -d / 2 - 1, Math.PI, w * 0.84, 2, 0.85);
  // painted gable edge on the ends the camera sees, and a front step
  const rx = side ? w / 2 + 0.52 : 0, k = 2.6 / ((side ? d : w) / 2), hs = (side ? d : w) / 2 + 0.58;
  b.push(rx, 3.7 - k * 0.55, side ? -1 : d / 2 - 0.48, side ? Math.PI / 2 : 0).extrude([[-hs, -0.1], [0, k * hs - 0.1], [hs, -0.1], [hs, 0.24], [0, k * hs + 0.24], [-hs, 0.24]], 0.12, C.cream, { glow: 0.12 }).pop();
  b.box(w, 0.4, 2.1, C.wood, { z: d / 2 + 0.05, glow: 0.12 }).box(1.8, 0.22, 0.7, C.sidewalk, { z: d / 2 + 1.4 });
  if (rng() < 0.75) b.lights([-w / 2, 3.1, d / 2 + 1.15], [w / 2, 3.1, d / 2 + 1.15], rng.pick(SCHEMES), { gap: 0.8, size: 0.75 });
  b.pool(0, d / 2 + 1.5, 4.5, C.amber, 0.3);
}
/** Bare winter pecan: a tall vase of branches, a few with fairy lights. */
function pecan(b: Builder, rng: Rng, lit: boolean) {
  const bark = 0x75616c, fork: V3 = [0.1, 2.6, 0];
  b.rod([0, -0.1, 0], fork, 0.42, bark, { r2: 0.3, sides: 5, snow: 0 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * 6.28 + rng() * 0.8, k: V3 = [Math.cos(a) * 1.5, 5 + rng(), Math.sin(a) * 1.5];
    b.rod(fork, k, 0.22, bark, { r2: 0.12, sides: 3, snow: 0.5 });
    for (let j = 0; j < 2; j++) {
      const c = a + (j - 0.5) * 1.2, tip: V3 = [Math.cos(c) * rng.range(2.6, 3.3), 7.2 + rng() * 1.8, Math.sin(c) * rng.range(2.6, 3.3)];
      b.rod(k, tip, 0.11, bark, { r2: 0.03, sides: 3, snow: 0.6 });
      if (lit) b.lights(k, tip, WARM_BULBS, { gap: 0.55, size: 0.5 });
    }
    if (lit) b.lights(fork, k, WARM_BULBS, { gap: 0.55, size: 0.5 });
  }
  if (lit) b.pool(0, 0, 4.5, C.amber, 0.28);
}
/** 6-unit run of pointed pickets with a rail, facing +z. */
function pickets(b: Builder, rng: Rng, lit: boolean) {
  b.box(6, 0.14, 0.1, C.cream, { y: 0.75, glow: 0.1, snow: 1 }).box(6, 0.12, 0.1, C.cream, { y: 0.3, glow: 0.08 });
  b.windows({ y: 0, z: 0.03, w: 6, h: 1.12, cols: 11, rows: 1, fillX: 0.6, fillY: 1, lit: 1, glow: 0.13, colors: [C.cream], arch: true, rng });
  if (lit) b.lights([-3, 0.98, 0.12], [3, 0.98, 0.12], BULBS, { gap: 0.6, size: 0.5 });
}
/** Horizontal cedar-board fence, 7 units. */
function boards(b: Builder, rng: Rng) {
  for (const x of [-3.4, 0, 3.4]) b.box(0.24, 1.95, 0.24, shade(CEDAR_FENCE, 0.75), { x });
  b.box(7, 1.65, 0.12, CEDAR_FENCE, { y: 0.15, z: 0.08, glow: 0.05, snow: 1 });
  siding(b, rng, 0, 0.15, 0.12, 0, 7, 1.65, 5, shade(CEDAR_FENCE, 0.6));
}
/** Row of paper-bag lanterns either side of a walk running along z. */
function luminarias(b: Builder) {
  for (const x of [-1.15, 1.15]) for (let i = 0; i < 4; i++) {
    b.box(0.36, 0.55, 0.32, 0xffc983, { x, z: i * 1.05 - 1.5, glow: 0.5 }).bulb(x, 0.42, i * 1.05 - 1.5, C.amber, 1.1, 0.35);
  }
  b.pool(0, 0, 2.6, C.amber, 0.3);
}
/** Timber power pole with a warm lamp on an arm. */
function pole(b: Builder) {
  b.cyl(0.15, 0.22, 8.6, 5, C.wood, { glow: 0.04 }).box(2.6, 0.18, 0.18, C.wood, { y: 7.7 }).box(0.45, 0.9, 0.45, 0x8f98c8, { x: 0.34, y: 6.1, snow: 0.5 });
  b.rod([0, 6, 0], [0, 6.5, 1.7], 0.07, IRON, { snow: 0, sides: 3 }).cone(0.62, 0.45, 6, 0x35607a, { y: 6.2, z: 1.7 }).sphere(0.24, C.amber, { y: 6.15, z: 1.7, detail: 0, glow: 1 });
  b.halo(0, 6, 1.7, C.amber, 5.5, 0.32).pool(0, 1.9, 6, C.amber, 0.42);
}
/** The good stuff that happens behind East Side houses. Local origin = middle of the yard. */
const YARDS: ((b: Builder, rng: Rng) => void)[] = [
  // fire pit and lawn chairs under a strand
  (b) => {
    b.cyl(0.95, 1.05, 0.45, 8, 0x8b7d92, { snow: 0.4 }).cone(0.5, 1, 5, 0xff8a2e, { y: 0.35, glow: 0.8, flicker: 0.4 }).halo(0, 1, 0, 0xff9640, 5, 0.42).pool(0, 0, 4, 0xff9640, 0.55);
    for (const [a, c] of [[0.4, C.teal], [2.2, C.red], [4, C.gold]] as const) b.push(Math.cos(a) * 2.2, 0, Math.sin(a) * 1.9, -a - Math.PI / 2).box(0.9, 0.12, 0.8, c, { y: 0.55, glow: 0.1 }).box(0.9, 0.85, 0.12, c, { y: 0.6, z: -0.42, glow: 0.12 }).box(0.7, 0.55, 0.08, 0xaab3d8, { snow: 0 }).pop();
  },
  // hen house with a star
  (b, rng) => {
    b.box(2.6, 1.7, 1.9, 0xb5423c, { y: 0.55, glow: 0.14 }).box(2.2, 0.55, 1.5, 0x3b3358, { snow: 0 });
    gableRoof(b, { y: 2.2, span: 1.9, len: 2.6, rise: 0.95, over: 0.3, ends: 0.25, side: true, color: 0x4d5488, trim: C.cream, fill: 0xb5423c, plain: true });
    b.windows({ x: 0.5, y: 1, z: 0.95, w: 0.7, h: 0.7, cols: 1, rows: 1, fillX: 1, fillY: 1, lit: 1, rng, colors: [C.amber] }).pushR(-0.7, 0, 1.6, -0.75, 0, 0).box(0.6, 0.08, 1.7, C.wood, { y: 0.45 }).pop();
    for (const x of [1.9, 2.7, 3.2]) b.sphere(0.3, x > 3 ? 0x9a5a3a : C.cream, { x, y: 0.35, z: 0.9 + (x % 1), detail: 0, glow: 0.12 }).cone(0.09, 0.2, 4, C.red, { x: x + 0.12, y: 0.6, z: 0.9 + (x % 1), glow: 0.3 });
    b.pool(1, 1.6, 3.2, C.amber, 0.32);
  },
  // galvanised stock-tank pool, frozen, with a duck
  (b) => {
    b.cyl(1.9, 1.9, 0.95, 12, 0x99a4cf, { glow: 0.05 }).cyl(1.7, 1.7, 0.05, 12, 0x8fd0ff, { y: 0.93, glow: 0.22 });
    b.sphere(0.34, C.gold, { x: 0.4, y: 1.2, z: 0.3, sy: 0.8, glow: 0.35 }).sphere(0.2, C.gold, { x: 0.62, y: 1.52, z: 0.42, glow: 0.35, detail: 0 }).cone(0.09, 0.22, 4, 0xff8a3c, { x: 0.8, y: 1.5, z: 0.52, rx: 1.2, ry: 0.8, glow: 0.4 });
    b.lights([-1.9, 0.95, 0.2], [0, 0.95, 1.95], SCHEMES[3], { gap: 0.5, size: 0.5 }).lights([0, 0.95, 1.95], [1.9, 0.95, 0.2], SCHEMES[3], { gap: 0.5, size: 0.5 });
  },
  // picnic table and a strand between posts
  (b) => {
    picnicTable(b, 0, 0, 0.15, 0x9c6a4a);
    for (const x of [-3, 3]) b.box(0.18, 3.6, 0.18, C.wood, { x, z: -0.6, snow: 0.5 });
    b.lights([-3, 3.6, -0.6], [3, 3.6, -0.6], WARM_BULBS, { gap: 0.6, sag: 0.8, size: 0.75 }).pool(0, 0, 4, C.amber, 0.36);
  },
  // tiny silver travel trailer
  (b, rng) => {
    b.extrude([[-2, 0.55], [2, 0.55], [2.25, 1.1], [2.1, 2], [1.4, 2.5], [-1.4, 2.5], [-2.1, 2], [-2.25, 1.1]], 1.9, 0xaeb9e0, { glow: 0.07 }).box(4.4, 0.18, 1.96, C.teal, { y: 1.25, glow: 0.25 });
    b.windows({ x: -0.5, y: 1.5, z: 0.98, w: 1.8, h: 0.7, cols: 2, rows: 1, rng, lit: 1 }).box(0.75, 1.5, 0.08, C.red, { x: 1.2, y: 0.6, z: 0.97, glow: 0.18 });
    for (const x of [-0.6, 0.4]) b.cyl(0.4, 0.4, 0.25, 7, 0x17172e, { x, y: 0.4, z: 0.75, rx: Math.PI / 2, snow: 0 });
    b.lights([-2.1, 2.45, 1.05], [2.1, 2.45, 1.05], BULBS, { gap: 0.5, size: 0.55 }).pool(0, 1.8, 3, C.amber, 0.3);
  },
  // garden shed and stacked firewood
  (b, rng) => {
    b.box(2.8, 2.1, 2.2, 0x7fa3d1, { glow: 0.13 });
    gableRoof(b, { y: 2.1, span: 2.8, len: 2.2, rise: 1.1, over: 0.3, ends: 0.3, color: 0x7d4552, trim: C.cream, fill: C.cream, plain: true });
    b.box(1.1, 1.75, 0.1, C.cream, { z: 1.12, glow: 0.12 }); siding(b, rng, 0, 0.1, 1.13, 0, 1.1, 1.6, 3, 0x9fb4d8); miniWreath(b, 0, 1.25, 1.2, 0.26);
    for (let i = 0; i < 5; i++) b.cyl(0.24, 0.24, 1.2, 5, C.wood, { x: 2.1 + (i % 3) * 0.48 + (i > 2 ? 0.24 : 0), y: 0.24 + (i > 2 ? 0.42 : 0), z: 0.6, rx: Math.PI / 2 });
  },
];

/* The game camera always looks down from the south-south-east, so undersides and north walls are never seen. Templates are
   stamped hundreds of times; dropping those faces first trims about a third of the residential triangles. */
interface Raw { pos: { a: Float32Array; n: number }; nor: { a: Float32Array; n: number }; col: { a: Float32Array; n: number }; fx: { a: Float32Array; n: number } }
const EYES = [-0.65, 0.42, 1.33].flatMap((az) => [0.12, 0.55, 1.2].map((el): V3 => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]));
/** Remove faces no camera angle can reach when `b` is stamped at rotation `ry` (undefined = any rotation: undersides only). */
export function prune(b: Builder, ry?: number): Builder {
  const { pos, nor, col, fx } = b as unknown as Raw, c = Math.cos(ry ?? 0), s = Math.sin(ry ?? 0);
  let w = 0;
  for (let t = 0; t < pos.n / 9; t++) {
    let seen = false;
    for (let k = 0; k < 3 && !seen; k++) {
      const i = t * 9 + k * 3, nx = nor.a[i], ny = nor.a[i + 1], nz = nor.a[i + 2];
      seen = ry === undefined ? ny > -0.7 : EYES.some((e) => (nx * c + nz * s) * e[0] + ny * e[1] + (nz * c - nx * s) * e[2] > 0.01);
    }
    if (!seen) continue;
    if (w !== t) { for (const buf of [pos, nor, col]) buf.a.copyWithin(w * 9, t * 9, t * 9 + 9); fx.a.copyWithin(w * 12, t * 12, t * 12 + 12); }
    w++;
  }
  pos.n = nor.n = col.n = w * 9; fx.n = w * 12;
  return b;
}
/** Three-ball snowman, light enough for every other front yard. */
function yardSnowman(b: Builder, x: number, z: number, s: number, ry: number, hat: number) {
  b.push(x, 0, z, ry, s).sphere(0.9, C.snow, { y: 0.75, detail: 0, smooth: true, glow: 0.05, snow: 1 }).sphere(0.64, C.snow, { y: 1.9, detail: 0, smooth: true, glow: 0.05, snow: 1 }).sphere(0.46, C.snow, { y: 2.8, detail: 0, smooth: true, glow: 0.05, snow: 1 });
  b.cone(0.1, 0.55, 4, 0xff8a3c, { y: 2.8, z: 0.4, rx: Math.PI / 2, glow: 0.3 }).cyl(0.5, 0.56, 0.24, 7, hat, { y: 2.28, glow: 0.22 }).cyl(0.62, 0.62, 0.08, 7, C.ink, { y: 3.12 }).cyl(0.38, 0.4, 0.6, 6, C.ink, { y: 3.15 });
  for (const k of [-0.16, 0.16]) b.box(0.1, 0.12, 0.08, C.ink, { x: k, y: 2.9, z: 0.42, snow: 0 });
  for (const k of [-1, 1]) b.rod([k * 0.55, 2, 0], [k * 1.3, 2.5, 0.1], 0.05, C.bark, { sides: 3, snow: 0 });
  b.pop();
}
/** Slim conifer for distant streets. */
function farTree(b: Builder, tint: number) {
  b.cone(1.9, 3, 6, tint, { y: 0.6, glow: 0.06, snow: 0.5 }).cone(1.45, 2.7, 6, shade(tint, 1.15), { y: 2.2, glow: 0.06, snow: 0.5, ry: 0.5 }).cone(0.95, 2.4, 6, shade(tint, 1.3), { y: 3.9, glow: 0.06, snow: 0.5 });
}

function makeKit() {
  const rng = makeRng(1225), raw = (fn: (b: Builder) => void) => { const b = new Builder(); fn(b); return b; }, mk = (fn: (b: Builder) => void) => prune(raw(fn));
  /** The same model prepared for facing the camera, facing away from it, and any other angle. */
  const faced = (fn: (b: Builder) => void) => { const b = raw(fn), v = (ry?: number) => prune(new Builder().stamp(b), ry); return { s: v(0), n: v(Math.PI), any: v() }; };
  return {
    houses: LOOKS.map(([style, color, festive]) => faced((b) => house(b, rng, { style, color, festive }))),
    far: BUNGALOW.map((c, i) => faced((b) => farHouse(b, rng, c, i % 2 === 0))),
    farTrees: [0x1f5a48, 0x2a6650, 0x3a6a48].map((c) => mk((b) => farTree(b, c))),
    oaks: [0, 1, 2].map(() => mk((b) => oak(b, 0, 0, 1, rng))),
    litOak: mk((b) => oak(b, 0, 0, 1, rng, { wrapped: true })),
    pecans: [mk((b) => pecan(b, rng, false)), mk((b) => pecan(b, rng, true)), mk((b) => pecan(b, rng, false))],
    cedars: [0, 1].map(() => mk((b) => cedar(b, 0, 0, 1, rng))),
    xmas: [BULBS, WARM_BULBS, SCHEMES[4]].map((bulbs) => mk((b) => xmasTree(b, 0, 0, 0, 3.6, { bulbs }))),
    cars: [C.red, C.teal, 0xe6dfd0, 0x4b6fb5, C.gold, 0x7a4a6a].map((c, i) => faced((b) => car(b, 0, 0, 0, c, { tree: i === 1 || i === 3, rng }))),
    pickets: mk((b) => pickets(b, rng, false)), litPickets: mk((b) => pickets(b, rng, true)),
    boards: prune(raw((b) => boards(b, rng)), 0), luminarias: mk(luminarias), pole: mk(pole),
    yards: YARDS.map((fn) => mk((b) => fn(b, rng))),
    /** Front-yard scenes, centred about 2 units in front of the steps. */
    fronts: [
      mk((b) => { for (const k of [-1, 1]) lightFigure(b, 'cane', k * 1.5, 0.5, k > 0 ? Math.PI : 0, SCHEMES[4], 0.75); }),
      mk((b) => yardSnowman(b, 3.5, 0, 0.75, 0.2, C.red)),
      mk((b) => { yardSnowman(b, -3.6, 0, 0.8, 0.3, C.teal); yardSnowman(b, -2.3, 0.5, 0.5, 0.1, C.gold); }),
      mk((b) => { lightFigure(b, 'deer', 3, 0.3, 0, WARM_BULBS, 0.72); lightFigure(b, 'deer', -3, 0, Math.PI, WARM_BULBS, 0.6); }),
      mk((b) => { lightFigure(b, 'cactus', 3.4, 0.2, 0.1, [0x35d36b], 0.8); agave(b, -3.4, 0, 0.7, rng); }),
      mk((b) => { lightFigure(b, 'star', -3.3, 0.3, 0.1, [C.gold], 0.75); gift(b, 3, 0, 0.2, 0.9, C.red, C.gold, 0.4); gift(b, 4, 0, -0.2, 0.7, C.teal, C.cream, -0.2); }),
      mk((b) => { lightFigure(b, 'boot', 3.4, 0.3, 0.1, [0xff3b3b], 0.75); }),
    ],
  };
}
let kitCache: ReturnType<typeof makeKit> | undefined;
/** Shared stamp library; modelled on first use. */
export const kit = () => (kitCache ??= makeKit());

/* ------------------------------------------------ neighbourhood composer ------------------------------------------------ */

const CELL = 100;
type Faced = ReturnType<typeof makeKit>['houses'][number];
const turned = (t: Faced, ry: number) => (Math.cos(ry) > 0.99 ? t.s : Math.cos(ry) < -0.99 ? t.n : t.any);
/** Is this near Santa's usual route? Streets elsewhere mix in more simplified homes. */
const onRoute = (x: number, z: number) => DELIVERIES.some((d) => Math.hypot(d.x - x, d.z - z) < 92);
const outside = (x: number, z: number) => Math.max(BOUNDS.minX - x, x - BOUNDS.maxX, BOUNDS.minZ - z, z - BOUNDS.maxZ);

/** Residential lane: snowy crown with two worn wheel tracks. */
function laneStrip(b: Builder, x0: number, x1: number, z: number) {
  b.strip([[x0, z], [x1, z]], 6, 0x6d6fa4, { y: 0.045, snow: 0.35 });
  for (const k of [-1.25, 1.25]) b.strip([[x0, z + k], [x1, z + k]], 0.95, 0x3d3c6a, { y: 0.075, snow: 0 });
}

/** Lays out streets of houses and yards, sharing one Builder per 100 x 100 cell so distant blocks cull away. */
export class Hood {
  readonly rng: Rng;
  private cells = new Map<string, Builder>();
  private taken = new Map<number, V3[]>();
  private lanes: { x0: number; x1: number; z: number }[] = [];
  private kept: [number, number, number, number][] = [];
  private n = 0;
  constructor(readonly ctx: WorldCtx, seed: number) { this.rng = makeRng(seed); this.n = seed % 7; }

  /** The Builder responsible for a world position. */
  at(x: number, z: number): Builder {
    const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    let b = this.cells.get(k);
    if (!b) this.cells.set(k, (b = new Builder()));
    return b;
  }
  /** Keep automatic scenery out of a rectangle that is composed by hand. */
  reserve(x0: number, z0: number, x1: number, z1: number) { this.kept.push([x0, z0, x1, z1]); }
  claim(x: number, z: number, r: number) {
    const k = Math.floor(x / 24) * 4096 + Math.floor(z / 24), l = this.taken.get(k);
    if (l) l.push([x, z, r]); else this.taken.set(k, [[x, z, r]]);
  }
  /** Clear of everything placed so far, landmarks, roads, lanes and water? `hand` skips the reserved-rectangle check. */
  free(x: number, z: number, r: number, hand = false): boolean {
    if (!hand) for (const [a, b, c, d] of this.kept) if (x > a - r && x < c + r && z > b - r && z < d + r) return false;
    for (const l of this.lanes) if (Math.abs(z - l.z) < 3.4 + r && x > l.x0 - r && x < l.x1 + r) return false;
    const i = Math.floor(x / 24), j = Math.floor(z / 24);
    for (let a = i - 1; a <= i + 1; a++) for (let c = j - 1; c <= j + 1; c++)
      for (const t of this.taken.get(a * 4096 + c) ?? []) if (Math.hypot(t[0] - x, t[1] - z) < t[2] + r) return false;
    return isFree(x, z, r);
  }
  stamp(t: Builder, x: number, z: number, ry = 0, s = 1, y = 0) { this.at(x, z).stamp(t, x, y, z, ry, s); }

  /** Plant a tree if there is room. */
  tree(x: number, z: number, o: { r?: number; s?: number; kind?: 'oak' | 'lit' | 'pecan' | 'cedar' | 'far' | 'xmas'; hand?: boolean } = {}): boolean {
    const { rng } = this, K = kit(), r = o.r ?? 1.6;
    if (!this.free(x, z, r, o.hand)) return false;
    this.claim(x, z, r);
    const far = outside(x, z), kind = o.kind ?? (far > 25 ? (rng() < 0.8 ? 'far' : 'oak') : (['oak', 'oak', 'oak', 'pecan', 'pecan', 'far', 'cedar', 'far', 'lit', 'xmas'] as const)[rng.int(0, 9)]);
    const s = o.s ?? rng.range(0.8, 1.15), ry = rng() * 6.28;
    this.stamp(kind === 'oak' ? rng.pick(K.oaks) : kind === 'far' ? rng.pick(K.farTrees) : kind === 'lit' ? K.litOak : kind === 'pecan' ? rng.pick(K.pecans) : kind === 'cedar' ? rng.pick(K.cedars) : rng.pick(K.xmas), x, z, ry, s);
    return true;
  }

  /**
   * One lot: house, path, front-yard scene and (when the back faces the camera) a back yard with a life of its own.
   * `front` = depth of the front yard.
   */
  lot(x: number, z: number, ry: number, o: { look?: number; far?: boolean; front?: number; scene?: number; yard?: boolean; hand?: boolean; fence?: boolean; walk?: boolean } = {}): boolean {
    if (!this.free(x, z, 6.1, o.hand)) return false;
    const { rng } = this, K = kit(), i = this.n++, cs = Math.cos(ry), sn = Math.sin(ry);
    const w = (lx: number, lz: number): V2 => [x + lx * cs + lz * sn, z - lx * sn + lz * cs];
    this.claim(x, z, 6);
    this.ctx.solid(x, z, 9, 10, 7, ry);
    if (o.far) { this.stamp(turned(K.far[(i * 4) % K.far.length], ry), x, z, ry, rng.range(0.98, 1.12)); return true; }
    this.stamp(turned(K.houses[o.look ?? (i * 5) % K.houses.length], ry), x, z, ry);
    const front = o.front ?? 3.5, back = Math.cos(ry) < -0.3, [fx, fz] = w(0, 7.4);
    if (o.walk !== false) { const b = this.at(x, z); b.push(x, 0, z, ry).box(1.5, 0.09, front + 0.4, 0x8a90c4, { z: 5.5 + front / 2, snow: 0.35 }).pop(); }
    const sc = o.scene ?? (back ? 99 : rng.int(0, 13));
    if (sc < K.fronts.length) this.stamp(K.fronts[sc], fx, fz, ry);
    else if (sc === 7 || sc === 8) this.stamp(K.luminarias, fx, fz, ry);
    else if (sc === 9) this.stamp(rng.pick(K.xmas), ...w(rng.chance(0.5) ? 3.7 : -3.7, 7.3), 0, 0.95);
    if (o.fence ?? (!back && rng() < 0.4)) for (const s of [-1, 1]) this.stamp(sc % 2 ? K.pickets : K.litPickets, ...w(s * 4.2, 8.2), ry);
    if (back && o.yard !== false) {
      const y = w(rng.range(-1.6, 1.6), -8.8);
      if (rng() < 0.7 && this.free(...y, 1.9, true)) { this.stamp(K.yards[(i * 5 + 1) % K.yards.length], ...y, ry + Math.PI); this.claim(...y, 2.6); }
      for (const s of [-1, 1]) { const f = w(s * 3.6, -12.2); if (isFree(...f, 2)) this.stamp(K.boards, ...f, ry + Math.PI); }
    }
    return true;
  }

  /** Lane surface with power poles, wires and parked cars; breaks around landmarks and water. */
  lane(x0: number, x1: number, z: number) {
    const { rng } = this, K = kit(), open = (x: number) => !inSite(x, z, 4) && shoreDist(x, z) > 9 && !this.kept.some(([a, b, c, d]) => x > a - 3 && x < c + 3 && z > b - 3 && z < d + 3);
    let from: number | null = null;
    for (let x = x0; ; x = Math.min(x1, x + 6)) {
      const ok = open(x);
      if (ok && from === null) from = x;
      if ((!ok || x >= x1) && from !== null) {
        const to = ok ? x : x - 6;
        if (to - from > 24) {
          this.lanes.push({ x0: from, x1: to, z });
          for (const e of [from, to]) if (roadDist(e, z) > 3) this.at(e, z).cyl(5, 5, 0.045, 14, 0x6d6fa4, { x: e, z, snow: 0.35 });
          for (let a = from; a < to - 0.1; ) { const c = Math.min(to, a + 30); laneStrip(this.at((a + c) / 2, z), a, c + 0.05, z); a = c; }
          if (outside((from + to) / 2, z) < 40) for (let a = from + 9; a < to - 5; a += 34) {
            this.at(a, z).stamp(K.pole, a, 0, z - 3.6);
            if (a + 34 < to - 5) for (const k of [-1.1, 1.1]) this.wire([a + k, 7.95, z - 3.6], [a + 34 + k, 7.95, z - 3.6], 0.9);
            const cx = a + rng.range(9, 26);
            if (rng() < 0.5) { const ry = rng.chance(0.5) ? 0 : Math.PI; this.stamp(turned(rng.pick(K.cars), ry), cx, z + (rng.chance(0.5) ? 1.8 : -1.8), ry); }
          }
        }
        from = null;
      }
      if (x >= x1) break;
    }
  }
  private wire(a: V3, c: V3, sag: number) {
    const b = this.at((a[0] + c[0]) / 2, a[2]); let q = a;
    for (let i = 1; i <= 4; i++) { const t = i / 4, p: V3 = [a[0] + (c[0] - a[0]) * t, a[1] - sag * 4 * t * (1 - t), a[2]]; b.rod(q, p, 0.035, IRON, { sides: 3, snow: 0 }); q = p; }
  }

  /** A row of homes along x at depth z, all facing ry, with trees in the gaps and yards behind. */
  row(x0: number, x1: number, z: number, ry: number, density = 1, front = 3.5, pitch = 15.5) {
    const { rng } = this, w = x1 - x0, n = Math.max(1, Math.floor(w / pitch)), step = w / n;
    if (w < 11) return;
    for (let i = 0; i < n; i++) {
      const x = x0 + step * (i + 0.5) + rng.range(-0.8, 0.8), zz = z + rng.range(-0.6, 0.6), out = outside(x, zz);
      const p = density * (out > 0 ? 0.88 - out / 190 : 1);
      const far = out > 12 || (!onRoute(x, zz) && rng() < 0.78);
      if (rng() < p && this.lot(x, zz, ry + rng.range(-0.05, 0.05), { far, front })) {
        const bz = zz - Math.cos(ry) * 9.5;
        if (rng() < 0.5) this.tree(x + rng.pick([-6, 6.2]), bz + rng.range(-1, 1));
      } else for (let k = 0; k < (out > 12 ? 2 : 3); k++) this.tree(x + rng.range(-6, 6), zz + rng.range(-6, 6), { r: 2.1 });
    }
  }

  /**
   * A whole block between streets: back-to-back rows of homes fronting its edges, and lanes through the middle
   * when it is deep enough. North sides of streets face the camera; south sides show their back yards.
   */
  block(x0: number, x1: number, z0: number, z1: number, density = 1) {
    const D = z1 - z0, n = Math.max(1, Math.round(D / 46)), g = D / n;
    for (let i = 1; i < n; i++) this.lane(x0 - 1, x1 + 1, z0 + g * i);
    for (let i = 0; i < n; i++) {
      const a = i ? 3.5 : 5, c = i < n - 1 ? 3.5 : 5, top = z0 + g * i + (i ? 3 : 0), bot = z0 + g * (i + 1) - (i < n - 1 ? 3 : 0);
      if (bot - top > 31) this.row(x0 + 1.5, x1 - 1.5, top + 5.7 + a, Math.PI, density, a);
      this.row(x0 + 1.5, x1 - 1.5, bot - 5.7 - c, 0, density, c);
    }
  }
  /** Loose trees through an area, for parks and gaps. */
  scatter(x0: number, x1: number, z0: number, z1: number, count: number, o: Parameters<Hood['tree']>[2] = {}) {
    for (let i = 0; i < count; i++) this.tree(this.rng.range(x0, x1), this.rng.range(z0, z1), { r: 2.2, ...o });
  }
  finish() { for (const b of this.cells.values()) this.ctx.add(b); }
}

/** Little white clapboard church with a lit steeple; faces +z, about 9 x 15, 15 tall. */
export function chapel(b: Builder, rng: Rng) {
  const wall = 0xf0e8e0;
  b.box(8, 0.7, 12.4, 0x8b7d92, { snow: 0.4 }).box(7.4, 4.6, 11, wall, { y: 0.6, z: -0.5, glow: 0.15 });
  gableRoof(b, { y: 5.2, z: -0.5, span: 7.4, len: 11, rise: 3.6, over: 0.5, ends: 0.4, color: 0x5a3f58, trim: C.cream, fill: wall });
  siding(b, rng, 3.7, 0.6, -0.5, Math.PI / 2, 11, 4.6, 7, wall);
  b.windows({ x: 3.7, y: 1.5, z: -0.5, ry: Math.PI / 2, w: 9.4, h: 3, cols: 4, rows: 1, fillX: 0.5, fillY: 0.9, arch: true, lit: 1, glow: 0.6, colors: [0xffb65c, 0xff8f7a, 0x8fd0ff, 0xffd58a], rng });
  // entry tower, belfry and spire
  b.box(3.4, 9, 3, wall, { z: 5.2, glow: 0.15 }).box(3.8, 0.35, 3.4, C.cream, { y: 9, z: 5.2, glow: 0.1 }).box(2.6, 2.3, 2.3, wall, { y: 9.3, z: 5.2, glow: 0.12 });
  b.push(0, 0, 5.2).windowsAll(2.6, 2.3, 9.5, 1.9, 1, 1, 1, rng, { lit: 1, glow: 0.65, colors: [C.amber], arch: true }).pop();
  b.box(3, 0.3, 2.7, C.cream, { y: 11.6, z: 5.2, glow: 0.1 }).cone(1.75, 4.6, 4, 0x5a3f58, { y: 11.9, z: 5.2, ry: Math.PI / 4, snow: 0.75 });
  b.sphere(0.32, C.gold, { y: 16.6, z: 5.2, detail: 0, glow: 0.9 }).halo(0, 16.6, 5.2, C.candle, 3, 0.2).halo(0, 10.4, 5.6, C.amber, 6, 0.3);
  b.box(1.8, 2.9, 0.16, C.cream, { y: 0.6, z: 6.72, glow: 0.1 }).box(1.4, 2.6, 0.2, C.red, { y: 0.6, z: 6.76, glow: 0.24 });
  miniWreath(b, 0, 2.3, 6.92, 0.42);
  b.windows({ y: 5, z: 6.7, w: 1.4, h: 1.7, cols: 1, rows: 1, fillX: 1, fillY: 1, arch: true, lit: 1, glow: 0.55, colors: [C.amber], rng });
  for (let i = 0; i < 3; i++) b.box(3 + i * 0.4, 0.6 - i * 0.2, 0.6, C.sidewalk, { z: 7 + i * 0.6 });
  b.lights([-1.9, 9.1, 7], [1.9, 9.1, 7], WARM_BULBS, { gap: 0.55, size: 0.6 }).pool(0, 9, 6.5, C.amber, 0.5);
}

/* ------------------------------------------------ hero vignettes ------------------------------------------------ */

/** Life-size-times-five nine-banded armadillo in wire and bulbs. Nose points along +x. */
export function lightArmadillo(b: Builder, x: number, z: number, ry: number, s = 1) {
  b.push(x, 0, z, ry, s);
  const hide = 0x6a4f86, wire = 0x3a2f5c;
  b.sphere(1, hide, { y: 2.1, sx: 3.6, sy: 2, sz: 2.1, detail: 2, glow: 0.12, snow: 0.35 });
  for (let i = 0; i < 9; i++) {
    const u = (i - 4) / 4.7, r = Math.sqrt(1 - u * u) * 2.2, cx = u * 3.7, pink = i % 2 === 1;
    b.torus(r, 0.07, wire, { x: cx, y: 2.1, ry: Math.PI / 2, arc: Math.PI, segs: 8, sides: 3, snow: 0 });
    const m = Math.max(5, Math.round(r * 5.5));
    for (let j = 0; j <= m; j++) { const a = (j / m) * Math.PI; b.bulb(cx, 2.1 + Math.sin(a) * r, Math.cos(a) * r * 1.02, pink ? 0xff7fbf : C.candle, 0.62, 0.35, i / 9); }
  }
  // head, snout, ears, tail, feet
  b.rod([3.1, 2, 0], [4.7, 1.75, 0], 0.95, hide, { r2: 0.6, sides: 7, glow: 0.12 }).rod([4.7, 1.75, 0], [6.1, 1.25, 0], 0.58, hide, { r2: 0.2, sides: 7, glow: 0.12 });
  for (const k of [-1, 1]) {
    b.cone(0.34, 1.15, 5, 0xe38fa3, { x: 3.9, y: 2.5, z: k * 0.5, rx: k * 0.35, glow: 0.25 });
    b.lights([3.4, 2.55, k * 0.7], [6, 1.35, k * 0.22], [C.candle], { gap: 0.4, size: 0.5 }).sphere(0.13, C.ink, { x: 5, y: 2, z: k * 0.5, detail: 0, snow: 0 });
    for (const f of [-1.9, 1.9]) b.box(0.8, 0.75, 0.55, hide, { x: f, z: k * 1.2, glow: 0.12 }).lights([f - 0.3, 0.2, k * 1.55], [f + 0.5, 0.2, k * 1.55], [C.candle], { gap: 0.3, size: 0.45 });
  }
  b.sphere(0.3, 0xff3b3b, { x: 6.2, y: 1.25, glow: 0.9, detail: 0 }).halo(6.25, 1.25, 0, 0xff3b3b, 3.4, 0.5);
  b.rod([-3.3, 1.6, 0], [-5.2, 0.7, 0.3], 0.5, hide, { r2: 0.28, sides: 6, glow: 0.12 }).rod([-5.2, 0.7, 0.3], [-7, 0.9, 0.9], 0.28, hide, { r2: 0.06, sides: 5, glow: 0.12 });
  b.lights([-3.3, 2.2, 0], [-5.2, 1.1, 0.3], BULBS, { gap: 0.35, size: 0.55 }).lights([-5.2, 1.1, 0.3], [-7, 1.05, 0.9], BULBS, { gap: 0.35, size: 0.55 });
  // hat
  b.push(3.9, 2.85, 0).cyl(0.8, 0.86, 0.42, 9, C.cream, { rz: -0.15, glow: 0.2 }).cone(0.72, 1.7, 8, C.red, { y: 0.35, rz: 0.35, glow: 0.24 }).sphere(0.3, C.cream, { x: -0.6, y: 1.95, glow: 0.3 }).pop();
  b.pool(0, 0.6, 7.5, 0xff9fd0, 0.42).pop();
}

/** A pink flamingo dressed for the season. */
function flamingo(b: Builder, x: number, z: number, ry: number) {
  b.push(x, 0, z, ry).sphere(0.5, 0xff7fae, { y: 1.5, sx: 1.35, sy: 0.8, sz: 0.7, glow: 0.25 }).rod([0.45, 1.6, 0], [0.8, 2.3, 0], 0.11, 0xff7fae, { sides: 4, glow: 0.25 }).rod([0.8, 2.3, 0], [0.55, 2.75, 0], 0.11, 0xff7fae, { sides: 4, glow: 0.25 });
  b.rod([0.55, 2.75, 0], [1, 2.6, 0], 0.14, C.ink, { r2: 0.03, sides: 4, snow: 0 }).cone(0.22, 0.5, 6, C.red, { x: 0.5, y: 2.82, rz: 0.3, glow: 0.2 });
  for (const k of [-0.12, 0.14]) b.rod([k, 0, k], [k, 1.2, k * 0.5], 0.04, C.ink, { sides: 3, snow: 0 });
  b.pop();
}
/** Hoop of bulbs over a path; spans x. */
function lightArch(b: Builder, z: number, r: number, colors: readonly number[]) {
  b.torus(r, 0.07, IRON, { z, arc: Math.PI, segs: 10, sides: 3, snow: 0 });
  const m = Math.round(r * 8); for (let i = 0; i <= m; i++) { const a = (i / m) * Math.PI; b.bulb(Math.cos(a) * r, Math.sin(a) * r, z + 0.1, colors[i % colors.length], 0.62, 0.7, i / 9); }
}

/** Hyde Park's gloriously unhinged do-it-yourself light street. */
function thirtySeventh(h: Hood) {
  const x0 = 2, x1 = 84, z = -352, { rng } = h, K = kit(), looks = [7, 2, 5, 11, 9];
  h.reserve(x0 - 2, z - 24, x1 + 2, z + 22);
  for (let a = x0; a < x1; a += 27.4) laneStrip(h.at(a + 13, z), a, a + 27.45, z);
  for (let i = 0; i < 5; i++) {
    const x = x0 + 8 + i * 16.4, b = h.at(x, z - 13);
    h.lot(x, z - 13, 0, { look: looks[i], scene: 99, fence: false, hand: true, front: 4 });
    // everything a ladder and a stubborn streak can achieve
    b.push(x, 0, z - 13);
    for (let k = 0; k < 4; k++) b.lights([-4.6 + k * 0.5, 6.5 - k * 0.75, -5 + k], [4.6, 6.5 - k * 0.75, -5 + k], SCHEMES[(i + k) % 5], { gap: 0.6, size: 0.6, sag: 0.3 });
    if (i % 2) for (const k of [0, 1.1, 2.2]) lightArch(b, 6.6 + k, 1.5, SCHEMES[(i + 1) % 5]);
    b.lights([-7.5, 0.3, 9], [-1.5, 0.3, 9], BULBS, { gap: 0.5, size: 0.65 }).lights([1.5, 0.3, 9], [7.5, 0.3, 9], BULBS, { gap: 0.5, size: 0.65 }).pop();
    if (i !== 2) h.lot(x + 1, z + 13, Math.PI, { look: looks[(i + 2) % 5] + 1, hand: true });
  }
  const b = h.at(x0 + 40, z);
  for (const [i, x] of [x0 + 16, x0 + 32.6, x0 + 49, x0 + 65.4].entries()) {
    const by = z - 8;
    if (i === 0) { flamingo(b, x - 1.4, by, 0.2); flamingo(b, x + 0.6, by + 1.3, 2.6); flamingo(b, x + 1.4, by - 0.8, 0.5); }
    if (i === 1) { lightFigure(b, 'cactus', x, by, 0.1, [0x35d36b, 0xff6fc0], 1.7); }
    if (i === 2) { // giant dropped ornaments
      for (const [dx, dz, r, c] of [[-1.6, 0, 1.3, C.red], [1.1, 0.6, 1, C.teal], [0.4, -1.4, 0.8, C.gold]] as const) b.sphere(r, c, { x: x + dx, y: r * 0.95, z: by + dz, detail: 2, glow: 0.3, snow: 0.4 }).cyl(r * 0.24, r * 0.24, r * 0.3, 6, C.gold, { x: x + dx, y: r * 1.85, z: by + dz, glow: 0.3 }).halo(x + dx, r, by + dz + r, c, r * 4, 0.3);
    }
    if (i === 3) { lightFigure(b, 'star', x, by, 0.1, BULBS, 1.6); }
  }
  // canopy criss-crossing the street from pole to pole
  const px = [0, 1, 2, 3, 4, 5].map((i) => x0 + 1 + i * 16.2);
  for (const x of px) for (const s of [-1, 1]) b.cyl(0.13, 0.18, 7, 5, C.wood, { x, z: z + s * 4, snow: 0 }).sphere(0.32, C.gold, { x, y: 7.1, z: z + s * 4, detail: 0, glow: 0.8 });
  px.forEach((x, i) => {
    b.lights([x, 6.9, z - 4], [x, 6.9, z + 4], SCHEMES[i % 5], { gap: 0.55, sag: 0.8, size: 0.75 });
    if (i < 5) for (const [s, c] of [[-1, i], [1, i + 2]]) b.lights([x, 6.9, z + s * 4], [px[i + 1], 6.9, z - s * 4], SCHEMES[c % 5], { gap: 0.62, sag: 1.2, size: 0.75 });
  });
  b.pool(x0 + 24, z, 20, 0xff8fb0, 0.3, 0.16, 8).pool(x0 + 60, z, 20, 0x8fc0ff, 0.28, 0.16, 8);
  board(b, 'hood-37th', 11, 2.1, 0x2a2350, [{ t: 'MORE IS MORE', px: 0.6, y: 0.7, color: 0xffd58a, neon: true }], { x: x0 + 41, y: 6.6, z: z + 4.2, border: 0xff6fc0, glow: 0.5 });
  for (const s of [-1, 1]) b.rod([x0 + 41 + s * 5, 0, z + 4.2], [x0 + 41 + s * 5, 6.7, z + 4.2], 0.13, C.wood, { snow: 0 });
  for (const [x, dz, ry] of [[x0 + 22, 0.6, 0.6], [x0 + 23, 0.2, -0.4], [x0 + 46, -0.8, 1], [x0 + 56, 0.4, 3], [x0 + 57, 0.9, 2.2]] as const) folk(b, x, z + dz, ry, rng);
  h.stamp(K.cars[3].s, x0 + 12, z + 1.9, 0);
  h.scatter(x0, x1, z - 25, z - 20, 8, { hand: true, r: 1.5 });
}

/** Rainey Street: bungalows that grew up to be bars, gathered round a gravel court full of string lights. */
function rainey(h: Hood) {
  const { x, z } = SITES.rainey, { rng } = h, b = h.at(x, z), K = kit();
  b.strip([[x + 1, z + 8], [x + 1, z + 30.5]], 6, 0x6d6fa4, { y: 0.045, snow: 0.35 });
  for (const k of [-1.25, 1.25]) b.strip([[x + 1 + k, z + 8.6], [x + 1 + k, z + 31.5]], 0.95, 0x3d3c6a, { y: 0.075, snow: 0 });
  b.prism([[x - 8, z - 7], [x + 11, z - 7], [x + 12, z + 6], [x + 4, z + 10], [x - 8, z + 7]], 0.1, 0xb79a86, { snow: 0.35 });
  const bars: [number, number, number, number, string, string, number][] = [
    [x - 12.5, z - 12.5, 0, 12, 'THE HALF', 'NELSON', 0x2f9c95], [x + 0.8, z - 13, 0, 2, 'BUNGALOW', 'BELLS', C.berry], [x + 14, z - 12.5, 0, 0, "HOLLY'S", 'ICE HOUSE', 0x3c4f9c],
    [x - 14, z + 7, Math.PI / 2 - 0.35, 5, 'YULE TIDE', 'TONIC ROOM', 0x9b3f2b],
  ];
  for (const [i, [bx, bz, ry, look, t1, t2, col]] of bars.entries()) {
    b.stamp(turned(K.houses[look], ry), bx, 0, bz, ry);
    h.ctx.solid(bx, bz, 9, 10, 7, ry);
    b.push(bx, 0, bz, ry);
    // roof-edge sign, patio rail and string lights over the front yard
    board(b, `hood-rainey-${i}`, 6.4, 2.1, col, [{ t: t1, px: 0.44, y: 0.47, color: 0xfff1d6 }, { t: t2, px: 0.4, y: 0.87, color: 0xffd27a }], { y: 4.1, z: 5.75, border: 0xffd58a, glow: 0.5, ppu: 44 });
    for (const s of [-1, 1]) b.box(0.16, 4.2, 0.16, C.wood, { x: s * 2.8, z: 5.55, snow: 0 });
    b.pop();
  }
  // the court: a wrapped oak, tables, a fire and people who said they'd only stay for one
  oak(b, x + 1.5, z - 1, 0.95, rng, { wrapped: true });
  h.ctx.solid(x + 1.5, z - 1, 7, 7, 7);
  for (const [tx, tz, r] of [[-5, -3, 0.3], [8, -2.6, -0.3], [-3.6, 4, 0.1], [7.4, 3.6, 0.5]] as const) picnicTable(b, x + tx, z + tz, r, rng.pick([C.teal, C.red, 0x9c6a4a]), 2.8);
  b.stamp(K.yards[0], x + 14.5, 0, z + 1.5);
  // vintage trailer kitchen on the east side
  b.push(x + 14.5, 0, z + 10.5, -0.35, 1.35).stamp(K.yards[4]).pop();
  board(b, 'hood-rainey-trailer', 4.6, 1.1, C.gold, [{ t: 'QUESO SMART', px: 0.6, y: 0.72, color: 0x7a1f3a }], { x: x + 14.3, y: 3.7, z: z + 11.2, ry: -0.35, glow: 0.5 });
  const mast: V3[] = [[x - 8.5, 5.6, z - 6], [x + 11.5, 5.6, z - 6], [x + 12, 5.6, z + 6.5], [x - 3, 5.6, z + 10]], hub: V3 = [x + 1.5, 6.9, z - 1];
  for (const m of mast) { b.cyl(0.12, 0.16, 5.7, 5, C.wood, { x: m[0], z: m[2], snow: 0 }); strand(b, m, hub, WARM_BULBS, { sag: 0.7, gap: 0.8 }); }
  mast.forEach((m, i) => strand(b, m, mast[(i + 1) % 4], i % 2 ? BULBS : WARM_BULBS, { sag: 1.1, gap: 0.85 }));
  for (const [px, pz, r] of [[-3.2, -5, 0.4], [-2.2, -4.6, -1.2], [5.6, 0.6, 2], [6, 5.4, 0.2], [-1.4, 6, 3], [-0.6, 6.4, -2]] as const) folk(b, x + px, z + pz, r, rng);
  b.pool(x + 1.5, z, 13, C.amber, 0.42, 0.2, 10);
  for (const [tx, tz, kind] of [[26, 5, 'lit'], [27.5, 17, 'oak'], [21, 22, 'lit'], [-19.5, 20, 'pecan'], [29, -9, 'cedar']] as const) h.tree(x + tx, z + tz, { kind, hand: true, r: 1.5 });
  xmasTree(b, x + 15, 0, z - 4.5, 4.2);
  lamp(b, x + 5.6, z + 14); lamp(b, x - 3.6, z + 18);
}

export default function neighborhoods(ctx: WorldCtx) {
  const h = new Hood(ctx, 512), { rng } = h, W = BOUNDS.minX - EDGE, N = BOUNDS.minZ - EDGE, S = BOUNDS.maxZ + EDGE, E = BOUNDS.maxX + EDGE;
  thirtySeventh(h);
  rainey(h);

  // Travis Heights: the light armadillo has its own corner lot, a block off South Congress
  const ax = 62, az = 292;
  h.reserve(ax - 13, az - 9, ax + 13, az + 9);
  lightArmadillo(h.at(ax, az), ax, az, 0.25, 1.05);
  for (const [dx, dz, ry] of [[-6, 6.5, 2.7], [-4.8, 6.9, 3.4], [6, 6.6, 3.6]] as const) folk(h.at(ax, az), ax + dx, az + dz, ry, rng, { s: dx < -5 ? 0.7 : 1 });
  for (const s of [-1, 1]) { h.stamp(kit().litPickets, ax + s * 9.6, az + 8.4); h.stamp(kit().litOak, ax + s * 11.5, az - 6, s, 0.95); }

  // south of the lake
  h.block(-213, -71, 199, S); h.block(-61, -34, 200, 330); h.block(-61, -7.5, 330, S);
  h.block(34, 140, 222, 330); h.block(7.5, 140, 330, S); h.block(164, E, 250, S, 0.9);
  h.block(W, -365, 300, S, 0.75); h.block(-365, -223, 300, S, 0.8);
  // Hyde Park and north campus; tree-lined and quiet beside the Capitol
  h.block(-213, -71, N, -237); h.block(-61, -4, N, -335); h.block(-61, 140, N, -378); h.block(88, 140, -376, -237, 0.85); h.block(16, 84, -326, -237, 0.7);
  h.block(-213, -71, -227, -113, 0.8); h.block(62, 140, -227, -120, 0.6);
  h.scatter(-60, 14, -268, -238, 9, { kind: 'oak' }); h.scatter(54, 100, -222, -120, 8);
  // Clarksville and the west side
  h.block(W, -223, N, -237, 0.85); h.block(W, -223, -227, -113, 0.95); h.block(W, -223, -103, -5); h.block(W, -223, 5, 98);
  // tidy the seams beside the interstate
  for (const [a, c] of [[-470, -240], [-220, -130], [240, 465]]) for (let z = a; z < c; z += 11) h.tree(168.5 - 33.5 * +(z % 2 === 0) + rng.range(-2, 2), z, { r: 1.4 });
  h.finish();
  const smoke = wisps([[7, -352 - 13], [40, -365], [SITES.rainey.x - 14, 88]].map(([x, z]) => ({ x, y: 7.4, z, n: 6 })), { rise: 5, size: 1.5, alpha: 0.22 });
  ctx.add(smoke);
}
