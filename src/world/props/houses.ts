import type { Builder } from '../../kit/Builder';
import { BULBS, BUNGALOW, C, WARM_BULBS, WINDOWS } from '../../core/palette';
import type { Rng } from '../../core/rng';

export type HouseStyle = 'cottage' | 'shotgun' | 'craftsman' | 'modern';
export interface HouseOpts {
  /** Wall colour; random bungalow colour if omitted. */
  color?: number; roof?: number;
  /** cottage = L-plan folk Victorian, shotgun = narrow front gable, craftsman = low double front gable + deep porch, modern = east-side infill. */
  style?: HouseStyle;
  /** 0..1 how decorated. */
  festive?: number;
}

/* ------------ small shared parts (also used by the other residential modules) ------------ */

/** Multiply a colour. */
export const shade = (c: number, k: number) =>
  (Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k);

/** Painted walls and trim carry a little light of their own so their colours read at night. */
const GW = 0.15, GT = 0.12;
const ICE_BULBS = [0xbfe6ff, 0xe8f6ff, 0x8fd0ff] as const;
const CANDY_BULBS = [0xff4040, 0xfff0dc] as const;
/** String-light schemes a household might choose. */
export const SCHEMES: readonly (readonly number[])[] = [BULBS, WARM_BULBS, BULBS, ICE_BULBS, CANDY_BULBS, WARM_BULBS];
const ROOFS = [0x4d5488, 0x7d4552, 0x3f6070, 0x6a4a78, 0x8a5a48] as const;
const DOORS = [C.red, C.teal, C.gold, C.berry, 0x3f6fc0] as const;

