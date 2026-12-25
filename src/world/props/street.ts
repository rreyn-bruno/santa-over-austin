import * as THREE from 'three';
import type { Builder, Color, P } from '../../kit/Builder';
import { C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../../kit/shaders';
import { FONT_DISPLAY, FONT_SIGN, fitText } from '../../kit/signs';

type V2 = [number, number];
type V3 = [number, number, number];
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
const IRON = 0x1c2a28, WIRE = 0x14161c;
/** Blend two hex colours. */
export function blend(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t) << s;
  return ch(16) | ch(8) | ch(0);
}
/** Paint and cloth as they look outdoors: a little greyer and darker than the catalogue. */
const worn = (c: number, t = 0.28) => blend(c, 0x2a2c30, t);
/**
 * An unseen lamp: adds real light to the baked light map at (x, y, z) without drawing anything. Use it for floodlights
 * tucked behind parapets and for any height a ground pool cannot reach. r = reach.
 */
export function light(b: Builder, x: number, y: number, z: number, r: number, color: number, k = 0.4) { b.pool(x, z, r, color, k, y - 3.2, 0.001); }

/* ------------------------------------------------ street furniture ------------------------------------------------ */

/** Cast-iron street lamp with a four-sided glass lantern, a wreath and a tight pool of light. */
export function lamp(b: Builder, x: number, z: number, o: { h?: number; color?: number; ry?: number; wreath?: boolean } = {}) {
  const h = o.h ?? 5.5, col = o.color ?? C.amber, iron: P = { mat: 'plain', snow: 0, smooth: true }, sq = Math.PI / 4;
  b.push(x, 0, z, o.ry ?? 0);
  // stepped foot, slim tapering post with a collar, cradle
  b.cyl(0.3, 0.36, 0.2, 8, IRON, { mat: 'plain', snow: 0.8 }).cyl(0.11, 0.25, 0.8, 8, IRON, { ...iron, y: 0.2 }).cyl(0.065, 0.1, h - 1.1, 6, IRON, { ...iron, y: 1 });
  b.cyl(0.24, 0.07, 0.3, 4, IRON, { y: h - 0.26, ry: sq, mat: 'plain', snow: 0 });
  // lantern: glass that is hottest near the flame, four glazing bars, vented roof with snow on it
  b.cyl(0.4, 0.25, 0.68, 4, (_x, y) => (y < 0.4 ? blend(col, 0xfff3da, 0.55) : blend(col, 0x5a3214, 0.35)), { y: h + 0.04, ry: sq, glow: 0.5, snow: 0, mat: 'plain' });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + sq, c = Math.cos(a), k = Math.sin(a); b.rod([c * 0.26, h, k * 0.26], [c * 0.42, h + 0.74, k * 0.42], 0.03, IRON, { sides: 3, snow: 0, mat: 'plain' }); }
  b.cyl(0.15, 0.52, 0.3, 4, IRON, { y: h + 0.72, ry: sq, mat: 'plain', snow: 1 }).cone(0.13, 0.34, 4, IRON, { y: h + 1.02, ry: sq, mat: 'plain', snow: 0.4 });
  b.bulb(0, h + 0.34, 0, col, 1.5, 0).halo(0, h + 0.34, 0, col, 4.2, 0.17).pool(0, 0, 4.9, col, 0.4);
  if (o.wreath !== false) wreath(b, 0, h * 0.72, 0.16, 0.44, 0);
  b.pop();
}
/** Evergreen wreath with red bow, centred at (x,y,z), facing +z before ry. */
export function wreath(b: Builder, x: number, y: number, z: number, r: number, ry = 0) {
  b.push(x, y, z, ry).torus(r, r * 0.27, C.pine, { segs: 14, sides: 5, snow: 0.8, mat: 'needles', smooth: true });
  b.push(0, -r * 0.9, r * 0.3);
  const silk: P = { mat: 'cloth', snow: 0, smooth: true };
  for (const s of [-1, 1]) {
    b.cone(r * 0.2, r * 0.5, 5, C.red, { ...silk, x: s * r * 0.45, y: r * 0.04, rz: s * Math.PI / 2, sz: 0.55 }); // bow loops
    b.box(r * 0.13, r * 0.66, r * 0.04, C.berry, { x: s * r * 0.15, y: -r * 0.66, rz: s * 0.24, snow: 0, mat: 'cloth' }); // tails
  }
  b.pop();
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.1; if (i !== 4) b.bulb(Math.cos(a) * r, Math.sin(a) * r, r * 0.34, WARM_BULBS[i % 3], Math.max(0.26, r * 0.36), 0.4); }
  b.pop();
}
/** Evergreen swag with lights between two points. */
export function garland(b: Builder, p: V3, q: V3, sag = 0.5, bulbs: readonly number[] = WARM_BULBS) {
  const n = Math.max(3, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / 0.85));
  let a = p;
  for (let i = 1; i <= n; i++) {
    const t = i / n, c: V3 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * 4 * t * (1 - t), p[2] + (q[2] - p[2]) * t];
    b.rod(a, c, i % 2 ? 0.2 : 0.16, i % 2 ? C.pine : C.pineDark, { r2: i % 2 ? 0.15 : 0.19, snow: 0.8, sides: 5, mat: 'needles', smooth: true }); a = c;
  }
  b.lights([p[0], p[1] - 0.06, p[2] + 0.12], [q[0], q[1] - 0.06, q[2] + 0.12], bulbs, { sag, gap: 0.75, size: 0.5, twinkle: 0.4 });
}
/** Wrapped present sitting at y. */
export function gift(b: Builder, x: number, y: number, z: number, s: number, color: number = C.red, ribbon: number = C.gold, ry = 0) {
  const paper = worn(color, 0.12), silk: P = { mat: 'cloth', snow: 0 };
  b.push(x, y, z, ry, s).box(0.94, 0.62, 0.94, paper, { snow: 0, mat: 'plain' }).box(1.02, 0.18, 1.02, paper, { y: 0.61, snow: 0.45, mat: 'plain' });
  b.box(1.04, 0.8, 0.16, ribbon, silk).box(0.16, 0.8, 1.04, ribbon, silk);
  for (const k of [-1, 1]) b.torus(0.17, 0.05, ribbon, { ...silk, x: k * 0.17, y: 0.93, rz: k * 0.5, ry: k * 0.3, segs: 9, sides: 4, smooth: true });
  b.sphere(0.09, ribbon, { ...silk, y: 0.87, detail: 0 }).pop();
}
/** Painted wooden cane with stripes that wind round it; the hook opens toward local +x. */
export function candyCane(b: Builder, x: number, z: number, h = 2, ry = 0) {
  const r = h * 0.052, R = h * 0.16, up = h - R - r, S = 6, rows = 26, along = up + Math.PI * 1.1 * R;
  const at = (k: number, i: number): V3 => {
    const d = (k / rows) * along, a = (i / S) * Math.PI * 2, c = Math.cos(a) * r, w = Math.sin(a) * r;
    if (d < up) return [c, d, w];
    const t = Math.PI - (d - up) / R; return [R + Math.cos(t) * (R - c), up + Math.sin(t) * (R - c), w];
  };
  const tri: [number[], number[]] = [[], []];
  for (let k = 0; k < rows; k++) for (let i = 0; i < S; i++) {
    const p = at(k, i), q = at(k, i + 1), u = at(k + 1, i), v = at(k + 1, i + 1);
    tri[(k + i) % 6 < 3 ? 0 : 1].push(...p, ...u, ...q); tri[(k + i + 1) % 6 < 3 ? 0 : 1].push(...q, ...u, ...v);
  }
  b.push(x, 0, z, ry);
  tri.forEach((t, i) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals();
    b.mesh(g, i ? 0xd8d2c4 : C.red, { snow: 0.7, mat: 'plain' }); g.dispose();
  });
  b.pop();
}
/** Snowman; hat 'cowboy' wears a Stetson. */
export function snowman(b: Builder, x: number, z: number, s = 1, o: { hat?: 'cowboy' | 'top'; ry?: number } = {}) {
  const pack: P = { snow: 1, smooth: true, mat: 'plain', glow: 0.1 }, coal: P = { detail: 0, snow: 0, mat: 'plain' } as P, S = 0xe4ebf5, wool: P = { mat: 'cloth', snow: 0, smooth: true };
  b.push(x, 0, z, o.ry ?? 0, s);
  // hand-rolled: never quite round, never quite straight, a ruff of loose snow at the foot
  b.sphere(0.94, S, { ...pack, y: 0.7, sy: 0.86, sx: 1.05 }).sphere(0.67, S, { ...pack, x: 0.05, y: 1.83, sx: 1.04, detail: 0 }).sphere(0.46, S, { ...pack, x: -0.02, y: 2.74, sy: 0.95 }).cyl(0.75, 1.25, 0.2, 16, S, { ...pack, y: -0.02 });
  b.cone(0.075, 0.5, 6, 0xc26a2c, { y: 2.72, z: 0.4, rx: Math.PI / 2 + 0.1, snow: 0, smooth: true, mat: 'plain' });
  for (const k of [-1, 1]) {
    b.sphere(0.062, C.ink, { ...coal, x: k * 0.16, y: 2.87, z: 0.4 });
    b.rod([k * 0.55, 1.98, 0], [k * 1.3, 2.5 + k * 0.06, 0.15], 0.04, C.bark, { r2: 0.025, sides: 4, snow: 0.6 }).rod([k * 1.05, 2.34, 0.1], [k * 1.4, 2.3, 0.3], 0.025, C.bark, { sides: 3, snow: 0 });
    b.sphere(0.04, C.ink, { ...coal, x: k * 0.11, y: 2.54, z: 0.42 });
  }
  b.sphere(0.04, C.ink, { ...coal, y: 2.51, z: 0.44 });
  for (const y of [1.62, 1.96]) b.sphere(0.065, C.ink, { ...coal, x: 0.05, y, z: y < 1.8 ? 0.63 : 0.65 });
  b.torus(0.41, 0.11, C.berry, { ...wool, y: 2.35, rx: Math.PI / 2, segs: 12, sides: 5 }).box(0.22, 0.78, 0.07, C.berry, { x: 0.27, y: 1.58, z: 0.6, rz: 0.12, rx: -0.12, snow: 0, mat: 'cloth' });
  if (o.hat === 'cowboy') stetson(b, 0, 3.02, 0, 0.6, 0x6b4a30, 0x3a1c18, { snow: 0.8 });
  else b.cyl(0.6, 0.6, 0.06, 12, C.ink, { y: 3.06, mat: 'cloth' }).cyl(0.41, 0.37, 0.62, 12, C.ink, { y: 3.12, mat: 'cloth' }).cyl(0.395, 0.38, 0.12, 12, C.berry, { y: 3.15, snow: 0, mat: 'cloth' });
  b.pop();
}
/** Parked car facing +-x: dark glass, lamps off, a night's snow on the roof and bonnet. */
export function car(b: Builder, x: number, z: number, ry: number, color: number, o: { tree?: boolean; rng?: Rng } = {}) {
  const wagon = o.rng ? o.rng() < 0.4 : false, k = wagon ? 0.5 : 0, paint = worn(color, 0.05), P0: P = { mat: 'gloss' };
  const arch = (cx: number): V2[] => [0, 1, 2, 3, 4].map((i): V2 => { const a = Math.PI - (i * Math.PI) / 4; return [cx + Math.cos(a) * 0.5, 0.4 + Math.sin(a) * 0.46]; });
  b.push(x, 0, z, ry);
  // lower body with real wheel arches, then a narrower shoulder line
  b.extrude([[-2.12, 0.36], ...arch(-1.3), ...arch(1.3), [2.12, 0.36], [2.2, 0.62], [2.14, 0.86], [-2.16, 0.9], [-2.2, 0.62]], 1.8, paint, { ...P0, snow: 0 });
  b.loft([[-2.16, 0.88, 0.9], [2.14, 0.84, 0.9], [2.14, 0.84, -0.9], [-2.16, 0.88, -0.9]], [[-2.02, 1.14, 0.8], [1.96, 1.02, 0.8], [1.96, 1.02, -0.8], [-2.02, 1.14, -0.8]], paint, { ...P0, snow: 0.95 });
  // glasshouse leaning inward on every side, pillars, roof under snow
  const lo = 1.08, hi = 1.62, x0 = -1.7 - k * 0.6, x1 = 1.12, u0 = -1.12 - k, u1 = 0.36;
  b.loft([[x0, lo, 0.78], [x1, lo, 0.78], [x1, lo, -0.78], [x0, lo, -0.78]], [[u0, hi, 0.6], [u1, hi, 0.6], [u1, hi, -0.6], [u0, hi, -0.6]], 0x0c1016, { ...P0, snow: 0 });
  for (const s of [-1, 1]) for (const [a, c] of [[x0, u0], [x1, u1], [-0.35, -0.35]]) b.rod([a, lo, s * 0.79], [c, hi, s * 0.61], 0.045, paint, { ...P0, sides: 3, snow: 0 });
  b.loft([[u0 - 0.06, hi, 0.65], [u1 + 0.08, hi, 0.65], [u1 + 0.08, hi, -0.65], [u0 - 0.06, hi, -0.65]], [[u0 + 0.12, hi + 0.13, 0.5], [u1 - 0.12, hi + 0.13, 0.5], [u1 - 0.12, hi + 0.13, -0.5], [u0 + 0.12, hi + 0.13, -0.5]], paint, { snow: 1 });
  for (const sx of [-1.3, 1.3]) for (const sz of [-1, 1]) b.cyl(0.38, 0.38, 0.24, 10, 0x101114, { x: sx, y: 0.38, z: sz * 0.76, rx: Math.PI / 2, snow: 0, mat: 'plain' }).cyl(0.2, 0.2, 0.26, 7, 0x7c828a, { x: sx, y: 0.38, z: sz * 0.76 + (sz > 0 ? 0 : -0.02), rx: Math.PI / 2, snow: 0, mat: 'metal' });
  for (const sz of [-0.6, 0.6]) b.box(0.06, 0.17, 0.34, 0xb9c0c8, { x: 2.17, y: 0.66, z: sz, snow: 0, mat: 'gloss' }).box(0.06, 0.15, 0.36, 0x5a1014, { x: -2.18, y: 0.7, z: sz, snow: 0, mat: 'gloss' });
  b.box(0.12, 0.13, 1.76, 0x8b9198, { x: 2.18, y: 0.42, snow: 0.6, mat: 'metal' }).box(0.12, 0.13, 1.76, 0x8b9198, { x: -2.18, y: 0.42, snow: 0.6, mat: 'metal' });
  if (o.tree) {
    // the tree rides trunk-first, tied down with string
    b.push(-0.4, 2.2, 0);
    b.rod([1.3, 0, 0], [2.1, 0, 0], 0.12, C.bark, { snow: 0 });
    for (let i = 0; i < 3; i++) b.rod([1.5 - i * 0.95, 0, 0], [-0.1 - i * 0.95, 0, 0], 0.62 - i * 0.15, i % 2 ? C.pine : C.pineDark, { r2: 0.1, sides: 9, snow: 0.8, mat: 'needles', smooth: true });
    for (const rx of [0.75, -0.35]) b.torus(0.54, 0.03, 0xb8a582, { x: rx, ry: Math.PI / 2, segs: 10, sides: 3, snow: 0 });
    b.pop();
  }
  b.pop();
}

