import * as THREE from 'three';
import type { Builder } from '../../kit/Builder';
import type { Surf } from '../../kit/shaders';
import { BULBS, BUNGALOW, C, WARM_BULBS, WINDOWS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';

export type HouseStyle = 'cottage' | 'shotgun' | 'craftsman' | 'modern';
export interface HouseOpts {
  /** Wall colour; random bungalow colour if omitted. */
  color?: number; roof?: number;
  /** cottage = L-plan folk Victorian, shotgun = narrow front gable, craftsman = low double front gable + deep porch, modern = east-side infill. */
  style?: HouseStyle;
  /** 0..1 how decorated. */
  festive?: number;
  /** Everyone is in bed: dark windows, and perhaps the porch light left on for Santa. */
  asleep?: boolean;
}

/* ------------ small shared parts (also used by the other residential modules) ------------ */

/** Multiply a colour. */
export const shade = (c: number, k: number) =>
  (Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k);

const SOFT_BULBS = [0xffe9c8, 0xffdcae, 0xfff0d8] as const;
const CANDY_BULBS = [0xff3a2c, 0xffe0b0, 0xffe0b0] as const;
/** String-light schemes a household might choose: mostly warm white, one house in six in the old five colours. */
export const SCHEMES: readonly (readonly number[])[] = [WARM_BULBS, BULBS, WARM_BULBS, SOFT_BULBS, CANDY_BULBS, WARM_BULBS];
/** Asphalt shingle: charcoal, slate, umber, moss, weathered brown. */
const ROOFS = [0x3a3b40, 0x3e4750, 0x4a3b33, 0x3e4038, 0x54463c] as const;
const TRIM = 0xdad4c6, FOOTING = 0x5d574f, GLASS = 0x141a26;
const DOORS = [0x8e1f24, 0x24504c, 0x6d4526, 0x5a1a22, 0x2c405c] as const;

const flat = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
/** Flat board on a wall: two triangles where a box would take twelve. (x,y,z) = bottom centre, facing +z before ry. */
export function card(b: Builder, x: number, y: number, z: number, ry: number, w: number, h: number, color: number, mat: Surf = 'plaster', snow = 0) {
  b.mesh(flat, color, { x, y, z, ry, sx: w, sy: h, mat, snow });
}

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
  /** What the gable end is made of. Default lap siding. */
  mat?: Surf;
}
/** Shingled gable roof: eaves and rake boards, with snow that has slid and melted back unevenly from the edges. ~90 triangles. */
export function gableRoof(b: Builder, o: RoofOpts) {
  const over = o.over ?? 0.55, ends = o.ends ?? 0.5, k = o.rise / (o.span / 2), h = o.span / 2 + over, L = o.len + ends * 2, t = 0.16;
  const fold = (half: number, lift: number, th: number): [number, number][] => {
    const e = k * (h - half) + lift, r = k * h + lift;
    return [[-half, e], [0, r], [half, e], [half, e + th], [0, r + th], [-half, e + th]];
  };
  b.push(o.x ?? 0, o.y - k * over, o.z ?? 0, o.side ? Math.PI / 2 : 0);
  b.gable(o.len, o.rise, o.span, o.fill, { y: k * over, ry: Math.PI / 2, mat: o.mat ?? 'siding' });
  b.extrude(fold(h, 0, t), L, o.color, { mat: 'shingle', snow: 0.3 });
  // the snow: a soft-edged blanket per slope, thicker toward the ridge
  const rng = makeRng(Math.round((o.span * 31 + o.len * 17 + o.rise * 7 + (o.x ?? 0) * 3) * 10)), n = o.plain ? 4 : 7, f0 = rng() * 6, v: number[] = [], zr = L / 2 - 0.12;
  const Y = (x: number, lift: number) => k * (h - Math.abs(x)) + t + lift;
  for (const s of [-1, 1]) {
    const rows = Array.from({ length: n + 1 }, (_, i) => {
      const z = -zr + (2 * zr * i) / n, e = h * (0.905 + 0.04 * Math.sin(z * 0.8 + f0 * (s + 2)) + 0.022 * Math.sin(z * 2.3 + f0)), zz = i === 0 || i === n ? z * rng.range(0.965, 1) : z;
      return { r: [0, Y(0, 0.17), z], m: [s * (e - 0.1), Y(e - 0.1, 0.14), zz], e: [s * e, Y(e, 0.01), zz] };
    });
    const quad = (a: number[], c: number[], d: number[], e: number[]) => (s > 0 ? v.push(...a, ...c, ...d, ...a, ...d, ...e) : v.push(...a, ...d, ...c, ...a, ...e, ...d));
    for (let i = 0; i < n; i++) { const p = rows[i], q = rows[i + 1]; quad(p.r, q.r, q.m, p.m); quad(p.m, q.m, q.e, p.e); }
    const f = rows[n]; if (s > 0) v.push(...f.r, 0, Y(0, 0), zr, ...f.m, ...f.m, 0, Y(0, 0), zr, ...f.e); else v.push(...f.r, ...f.m, 0, Y(0, 0), zr, ...f.m, ...f.e, 0, Y(0, 0), zr);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  b.mesh(g, C.snow, { mat: 'plaster' }); g.dispose();
  if (!o.plain) {
    for (const s of [-1, 1]) b.extrude(fold(h + 0.05, -0.14, t + 0.10), 0.1, o.trim, { z: (s * (L + 0.06)) / 2, snow: 0 });
    // gutters
    for (const s of [-1, 1]) card(b, s * (h + 0.05), -0.12, 0, (s * Math.PI) / 2, L, 0.24, o.trim, 'metal');
  }
  b.pop();
}
/** Points along the front rake of a gableRoof, for hanging lights: [left eave, peak, right eave]. */
function rake(o: RoofOpts): [[number, number, number], [number, number, number], [number, number, number]] {
  const over = o.over ?? 0.55, k = o.rise / (o.span / 2), z = (o.z ?? 0) + o.len / 2 + (o.ends ?? 0.5) + 0.14, x = o.x ?? 0, h = o.span / 2 + over;
  return [[x - h, o.y - k * over, z], [x, o.y + o.rise + 0.05, z], [x + h, o.y - k * over, z]];
}
/** Clapboard shadow lines or battens laid over a wall that is not itself 'siding'. */
export function siding(b: Builder, rng: Rng, x: number, y: number, z: number, ry: number, w: number, h: number, n: number, color: number, vertical = false) {
  b.push(x, y, z, ry);
  for (let i = 0; i < n; i++) {
    rng();
    if (vertical) card(b, -w / 2 + (w / n) * (i + 0.5), 0, 0.04, 0, (w / n) * 0.14, h, color); else card(b, 0, (h / n) * (i + 0.42), 0.04, 0, w, (h / n) * 0.1, shade(color, 0.7));
  }
  b.pop();
}
/** Trimmed window on a wall plane, with a sill that has caught some snow; (x,y,z) = bottom centre of the glass. */
export function sash(b: Builder, rng: Rng, x: number, y: number, z: number, ry: number, w: number, h: number, trim: number, o: { cols?: number; rows?: number; lit?: number; glow?: number } = {}) {
  const n = Math.max(1, Math.round(w / 1.15)), pw = w / n, lit = rng.chance(o.lit ?? 0.8), tone = rng.pick(WINDOWS), up = (o.glow ?? 0.55) * rng.range(0.6, 0.95);
  b.push(x, y, z, ry);
  b.box(w + 0.34, h + 0.32, 0.1, trim, { y: -0.12, snow: 0 }).box(w + 0.5, 0.13, 0.26, trim, { y: -0.22, z: 0.04, snow: 1 });
  for (let i = 0; i < n; i++) b.pane(pw * 0.94, h, lit ? tone : GLASS, { x: -w / 2 + pw * (i + 0.5), z: 0.06, glow: lit ? up : 0 });
  b.pop();
}
/** Low-cost door wreath. */
export function miniWreath(b: Builder, x: number, y: number, z: number, r = 0.4) {
  b.torus(r, r * 0.34, C.pine, { x, y, z, segs: 8, sides: 3, snow: 0.4 });
  b.box(0.22, 0.24, 0.1, C.red, { x, y: y - r - 0.12, z: z + 0.08, snow: 0, mat: 'cloth' });
  b.bulb(x - r, y, z + 0.18, WARM_BULBS[0], 0.3, 0.2).bulb(x + r * 0.7, y + r * 0.7, z + 0.18, WARM_BULBS[1], 0.3, 0.2);
}
function door(b: Builder, x: number, y: number, z: number, color: number, trim: number, ry = 0, wreathed = true) {
  b.push(x, y, z, ry).box(1.66, 2.68, 0.14, trim, { snow: 0 }).box(1.2, 2.4, 0.2, color, { snow: 0, mat: 'wood' });
  card(b, 0, 0.2, 0.11, 0, 0.84, 0.72, shade(color, 0.6)); b.sphere(0.07, C.gold, { x: 0.46, y: 1.1, z: 0.14, detail: 0, snow: 0 });
  if (wreathed) miniWreath(b, 0, 1.65, 0.17, 0.3);
  b.pop();
}
/** Lantern beside a door that really lights the porch around it. (x,y,z) on the wall; `deck` = floor height. */
function porchLight(b: Builder, x: number, y: number, z: number, deck: number, strength = 0.42) {
  b.box(0.2, 0.34, 0.2, C.candle, { x, y, z: z + 0.16, glow: 0.8 }).cone(0.2, 0.16, 4, C.ink, { x, y: y + 0.34, z: z + 0.16, ry: Math.PI / 4, snow: 0 });
  b.bulb(x, y + 0.17, z + 0.3, C.candle, 1.7, 0).pool(x, z + 1.3, 2.9, C.amber, strength, deck + 0.02);
}
function steps(b: Builder, x: number, z: number, w: number, top: number, n = 3, color: number = 0x76787c) {
  for (let i = 0; i < n; i++) b.box(w, (top * (n - i)) / (n + 0.4), 0.55, color, { x, z: z + 0.27 + i * 0.55, snow: 0.55 });
}
function chimney(b: Builder, x: number, y: number, z: number, h: number, color: number = C.brick, mat: Surf = 'brick') {
  b.box(0.95, h, 0.95, color, { x, y, z, snow: 0, mat }).box(1.18, 0.22, 1.18, shade(color, 0.75), { x, y: y + h, z, mat }).cyl(0.2, 0.22, 0.4, 6, 0x6a4a3c, { x, y: y + h + 0.2, z, snow: 0.3 });
}
/** Plumbing vent on the back slope. */
const vent = (b: Builder, x: number, y: number, z: number) => b.cyl(0.11, 0.11, 0.8, 5, 0x55585c, { x, y, z, snow: 0.6, mat: 'metal' });
/** A few icicles of uneven length under an eave running along x. */
function icicles(b: Builder, rng: Rng, x0: number, x1: number, y: number, z: number, n: number) {
  for (let i = 0; i < n; i++) b.cone(0.05, rng.range(0.25, 0.7), 3, 0xa9bccd, { x: x0 + (x1 - x0) * rng(), y, z, rx: Math.PI, snow: 0, mat: 'gloss' });
}
/** Small evergreen in a tub, lit. */
export function tubTree(b: Builder, x: number, y: number, z: number, h: number, bulbs: readonly number[]) {
  b.box(0.62, 0.5, 0.62, 0x5b3a28, { x, y, z, snow: 0, mat: 'wood' }).cone(0.72, h * 0.66, 7, 0x3a6a4c, { x, y: y + 0.42, z, snow: 0.4, mat: 'needles', smooth: true }).cone(0.5, h * 0.62, 7, 0x45785a, { x, y: y + 0.45 + h * 0.4, z, snow: 0.5, mat: 'needles', smooth: true });
  for (let i = 0; i < 9; i++) { const t = i / 9, a = i * 2.4 + 0.5, r = 0.72 * (1 - t) + 0.08; b.bulb(x + Math.cos(a) * r, y + 0.62 + t * h, z + Math.sin(a) * r, bulbs[i % bulbs.length], 0.36, 0.25); }
}
const FIR = new THREE.ShapeGeometry(new THREE.Shape(([[-0.62, 0], [0.62, 0], [0.3, 0.5], [0.46, 0.5], [0.18, 0.98], [0.3, 0.98], [0, 1.5], [-0.3, 0.98], [-0.18, 0.98], [-0.46, 0.5], [-0.3, 0.5]] as const).map(([x, y]) => new THREE.Vector2(x, y))));
/** Christmas tree glimpsed through a front window. */
function windowTree(b: Builder, x: number, y: number, z: number, s: number) {
  b.mesh(FIR, 0x16301f, { x, y, z, s, snow: 0, mat: 'needles' });
  for (const [dx, dy, r] of [[-0.3, 0.2, 0], [0.25, 0.3, 1], [-0.05, 0.62, 0], [0.12, 0.95, 0], [-0.12, 0.98, 1]] as const) b.bulb(x + dx * s, y + dy * s, z + 0.1, r ? 0xff5a3a : WARM_BULBS[0], 0.3, 0.3);
  b.bulb(x, y + 1.5 * s, z + 0.1, C.candle, 0.5, 0.1);
}

/** up = how likely a window is lit; lamp = porch light on. */
interface Look { wall: number; roof: number; trim: number; door: number; scheme: readonly number[]; f: number; up: number; lamp: boolean }
const strandOf = (k: Look) => ({ gap: 0.6, size: 0.5, twinkle: k.scheme === BULBS ? 0.4 : 0.22 });

/* ------------ the four house types ------------ */

/** L-plan folk Victorian: steep crossed gables, bay with paired windows, spindle porch tucked in the notch. */
function cottage(b: Builder, rng: Rng, k: Look) {
  const F = 0.8, top = 3.95, wh = top - F, gableCol = shade(k.wall, 0.8), L = strandOf(k);
  b.box(8.4, F, 4.3, FOOTING, { z: -2.8, snow: 0, mat: 'brick' }).box(3.8, F, 3.5, FOOTING, { x: -2.4, z: 1.2, snow: 0, mat: 'brick' });
  b.box(8.8, wh, 4.6, k.wall, { y: F, z: -2.8, mat: 'siding' }).box(4, wh, 3.8, k.wall, { x: -2.4, y: F, z: 1.2, mat: 'siding' });
  // corner boards
  for (const x of [-4.32, -0.48]) card(b, x, F, 3.13, 0, 0.18, wh, k.trim);
  card(b, 4.43, F, -0.6, Math.PI / 2, 0.18, wh, k.trim);
  const main: RoofOpts = { y: top, z: -2.8, span: 4.6, len: 8.8, rise: 2.45, side: true, color: k.roof, trim: k.trim, fill: gableCol };
  const wing: RoofOpts = { x: -2.4, y: top, z: 0.3, span: 4, len: 5.6, rise: 2.35, color: k.roof, trim: k.trim, fill: gableCol };
  gableRoof(b, main); gableRoof(b, wing);
  // attic light and collar tie
  b.box(0.86, 1.05, 0.08, k.trim, { x: -2.4, y: top + 0.3, z: 3.12, snow: 0 }).pane(0.66, 0.85, k.up > 0.5 ? C.amber : GLASS, { x: -2.4, y: top + 0.4, z: 3.18, glow: k.up > 0.5 ? 0.34 : 0 });
  b.box(1.7, 0.12, 0.1, k.trim, { x: -2.4, y: top + 1.52, z: 3.6, snow: 0.8 });
  // tall paired windows in the wing
  sash(b, rng, -3.25, 1.5, 3.1, 0, 0.95, 1.85, k.trim, { lit: k.up }); sash(b, rng, -1.55, 1.5, 3.1, 0, 0.95, 1.85, k.trim, { lit: k.up });
  // porch
  b.box(5, 0.2, 3, 0x6d5140, { x: 2.1, y: F - 0.2, z: 0.95, mat: 'wood', snow: 0.12 }).box(5, F - 0.24, 0.1, shade(k.trim, 0.55), { x: 2.1, z: 2.3, snow: 0, mat: 'wood' });
  b.pushR(2.15, 3.72, 0.98, 0.16, 0, 0).box(5.3, 0.16, 3.5, k.roof, { snow: 0, mat: 'shingle' }).box(5.05, 0.17, 3.15, C.snow, { y: 0.16, z: -0.08 }).pop();
  b.box(5, 0.3, 0.14, k.trim, { x: 2.1, y: 3.12, z: 2.32, snow: 0 });
  for (const x of [-0.2, 2.75, 4.4]) b.box(0.2, 2.34, 0.2, k.trim, { x, y: F, z: 2.32, snow: 0 });
  b.box(1.5, 0.1, 0.1, k.trim, { x: 3.58, y: 1.62, z: 2.32, snow: 1 }); for (let i = 0; i < 5; i++) card(b, 3.0 + i * 0.29, F, 2.35, 0, 0.07, 0.84, k.trim);
  steps(b, 1.2, 2.45, 2, F);
  door(b, 1.2, F, -0.5, k.door, k.trim); sash(b, rng, 3.3, 1.5, -0.5, 0, 1.1, 1.6, k.trim, { lit: k.up });
  sash(b, rng, 4.4, 1.5, -2.8, Math.PI / 2, 1.2, 1.6, k.trim, { lit: k.up * 0.7 }); sash(b, rng, -2.2, 1.5, -5.1, Math.PI, 1.3, 1.5, k.trim, { lit: k.up * 0.7 }); sash(b, rng, 1.8, 1.5, -5.1, Math.PI, 1.3, 1.5, k.trim, { lit: k.up * 0.6 });
  chimney(b, 1.7, 5, -2.8, 2.1); vent(b, -2.6, 5.1, -3.9);
  if (k.lamp) porchLight(b, 2.35, 2.35, -0.5, F);
  icicles(b, rng, -0.2, 4.6, 3.42, 2.72, 4);
  if (rng() < k.f) { const [l, p, r] = rake(wing); b.lights(l, p, k.scheme, L).lights(p, r, k.scheme, L); }
  if (rng() < k.f * 1.3) b.lights([-0.3, 3.36, 2.75], [4.75, 3.36, 2.75], k.scheme, L);
  if (rng() < k.f * 0.35) b.lights([-4.6, 6.75, -2.8], [4.7, 6.75, -2.8], k.scheme, { ...L, gap: 0.75 });
  if (rng() < k.f * 0.8) tubTree(b, 3.9, F, 1.6, 1.7, k.scheme);
}

/** Shotgun: one room wide, tin roof, battens, old paint and a front porch with a story. */
function shotgun(b: Builder, rng: Rng, k: Look) {
  const F = 0.8, top = 4, wh = top - F, w = 6, tin = 0x565d61, L = strandOf(k);
  b.box(5.6, F, 7.7, FOOTING, { z: -1.4, snow: 0, mat: 'stone' }).box(w, wh, 8, k.wall, { y: F, z: -1.4, mat: 'siding' });
  for (const x of [-2.92, 2.92]) card(b, x, F, 2.63, 0, 0.18, wh, k.trim);
  card(b, 3.03, F, 2.5, Math.PI / 2, 0.18, wh, k.trim);
  const r: RoofOpts = { y: top, z: -1.4, span: w, len: 8, rise: 2.5, over: 0.5, ends: 0.55, color: tin, trim: k.trim, fill: shade(k.wall, 0.86), mat: 'shingle' };
  gableRoof(b, r);
  // louvred attic vent under the peak
  b.box(1.1, 1.0, 0.08, k.trim, { y: top + 0.45, z: 2.62, snow: 0 }); for (let i = 0; i < 4; i++) card(b, 0, top + 0.55 + i * 0.21, 2.67, 0, 0.86, 0.11, 0x2c2b2b);
  // porch: deck, shed roof, four slim posts
  b.box(6.2, 0.2, 2.7, 0x6d5140, { y: F - 0.2, z: 3.95, mat: 'wood', snow: 0.12 });
  for (const x of [-2.8, 0, 2.8]) b.box(0.45, F - 0.2, 0.45, C.brick, { x, z: 4.9, snow: 0 });
  b.pushR(0, 3.55, 4, 0.2, 0, 0).box(6.9, 0.12, 3.1, tin, { snow: 0, mat: 'metal' }).box(6.55, 0.17, 2.75, C.snow, { y: 0.12, z: -0.1 }).pop();
  for (const x of [-2.85, -1, 1, 2.85]) b.box(0.18, 2.42, 0.18, k.trim, { x, y: F, z: 5.05, snow: 0 });
  b.box(6.1, 0.2, 0.12, k.trim, { y: 3.06, z: 5.05, snow: 0 });
  for (const s of [-1, 1]) { b.box(1.7, 0.1, 0.12, k.trim, { x: s * 1.95, y: 1.66, z: 5.05, snow: 1 }); for (let i = 0; i < 5; i++) card(b, s * 1.95 + (i - 2) * 0.32, F, 5.07, 0, 0.07, 0.88, k.trim); }
  steps(b, 0, 5.28, 1.8, F, 2);
  door(b, 0.95, F, 2.6, k.door, k.trim); sash(b, rng, -1.4, 1.5, 2.6, 0, 1.3, 1.65, k.trim, { lit: k.up });
  if (k.up > 0.5 && rng() < 0.6) windowTree(b, -1.4, 1.52, 2.7, 0.9);
  sash(b, rng, 3, 1.6, 0.6, Math.PI / 2, 1.1, 1.5, k.trim, { lit: k.up * 0.8 }); sash(b, rng, 3, 1.6, -3, Math.PI / 2, 1.1, 1.5, k.trim, { lit: k.up * 0.6 });
  sash(b, rng, -1, 1.5, -5.4, Math.PI, 1.2, 1.4, k.trim, { lit: k.up * 0.7 }); door(b, 1.5, F, -5.4, shade(k.door, 0.8), k.trim, Math.PI, false);
  // stove pipe with a hat
  b.cyl(0.18, 0.18, 1.9, 7, 0x55585c, { x: 1.5, y: 5.2, z: -3, snow: 0, mat: 'metal' }).cone(0.36, 0.26, 7, 0x55585c, { x: 1.5, y: 7.1, z: -3, mat: 'metal' });
  if (k.lamp) porchLight(b, 2.05, 2.35, 2.6, F);
  icicles(b, rng, -3, 3, 3.18, 5.5, 4);
  if (rng() < k.f) { const [l, p, q] = rake(r); b.lights(l, p, k.scheme, L).lights(p, q, k.scheme, L); }
  if (rng() < k.f * 1.4) for (const s of [-1, 0, 1]) b.lights([s * 1.95 - 0.95, 3.25, 5.3], [s * 1.95 + 0.95, 3.25, 5.3], k.scheme, { ...L, gap: 0.42, sag: 0.38 });
  if (rng() < k.f * 0.35) b.lights([3.5, 3.6, -5.6], [3.5, 3.6, 2.9], k.scheme, { ...L, gap: 0.7 });
}

/** Craftsman bungalow: low, wide nested gables, tapered pillars on fieldstone, exposed brackets, stone chimney. */
function craftsman(b: Builder, rng: Rng, k: Look) {
  const F = 0.75, top = 3.8, wh = top - F, stone = 0x958674, stone2 = 0x6e655b, L = strandOf(k);
  b.box(8.5, F, 7, stone2, { z: -1.7, snow: 0, mat: 'stone' }).box(8.4, wh, 6.8, k.wall, { y: F, z: -1.7, mat: 'siding' });
  const main: RoofOpts = { y: top, z: -1.7, span: 8.4, len: 6.8, rise: 2.7, over: 0.8, ends: 0.7, color: k.roof, trim: k.trim, fill: shade(k.wall, 0.8), mat: 'shingle' };
  const front: RoofOpts = { x: 0.9, y: 3.75, z: 2.9, span: 6.2, len: 3, rise: 1.75, over: 0.7, ends: 0.5, color: k.roof, trim: k.trim, fill: shade(k.wall, 0.72), mat: 'shingle' };
  gableRoof(b, main); gableRoof(b, front);
  // attic windows and knee brackets
  b.box(2.1, 0.72, 0.08, k.trim, { x: 0.9, y: 5.44, z: 1.72, snow: 0.6 }); for (const s of [-1, 0, 1]) b.pane(0.58, 0.54, k.up > 0.5 ? C.amber : GLASS, { x: 0.9 + s * 0.64, y: 5.52, z: 1.78, glow: k.up > 0.5 ? 0.3 : 0 });
  for (const x of [-2.6, 0, 2.6]) b.box(0.2, 0.46, 0.5, 0x5d4333, { x: 0.9 + x, y: 3.6 + (x ? 0 : 1.2), z: 4.6, snow: 0, mat: 'wood' });
  // deep porch
  b.box(6.6, F, 3, stone, { x: 0.9, z: 3.1, mat: 'stone', snow: 0.15 }).box(6.4, 0.3, 0.26, k.trim, { x: 0.9, y: 3.45, z: 4.3, snow: 0 });
  for (const x of [-1.95, 3.75]) b.box(1.1, 1.5, 1.0, stone, { x, y: 0.3, z: 4.15, mat: 'stone' }).loft([[x - 0.38, 1.8, 4.48], [x + 0.38, 1.8, 4.48], [x + 0.38, 1.8, 3.78], [x - 0.38, 1.8, 3.78]], [[x - 0.24, 3.5, 4.34], [x + 0.24, 3.5, 4.34], [x + 0.24, 3.5, 3.92], [x - 0.24, 3.5, 3.92]], k.trim, { cap: false, snow: 0 });
  b.box(2.1, 0.12, 0.2, k.trim, { x: 2.3, y: 1.6, z: 4.3, snow: 1 }); for (let i = 0; i < 6; i++) card(b, 1.5 + i * 0.32, F, 4.33, 0, 0.16, 0.86, k.trim);
  steps(b, -0.1, 4.6, 2.2, F, 2, stone2);
  door(b, 0.1, F, 1.7, k.door, k.trim); sash(b, rng, 2.6, 1.45, 1.7, 0, 2, 1.6, k.trim, { lit: k.up });
  if (k.up > 0.5 && rng() < 0.7) windowTree(b, 3.0, 1.47, 1.8, 0.9);
  sash(b, rng, -3, 1.45, 1.7, 0, 1.3, 1.6, k.trim, { lit: k.up * 0.8 }); sash(b, rng, 4.2, 1.45, -3.5, Math.PI / 2, 1.5, 1.5, k.trim, { lit: k.up * 0.7 });
  sash(b, rng, -1.8, 1.45, -5.1, Math.PI, 1.6, 1.4, k.trim, { lit: k.up * 0.7 }); sash(b, rng, 2, 1.45, -5.1, Math.PI, 1.2, 1.4, k.trim, { lit: k.up * 0.5 });
  // fieldstone chimney climbing the east wall
  b.box(0.8, 3.4, 1.6, stone, { x: 4.6, z: -0.9, mat: 'stone' }).box(0.72, 3.6, 1.05, stone, { x: 4.55, y: 3.4, z: -0.9, mat: 'stone' }).box(0.94, 0.22, 1.28, stone2, { x: 4.55, y: 7, z: -0.9, mat: 'stone' });
  vent(b, -2.6, 4.9, -3);
  if (k.lamp) porchLight(b, 1.2, 2.35, 1.7, F, 0.46);
  const [l, p, q] = rake(front), [ml, mp, mr] = rake(main);
  if (rng() < k.f * 1.3) b.lights(l, p, k.scheme, L).lights(p, q, k.scheme, L);
  if (rng() < k.f * 0.6) b.lights(ml, mp, k.scheme, { ...L, gap: 0.7 }).lights(mp, mr, k.scheme, { ...L, gap: 0.7 });
  if (rng() < k.f * 0.7) tubTree(b, -1.1, F, 3.7, 1.5, k.scheme);
}

/** Skinny new-build: warm grey, cedar or pale stucco two-storey volume, contrasting entry box with a roof deck, very tasteful lights. */
function modern(b: Builder, rng: Rng, k: Look) {
  const boards = rng.chance(0.5), timber = boards && !(k.wall & 1), asleep = k.up < 0.5;
  const wall = timber ? 0xc09c76 : boards ? 0xb9b1a3 : 0xcfc6b4, entry = timber ? 0xcbc2b0 : 0x946644, frame = 0x4a4a4a, win = asleep ? 0xd0c8b8 : frame, skin: Surf = boards ? 'siding' : 'plaster', L = { gap: 0.5, size: 0.45, twinkle: 0.15 };
  b.box(8.6, 0.4, 8.4, 0x76787c, { z: -1, snow: 0.6 });
  b.box(5, 6.2, 8, wall, { x: -1.7, y: 0.4, z: -1.2, mat: skin });
  // mono-pitch roof with a deep eave
  b.loft([[-4.2, 6.6, 2.8], [0.8, 6.6, 2.8], [0.8, 6.6, -5.2], [-4.2, 6.6, -5.2]], [[-4.2, 7.6, 2.8], [0.8, 7.6, 2.8], [0.8, 6.65, -5.2], [-4.2, 6.65, -5.2]], wall, { cap: false, mat: skin });
  b.pushR(-1.7, 7.12, -1.15, -0.118, 0, 0).box(5.7, 0.22, 9, frame, { snow: 0, mat: 'metal' }).box(5.35, 0.2, 8.6, C.snow, { y: 0.22 }).pop();
  // entry volume and deck
  b.box(3.4, 3.3, 6.2, entry, { x: 2.4, y: 0.4, z: -1.3, mat: timber ? 'plaster' : 'wood' }).box(3.7, 0.24, 6.6, frame, { x: 2.45, y: 3.7, z: -1.25 });
  for (const [x, z, w, d] of [[2.4, 1.95, 3.5, 0.06], [4.2, -1.25, 0.06, 6.4]] as const) b.box(w, 0.08, d, frame, { x, y: 4.85, z, snow: 1 }).box(w, 0.05, d, frame, { x, y: 4.4, z, snow: 0 });
  for (const [x, z] of [[0.95, 1.95], [4.2, 1.95], [4.2, -1.2], [4.2, -4.4]]) b.box(0.08, 1, 0.08, frame, { x, y: 3.95, z, snow: 0 });
  // cantilevered canopy, recessed glowing entry
  b.box(3, 0.18, 1.6, frame, { x: 2.4, y: 3.05, z: 2.5 }).box(1.35, 2.5, 0.14, k.door, { x: 1.7, y: 0.4, z: 1.86, snow: 0, mat: 'wood' });
  b.pane(0.8, 2.3, k.up > 0.5 ? C.amber : GLASS, { x: 3.05, y: 0.55, z: 1.86, glow: k.up > 0.5 ? 0.45 : 0 });
  miniWreath(b, 1.7, 2, 1.96, 0.34);
  steps(b, 2, 3.2, 3, 0.4, 1);
  // big picture windows
  sash(b, rng, -1.7, 1, 2.8, 0, 3.4, 2, win, { lit: k.up }); sash(b, rng, -2.6, 4.3, 2.8, 0, 1.7, 2, win, { lit: k.up * 0.7 }); sash(b, rng, -0.35, 4.3, 2.8, 0, 1.2, 2, win, { lit: k.up * 0.6 });
  if (k.up > 0.5) windowTree(b, -2.6, 1.02, 2.9, 1.15);
  sash(b, rng, 0.8, 4.7, -2.4, Math.PI / 2, 2.2, 1.2, win, { lit: k.up * 0.7 });
  sash(b, rng, -1.7, 1, -5.2, Math.PI, 2.6, 1.8, win, { lit: k.up * 0.8 }); sash(b, rng, -1.7, 4.3, -5.2, Math.PI, 1.8, 1.4, win, { lit: k.up * 0.5 });
  // the canopy lamp stays on all night, turned down once everyone is in bed
  b.box(0.3, 0.06, 0.3, C.candle, { x: 2.4, y: 3.0, z: 2.5, glow: asleep ? 0.45 : 0.8 }).bulb(2.4, 2.9, 2.7, C.candle, asleep ? 1 : 1.5, 0).pool(2.4, 2.9, 2.9, C.amber, asleep ? 0.26 : 0.42, 0.42);
  if (rng() < k.f * 1.2) { b.lights([-4.5, 7.55, 3.4], [1.1, 7.55, 3.4], WARM_BULBS, L); b.lights([0.95, 5.05, 2.05], [4.25, 5.05, 2.05], WARM_BULBS, L).lights([4.3, 5.05, 2], [4.3, 5.05, -4.4], WARM_BULBS, L); }
  if (rng() < k.f * 1.2) tubTree(b, 2.7, 4, -0.6, 2.3, WARM_BULBS);
}

const TYPES: Record<HouseStyle, (b: Builder, rng: Rng, k: Look) => void> = { cottage, shotgun, craftsman, modern };
/**
 * East Austin house, front facing +z, footprint within about 10 x 11 including porch, ~7 tall. Origin = centre of lot building.
 * Stamp cost: < 800 triangles.
 */
export function house(b: Builder, rng: Rng, o: HouseOpts = {}) {
  const style = o.style ?? rng.pick(['cottage', 'cottage', 'shotgun', 'craftsman', 'craftsman', 'modern'] as const);
  const wall = o.color ?? rng.pick(BUNGALOW), f = o.festive ?? 0.7;
  TYPES[style](b, rng, {
    wall, roof: o.roof ?? rng.pick(ROOFS), trim: TRIM, door: rng.pick(DOORS), scheme: rng.pick(SCHEMES),
    f: o.asleep ? f * 0.25 : f, up: o.asleep ? 0.08 : 0.86, lamp: !o.asleep || rng.chance(0.5),
  });
}