export interface RoofOpts {
  x?: number; z?: number;
  /** Top of the wall. */
  y: number;
  /** Wall-to-wall span under the slopes, and wall length along the ridge. */
  span: number; len: number; rise: number;
  over?: number; ends?: number;
  /** true = ridge runs along x (eaves to the street). Default: gable faces the street. */
  side?: boolean;
  color: number; trim: number; fill: number;
  /** Skip barge boards, for distant houses. */
  plain?: boolean;
}
/** Gable roof with thick coloured eaves, barge boards and its own snow blanket lying inside the edges. ~70 triangles. */
export function gableRoof(b: Builder, o: RoofOpts) {
  const over = o.over ?? 0.55, ends = o.ends ?? 0.5, k = o.rise / (o.span / 2), h = o.span / 2 + over, L = o.len + ends * 2, t = 0.24;
  const fold = (half: number, lift: number, th: number): [number, number][] => {
    const e = k * (h - half) + lift, r = k * h + lift;
    return [[-half, e], [0, r], [half, e], [half, e + th], [0, r + th], [-half, e + th]];
  };
  b.push(o.x ?? 0, o.y - k * over, o.z ?? 0, o.side ? Math.PI / 2 : 0);
  b.gable(o.len, o.rise, o.span, o.fill, { y: k * over, ry: Math.PI / 2, glow: GW });
  b.extrude(fold(h, 0, t), L, o.color, { glow: 0.06 });
  b.extrude(fold(h - 0.3, t, 0.24), L - 0.5, C.snow);
  if (!o.plain) for (const s of [-1, 1]) b.extrude(fold(h + 0.06, -0.12, t + 0.02), 0.16, o.trim, { z: (s * L) / 2, glow: GT });
  b.pop();
}
/** Points along the front rake of a gableRoof, for hanging lights: [left eave, peak, right eave]. */
function rake(o: RoofOpts): [[number, number, number], [number, number, number], [number, number, number]] {
  const over = o.over ?? 0.55, k = o.rise / (o.span / 2), z = (o.z ?? 0) + o.len / 2 + (o.ends ?? 0.5) + 0.14, x = o.x ?? 0, h = o.span / 2 + over;
  return [[x - h, o.y - k * over, z], [x, o.y + o.rise + 0.05, z], [x + h, o.y - k * over, z]];
}
/** Clapboards or battens as cheap inlaid lines. */
export function siding(b: Builder, rng: Rng, x: number, y: number, z: number, ry: number, w: number, h: number, n: number, color: number, vertical = false) {
  b.windows({ x, y, z, ry, w, h, cols: vertical ? n : 1, rows: vertical ? 1 : n, fillX: vertical ? 0.14 : 1, fillY: vertical ? 1 : 0.15, lit: 0, dark: color, rng });
}
/** Trimmed multi-pane window on a wall plane; (x,y,z) = bottom centre of the glass. */
export function sash(b: Builder, rng: Rng, x: number, y: number, z: number, ry: number, w: number, h: number, trim: number, o: { cols?: number; rows?: number; lit?: number; glow?: number } = {}) {
  b.push(x, y, z, ry).box(w + 0.42, h + 0.46, 0.22, trim, { y: -0.23, glow: GT, snow: 0.8 });
  b.windows({ z: 0.09, w, h, cols: o.cols ?? 2, rows: o.rows ?? 2, fillX: 0.88, fillY: 0.88, lit: rng.chance(o.lit ?? 0.8) ? 1 : 0, glow: o.glow ?? 0.55, colors: [rng.pick(WINDOWS)], rng });
  b.pop();
}
/** Low-cost door wreath. */
export function miniWreath(b: Builder, x: number, y: number, z: number, r = 0.4) {
  b.torus(r, r * 0.34, C.pine, { x, y, z, segs: 8, sides: 3, snow: 0 });
  b.box(0.26, 0.26, 0.14, C.red, { x, y: y - r - 0.12, z: z + 0.08, snow: 0 });
  b.bulb(x - r, y, z + 0.18, BULBS[3], 0.35).bulb(x + r * 0.7, y + r * 0.7, z + 0.18, BULBS[0], 0.35);
}
function door(b: Builder, x: number, y: number, z: number, color: number, trim: number, ry = 0, wreathed = true) {
  b.push(x, y, z, ry).box(1.75, 2.75, 0.2, trim, { glow: GT }).box(1.25, 2.4, 0.32, color, { glow: 0.22 });
  if (wreathed) miniWreath(b, 0, 1.65, 0.24, 0.34);
  b.pop();
}
function steps(b: Builder, x: number, z: number, w: number, top: number, n = 3, color: number = C.sidewalk) {
  for (let i = 0; i < n; i++) b.box(w, (top * (n - i)) / (n + 0.4), 0.55, color, { x, z: z + 0.27 + i * 0.55 });
}
function chimney(b: Builder, x: number, y: number, z: number, h: number, color: number = C.brick) {
  b.box(1.05, h, 1.05, color, { x, y, z, snow: 0 }).box(1.35, 0.3, 1.35, shade(color, 0.8), { x, y: y + h, z }).box(0.6, 0.35, 0.6, 0x3a2f48, { x, y: y + h + 0.3, z, snow: 0 });
}
/** Small evergreen in a tub, lit. */
export function tubTree(b: Builder, x: number, y: number, z: number, h: number, bulbs: readonly number[]) {
  b.box(0.7, 0.55, 0.7, C.red, { x, y, z, snow: 0 }).cone(0.72, h, 6, C.pine, { x, y: y + 0.45, z, snow: 0.7 });
  for (let i = 0; i < 7; i++) { const t = i / 7, a = i * 2.4 + 0.5, r = 0.75 * (1 - t) + 0.08; b.bulb(x + Math.cos(a) * r, y + 0.65 + t * h, z + Math.sin(a) * r, bulbs[i % bulbs.length], 0.42); }
}
/** Christmas tree glimpsed through a front window. */
function windowTree(b: Builder, x: number, y: number, z: number, s: number) {
  b.extrude([[-0.62 * s, 0], [0.62 * s, 0], [0, 1.5 * s]], 0.04, C.pineDark, { x, y, z, snow: 0 });
  for (const [dx, dy, c] of [[-0.3, 0.2, 0], [0.25, 0.3, 3], [-0.05, 0.65, 1], [0.12, 0.95, 4]] as const) b.bulb(x + dx * s, y + dy * s, z + 0.12, BULBS[c], 0.36);
  b.bulb(x, y + 1.52 * s, z + 0.12, C.candle, 0.7, 0.3);
}