/* ------------------------------------------------ extra shared parts ------------------------------------------------ */

/** Oval cross-section for skin(): centre (x,y,z), half-sizes a (in the xy plane) and b (along z), tilt = angle of `a` from +x. */
export interface Ring { x?: number; y: number; z?: number; a: number; b: number; tilt?: number }
/** Stretch a faceted skin over a run of oval rings: boots, bellies, saddles, animals. */
export function skin(b: Builder, rings: Ring[], sides: number, color: Color, p: P = {}) {
  const v: number[] = [], idx: number[] = [], n = rings.length;
  for (const r of rings) for (let i = 0; i < sides; i++) {
    const f = (i / sides) * Math.PI * 2, u = Math.cos(f) * r.a, t = r.tilt ?? 0;
    v.push((r.x ?? 0) + Math.cos(t) * u, r.y + Math.sin(t) * u, (r.z ?? 0) + Math.sin(f) * r.b);
  }
  for (const r of [rings[0], rings[n - 1]]) v.push(r.x ?? 0, r.y, r.z ?? 0);
  for (let k = 0; k < n - 1; k++) for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, a = k * sides + i, c = k * sides + j, d = a + sides, e = c + sides;
    idx.push(a, d, c, c, d, e);
  }
  for (let i = 0; i < sides; i++) { const j = (i + 1) % sides, s = (n - 1) * sides; idx.push(n * sides, i, j, n * sides + 1, s + j, s + i); }
  // make sure it faces outward whichever way the rings run
  let vol = 0;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, c, d] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3];
    vol += v[a] * (v[c + 1] * v[d + 2] - v[c + 2] * v[d + 1]) + v[a + 1] * (v[c + 2] * v[d] - v[c] * v[d + 2]) + v[a + 2] * (v[c] * v[d + 1] - v[c + 1] * v[d]);
  }
  if (vol < 0) for (let i = 0; i < idx.length; i += 3) { const s = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = s; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
  b.mesh(g, color, p); g.dispose();
}
/** Cowboy hat, brim about 2 x s wide each way; y = brim height. Front faces +z. */
export function stetson(b: Builder, x: number, y: number, z: number, s: number, color: number, band: number, p: P = {}) {
  const n = 16, v: number[] = [];
  const pt = (i: number, r: number, dy: number): V3 => {
    const a = (i / n) * Math.PI * 2, c = Math.cos(a), k = Math.sin(a);
    return [c * r * 1.05, dy + (r > 0.8 ? 0.42 * c * c * c * c - 0.1 * k * k : 0), k * r * (r > 0.8 ? 1.18 : 0.95)];
  };
  for (let i = 0; i < n; i++) for (const [r0, y0, r1, y1] of [[0.5, 0.08, 1.45, 0.08], [1.45, 0.08, 1.45, -0.03], [1.45, -0.03, 0.5, -0.05]]) {
    const A = pt(i, r0, y0), B = pt(i + 1, r0, y0), D = pt(i, r1, y1), E = pt(i + 1, r1, y1);
    v.push(...A, ...E, ...D, ...A, ...B, ...E);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals();
  p = { mat: 'cloth', ...p }; // felt
  b.push(x, y, z, 0, s).mesh(g, color, p); g.dispose();
  skin(b, [{ y: 0, a: 0.62, b: 0.7 }, { y: 0.45, a: 0.6, b: 0.68 }, { y: 0.9, a: 0.46, b: 0.6 }, { y: 1.08, a: 0.3, b: 0.5 }, { y: 0.92, a: 0.1, b: 0.36 }], 12, color, { smooth: true, ...p });
  skin(b, [{ y: 0.06, a: 0.655, b: 0.735 }, { y: 0.27, a: 0.65, b: 0.73 }], 10, band, { ...p, snow: 0 });
  b.pop();
}

/** Outlines in unit space (0..1 tall, centred on x) used for neon tubes, painted signs and cut-outs alike. */
const mirror = (half: V2[]): V2[] => [...half, ...half.slice(1, -1).reverse().map(([x, y]): V2 => [-x, y])];
export const OUTLINES = {
  boot: [[-0.24, 1], [0, 0.93], [0.22, 1], [0.17, 0.72], [0.15, 0.46], [0.26, 0.33], [0.48, 0.24], [0.62, 0.13], [0.6, 0.05], [0.3, 0.05], [0.06, 0.12], [0.02, 0], [-0.22, 0], [-0.24, 0.2], [-0.17, 0.42], [-0.19, 0.72]],
  guitar: mirror([[0, 0], [0.15, 0.01], [0.23, 0.07], [0.25, 0.16], [0.2, 0.26], [0.14, 0.32], [0.16, 0.38], [0.18, 0.44], [0.14, 0.51], [0.04, 0.54], [0.035, 0.84], [0.07, 0.87], [0.07, 0.98], [0, 1]]),
  star: Array.from({ length: 10 }, (_, i): V2 => { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.21 : 0.5; return [Math.cos(a) * r, 0.5 + Math.sin(a) * r]; }),
  cactus: [[-0.11, 0], [-0.11, 0.3], [-0.3, 0.32], [-0.38, 0.42], [-0.38, 0.62], [-0.32, 0.67], [-0.26, 0.62], [-0.26, 0.47], [-0.11, 0.45], [-0.11, 0.92], [0, 1], [0.11, 0.92], [0.11, 0.6], [0.24, 0.62], [0.24, 0.78], [0.3, 0.83], [0.36, 0.78], [0.36, 0.56], [0.28, 0.47], [0.11, 0.45], [0.11, 0]],
  sax: [[-0.439, 0.804], [-0.336, 0.887], [-0.222, 0.955], [-0.119, 0.985], [-0.029, 0.948], [0.017, 0.859], [0.043, 0.724], [0.074, 0.505], [0.107, 0.304], [0.135, 0.217], [0.165, 0.191], [0.194, 0.198], [0.221, 0.238], [0.236, 0.329], [0.23, 0.426], [0.2, 0.508], [0.157, 0.563], [0.623, 0.497], [0.566, 0.452], [0.51, 0.374], [0.464, 0.271], [0.409, 0.132], [0.286, 0.012], [0.105, 0.001], [-0.035, 0.113], [-0.075, 0.276], [-0.074, 0.495], [-0.067, 0.716], [-0.067, 0.841], [-0.081, 0.902], [-0.121, 0.925], [-0.198, 0.905], [-0.304, 0.837], [-0.421, 0.776]],
  bell: mirror([[0, 0.02], [0.08, 0.06], [0.1, 0.13], [0.4, 0.14], [0.38, 0.22], [0.27, 0.34], [0.24, 0.66], [0.15, 0.82], [0.05, 0.88], [0, 1]]),
} satisfies Record<string, V2[]>;
export type OutlineId = keyof typeof OUTLINES;

/** Bent glass tube along [x,y][] in the local xy plane at depth z. */
export function neon(b: Builder, pts: V2[], color: number, o: { s?: number; r?: number; z?: number; x?: number; y?: number; glow?: number; closed?: boolean } = {}) {
  const s = o.s ?? 1, n = o.closed === false ? pts.length - 1 : pts.length, at = (i: number): V3 => [(o.x ?? 0) + pts[i % pts.length][0] * s, (o.y ?? 0) + pts[i % pts.length][1] * s, o.z ?? 0];
  for (let i = 0; i < n; i++) b.rod(at(i), at(i + 1), o.r ?? 0.08, color, { glow: o.glow ?? 0.62, sides: 4, mat: 'plain' });
}
/** Trace an outline into a canvas path; (x, y) = bottom centre in pixels. */
export function traceOutline(g: CanvasRenderingContext2D, id: OutlineId, x: number, y: number, s: number, flip = 1) {
  g.beginPath(); OUTLINES[id].forEach(([a, c], i) => g[i ? 'lineTo' : 'moveTo'](x + a * s * flip, y - c * s)); g.closePath();
}
/** Paint whatever `path` strokes as a glowing glass tube. */
export function neonStroke(g: CanvasRenderingContext2D, color: number, w: number, stroke: () => void) {
  g.lineJoin = g.lineCap = 'round'; g.shadowColor = css(color);
  g.strokeStyle = css(color); g.lineWidth = w; g.shadowBlur = w * 3.2; stroke(); stroke();
  g.shadowBlur = 0; g.strokeStyle = 'rgba(255,250,238,.88)'; g.lineWidth = w * 0.34; stroke();
}
/** One line of neon lettering, centred on x, baseline y. shrunk to fit maxW. */
export function neonText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, px: number, color: number, font = FONT_DISPLAY, weight = '400') {
  let size = px;
  do { g.font = `${weight} ${size}px "${font}", sans-serif`; size -= 2; } while (g.measureText(text).width > maxW && size > 6);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.fillStyle = css(color); g.shadowColor = css(color); g.shadowBlur = size * 0.13; g.fillText(text, x, y); g.fillText(text, x, y);
  g.shadowBlur = 0; g.fillStyle = 'rgba(255,248,234,.2)'; g.save(); g.lineWidth = Math.max(1.5, size * 0.035); g.strokeStyle = css(color); g.fillText(text, x, y); g.strokeText(text, x, y); g.restore();
}

