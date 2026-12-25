import * as THREE from 'three';
import type { Builder, Color, P } from '../../kit/Builder';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import type { Rng } from '../../core/rng';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../../kit/shaders';
import { FONT_DISPLAY, FONT_SIGN, fitText } from '../../kit/signs';

type V2 = [number, number];
type V3 = [number, number, number];
const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
/** Cheap positional speckle so foliage and fibreglass aren't one flat colour. */
const speck = (list: readonly number[]) => (x: number, y: number, z: number) =>
  list[Math.floor(Math.abs(Math.sin(x * 91.7 + y * 47.3 + z * 73.1) * 9973)) % list.length];
const NEEDLES = speck([0x2a8458, C.pine, 0x3f9d68]);
const IRON = 0x1d3a3c;

/* ------------------------------------------------ street furniture ------------------------------------------------ */

/** Warm street lamp with a wreath and a pool of light. */
export function lamp(b: Builder, x: number, z: number, o: { h?: number; color?: number; ry?: number; wreath?: boolean } = {}) {
  const h = o.h ?? 5.5, col = o.color ?? C.amber;
  b.push(x, 0, z, o.ry ?? 0);
  // cast-iron base, fluted post, collar, acorn globe with a snow-catching cap
  b.cyl(0.2, 0.36, 0.7, 6, IRON, { snow: 0.3 }).cyl(0.09, 0.14, h - 0.7, 5, IRON, { y: 0.7, snow: 0 });
  b.cyl(0.3, 0.14, 0.24, 6, IRON, { y: h - 0.2, snow: 0 });
  b.cyl(0.42, 0.27, 0.55, 6, col, { y: h + 0.04, glow: 0.95 }).cone(0.6, 0.42, 6, IRON, { y: h + 0.58 });
  b.sphere(0.1, C.gold, { y: h + 1.04, detail: 0, snow: 0 });
  b.halo(0, h + 0.35, 0, col, 6, 0.32).pool(0, 0, 6.5, col, 0.42);
  if (o.wreath !== false) wreath(b, 0, h * 0.72, 0.22, 0.55, 0);
  b.pop();
}
/** Evergreen wreath with red bow, centred at (x,y,z), facing +z before ry. */
export function wreath(b: Builder, x: number, y: number, z: number, r: number, ry = 0) {
  b.push(x, y, z, ry).torus(r, r * 0.3, NEEDLES, { segs: 13, sides: 4, snow: 0.55, glow: 0.07 });
  b.push(0, -r * 0.92, r * 0.34);
  for (const s of [-1, 1]) {
    b.cone(r * 0.27, r * 0.56, 4, C.red, { x: s * r * 0.5, rz: s * Math.PI / 2, sz: 0.5, snow: 0, glow: 0.16 }); // bow loops
    b.box(r * 0.17, r * 0.62, r * 0.06, C.berry, { x: s * r * 0.2, y: -r * 0.62, rz: s * 0.28, snow: 0, glow: 0.16 }); // tails
  }
  b.sphere(r * 0.16, C.gold, { z: r * 0.06, detail: 0, snow: 0 }).pop();
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.1; if (i !== 4) b.bulb(Math.cos(a) * r, Math.sin(a) * r, r * 0.36, BULBS[i % 5], Math.max(0.3, r * 0.5)); }
  b.pop();
}
/** Evergreen swag with lights between two points. */
export function garland(b: Builder, p: V3, q: V3, sag = 0.5, bulbs: readonly number[] = BULBS) {
  const n = Math.max(3, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) / 0.85));
  let a = p;
  for (let i = 1; i <= n; i++) {
    const t = i / n, c: V3 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - sag * 4 * t * (1 - t), p[2] + (q[2] - p[2]) * t];
    b.rod(a, c, 0.26, i % 2 ? C.pine : 0x2c8058, { r2: 0.13, snow: 0.6, sides: 4, glow: 0.08 }); a = c;
  }
  b.push(0, 0, 0).lights([p[0], p[1] - 0.08, p[2] + 0.12], [q[0], q[1] - 0.08, q[2] + 0.12], bulbs, { sag, gap: 0.75, size: 0.62 }).pop();
}
/** Wrapped present sitting at y. */
export function gift(b: Builder, x: number, y: number, z: number, s: number, color: number = C.red, ribbon: number = C.gold, ry = 0) {
  b.push(x, y, z, ry, s).box(0.94, 0.62, 0.94, color, { snow: 0, glow: 0.1 }).box(1.04, 0.2, 1.04, color, { y: 0.6, snow: 0.35, glow: 0.1 });
  b.box(1.06, 0.815, 0.2, ribbon, { snow: 0, glow: 0.1 }).box(0.2, 0.815, 1.06, ribbon, { snow: 0, glow: 0.1 });
  for (const k of [-1, 1]) b.torus(0.17, 0.06, ribbon, { x: k * 0.17, y: 0.94, rz: k * 0.5, ry: k * 0.3, segs: 7, sides: 3, snow: 0, glow: 0.1 });
  b.sphere(0.1, ribbon, { y: 0.88, detail: 0, snow: 0, glow: 0.1 }).pop();
}
/** Striped cane; the hook opens toward local +x. */
export function candyCane(b: Builder, x: number, z: number, h = 2, ry = 0) {
  const r = h * 0.07, R = h * 0.17, n = 7, straight = h - R - r;
  b.push(x, 0, z, ry);
  for (let i = 0; i < n; i++) b.cyl(r, r, straight / n, 6, i % 2 ? C.red : C.cream, { y: (i * straight) / n, snow: 0, glow: 0.12 });
  let a: V3 = [0, straight, 0];
  for (let i = 1; i <= 6; i++) {
    const t = Math.PI - (i / 6) * Math.PI * 1.12, c: V3 = [R + Math.cos(t) * R, straight + Math.sin(t) * R, 0];
    b.rod(a, c, r * 1.02, i % 2 ? C.red : C.cream, { sides: 6, snow: 0, glow: 0.12 }); a = c;
  }
  b.pop();
}
/** Snowman; hat 'cowboy' wears a Stetson. */
export function snowman(b: Builder, x: number, z: number, s = 1, o: { hat?: 'cowboy' | 'top'; ry?: number } = {}) {
  b.push(x, 0, z, o.ry ?? 0, s);
  b.sphere(0.92, 0xf0f2ff, { snow: 1, glow: 0.12, y: 0.74, sy: 0.92, smooth: true }).sphere(0.66, 0xf0f2ff, { snow: 1, glow: 0.12, y: 1.92, smooth: true, detail: 0 }).sphere(0.47, 0xf0f2ff, { snow: 1, glow: 0.12, y: 2.84, smooth: true });
  b.cone(0.1, 0.62, 5, 0xff8a3c, { y: 2.82, z: 0.38, rx: Math.PI / 2, snow: 0, glow: 0.3 });
  for (const k of [-1, 1]) {
    b.sphere(0.075, C.ink, { x: k * 0.17, y: 2.98, z: 0.41, detail: 0, snow: 0 });
    b.rod([k * 0.55, 2.05, 0], [k * 1.25, 2.6, 0.15], 0.05, C.bark, { sides: 4, snow: 0.4 }).rod([k * 1.02, 2.42, 0.1], [k * 1.38, 2.42, 0.3], 0.035, C.bark, { sides: 3, snow: 0 });
    b.sphere(0.05, C.ink, { x: k * 0.12, y: 2.62, z: 0.42, detail: 0, snow: 0 });
  }
  b.sphere(0.05, C.ink, { y: 2.59, z: 0.44, detail: 0, snow: 0 });
  for (const y of [1.72, 2.02]) b.sphere(0.075, C.ink, { y, z: 0.64, detail: 0, snow: 0 });
  b.torus(0.44, 0.13, C.red, { y: 2.42, rx: Math.PI / 2, snow: 0, glow: 0.12, segs: 10, sides: 5 }).box(0.26, 0.8, 0.09, C.red, { glow: 0.12, x: 0.3, y: 1.62, z: 0.56, rz: 0.14, rx: -0.1, snow: 0 }).box(0.27, 0.12, 0.1, C.cream, { x: 0.25, y: 1.72, z: 0.57, rz: 0.14, rx: -0.1, snow: 0 });
  if (o.hat === 'cowboy') stetson(b, 0, 3.14, 0, 0.62, 0xa8703f, C.red, { snow: 0.4, glow: 0.1 });
  else b.cyl(0.62, 0.62, 0.08, 10, C.ink, { y: 3.18 }).cyl(0.42, 0.38, 0.66, 10, C.ink, { y: 3.24 }).cyl(0.41, 0.41, 0.15, 10, C.red, { y: 3.27, snow: 0 });
  b.pop();
}
/** Parked car facing +-x, with snow on the roof. */
export function car(b: Builder, x: number, z: number, ry: number, color: number, o: { tree?: boolean; rng?: Rng } = {}) {
  const wagon = o.rng ? o.rng() < 0.4 : false, k = wagon ? 0.45 : 0;
  b.push(x, 0, z, ry);
  // body in side profile, glasshouse, roof
  b.extrude([[-2.1, 0.42], [2.1, 0.42], [2.18, 0.72], [2.05, 1.02], [1.15, 1.18], [-1.75, 1.2], [-2.12, 1.08], [-2.2, 0.75]], 1.86, color, { snow: 0.7, glow: 0.07 });
  b.extrude([[-1.55 - k, 1.15], [1.05, 1.15], [0.45, 1.82], [-1.05 - k, 1.82]], 1.6, 0x2b3566, { snow: 0 });
  b.box(1.62 + k, 0.13, 1.66, color, { x: -0.3 - k / 2, y: 1.8, snow: 1 });
  b.box(0.12, 0.66, 1.64, color, { x: -0.35, y: 1.16, snow: 0 });
  for (const sx of [-1.28, 1.3]) for (const sz of [-0.94, 0.94]) {
    b.cyl(0.43, 0.43, 0.28, 8, 0x17172e, { x: sx, y: 0.43, z: sz - 0.14, rx: Math.PI / 2, snow: 0 });
    b.cyl(0.2, 0.2, 0.3, 6, C.snowShade, { x: sx, y: 0.43, z: sz - 0.15, rx: Math.PI / 2, snow: 0 });
  }
  for (const sz of [-0.62, 0.62]) b.box(0.08, 0.22, 0.34, C.cream, { x: 2.13, y: 0.72, z: sz, glow: 0.5 }).box(0.08, 0.2, 0.34, C.red, { x: -2.17, y: 0.76, z: sz, glow: 0.45 });
  b.box(0.16, 0.16, 1.9, C.snowShade, { x: 2.16, y: 0.46, snow: 0.5 }).box(0.16, 0.16, 1.9, C.snowShade, { x: -2.16, y: 0.46, snow: 0.5 });
  if (o.tree) {
    // the tree rides trunk-first, tied down with red string
    b.push(-0.4, 2.42, 0);
    b.rod([1.3, 0, 0], [2.1, 0, 0], 0.14, C.bark, { snow: 0 });
    for (let i = 0; i < 3; i++) b.rod([1.5 - i * 0.95, 0, 0], [-0.1 - i * 0.95, 0, 0], 0.72 - i * 0.17, i % 2 ? C.pine : C.pineDark, { r2: 0.08, sides: 7, snow: 0.7 });
    for (const rx of [0.75, -0.35]) b.torus(0.62, 0.05, C.red, { x: rx, ry: Math.PI / 2, segs: 10, sides: 3, snow: 0 });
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
  b.push(x, y, z, 0, s).mesh(g, color, p); g.dispose();
  skin(b, [{ y: 0, a: 0.62, b: 0.7 }, { y: 0.45, a: 0.6, b: 0.68 }, { y: 0.9, a: 0.46, b: 0.6 }, { y: 1.08, a: 0.3, b: 0.5 }, { y: 0.92, a: 0.1, b: 0.36 }], 10, color, p);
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
  sax: [[-0.5, 0.8], [-0.44, 0.86], [-0.33, 0.9], [-0.26, 1], [-0.13, 1], [-0.09, 0.9], [-0.02, 0.36], [0.05, 0.25], [0.13, 0.27], [0.16, 0.38], [0.15, 0.56], [0.06, 0.72], [0.56, 0.72], [0.44, 0.58], [0.4, 0.4], [0.36, 0.16], [0.22, 0.02], [0.02, 0], [-0.14, 0.1], [-0.2, 0.26], [-0.22, 0.84], [-0.32, 0.82], [-0.46, 0.76]],
  bell: mirror([[0, 0.02], [0.08, 0.06], [0.1, 0.13], [0.4, 0.14], [0.38, 0.22], [0.27, 0.34], [0.24, 0.66], [0.15, 0.82], [0.05, 0.88], [0, 1]]),
} satisfies Record<string, V2[]>;
export type OutlineId = keyof typeof OUTLINES;

/** Bent glass tube along [x,y][] in the local xy plane at depth z. */
export function neon(b: Builder, pts: V2[], color: number, o: { s?: number; r?: number; z?: number; x?: number; y?: number; glow?: number; closed?: boolean } = {}) {
  const s = o.s ?? 1, n = o.closed === false ? pts.length - 1 : pts.length, at = (i: number): V3 => [(o.x ?? 0) + pts[i % pts.length][0] * s, (o.y ?? 0) + pts[i % pts.length][1] * s, o.z ?? 0];
  for (let i = 0; i < n; i++) b.rod(at(i), at(i + 1), o.r ?? 0.08, color, { glow: o.glow ?? 0.8, sides: 4 });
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
  const { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0 } = p, back = p.back ?? 0x2a2346;
  b.pushR(x, y, z, rx, ry, rz);
  if (back >= 0) b.box(w + 0.24, h + 0.24, 0.24, back, { y: -0.12, z: p.both ? 0 : -0.1, snow: 1 });
  const draw = (g: CanvasRenderingContext2D, pw: number, ph: number) => {
    const r = (p.radius ?? 0.12) * ph;
    g.fillStyle = css(bg); g.fillRect(0, 0, pw, ph);
    if (p.border !== undefined) { g.strokeStyle = css(p.border); g.lineWidth = ph * 0.035; g.beginPath(); g.roundRect(ph * 0.06, ph * 0.06, pw - ph * 0.12, ph * 0.88, r); g.stroke(); }
    p.extra?.(g, pw, ph);
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (const l of lines) {
      const font = l.font === 'sign' ? FONT_SIGN : FONT_DISPLAY, wt = l.font === 'sign' ? '700' : '400', mx = (l.maxW ?? 0.9) * pw, lx = (l.x ?? 0.5) * pw;
      if (l.neon) neonText(g, l.t, lx, l.y * ph, mx, l.px * ph, l.color ?? C.cream, font, wt);
      else { g.fillStyle = css(l.color ?? C.cream); g.textAlign = 'center'; fitText(g, l.t, lx, l.y * ph, mx, l.px * ph, font, wt); }
    }
  };
  const q = { glow: p.glow ?? 0.5, ppu: p.ppu ?? 32, z: p.both ? 0.08 : 0.03 };
  b.sign(key, w, h, draw, q);
  if (p.both) b.push(0, 0, 0, Math.PI).sign(key, w, h, draw, q).pop();
  b.pop();
}
/** Chaser bulbs round a w x h frame; origin bottom centre. */
export function bulbFrame(b: Builder, w: number, h: number, z: number, colors: readonly number[] = WARM_BULBS, gap = 0.8, size = 0.6) {
  const c: V3[] = [[-w / 2, 0, z], [w / 2, 0, z], [w / 2, h, z], [-w / 2, h, z]];
  for (let i = 0; i < 4; i++) b.lights(c[i], c[(i + 1) % 4], colors, { gap, size, twinkle: 0.85 });
}
/** Soft coloured haze standing upright (faces +z before ry): neon spill, stage light. Unlike a halo it has no hot centre. */
export function haze(b: Builder, x: number, y: number, z: number, r: number, color: number, strength = 0.4, ry = 0, rh = r) {
  b.pushR(x, y, z, Math.PI / 2, ry, 0).pool(0, 0, r, color, strength, 0, rh).pop();
}
/** Wire with evenly spaced bulbs: the classic beer-garden strand. */
export function strand(b: Builder, a: V3, c: V3, colors: readonly number[] = WARM_BULBS, o: { sag?: number; gap?: number; size?: number; twinkle?: number } = {}) {
  const sag = o.sag ?? 0.9, n = 6; let q = a;
  for (let i = 1; i <= n; i++) {
    const t = i / n, k: V3 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t) + 0.08, a[2] + (c[2] - a[2]) * t];
    b.rod(q, k, 0.03, 0x2b2748, { snow: 0, sides: 3 }); q = k;
  }
  b.lights(a, c, colors, { sag, gap: o.gap ?? 1.15, size: o.size ?? 0.85, twinkle: o.twinkle ?? 0.35 });
}
/** Striped scalloped awning on a wall facing +z; (x,y) = centre of its top edge, wall at z. */
export function awning(b: Builder, x: number, y: number, z: number, w: number, depth: number, c1: number, c2: number, drop = 0.9) {
  const n = Math.max(4, Math.round(w / 0.8)), k = w / n, len = Math.hypot(depth, drop), a = Math.atan2(drop, depth);
  for (let i = 0; i < n; i++) {
    const cx = x - w / 2 + k * (i + 0.5), col = i % 2 ? c2 : c1;
    b.box(k, 0.09, len, col, { x: cx, y: y - drop / 2, z: z + depth / 2, rx: a, snow: 0.25, glow: 0.16 });
    b.extrude([[-k / 2, 0], [-k / 2, -0.28], [0, -0.45], [k / 2, -0.28], [k / 2, 0]], 0.07, col, { x: cx, y: y - drop + 0.03, z: z + depth, snow: 0, glow: 0.2 });
  }
}
/** Six-seat picnic table along local x. */
export function picnicTable(b: Builder, x: number, z: number, ry: number, color: number = C.wood, L = 3.4) {
  b.push(x, 0, z, ry);
  for (const k of [-0.42, 0, 0.42]) b.box(L, 0.12, 0.38, color, { y: 1.25, z: k, snow: 0.35 });
  for (const s of [-1, 1]) {
    b.box(L, 0.12, 0.42, color, { y: 0.72, z: s * 1.15, snow: 0.8 });
    for (const e of [-1, 1]) b.rod([e * L * 0.34, 0, s * 1.05], [e * L * 0.34, 1.25, s * 0.25], 0.08, 0x6d4532, { sides: 4, snow: 0 });
  }
  for (const e of [-1, 1]) b.box(0.12, 0.12, 2.5, 0x6d4532, { x: e * L * 0.34, y: 0.62, snow: 0 });
  b.pop();
}
/** Prickly pear strung with lights, about 2.4 tall at s = 1. */
export function pricklyPear(b: Builder, x: number, z: number, s: number, rng: Rng, y = 0) {
  b.push(x, y, z, rng() * 0.8 - 0.4, s);
  const pad = (px: number, py: number, pz: number, r: number, rz: number, depth: number) => {
    b.pushR(px, py, pz, 0, rng.range(-0.5, 0.5), rz);
    b.sphere(r, depth % 2 ? 0x4f9a68 : 0x3f8a5c, { y: r * 0.95, sz: 0.3, sy: 1.18, snow: 0.55, glow: 0.09 });
    for (let i = 0; i < 4; i++) { const a = 0.3 + i * 0.85 + rng() * 0.3; b.bulb(Math.cos(a) * r * 0.85, r + Math.sin(a) * r * 0.95, r * 0.3, BULBS[(i + depth) % 5], 0.55); }
    if (depth < 2) { const n = depth ? 1 + Math.floor(rng() * 1.7) : 3; for (let i = 0; i < n; i++) { const a = n === 1 ? rng.range(-0.5, 0.5) : -0.85 + (i / (n - 1)) * 1.7; pad(Math.sin(a) * r * 0.85, r * (1.05 + Math.cos(a) * 0.9), 0, r * rng.range(0.66, 0.8), -a * 0.8, depth + 1); } }
    else for (const a of [-0.5, 0, 0.5]) b.sphere(r * 0.2, 0xe0467a, { x: Math.sin(a) * r, y: r * (1 + Math.cos(a) * 1.12), detail: 0, snow: 0, glow: 0.25 });
    b.pop();
  };
  pad(0, 0, 0, 0.62, 0, 0); b.pop();
}
/** Townsperson in winter clothes, ~2 tall, facing +z. */
export function folk(b: Builder, x: number, z: number, ry: number, rng: Rng, o: { y?: number; hat?: 'santa' | 'cowboy' | 'beanie'; sit?: boolean; s?: number } = {}) {
  const coat = rng.pick([C.red, C.teal, 0x5b7fc4, C.gold, C.burntOrange, 0x8a5aa8, C.pine]), scarf = rng.pick([C.cream, C.gold, C.red, C.mint]), skinC = rng.pick([0xf0c49c, 0xc98d62, 0x8a5a3c, 0xe5ad82]);
  const hat = o.hat ?? rng.pick(['santa', 'beanie', 'cowboy', 'beanie'] as const);
  b.push(x, o.y ?? 0, z, ry, (o.s ?? 1) * rng.range(0.94, 1.08));
  if (o.sit) b.box(0.44, 0.22, 0.7, 0x2f3566, { y: 0.02, z: 0.3, snow: 0, glow: 0.13 }).box(0.42, 0.7, 0.2, 0x2f3566, { y: -0.6, z: 0.56, snow: 0, glow: 0.13 });
  else for (const k of [-0.13, 0.13]) b.box(0.2, 0.62, 0.24, 0x2f3566, { x: k, snow: 0, glow: 0.13 });
  b.push(0, o.sit ? -0.5 : 0, 0);
  b.cyl(0.24, 0.38, 0.88, 7, coat, { y: 0.55, sz: 0.8, snow: 0, glow: 0.13 }).cyl(0.26, 0.26, 0.16, 6, scarf, { y: 1.36, snow: 0, glow: 0.13 });
  for (const k of [-1, 1]) b.rod([k * 0.24, 1.32, 0], [k * 0.38, 0.8, 0.18], 0.1, coat, { sides: 5, snow: 0, glow: 0.13 });
  b.sphere(0.25, skinC, { y: 1.68, detail: 0, s: 1.08, snow: 0, glow: 0.13 });
  if (hat === 'santa') b.cone(0.27, 0.5, 6, C.red, { y: 1.78, rz: 0.2, snow: 0, glow: 0.13 }).cyl(0.28, 0.28, 0.13, 7, C.cream, { y: 1.74, snow: 0, glow: 0.13 }).sphere(0.1, C.cream, { x: -0.12, y: 2.28, detail: 0, snow: 0, glow: 0.13 });
  else if (hat === 'cowboy') b.cyl(0.52, 0.46, 0.08, 8, 0xa8703f, { y: 1.8, sz: 1.1, snow: 0, glow: 0.13 }).cyl(0.17, 0.25, 0.3, 6, 0xa8703f, { y: 1.86, snow: 0, glow: 0.13 });
  else b.cyl(0.14, 0.28, 0.24, 6, scarf, { y: 1.74, snow: 0, glow: 0.13 }).sphere(0.09, C.cream, { y: 2, detail: 0, snow: 0, glow: 0.13 });
  b.pop().pop();
}