interface Look { wall: number; roof: number; trim: number; door: number; scheme: readonly number[]; f: number }

/* ------------ the four house types ------------ */

/** L-plan folk Victorian: steep crossed gables, bay with paired windows, spindle porch tucked in the notch. */
function cottage(b: Builder, rng: Rng, k: Look) {
  const F = 0.8, top = 3.95, wh = top - F, gableCol = shade(k.wall, 0.72);
  b.box(8.2, F, 4.2, 0x3b3358, { z: -2.8, snow: 0 }).box(3.8, F, 3.4, 0x3b3358, { x: -2.4, z: 1.2, snow: 0 });
  for (const x of [-4.1, -0.7]) b.box(0.6, F, 0.3, C.brick, { x, z: 2.9, snow: 0 });
  b.box(8.8, wh, 4.6, k.wall, { y: F, z: -2.8, glow: GW }).box(4, wh, 3.8, k.wall, { x: -2.4, y: F, z: 1.2, glow: GW });
  siding(b, rng, -2.4, F, 3.1, 0, 4, wh, 5, k.wall); siding(b, rng, 4.4, F, -2.8, Math.PI / 2, 4.6, wh, 5, k.wall);
  const main: RoofOpts = { y: top, z: -2.8, span: 4.6, len: 8.8, rise: 2.45, side: true, color: k.roof, trim: k.trim, fill: gableCol };
  const wing: RoofOpts = { x: -2.4, y: top, z: 0.3, span: 4, len: 5.6, rise: 2.35, color: k.roof, trim: k.trim, fill: gableCol };
  gableRoof(b, main); gableRoof(b, wing);
  // gable ornament: attic light, collar tie and finial
  b.windows({ x: -2.4, y: top + 0.35, z: 3.1, w: 0.95, h: 1.1, cols: 1, rows: 1, fillX: 1, fillY: 1, lit: 1, glow: 0.5, colors: [C.amber], arch: true, rng });
  b.box(1.9, 0.16, 0.14, k.trim, { x: -2.4, y: top + 1.55, z: 3.62, glow: GT }).cone(0.16, 0.8, 4, k.trim, { x: -2.4, y: top + 2.5, z: 3.6, glow: GT });
  // tall paired windows in the wing
  sash(b, rng, -3.25, 1.5, 3.1, 0, 0.95, 1.85, k.trim, { cols: 1, lit: 1 }); sash(b, rng, -1.55, 1.5, 3.1, 0, 0.95, 1.85, k.trim, { cols: 1, lit: 0.9 });
  // porch
  b.box(5, 0.26, 3, C.wood, { x: 2.1, y: F - 0.26, z: 0.95, glow: 0.14 }).box(5, F - 0.3, 0.12, k.wall, { x: 2.1, z: 2.3, glow: 0.05 });
  b.pushR(2.15, 3.72, 0.98, 0.16, 0, 0).box(5.3, 0.22, 3.5, k.roof, { snow: 0 }).box(5, 0.2, 3.2, C.snow, { y: 0.22 }).pop();
  b.box(5, 0.42, 0.14, k.trim, { x: 2.1, y: 3.02, z: 2.32, glow: GT });
  for (const x of [-0.2, 2.75, 4.4]) b.box(0.26, 2.3, 0.26, k.trim, { x, y: F, z: 2.32, glow: GT });
  steps(b, 1.2, 2.45, 2, F);
  door(b, 1.2, F, -0.5, k.door, k.trim); sash(b, rng, 3.3, 1.5, -0.5, 0, 1.1, 1.6, k.trim, { lit: 1 });
  sash(b, rng, 4.4, 1.5, -2.8, Math.PI / 2, 1.2, 1.6, k.trim); sash(b, rng, -2.2, 1.5, -5.1, Math.PI, 1.3, 1.5, k.trim); sash(b, rng, 1.8, 1.5, -5.1, Math.PI, 1.3, 1.5, k.trim, { lit: 0.6 });
  chimney(b, 1.7, 5, -2.8, 2.1);
  b.halo(1.9, 2.9, 1.2, C.amber, 4.5, 0.26);
  if (rng() < k.f) { const [l, p, r] = rake(wing); b.lights(l, p, k.scheme, { gap: 0.62, size: 0.62 }).lights(p, r, k.scheme, { gap: 0.62, size: 0.62 }); }
  if (rng() < k.f * 1.3) b.lights([-0.3, 3.36, 2.75], [4.75, 3.36, 2.75], k.scheme, { gap: 0.62, size: 0.62 });
  if (rng() < k.f * 0.7) b.lights([-4.6, 6.75, -2.8], [4.7, 6.75, -2.8], k.scheme, { gap: 0.75, size: 0.6 });
  if (rng() < k.f * 0.8) tubTree(b, 3.9, F, 1.6, 1.7, k.scheme);
}