export interface BoardLine { t: string; px: number; y: number; color?: number; font?: 'display' | 'sign'; neon?: boolean; x?: number; maxW?: number }
/** Enamel / wood sign board with one or more fitted lines. Sizes and y are fractions of the board height. */
export function board(b: Builder, key: string, w: number, h: number, bg: number, lines: BoardLine[], p: P & { ppu?: number; both?: boolean; border?: number; radius?: number; back?: number; extra?: (g: CanvasRenderingContext2D, w: number, h: number) => void } = {}) {
  const { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0 } = p, back = p.back ?? 0x2a211c, lit = lines.some((l) => l.neon);
  b.pushR(x, y, z, rx, ry, rz);
  if (back >= 0) b.box(w + 0.24, h + 0.24, 0.24, back, { y: -0.12, z: p.both ? 0 : -0.1, snow: 1, mat: 'wood' });
  const draw = (g: CanvasRenderingContext2D, pw: number, ph: number) => {
    const r = (p.radius ?? 0.12) * ph;
    g.fillStyle = css(worn(bg)); g.fillRect(0, 0, pw, ph);
    // boards, brush marks and a grubby lower edge
    for (let i = 0; i < 26; i++) { const k = Math.abs(Math.sin(i * 12.9 + pw) * 43758.5) % 1; g.fillStyle = i % 2 ? 'rgba(0,0,0,.07)' : 'rgba(255,240,220,.035)'; g.fillRect(0, k * ph, pw, ph * (0.01 + 0.05 * ((k * 17) % 1))); }
    const dirt = g.createLinearGradient(0, 0, 0, ph); dirt.addColorStop(0, 'rgba(255,236,200,.06)'); dirt.addColorStop(0.5, 'rgba(0,0,0,0)'); dirt.addColorStop(1, 'rgba(0,0,0,.32)'); g.fillStyle = dirt; g.fillRect(0, 0, pw, ph);
    if (p.border !== undefined) { g.strokeStyle = css(worn(p.border, 0.2)); g.lineWidth = ph * 0.022; g.beginPath(); g.roundRect(ph * 0.06, ph * 0.06, pw - ph * 0.12, ph * 0.88, r); g.stroke(); }
    p.extra?.(g, pw, ph);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (const l of lines) {
      const font = l.font === 'sign' ? FONT_SIGN : FONT_DISPLAY, wt = l.font === 'sign' ? '700' : '400', mx = (l.maxW ?? 0.9) * pw, lx = (l.x ?? 0.5) * pw;
      if (l.neon) neonText(g, l.t, lx, l.y * ph, mx, l.px * ph, l.color ?? C.cream, font, wt);
      else { g.fillStyle = css(blend(l.color ?? C.cream, 0x6a5a48, 0.12)); g.textAlign = 'center'; fitText(g, l.t, lx, l.y * ph, mx, l.px * ph, font, wt); }
    }
  };
  const q = { glow: (p.glow ?? 0.4) * (lit ? 0.85 : 0.62), ppu: p.ppu ?? 32, z: p.both ? 0.08 : 0.03 };
  b.sign(key, w, h, draw, q);
  if (p.both) b.push(0, 0, 0, Math.PI).sign(key, w, h, draw, q).pop();
  b.pop();
}
/** Chaser bulbs round a w x h frame; origin bottom centre. */
export function bulbFrame(b: Builder, w: number, h: number, z: number, colors: readonly number[] = WARM_BULBS, gap = 0.8, size = 0.5) {
  const c: V3[] = [[-w / 2, 0, z], [w / 2, 0, z], [w / 2, h, z], [-w / 2, h, z]];
  for (let i = 0; i < 4; i++) b.lights(c[i], c[(i + 1) % 4], colors, { gap, size, twinkle: 0.35 });
}
/** Soft coloured haze standing upright (faces +z before ry): neon spill, stage light. Unlike a halo it has no hot centre. */
export function haze(b: Builder, x: number, y: number, z: number, r: number, color: number, strength = 0.4, ry = 0, rh = r) {
  b.pushR(x, y, z, Math.PI / 2, ry, 0).pool(0, 0, r, color, strength * 0.7, 0, rh).pop();
}
/** Wire with evenly spaced bulbs: the classic beer-garden strand. */
export function strand(b: Builder, a: V3, c: V3, colors: readonly number[] = WARM_BULBS, o: { sag?: number; gap?: number; size?: number; twinkle?: number } = {}) {
  const sag = o.sag ?? 0.9, n = 6; let q = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n, k: V3 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t) + 0.08, a[2] + (c[2] - a[2]) * t];
    b.rod(q, k, 0.025, WIRE, { snow: 0, sides: 3 }); q = k;
  }
  b.lights(a, c, colors, { sag, gap: o.gap ?? 1.15, size: (o.size ?? 0.8) * 0.85, twinkle: o.twinkle ?? 0.25 });
}
/** Canvas awning on a wall facing +z; (x,y) = centre of its top edge, wall at z. Woven stripes, iron frame, a dusting of snow. */
export function awning(b: Builder, x: number, y: number, z: number, w: number, depth: number, c1: number, c2: number, drop = 0.9) {
  const n = Math.max(4, Math.round(w / 0.8)), k = w / n, len = Math.hypot(depth, drop), a = Math.atan2(drop, depth);
  const cloth = worn(c1, 0.3), stripe = blend(worn(c2, 0.3), cloth, 0.45), edge = blend(cloth, 0x000000, 0.25);
  for (let i = 0; i < n; i++) {
    const cx = x - w / 2 + k * (i + 0.5), col = i % 2 ? stripe : cloth;
    b.box(k, 0.05, len, col, { x: cx, y: y - drop / 2, z: z + depth / 2, rx: a, snow: 0.55, mat: 'cloth' });
    b.extrude([[-k / 2, 0], [-k / 2, -0.26], [-k / 4, -0.33], [k / 4, -0.33], [k / 2, -0.26], [k / 2, 0]], 0.04, col, { x: cx, y: y - drop + 0.03, z: z + depth, snow: 0, mat: 'cloth' });
  }
  b.rod([x - w / 2, y - drop + 0.02, z + depth], [x + w / 2, y - drop + 0.02, z + depth], 0.035, edge, { sides: 4, snow: 0.8 });
  for (const s of [-1, 1]) b.rod([x + s * w / 2, y - drop, z + depth], [x + s * w / 2, y - drop - 0.35, z], 0.03, IRON, { sides: 3, snow: 0, mat: 'metal' });
}
/** Six-seat picnic table along local x. */
export function picnicTable(b: Builder, x: number, z: number, ry: number, color: number = C.wood, L = 3.4) {
  const top = worn(color, 0.3);
  b.push(x, 0, z, ry);
  for (const k of [-0.42, 0, 0.42]) b.box(L, 0.1, 0.38, top, { y: 1.26, z: k, snow: 0.55, mat: 'wood' });
  for (const s of [-1, 1]) {
    b.box(L, 0.1, 0.42, top, { y: 0.73, z: s * 1.15, snow: 0.9, mat: 'wood' });
    for (const e of [-1, 1]) b.rod([e * L * 0.34, 0, s * 1.05], [e * L * 0.34, 1.25, s * 0.25], 0.08, 0x4e3626, { sides: 4, snow: 0, mat: 'wood' });
  }
  for (const e of [-1, 1]) b.box(0.12, 0.12, 2.5, 0x4e3626, { x: e * L * 0.34, y: 0.62, snow: 0, mat: 'wood' });
  b.pop();
}
/** Prickly pear strung with lights, about 2.4 tall at s = 1. */
export function pricklyPear(b: Builder, x: number, z: number, s: number, rng: Rng, y = 0) {
  b.push(x, y, z, rng() * 0.8 - 0.4, s);
  const pad = (px: number, py: number, pz: number, r: number, rz: number, depth: number) => {
    b.pushR(px, py, pz, 0, rng.range(-0.5, 0.5), rz);
    b.sphere(r, depth % 2 ? 0x4d7354 : 0x41664a, { y: r * 0.95, sz: 0.26, sy: 1.18, snow: 0.8, smooth: true, detail: 0, mat: 'plaster' });
    for (let i = 0; i < 4; i++) { const a = 0.3 + i * 0.85 + rng() * 0.3; b.bulb(Math.cos(a) * r * 0.85, r + Math.sin(a) * r * 0.95, r * 0.3, WARM_BULBS[(i + depth) % 3], 0.42, 0.4); }
    if (depth < 2) { const n = depth ? 1 + Math.floor(rng() * 1.7) : 3; for (let i = 0; i < n; i++) { const a = n === 1 ? rng.range(-0.5, 0.5) : -0.85 + (i / (n - 1)) * 1.7; pad(Math.sin(a) * r * 0.85, r * (1.05 + Math.cos(a) * 0.9), 0, r * rng.range(0.66, 0.8), -a * 0.8, depth + 1); } }
    else for (const a of [-0.5, 0, 0.5]) b.sphere(r * 0.17, 0x8a2f42, { x: Math.sin(a) * r, y: r * (1 + Math.cos(a) * 1.12), detail: 0, snow: 0.4, sy: 1.3 });
    b.pop();
  };
  pad(0, 0, 0, 0.62, 0, 0); b.pop();
}
const COATS = [0x8d95a4, 0xc23a3a, 0x5f7cb0, 0xd0a968, 0x4f8a68, 0xa67c64, 0xb9bfc8, 0xcc5a3e, 0x55908e] as const;
const HAIR = [0x1e1712, 0x3a2618, 0x5e3f22, 0x7d756c] as const;
const HEAD = new THREE.SphereGeometry(0.2, 8, 6);
/** Townsperson in winter clothes, ~2 tall, facing +z. */
export function folk(b: Builder, x: number, z: number, ry: number, rng: Rng, o: { y?: number; hat?: 'santa' | 'cowboy' | 'beanie'; sit?: boolean; s?: number } = {}) {
  const coat = rng.pick(COATS), scarf = rng.pick([0xe0d6c0, C.berry, 0xd09a3c, 0x5f8a74, C.red]), skinC = rng.pick([0xdcae8a, 0xb07c56, 0x7c5238, 0xcb9a76]);
  const hat = o.hat ?? rng.pick(['santa', 'beanie', 'cowboy', 'beanie'] as const), size = rng();
  // The caller's rng also places scenery, so the finer details draw from a private one and never shift it.
  const own = makeRng(Math.floor(size * 1e6)), hair = own.pick(HAIR), long = !o.sit && own() < 0.5, wool: P = { snow: 0, smooth: true, mat: 'cloth', glow: 0.16 }, jeans = own() < 0.6 ? 0x384660 : 0x4a4036;
  b.push(x, o.y ?? 0, z, ry, (o.s ?? 1) * (1.04 + size * 0.16));
  if (o.sit) b.box(0.36, 0.18, 0.62, jeans, { ...wool, y: 0.04, z: 0.28 }).box(0.34, 0.66, 0.17, jeans, { ...wool, y: -0.58, z: 0.54 });
  else for (const k of [-1, 1]) b.rod([k * 0.12, 0.06, 0], [k * 0.1, 0.78, 0], 0.075, jeans, { ...wool, mat: 'plain', r2: 0.1, sides: 6 }).box(0.13, 0.12, 0.28, 0x1c1613, { x: k * 0.13, z: 0.05, snow: 0, mat: 'plain' });
  b.push(0, o.sit ? -0.5 : 0, 0);
  // coat: flared hem, waist, shoulders, collar
  skin(b, [{ y: long ? 0.42 : 0.64, a: long ? 0.31 : 0.27, b: long ? 0.25 : 0.21 }, { y: 0.96, a: 0.235, b: 0.18 }, { y: 1.24, a: 0.285, b: 0.18 }, { y: 1.4, a: 0.22, b: 0.15 }, { y: 1.5, a: 0.1, b: 0.1 }], 9, coat, { ...wool, mat: 'plain' });
  const lift = own() < 0.18 ? 0.55 : 0; // now and then somebody points at the sky
  const sleeve: P & { r2: number; sides: number } = { snow: 0, glow: 0.16, smooth: true, mat: 'plain', r2: 0.062, sides: 7 };
  b.rod([-0.19, 1.35, 0], [-0.33, 0.86, 0.1], 0.082, coat, sleeve).rod([0.19, 1.35, 0], [0.33 + lift * 0.3, 0.86 + lift * 1.7, 0.1 + lift * 0.3], 0.082, coat, sleeve);
  b.cyl(0.13, 0.17, 0.14, 8, scarf, { ...wool, y: 1.41 }).box(0.1, 0.36, 0.04, scarf, { snow: 0, mat: 'cloth', x: 0.07, y: 1.1, z: 0.17, rx: -0.08 });
  b.mesh(HEAD, (_x, y, hz) => (hz < 0.02 && y > -0.12 ? hair : skinC), { y: 1.68, sy: 1.16, sx: 0.92, snow: 0, glow: 0.16, smooth: true, mat: 'plain' });
  if (hat === 'santa') b.cone(0.2, 0.42, 7, C.red, { ...wool, y: 1.77, z: -0.03, rz: 0.22, rx: -0.16 }).cyl(0.21, 0.215, 0.09, 8, 0xc9c4b8, { snow: 0, y: 1.74, mat: 'fur' }).sphere(0.055, 0xc9c4b8, { x: -0.09, y: 2.17, z: -0.1, detail: 0, snow: 0, mat: 'fur' });
  else if (hat === 'cowboy') b.cyl(0.36, 0.33, 0.045, 10, 0x5c4129, { ...wool, y: 1.79, sz: 1.12 }).cyl(0.13, 0.19, 0.2, 8, 0x5c4129, { ...wool, y: 1.82, sz: 1.1 });
  else b.cyl(0.1, 0.205, 0.2, 8, scarf, { ...wool, y: 1.77 }).cyl(0.21, 0.21, 0.08, 8, blend(scarf, 0x000000, 0.25), { ...wool, y: 1.73 });
  b.pop().pop();
}