export type WindowScene = 'guitars' | 'boots' | 'bar' | 'tree' | 'hats' | 'records' | 'diner';
/** Lit shopfront glass with a painted interior, w x h, bottom centre at the placement point, facing +z before ry. */
export function shopWindow(b: Builder, scene: WindowScene, w: number, h: number, p: P = {}) {
  const wide = w / h > 1.5;
  b.sign(`shopwin-${scene}-${wide ? 'w' : 'n'}`, w, h, (g, W, H) => {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#ffc36a'); bg.addColorStop(0.55, '#ff9f45'); bg.addColorStop(1, '#b5523a');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    const u = H, dark = '#5a2740', n = wide ? 4 : 2, cx = (i: number) => ((i + 0.5) / n) * W;
    g.fillStyle = 'rgba(255,236,180,.55)'; for (let i = 0; i < n; i++) { g.beginPath(); g.ellipse(cx(i), 0, u * 0.24, u * 0.4, 0, 0, 7); g.fill(); }
    if (scene === 'boots' || scene === 'hats' || scene === 'records') {
      for (const sy of [0.46, 0.84]) {
        g.fillStyle = dark; g.fillRect(0, u * sy, W, u * 0.045);
        for (let i = 0; i < n * 2; i++) {
          const x = ((i + 0.5) / (n * 2)) * W, col = ['#d8323c', '#2f9c95', '#fff1d6', '#8a3a2c'][(i + (sy > 0.5 ? 1 : 0)) % 4];
          g.fillStyle = col;
          if (scene === 'boots') { traceOutline(g, 'boot', x - u * 0.03, u * sy, u * 0.27); g.fill(); }
          else if (scene === 'hats') { g.beginPath(); g.ellipse(x, u * (sy - 0.05), u * 0.12, u * 0.04, 0, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - u * 0.06, u * (sy - 0.17), u * 0.12, u * 0.12, u * 0.03); g.fill(); }
          else { g.fillRect(x - u * 0.1, u * (sy - 0.21), u * 0.2, u * 0.2); g.fillStyle = dark; g.beginPath(); g.arc(x, u * (sy - 0.11), u * 0.065, 0, 7); g.fill(); }
        }
      }
    } else if (scene === 'guitars') {
      for (let i = 0; i < n * 2; i++) { g.fillStyle = ['#d8323c', '#f6c453', '#2f9c95', '#6b2f34'][i % 4]; traceOutline(g, 'guitar', ((i + 0.5) / (n * 2)) * W, u * 0.86, u * 0.68); g.fill(); g.fillStyle = dark; g.beginPath(); g.arc(((i + 0.5) / (n * 2)) * W, u * 0.63, u * 0.035, 0, 7); g.fill(); }
    } else if (scene === 'tree') {
      g.fillStyle = '#1f6b4a'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(W / 2, u * (0.14 + i * 0.16)); g.lineTo(W / 2 - u * (0.16 + i * 0.08), u * (0.46 + i * 0.2)); g.lineTo(W / 2 + u * (0.16 + i * 0.08), u * (0.46 + i * 0.2)); g.fill(); }
      for (let i = 0; i < 12; i++) { g.fillStyle = css(BULBS[i % 5]); g.beginPath(); g.arc(W / 2 + Math.sin(i * 2.4) * u * (0.05 + i * 0.018), u * (0.3 + i * 0.045), u * 0.025, 0, 7); g.fill(); }
      g.fillStyle = '#fff1d6'; g.beginPath(); g.arc(W / 2, u * 0.13, u * 0.045, 0, 7); g.fill();
      for (let i = 0; i < n + 1; i++) { g.fillStyle = ['#d8323c', '#3f8bff', '#f6c453'][i % 3]; g.fillRect((i / (n + 1)) * W + u * 0.05, u * 0.86, u * 0.17, u * 0.14); }
    } else {
      // bar / diner: shelves of bottles, counter, patrons
      g.fillStyle = dark; g.fillRect(0, u * 0.36, W, u * 0.03);
      for (let i = 0; i < n * 5; i++) { g.fillStyle = ['#2f9c95', '#d8323c', '#fff1d6', '#8a3a2c'][(i * 3) % 4]; g.fillRect(((i + 0.3) / (n * 5)) * W, u * (0.2 + (i % 3) * 0.03), u * 0.045, u * (0.16 - (i % 3) * 0.03)); }
      g.fillStyle = scene === 'diner' ? '#2f9c95' : '#7a3340'; g.fillRect(0, u * 0.74, W, u * 0.26); g.fillStyle = '#ffe2a6'; g.fillRect(0, u * 0.71, W, u * 0.035);
      for (let i = 0; i < n; i++) { const x = cx(i) + (i % 2) * u * 0.05; g.fillStyle = dark; g.beginPath(); g.arc(x, u * 0.53, u * 0.075, 0, 7); g.fill(); g.beginPath(); g.roundRect(x - u * 0.12, u * 0.6, u * 0.24, u * 0.3, u * 0.08); g.fill(); g.fillStyle = '#d8323c'; g.beginPath(); g.moveTo(x - u * 0.08, u * 0.49); g.lineTo(x + u * 0.08, u * 0.49); g.lineTo(x + u * 0.09, u * 0.36); g.fill(); }
    }
    g.strokeStyle = '#3a2350'; g.lineWidth = u * 0.045; for (let i = 1; i < n; i++) { g.beginPath(); g.moveTo((i / n) * W, 0); g.lineTo((i / n) * W, H); g.stroke(); }
    g.lineWidth = u * 0.07; g.strokeRect(0, 0, W, H);
  }, { ...p, glow: p.glow ?? 0.42, ppu: 40 });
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
    uniforms: { ...worldUniforms(), uCol: { value: new THREE.Color(o.color ?? 0xcdd3ff) }, uK: { value: new THREE.Vector4(o.rise ?? 4, o.size ?? 1.6, o.speed ?? 0.22, o.alpha ?? 0.3) } },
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