/** Shotgun: one room wide, tin roof, battens, bright paint and a front porch with a story. */
function shotgun(b: Builder, rng: Rng, k: Look) {
  const F = 0.8, top = 4, wh = top - F, w = 6, line = shade(k.wall, 0.8);
  b.box(5.4, F, 7.6, 0x3b3358, { z: -1.4, snow: 0 }).box(w, wh, 8, k.wall, { y: F, z: -1.4, glow: GW });
  siding(b, rng, 3, F, -1.4, Math.PI / 2, 8, wh, 9, k.wall, true); siding(b, rng, 0, F, 2.6, 0, w, wh, 7, k.wall, true);
  const r: RoofOpts = { y: top, z: -1.4, span: w, len: 8, rise: 2.5, over: 0.5, ends: 0.55, color: k.roof, trim: k.trim, fill: k.trim };
  gableRoof(b, r);
  // sunburst star in the gable
  b.windows({ x: 0, y: top + 0.42, z: 2.6, w: 1.1, h: 1.1, cols: 1, rows: 1, fillX: 1, fillY: 1, lit: 1, glow: 0.5, colors: [C.candle], arch: true, rng });
  for (const s of [-1, 1]) b.box(0.13, 1.5, 0.14, line, { x: s * 0.95, y: top + 0.25, z: 2.62, rz: s * 0.55, snow: 0 });
  // porch: deck, crooked-cute shed roof, four slim posts
  b.box(6.2, 0.26, 2.7, C.wood, { y: F - 0.26, z: 3.95, glow: 0.14 });
  for (const x of [-2.8, 0, 2.8]) b.box(0.5, F - 0.26, 0.5, C.brick, { x, z: 4.9, snow: 0 });
  b.pushR(0, 3.55, 4, 0.2, 0, 0).box(6.9, 0.2, 3.1, k.roof, { snow: 0 }).box(6.5, 0.2, 2.7, C.snow, { y: 0.2 }).pop();
  for (const x of [-2.85, -1, 1, 2.85]) b.box(0.24, 2.42, 0.24, k.trim, { x, y: F, z: 5.05, glow: GT });
  for (const s of [-1, 1]) b.box(1.7, 0.14, 0.14, k.trim, { x: s * 1.95, y: 1.7, z: 5.05, snow: 0.6 });
  steps(b, 0, 5.28, 1.8, F, 2);
  door(b, 0.95, F, 2.6, k.door, k.trim); sash(b, rng, -1.4, 1.5, 2.6, 0, 1.3, 1.65, k.trim, { lit: 1 });
  if (rng() < 0.6) windowTree(b, -1.4, 1.55, 2.74, 0.95);
  sash(b, rng, 3, 1.6, 0.6, Math.PI / 2, 1.1, 1.5, k.trim, { cols: 1 }); sash(b, rng, 3, 1.6, -3, Math.PI / 2, 1.1, 1.5, k.trim, { cols: 1, lit: 0.6 });
  sash(b, rng, -1, 1.5, -5.4, Math.PI, 1.2, 1.4, k.trim); door(b, 1.5, F, -5.4, shade(k.door, 0.8), k.trim, Math.PI, false);
  // stove pipe with a hat
  b.cyl(0.24, 0.24, 1.9, 6, 0x59608c, { x: 1.5, y: 5.2, z: -3, snow: 0 }).cone(0.5, 0.35, 6, 0x59608c, { x: 1.5, y: 7.1, z: -3 });
  b.halo(0, 2.9, 3.7, C.amber, 4.5, 0.26);
  if (rng() < k.f) { const [l, p, q] = rake(r); b.lights(l, p, k.scheme, { gap: 0.65, size: 0.62 }).lights(p, q, k.scheme, { gap: 0.65, size: 0.62 }); }
  if (rng() < k.f * 1.4) for (const s of [-1, 0, 1]) b.lights([s * 1.95 - 0.95, 3.25, 5.3], [s * 1.95 + 0.95, 3.25, 5.3], k.scheme, { gap: 0.42, sag: 0.38, size: 0.55 });
  if (rng() < k.f * 0.6) b.lights([3.4, 3.75, -5.6], [3.4, 3.75, 2.9], k.scheme, { gap: 0.7, size: 0.58 });
}