export type WindowScene = 'guitars' | 'boots' | 'bar' | 'tree' | 'hats' | 'records' | 'diner';
/** Lit shopfront glass with a painted interior, w x h, bottom centre at the placement point, facing +z before ry. */
export function shopWindow(b: Builder, scene: WindowScene, w: number, h: number, p: P = {}) {
  const wide = w / h > 1.5;
  b.sign(`shopwin-${scene}-${wide ? 'w' : 'n'}`, w, h, (g, W, H) => {
    const u = H, n = wide ? 4 : 2, cx = (i: number) => ((i + 0.5) / n) * W, dark = '#1d120d';
    const goods = ['#6e2622', '#3c4a44', '#9a8a6c', '#4b2f1e', '#7b5a2c', '#2d3b4e'];
    // panelled room, darkest at the edges and the floor, warm where the pendants hang
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#8a5526'); bg.addColorStop(0.45, '#a3672f'); bg.addColorStop(0.8, '#5c3520'); bg.addColorStop(1, '#2a1811');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(30,14,6,.16)'; for (let x = 0; x < W; x += u * 0.13) g.fillRect(x, 0, u * 0.012, H);
    const glowAt = (x: number, y: number, r: number, k: number) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,226,168,${k})`); q.addColorStop(0.35, `rgba(255,184,96,${k * 0.42})`); q.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
    const shelf = (y: number) => { g.fillStyle = dark; g.fillRect(0, y, W, u * 0.03); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y + u * 0.03, W, u * 0.05); };
    if (scene === 'boots' || scene === 'hats' || scene === 'records') {
      for (const sy of [0.5, 0.86]) {
        for (let i = 0; i < n * 2 + 1; i++) {
          const x = ((i + 0.5) / (n * 2 + 1)) * W, k = i + (sy > 0.6 ? 2 : 0);
          g.fillStyle = goods[k % goods.length];
          if (scene === 'boots') { for (const dx of [0.045, -0.02]) { traceOutline(g, 'boot', x - u * dx, u * sy, u * 0.24, k % 3 ? 1 : -1); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; } }
          else if (scene === 'hats') { g.beginPath(); g.ellipse(x, u * (sy - 0.035), u * 0.105, u * 0.026, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - u * 0.06, u * (sy - 0.04)); g.lineTo(x - u * 0.045, u * (sy - 0.14)); g.quadraticCurveTo(x, u * (sy - 0.11), x + u * 0.045, u * (sy - 0.14)); g.lineTo(x + u * 0.06, u * (sy - 0.04)); g.fill(); }
          else { g.fillRect(x - u * 0.09, u * (sy - 0.19), u * 0.18, u * 0.18); g.fillStyle = 'rgba(255,220,170,.25)'; g.fillRect(x - u * 0.06, u * (sy - 0.15), u * 0.12, u * 0.03); }
        }
        shelf(u * sy);
      }
    } else if (scene === 'guitars') {
      const m = n * 2;
      for (let i = 0; i < m; i++) { const x = ((i + 0.5) / m) * W; g.fillStyle = 'rgba(0,0,0,.3)'; traceOutline(g, 'guitar', x + u * 0.02, u * 0.85, u * 0.62); g.fill(); g.fillStyle = ['#7c2320', '#a8742f', '#3a2416', '#8f5a2a'][i % 4]; traceOutline(g, 'guitar', x, u * 0.83, u * 0.62); g.fill(); g.fillStyle = dark; g.beginPath(); g.arc(x, u * 0.63, u * 0.03, 0, 7); g.fill(); g.fillRect(x - u * 0.012, u * 0.24, u * 0.024, u * 0.36); }
    } else if (scene === 'tree') {
      // a proper little fir with toys round its foot
      for (let i = 0; i < 9; i++) { const y = u * (0.16 + i * 0.075), r = u * (0.03 + i * 0.03); g.fillStyle = i % 2 ? '#17392a' : '#1f4a34'; g.beginPath(); g.moveTo(W / 2, y - u * 0.1); g.lineTo(W / 2 - r, y + u * 0.07); g.quadraticCurveTo(W / 2, y + u * 0.03, W / 2 + r, y + u * 0.07); g.fill(); }
      for (let i = 0; i < 26; i++) { const t = (i * 0.618) % 1, r = u * 0.26 * t; glowAt(W / 2 + Math.sin(i * 2.4) * r, u * (0.14 + t * 0.7), u * 0.035, 0.95); }
      for (let i = 0; i < n + 1; i++) { g.fillStyle = goods[i % 6]; const s = u * (0.11 + 0.05 * (i % 2)); g.fillRect(((i + 0.3) / (n + 1)) * W, u * 0.93 - s, s, s); }
    } else {
      // bar / diner: back bar with bottles against a lit mirror, counter, people seen from behind
      glowAt(W / 2, u * 0.26, W * 0.5, 0.5); shelf(u * 0.38);
      for (let i = 0; i < n * 8; i++) { const x = ((i + 0.3) / (n * 8)) * W, bh = u * (0.1 + 0.05 * ((i * 0.37) % 1)); g.fillStyle = ['#2e4a38', '#5b2a1a', '#c08a42', '#3a2a22', '#7f6a44'][(i * 3) % 5]; g.fillRect(x, u * 0.38 - bh, u * 0.032, bh); g.fillRect(x + u * 0.011, u * 0.38 - bh - u * 0.035, u * 0.01, u * 0.04); }
      g.fillStyle = scene === 'diner' ? '#2c4644' : '#3d2116'; g.fillRect(0, u * 0.74, W, u * 0.26); g.fillStyle = '#b07c42'; g.fillRect(0, u * 0.72, W, u * 0.02);
      for (let i = 0; i < n + 1; i++) { const x = ((i + 0.35 + 0.25 * ((i * 0.7) % 1)) / (n + 1)) * W, k = 0.9 + ((i * 0.43) % 1) * 0.2; g.fillStyle = ['#1c1411', '#2a1c1c', '#1a2020'][i % 3]; g.beginPath(); g.ellipse(x, u * 0.56, u * 0.045 * k, u * 0.058 * k, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - u * 0.1 * k, u); g.quadraticCurveTo(x - u * 0.115 * k, u * 0.65, x, u * 0.625); g.quadraticCurveTo(x + u * 0.115 * k, u * 0.65, x + u * 0.1 * k, u); g.fill(); if (i === 1) { g.fillStyle = '#7a1f22'; g.beginPath(); g.moveTo(x - u * 0.05, u * 0.525); g.lineTo(x + u * 0.05, u * 0.525); g.lineTo(x + u * 0.065, u * 0.44); g.fill(); } }
    }
    for (let i = 0; i < n; i++) { g.fillStyle = '#20130c'; g.fillRect(cx(i) - u * 0.006, 0, u * 0.012, u * 0.13); glowAt(cx(i), u * 0.16, u * 0.34, 0.95); }
    // frost creeping in from the corners of the cold glass
    for (const [fx, fy] of [[0, H], [W, H], [0, 0], [W, 0]]) { const q = g.createRadialGradient(fx, fy, 0, fx, fy, u * (fy ? 0.42 : 0.22)); q.addColorStop(0, 'rgba(196,212,232,.5)'); q.addColorStop(1, 'rgba(196,212,232,0)'); g.fillStyle = q; g.fillRect(0, 0, W, H); }
    g.fillStyle = '#17110e'; for (let i = 1; i < n; i++) g.fillRect((i / n) * W - u * 0.014, 0, u * 0.028, H);
    g.fillRect(0, u * 0.2, W, u * 0.022); g.strokeStyle = '#17110e'; g.lineWidth = u * 0.07; g.strokeRect(0, 0, W, H);
  }, { ...p, glow: (p.glow ?? 0.5) * 0.95, ppu: 40 });
}

/**
 * Drifting steam, smoke or sparks: one draw call of points animated on the GPU.
 * Each source emits a column rising `rise` units; `add` = additive (sparks), otherwise soft vapour.
 */
export function wisps(sources: { x: number; y: number; z: number; n?: number; r?: number }[], o: { color?: number; rise?: number; size?: number; speed?: number; add?: boolean; alpha?: number } = {}): THREE.Points {
  const pos: number[] = [], inf: number[] = [];
  for (const s of sources) for (let i = 0; i < (s.n ?? 9); i++) { pos.push(s.x, s.y, s.z); inf.push(i / (s.n ?? 9), (i * 0.618) % 1, s.r ?? 0.3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(inf, 3));
  g.computeBoundingSphere(); g.boundingSphere!.radius += 30;
  const m = new THREE.ShaderMaterial({
    uniforms: { ...worldUniforms(), uCol: { value: new THREE.Color(o.color ?? 0xb9c2d2) }, uK: { value: new THREE.Vector4(o.rise ?? 4, o.size ?? 1.6, o.speed ?? 0.22, o.alpha ?? 0.3) } },
    vertexShader: /* glsl */ `${BEND_PARS}
      uniform float uTime, uPixel; uniform vec4 uK; attribute vec3 aW; varying float vA; varying float vFogD;
      void main(){
        float k = fract(aW.x + uTime * uK.z); vec3 p = position;
        p.y += k * uK.x; p.x += sin(k * 5.0 + aW.y * 40.0) * aW.z * (0.4 + k * 1.6) + k * k * uK.x * 0.18; p.z += cos(k * 4.0 + aW.y * 23.0) * aW.z * (0.4 + k);
        vec4 mv = viewMatrix * bendWorld(modelMatrix * vec4(p, 1.0)); vFogD = length(mv.xyz);
        vA = smoothstep(0.0, 0.18, k) * (1.0 - k) * uK.w;
        gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uK.y * (${o.add ? '1.0 - k * 0.5' : '0.45 + k * 1.1'}) * uPixel / -mv.z, 1.0, 160.0);
      }`,
    fragmentShader: /* glsl */ `${FOG_PARS}
      uniform vec3 uCol; varying float vA;
      void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(uCol, vA * pow(max(0.0, 1.0 - r), 1.4) * (1.0 - cityFog())); }`,
    transparent: true, depthWrite: false, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(g, m); pts.renderOrder = 5;
  return pts;
}