/** Craftsman bungalow: low, wide nested gables, tapered pillars on fieldstone, exposed brackets, stone chimney. */
function craftsman(b: Builder, rng: Rng, k: Look) {
  const F = 0.75, top = 3.8, wh = top - F, line = shade(k.wall, 0.8), stone = 0xb49a86, stone2 = 0x927a78;
  b.box(8.6, F, 7, stone2, { z: -1.7, snow: 0 }).box(8.4, wh, 6.8, k.wall, { y: F, z: -1.7, glow: GW });
  siding(b, rng, 4.2, F, -1.7, Math.PI / 2, 6.8, wh, 5, k.wall); siding(b, rng, 0, F, 1.7, 0, 8.4, wh, 5, k.wall);
  const main: RoofOpts = { y: top, z: -1.7, span: 8.4, len: 6.8, rise: 2.7, over: 0.8, ends: 0.7, color: k.roof, trim: k.trim, fill: shade(k.wall, 0.86) };
  const front: RoofOpts = { x: 0.9, y: 3.75, z: 2.9, span: 6.2, len: 3, rise: 1.75, over: 0.7, ends: 0.5, color: k.roof, trim: k.trim, fill: k.trim };
  gableRoof(b, main); gableRoof(b, front);
  // attic windows and knee brackets
  b.windows({ x: 0.9, y: 5.48, z: 1.72, w: 2, h: 0.6, cols: 3, rows: 1, fillX: 0.8, fillY: 1, lit: 1, glow: 0.5, colors: [C.amber], rng });
  for (const x of [-2.6, 0, 2.6]) b.box(0.24, 0.55, 0.5, C.wood, { x: 0.9 + x, y: 3.55 + (x ? 0 : 1.2), z: 4.6, snow: 0 });
  for (const x of [-1.5, -0.5, 0.5, 1.5]) b.box(0.12, x * x < 1 ? 0.9 : 0.45, 0.06, line, { x: 0.9 + x, y: 3.95, z: 4.42, snow: 0 });
  // deep porch
  b.box(6.6, F, 3, stone, { x: 0.9, z: 3.1, glow: 0.1 }).box(6.4, 0.3, 0.3, k.trim, { x: 0.9, y: 3.45, z: 4.3, glow: GT });
  for (const x of [-1.95, 3.75]) b.box(1.15, 1.5, 1.05, stone, { x, y: 0.3, z: 4.15, glow: 0.09, snow: 1 }).loft([[x - 0.42, 1.8, 4.5], [x + 0.42, 1.8, 4.5], [x + 0.42, 1.8, 3.75], [x - 0.42, 1.8, 3.75]], [[x - 0.26, 3.5, 4.36], [x + 0.26, 3.5, 4.36], [x + 0.26, 3.5, 3.9], [x - 0.26, 3.5, 3.9]], k.trim, { cap: false, glow: GT });
  b.box(2.6, 0.75, 0.24, k.trim, { x: 2.5, y: F, z: 4.3, glow: 0.1, snow: 0.7 });
  steps(b, -0.1, 4.6, 2.2, F, 2, stone);
  door(b, 0.1, F, 1.7, k.door, k.trim); sash(b, rng, 2.6, 1.45, 1.7, 0, 2, 1.6, k.trim, { cols: 3, rows: 1, lit: 1 });
  if (rng() < 0.7) windowTree(b, 2.9, 1.5, 1.84, 0.95);
  sash(b, rng, -3, 1.45, 1.7, 0, 1.3, 1.6, k.trim, { lit: 0.9 }); sash(b, rng, 4.2, 1.45, -3.5, Math.PI / 2, 1.5, 1.5, k.trim, { lit: 0.7 });
  sash(b, rng, -1.8, 1.45, -5.1, Math.PI, 1.6, 1.4, k.trim); sash(b, rng, 2, 1.45, -5.1, Math.PI, 1.2, 1.4, k.trim, { lit: 0.5 });
  // fieldstone chimney climbing the east wall
  b.box(0.9, 3.4, 1.7, stone, { x: 4.6, z: -0.9, glow: 0.08 }).box(0.8, 3.6, 1.1, stone, { x: 4.55, y: 3.4, z: -0.9, glow: 0.08 }).box(1.1, 0.28, 1.4, stone2, { x: 4.55, y: 7, z: -0.9 });
  b.halo(0.9, 2.9, 3, C.amber, 5, 0.28);
  const [l, p, q] = rake(front), [ml, mp, mr] = rake(main);
  if (rng() < k.f * 1.3) b.lights(l, p, k.scheme, { gap: 0.65, size: 0.64 }).lights(p, q, k.scheme, { gap: 0.65, size: 0.64 });
  if (rng() < k.f) b.lights(ml, mp, k.scheme, { gap: 0.7, size: 0.62 }).lights(mp, mr, k.scheme, { gap: 0.7, size: 0.62 });
  if (rng() < k.f * 0.7) tubTree(b, -1.1, F, 3.7, 1.5, k.scheme);
}

/** Skinny new-build: charcoal or white two-storey volume, cedar entry box with a roof deck, very tasteful lights. */
function modern(b: Builder, rng: Rng, k: Look) {
  const dark = rng.chance(0.5), wall = dark ? 0x4a4c70 : 0xe9e3e6, frame = dark ? 0xc98a58 : 0x2a2846, cedar = 0xb8713f;
  b.box(8.6, 0.4, 8.4, C.sidewalk, { z: -1, snow: 0.4 });
  b.box(5, 6.2, 8, wall, { x: -1.7, y: 0.4, z: -1.2, glow: GW });
  // mono-pitch roof with a deep eave
  b.loft([[-4.2, 6.6, 2.8], [0.8, 6.6, 2.8], [0.8, 6.6, -5.2], [-4.2, 6.6, -5.2]], [[-4.2, 7.6, 2.8], [0.8, 7.6, 2.8], [0.8, 6.65, -5.2], [-4.2, 6.65, -5.2]], wall, { cap: false, glow: GW });
  b.pushR(-1.7, 7.12, -1.15, -0.118, 0, 0).box(5.7, 0.26, 9, frame, { snow: 0 }).box(5.3, 0.22, 8.6, C.snow, { y: 0.26 }).pop();
  // cedar entry volume and deck
  b.box(3.4, 3.3, 6.2, cedar, { x: 2.4, y: 0.4, z: -1.3, glow: GW }).box(3.7, 0.28, 6.6, frame, { x: 2.45, y: 3.7, z: -1.25 });
  siding(b, rng, 2.4, 0.4, 1.8, 0, 3.4, 3.3, 8, cedar); siding(b, rng, 4.1, 0.4, -1.3, Math.PI / 2, 6.2, 3.3, 8, cedar);
  for (const [x, z, w, d] of [[2.4, 1.95, 3.5, 0.08], [4.2, -1.25, 0.08, 6.4]] as const) b.box(w, 0.1, d, 0x2a2846, { x, y: 4.85, z, snow: 0.4 }).box(w, 0.08, d, 0x2a2846, { x, y: 4.4, z, snow: 0 });
  for (const [x, z] of [[0.95, 1.95], [4.2, 1.95], [4.2, -1.2], [4.2, -4.4]]) b.box(0.12, 1, 0.12, 0x2a2846, { x, y: 3.95, z, snow: 0 });
  // cantilevered canopy, recessed glowing entry
  b.box(3, 0.22, 1.6, frame, { x: 2.4, y: 3.05, z: 2.5 }).box(1.35, 2.5, 0.14, k.door, { x: 1.7, y: 0.4, z: 1.86, snow: 0 });
  b.windows({ x: 3.15, y: 0.6, z: 1.84, w: 1, h: 2.2, cols: 1, rows: 1, fillX: 1, fillY: 1, lit: 1, glow: 0.6, colors: [C.amber], rng });
  miniWreath(b, 1.7, 2, 1.96, 0.36);
  steps(b, 2, 3.2, 3, 0.4, 1);
  // big picture windows
  sash(b, rng, -1.7, 1, 2.8, 0, 3.4, 2, frame, { cols: 3, rows: 1, lit: 1 }); sash(b, rng, -2.6, 4.3, 2.8, 0, 1.7, 2, frame, { cols: 1, rows: 1, lit: 1 }); sash(b, rng, -0.35, 4.3, 2.8, 0, 1.2, 2, frame, { cols: 1, rows: 1, lit: 0.6 });
  windowTree(b, -2.6, 1.1, 2.94, 1.15);
  sash(b, rng, 0.8, 4.7, -2.4, Math.PI / 2, 2.2, 1.2, frame, { cols: 2, rows: 1, lit: 0.9 });
  sash(b, rng, -1.7, 1, -5.2, Math.PI, 2.6, 1.8, frame, { cols: 2, rows: 1 }); sash(b, rng, -1.7, 4.3, -5.2, Math.PI, 1.8, 1.4, frame, { cols: 2, rows: 1, lit: 0.5 });
  b.halo(2.4, 2.8, 2.6, C.amber, 4.5, 0.3);
  if (rng() < k.f * 1.2) { b.lights([-4.5, 7.55, 3.4], [1.1, 7.55, 3.4], WARM_BULBS, { gap: 0.5, size: 0.55 }); b.lights([0.95, 5.05, 2.05], [4.25, 5.05, 2.05], WARM_BULBS, { gap: 0.5, size: 0.5 }).lights([4.3, 5.05, 2], [4.3, 5.05, -4.4], WARM_BULBS, { gap: 0.5, size: 0.5 }); }
  if (rng() < k.f * 1.2) tubTree(b, 2.7, 4, -0.6, 2.3, k.scheme);
}

const TYPES: Record<HouseStyle, (b: Builder, rng: Rng, k: Look) => void> = { cottage, shotgun, craftsman, modern };
/**
 * East Austin house, front facing +z, footprint within about 10 x 11 including porch, ~7 tall. Origin = centre of lot building.
 * Stamp cost: < 700 triangles.
 */
export function house(b: Builder, rng: Rng, o: HouseOpts = {}) {
  const style = o.style ?? rng.pick(['cottage', 'cottage', 'shotgun', 'craftsman', 'craftsman', 'modern'] as const);
  const wall = o.color ?? rng.pick(BUNGALOW);
  TYPES[style](b, rng, {
    wall, roof: o.roof ?? rng.pick(ROOFS), trim: wall === 0xf0e2c4 ? 0xf4f0ff : C.cream, door: rng.pick(DOORS), scheme: rng.pick(SCHEMES), f: o.festive ?? 0.7,
  });
  b.pool(0.4, 6, 5.5, C.amber, 0.36);
}
