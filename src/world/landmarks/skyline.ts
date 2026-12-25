import * as THREE from 'three';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';
import { Builder } from '../../kit/Builder';
import { FONT_DISPLAY, FONT_SIGN, fitText } from '../../kit/signs';
import { isFree } from '../layout';
import { car, garland, lamp, snowman, wreath } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';

/* ------------------------------ shared helpers ------------------------------ */

/** Blend two hex colours. */
export function mix(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, t)), ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k) << s;
  return ch(16) | ch(8) | ch(0);
}
/** Vertical gradient for a shape of height h. */
const rise = (lo: number, hi: number, h: number) => (_x: number, y: number) => mix(lo, hi, y / h);

type WindowOpts = Omit<Partial<Parameters<Builder['windows']>[0]>, 'x' | 'y' | 'z' | 'ry' | 'w' | 'h' | 'rng'>;
const MOODS = [0.12, 0.35, 0.6, 0.85] as const;
/**
 * Curtain wall on the two faces the camera sees (south and east). Each floor gets its own mood, so whole
 * storeys are lit or dark the way real towers look at night. `inset` is the blank margin at each corner; `off`
 * replaces the distance of both walls from the centre.
 */
export function facade(b: Builder, rng: Rng, w: number, d: number, y: number, h: number, colsW: number, colsD: number, rows: number, o: WindowOpts & { off?: number; inset?: number; moods?: readonly number[] } = {}) {
  const rh = h / rows, m = 2 * (o.inset ?? 0.3);
  for (let r = 0; r < rows; r++) {
    const lit = rng.pick(o.moods ?? MOODS), at = { ...o, rng, lit, y: y + r * rh, h: rh, rows: 1 };
    b.windows({ ...at, z: o.off ?? d / 2, w: w - m, cols: colsW }).windows({ ...at, x: o.off ?? w / 2, ry: Math.PI / 2, w: d - m, cols: colsD });
  }
}
/** Soft light washing over a wall: a light pool stood upright, facing +z before ry. */
export function wash(b: Builder, x: number, y: number, z: number, r: number, color: number, strength: number, ry = 0, rv = r) {
  b.pushR(x, y, z, Math.PI / 2, ry, 0).pool(0, 0, r, color, strength, 0, rv).pop();
}
/** Bounce a little street light onto unlit walls (strongest near the ground) so stone, brick and glass keep their colours at night. */
export function streetGlow(o: THREE.Object3D, strength = 1): THREE.Object3D {
  o.traverse((m) => {
    const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined, fx = g?.getAttribute('aFx');
    if (!g || !fx) return;
    const pos = g.getAttribute('position'), nor = g.getAttribute('normal');
    for (let i = 0; i < fx.count; i++) if (!fx.getX(i) && nor.getY(i) < 0.5) fx.setX(i, strength * (0.1 + 0.1 * Math.exp(-pos.getY(i) / 14)));
  });
  return o;
}
/** Floppy Santa hat; y is the brim. */
export function santaHat(b: Builder, x: number, y: number, z: number, s: number) {
  b.push(x, y, z, 0, s);
  b.torus(1.25, 0.42, C.cream, { y: 0.25, rx: Math.PI / 2, segs: 12, sides: 6, snow: 0.4, glow: 0.14 });
  b.cyl(0.85, 1.25, 1.1, 10, C.red, { y: 0.3, snow: 0.08, glow: 0.2 }).cyl(0.42, 0.85, 1.05, 10, C.red, { x: 0.02, y: 1.35, rz: -0.28, snow: 0.08, glow: 0.2 }).cyl(0.12, 0.42, 1, 8, C.red, { x: 0.32, y: 2.3, rz: -1.15, snow: 0.08, glow: 0.2 });
  b.sphere(0.42, C.cream, { x: 1.35, y: 2.65, snow: 0.4 }).pop();
}

/** The two visible faces of a w x d block, each as a local frame with +z pointing out of the wall. */
function faces(b: Builder, w: number, d: number, fn: (span: number, off: number, east: boolean) => void) {
  b.at(0, 0, 0, 0, () => fn(w, d / 2, false));
  b.at(0, 0, 0, Math.PI / 2, () => fn(d, w / 2, true));
}
const pad = (b: Builder, w: number, d: number) => b.box(w + 3.6, 0.3, d + 3.6, C.sidewalk, { snow: 0.6 });

function awning(b: Builder, x: number, y: number, z: number, w: number, color: number) {
  const n = 5, s = w / n;
  for (let i = 0; i < n; i++) b.box(s, 0.12, 1.5, i % 2 ? C.cream : color, { x: x - w / 2 + s * (i + 0.5), y, z: z + 0.62, rx: 0.42, snow: 0, glow: 0.18 });
}
const AWNINGS = [C.red, C.pine, C.teal, 0x7a5bb0, C.burntOrange] as const;
const SHOPS = ['BAKERY', 'BOOTS', 'VINYL', 'KOLACHES', 'TAMALES', 'BOOKS', 'TOYS', 'COFFEE', 'FLOWERS', 'PIZZA', 'HATS', 'GIFTS', 'CANDY', 'GUITARS'] as const;
let shopNo = 0;

/** Glowing ground floor: shop windows, striped awnings, a painted sign, a wreath and light spilling on the snow. */
function shops(b: Builder, rng: Rng, w: number, d: number, h = 3.6) {
  faces(b, w, d, (span, off, east) => {
    const bays = Math.max(2, Math.round(span / 5)), bw = span / bays;
    for (let i = 0; i < bays; i++) {
      const x = -span / 2 + bw * (i + 0.5), warm = rng.pick([0xffc06a, 0xffb052, 0xffd290]);
      b.box(bw - 0.7, h - 1, 0.12, warm, { x, y: 0.75, z: off + 0.03, glow: rng.range(0.34, 0.5) });
      b.box(0.14, h - 1, 0.22, C.ink, { x: x - bw * 0.16, y: 0.75, z: off + 0.05, snow: 0 }).box(0.14, h - 1, 0.22, C.ink, { x: x + bw * 0.16, y: 0.75, z: off + 0.05, snow: 0 });
      if (rng.chance(east ? 0.45 : 0.8)) awning(b, x, h - 0.35, off, bw - 0.5, rng.pick(AWNINGS));
      else wreath(b, x, h - 0.9, off + 0.25, 0.55);
    }
    if (!east) {
      const name = SHOPS[shopNo++ % SHOPS.length], ink = rng.pick(['#ffd58a', '#fff1d6', '#9fe0c4', '#ffb3c8']);
      b.sign(`shop-${name}`, 4.4, 1.05, (g, sw, sh) => {
        g.fillStyle = '#1f1c42'; g.beginPath(); g.roundRect(1, 1, sw - 2, sh - 2, 9); g.fill();
        g.strokeStyle = ink; g.lineWidth = 2.5; g.stroke();
        g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, name, sw / 2, sh * 0.56, sw * 0.82, sh * 0.78, FONT_SIGN, '700');
      }, { x: -span / 2 + bw / 2, y: h + 0.1, z: off + 0.16, glow: 0.6, ppu: 30 });
    }
    b.pool(0, off + 2.6, span * 0.62, C.amber, 0.42, 0.34, 4.6);
  });
}

function waterTank(b: Builder, x: number, y: number, z: number, s = 1) {
  b.push(x, y, z, 0.3, s);
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.rod([u * 1.2, 0, v * 1.2], [u, 2.2, v], 0.13, C.ink, { snow: 0 });
  b.cyl(1.7, 1.7, 2.6, 10, 0x8d5c46, { y: 2.2, snow: 0 }).cone(2, 1.4, 10, 0x5a4a78, { y: 4.8 });
  for (const v of [2.7, 4.1]) b.cyl(1.76, 1.76, 0.14, 10, C.ink, { y: v, snow: 0 });
  b.pop();
}
type Roof = 'tank' | 'deck' | 'tree' | 'plant' | 'snowman';
/** Parapet plus something worth looking down at. */
function roof(b: Builder, rng: Rng, w: number, d: number, h: number, trim: number, kind: Roof) {
  for (const s of [-1, 1]) b.box(w + 0.5, 0.9, 0.5, trim, { y: h, z: (s * d) / 2 }).box(0.5, 0.9, d - 0.5, trim, { x: (s * w) / 2, y: h });
  b.push(0, h, 0);
  b.box(w - 0.5, 0.1, d - 0.5, 0x4d4a8c, { snow: 0.62 });
  // stair house with a lit door
  const sx = -w * 0.26, sz = -d * 0.24;
  b.box(w * 0.28, 2.6, d * 0.28, mix(trim, C.brick, 0.35), { x: sx, z: sz }).box(w * 0.28 + 0.6, 0.3, d * 0.28 + 0.6, C.cream, { x: sx, y: 2.6, z: sz });
  b.box(1.1, 1.9, 0.1, C.amber, { x: sx, y: 0.1, z: sz + d * 0.14 + 0.03, glow: 0.45 }).pool(sx, sz + d * 0.14 + 1, 2.4, C.amber, 0.4, 0.16);
  if (kind === 'tank' || kind === 'plant') b.box(4, 0.5, 2.6, trim, { x: -w * 0.2, z: d * 0.24 }).gable(3.8, 1.3, 2.4, 0xffc878, { x: -w * 0.2, y: 0.5, z: d * 0.24, glow: 0.3 });
  if (kind === 'tank') { waterTank(b, w * 0.2, 0, -d * 0.12, 0.95); b.box(2.2, 1.3, 1.6, 0x8c95c4, { x: w * 0.28, z: d * 0.28 }); }
  if (kind === 'plant') {
    for (let i = 0; i < 3; i++) b.box(2.1, 1.4, 1.8, 0x8c95c4, { x: w * (0.05 + i * 0.15), z: d * 0.2 }).cyl(0.6, 0.6, 0.2, 8, C.ink, { x: w * (0.05 + i * 0.15), y: 1.4, z: d * 0.2, snow: 0.2 });
    b.rod([w * 0.3, 0, -d * 0.3], [w * 0.3, 6, -d * 0.3], 0.1, C.ink, { snow: 0 }).bulb(w * 0.3, 6.1, -d * 0.3, 0xff4a4a, 1.4, 0.9);
  }
  if (kind === 'deck') {
    b.box(w * 0.62, 0.16, d * 0.56, 0x9b6c52, { x: w * 0.12, z: d * 0.14, snow: 0.25 });
    const x0 = -w * 0.17, x1 = w * 0.42, z0 = -d * 0.12, z1 = d * 0.41, y = 3;
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) b.cyl(0.09, 0.09, y, 4, C.ink, { x, z, snow: 0 });
    for (const [p, q] of [[[x0, z0], [x1, z1]], [[x1, z0], [x0, z1]], [[x0, z1], [x1, z1]], [[x1, z0], [x1, z1]]]) b.lights([p[0], y, p[1]], [q[0], y, q[1]], WARM_BULBS, { sag: 0.6, gap: 0.9, size: 0.8 });
    for (const x of [0.02, 0.28]) b.cone(1.3, 0.7, 8, rng.pick([C.red, C.teal, C.gold]), { x: w * x, y: 1.9, z: d * 0.2, glow: 0.18 }).cyl(0.07, 0.07, 2, 4, C.cream, { x: w * x, z: d * 0.2, snow: 0 });
    b.pool(w * 0.12, d * 0.14, w * 0.42, C.amber, 0.45, 0.2, d * 0.4);
  }
  if (kind === 'tree') { xmasTree(b, w * 0.16, 0, d * 0.12, Math.min(8, w * 0.48), { size: 0.75 }); b.pool(w * 0.16, d * 0.12, w * 0.4, C.candle, 0.4, 0.1); }
  if (kind === 'snowman') { b.push(w * 0.2, 0, d * 0.16); snowman(b, 0, 0, 1.25, { hat: 'cowboy', ry: 0.4 }); b.pop().box(2.2, 1.3, 1.6, 0x8c95c4, { x: -w * 0.1, z: d * 0.26 }); }
  b.pop();
}
/** Bulbs along the south and east roof edges. */
function edgeLights(b: Builder, w: number, d: number, y: number, colors: readonly number[] = BULBS, size = 0.8) {
  b.lights([-w / 2, y, d / 2 + 0.35], [w / 2, y, d / 2 + 0.35], colors, { gap: 1, size }).lights([w / 2 + 0.35, y, d / 2], [w / 2 + 0.35, y, -d / 2], colors, { gap: 1, size });
}
/** Free-standing neon letters on a rooftop scaffold, facing the lake. */
function roofSign(b: Builder, text: string, x: number, y: number, z: number, w: number, h: number, color: string, ry = 0) {
  b.push(x, y, z, ry);
  for (const u of [-0.42, -0.14, 0.14, 0.42]) b.rod([w * u, 0, -0.2], [w * u, h + 0.7, -0.2], 0.1, C.ink, { snow: 0 }).rod([w * u, 0, -1.7], [w * u, h * 0.8, -0.2], 0.08, C.ink, { snow: 0 });
  b.box(w, 0.18, 0.3, C.ink, { y: 0.7, z: -0.2 });
  b.sign(`roof-${text}`, w, h, (g, sw, sh) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = '#2a1744'; g.lineWidth = sh * 0.14; g.fillStyle = color;
    let px = sh * 0.86;
    do { g.font = `400 ${px}px "${FONT_DISPLAY}"`; px -= 2; } while (g.measureText(text).width > sw * 0.88);
    g.strokeText(text, sw / 2, sh * 0.54); g.fillText(text, sw / 2, sh * 0.54);
  }, { y: 0.9, glow: 0.8, ppu: 32 });
  b.pop();
}

/* ------------------------------ everyday buildings ------------------------------ */

type Style = 'brick' | 'deco' | 'glass' | 'condo' | 'loft';
interface Lot { x: number; z: number; w: number; d: number; h: number; style: Style; color?: number; roof?: Roof; lights?: boolean; sign?: string }
const STYLE_COLORS: Record<Style, readonly number[]> = {
  brick: [C.brick, 0x8f4a4f, 0xb5664a, 0x7d4a5c], deco: [0xd9cbb8, 0xcdbfc9, 0xe0c9a8], glass: [C.glass, 0x3f6f9c, 0x4a4f9c, 0x2f7088],
  condo: [0xc9b7cf, 0x9fb3d8, 0xd8a48f, 0xa8c2b8], loft: [0x545a92, 0x6b5480, 0x486a86],
};

function midrise(b: Builder, ctx: WorldCtx, rng: Rng, l: Lot) {
  const { w, d, h, style } = l, wall = l.color ?? rng.pick(STYLE_COLORS[style]), dark = mix(wall, C.ink, 0.35), base = 4.2;
  const rows = Math.max(1, Math.round((h - base - 1) / 2.7)), cw = Math.round(w / 2.5), cd = Math.round(d / 2.5), wh = h - base - 1;
  b.push(l.x, 0, l.z);
  pad(b, w, d);
  let trim: number = C.limestone;
  if (style === 'brick') {
    b.box(w, h, d, rise(dark, wall, h)).box(w + 0.4, 0.5, d + 0.4, C.limestone, { y: base - 0.4 });
    facade(b, rng, w, d, base + 0.2, wh, cw, cd, rows, { arch: true, fillX: 0.5, fillY: 0.68, glow: 0.48, dark: 0x2a2450, moods: [0.4, 0.6, 0.8] });
    b.box(w + 0.9, 0.7, d + 0.9, C.limestone, { y: h - 1 });
    for (let i = 0; i <= cw; i++) b.box(0.4, 0.7, 0.5, C.limestone, { x: -w / 2 + (i * w) / cw, y: h - 1.7, z: d / 2 + 0.2, snow: 0 });
    // iron fire escape on the east wall
    for (let r = 1; r < rows; r++) {
      const y = base + (r * wh) / rows, s = r % 2 ? 1 : -1;
      b.box(1.1, 0.12, 4.6, C.ink, { x: w / 2 + 0.6, y, snow: 0.6 }).box(0.08, 0.8, 4.6, C.ink, { x: w / 2 + 1.1, y, snow: 0 });
      if (r > 1) b.rod([w / 2 + 0.7, y - wh / rows, s * 1.9], [w / 2 + 0.7, y, -s * 1.9], 0.12, C.ink, { snow: 0 });
    }
  } else if (style === 'deco') {
    const h1 = h * 0.74, w2 = w * 0.74, d2 = d * 0.74, r1 = Math.max(1, Math.round((h1 - base) / 2.7));
    b.box(w, h1, d, rise(dark, wall, h)).box(w2, h - h1, d2, wall, { y: h1 }).box(w + 0.5, 0.5, d + 0.5, wall, { y: h1 - 0.3 });
    facade(b, rng, w, d, base, h1 - base - 0.6, cw, cd, r1, { fillX: 0.42, fillY: 0.74 });
    facade(b, rng, w2, d2, h1 + 0.4, h - h1 - 1, cw - 1, cd - 1, Math.max(1, Math.round((h - h1) / 2.8)), { fillX: 0.42, fillY: 0.74 });
    faces(b, w, d, (span, off, east) => { const n = east ? cd : cw; for (let i = 0; i <= n; i++) b.box(0.5, h1 - base + 0.9, 0.5, mix(wall, C.cream, 0.25), { x: -span / 2 + 0.5 + (i * (span - 1)) / n, y: base, z: off + 0.05, snow: 0.6 }); });
    trim = mix(wall, C.cream, 0.3);
  } else if (style === 'glass') {
    b.box(w, h, d, rise(mix(wall, C.ink, 0.45), mix(wall, C.glassLight, 0.45), h), { snow: 0.9 });
    facade(b, rng, w, d, base, wh + 0.4, cw + 1, cd + 1, rows, { fillX: 0.86, fillY: 0.62, glow: 0.42 });
    faces(b, w, d, (span, off, east) => { const n = east ? cd + 1 : cw + 1; for (let i = 0; i <= n; i += 2) b.box(0.18, wh + 0.8, 0.36, C.glassLight, { x: -span / 2 + 0.3 + (i * (span - 0.6)) / n, y: base, z: off + 0.1, snow: 0 }); });
    trim = 0x9fb0e0;
  } else {
    const loft = style === 'loft', slab = loft ? 0xb58a6a : C.cream;
    b.box(w - 1, h, d - 1, rise(dark, wall, h), { snow: 0.9 });
    facade(b, rng, w - 1, d - 1, base, wh, cw, cd, rows, { fillX: loft ? 0.78 : 0.56, fillY: 0.7 });
    faces(b, w - 1, d - 1, (span, off, east) => {
      const n = east ? cd : cw, s = span / n;
      for (let r = 0; r < rows; r++) for (let i = r % 2; i < n; i += 2) {
        const y = base + (r * wh) / rows, x = -span / 2 + s * (i + 0.5);
        b.box(s * 1.05, 0.18, 1.3, slab, { x, y, z: off + 0.6 }).box(s * 1.05, 0.6, 0.12, loft ? C.ink : mix(wall, C.cream, 0.4), { x, y: y + 0.18, z: off + 1.18, snow: 0.6 });
        if (rng.chance(0.13)) b.lights([x - s * 0.45, y + 0.85, off + 1.3], [x + s * 0.45, y + 0.85, off + 1.3], rng.chance(0.5) ? BULBS : WARM_BULBS, { gap: 0.6, size: 0.55 });
      }
    });
    trim = slab;
  }
  shops(b, rng, style === 'condo' || style === 'loft' ? w - 1 : w, style === 'condo' || style === 'loft' ? d - 1 : d);
  const k = style === 'deco' ? 0.74 : style === 'condo' || style === 'loft' ? 1 - 1 / w : 1;
  roof(b, rng, w * k, d * k, h, trim, l.roof ?? rng.pick(['tank', 'deck', 'plant', 'tree'] as const));
  if (l.lights) edgeLights(b, w * k, d * k, h + 1, rng.chance(0.6) ? BULBS : WARM_BULBS);
  if (l.sign) roofSign(b, l.sign, 0, h + 0.4, (d * k) / 2 - 0.9, Math.min(w * 0.96, 15), 4.6, l.sign === 'Howdy' ? '#ff8f7a' : '#ffd36e');
  b.pop();
  ctx.solid(l.x, l.z, w, d, h + 1);
}

/* ------------------------------ hero towers (origin = centre of the lot) ------------------------------ */
type Tower = (b: Builder, rng: Rng) => void;

/** Windows on every camera-facing facet of a many-sided plan. */
function facets(b: Builder, rng: Rng, plan: [number, number][], y: number, h: number, rows: number, o: WindowOpts = {}) {
  plan.forEach(([x, z], i) => {
    const [u, v] = plan[(i + 1) % plan.length], nx = z - v, nz = u - x;
    if (nx * 0.41 + nz * 0.91 < 0.1 * Math.hypot(nx, nz)) return;
    b.windows({ fillX: 0.8, ...o, x: (x + u) / 2, z: (z + v) / 2, y, ry: Math.atan2(nx, nz), w: Math.hypot(nx, nz), h, cols: 1, rows, rng });
  });
}
const oval = (rx: number, rz: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 - ((i + 0.5) / n) * Math.PI * 2; return [Math.cos(a) * rx, Math.sin(a) * rz]; });

/** Tall, slim and softly curved, with an angled lantern on top. */
const austonian: Tower = (b, rng) => {
  const stone = 0xe6dbe4, plan = oval(8.2, 7, 16), H = 55;
  pad(b, 18, 16);
  b.box(17.4, 5, 15.4, 0xc6b7c4).box(18, 0.5, 16, stone, { y: 5 });
  shops(b, rng, 17.4, 15.4, 4);
  b.prism(plan, H - 5, rise(0x2d3f84, 0x7797d6, H), { y: 5.2, snow: 0 });
  facets(b, rng, plan, 6, H - 7, 21, { lit: 0.5, glow: 0.44, fillY: 0.6 });
  for (let i = 0; i < 16; i++) { const [x, z] = plan[i]; b.box(0.42, H - 5, 0.42, stone, { x: x * 1.015, y: 5.2, z: z * 1.015, ry: Math.atan2(x, z), snow: 0 }); }
  for (let f = 1; f < 11; f++) b.prism(oval(8.55, 7.35, 16), 0.3, stone, { y: 5.2 + f * 4.55, snow: 0.7 });
  // curved corner balconies climbing the lake side
  for (let f = 0; f < 20; f++) b.box(4.2, 0.7, 1, mix(stone, 0xaeb7e0, f % 2 ? 0.6 : 0), { y: 6.8 + f * 2.3, z: 7, snow: 0.7 });
  // crown: a sliced-off lantern of fins
  const lo = oval(7.6, 6.5, 16), cut = (x: number) => H + 6.5 + x * 0.42;
  b.prism(oval(8.7, 7.5, 16), 0.7, stone, { y: H });
  b.loft(oval(5.8, 4.9, 16).map(([x, z]) => [x, H + 0.6, z]), oval(5.8, 4.9, 16).map(([x, z]) => [x, cut(x) - 1.4, z]), 0xffd9a0, { glow: 0.36 });
  lo.forEach(([x, z], i) => {
    const [u, v] = lo[(i + 1) % 16];
    b.rod([x, H + 0.5, z], [x, cut(x), z], 0.24, stone, { snow: 0.3 }).rod([x, cut(x), z], [u, cut(u), v], 0.3, C.cream, { glow: 0.5 });
  });
  wash(b, 0, H + 3, 8.4, 13, C.candle, 0.22);
};

/** Stepped residential tower with a curved fin and a needle spire carrying a star. */
const threeSixty: Tower = (b, rng) => {
  const stone = 0xe3cdb9, blue = rise(0x33478c, 0x6f8fd0, 50);
  pad(b, 21, 16);
  b.box(21, 7, 16, 0xb59f9f).box(21.6, 0.5, 16.6, stone, { y: 7 });
  shops(b, rng, 21, 16, 4);
  const parts = [[0, 0, 9.4, 13, 52], [-7, 1, 6, 11.5, 43], [6.8, 1.4, 6, 11.5, 35]] as const;
  for (const [x, z, w, d, h] of parts) {
    const n = Math.round((h - 8) / 2.5), fh = (h - 7.5) / n;
    b.push(x, 0, z).box(w, h - 7, d, blue, { y: 7, snow: 0.9 });
    facade(b, rng, w, d, 7.6, h - 8, Math.round(w / 2), 5, n, { fillX: 0.7, fillY: 0.62 });
    for (let f = 0; f <= n; f++) b.box(w + 0.7, 0.24, d + 0.7, stone, { y: 7.4 + f * fh, snow: 0.6 });
    for (const u of [-1, 1]) b.box(0.8, h - 7, 0.8, stone, { x: u * (w / 2), y: 7, z: d / 2, snow: 0 });
    b.box(w + 0.8, 1, d + 0.8, stone, { y: h }).pop();
  }
  b.push(0, 53, 0);
  b.box(6.6, 3.4, 8, 0x4a5ca0).box(5.4, 1.8, 8.2, C.candle, { y: 0.8, glow: 0.42 }).box(6.8, 1.8, 6.6, C.candle, { y: 0.8, glow: 0.42 });
  const fin: [number, number][] = [[-4.4, 0]];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); fin.push([-4.4 + Math.sin(a) * 8.8, 1.2 + Math.cos(a) * 7]); }
  b.extrude([...fin, [4.4, 0]], 0.6, stone, { z: -3.4 }).extrude([...fin, [4.4, 0]], 0.6, stone, { z: 4.2 });
  fin.slice(1).forEach((p, i, all) => { const q = all[i + 1]; if (q) for (const z of [-3.05, 4.55]) b.rod([p[0], p[1] + 0.1, z], [q[0], q[1] + 0.1, z], 0.13, C.candle, { glow: 0.55 }); });
  b.cyl(0.14, 0.62, 13.5, 6, 0xcfd8f5, { y: 3.4, x: -1.5, snow: 0 }).sphere(0.95, C.gold, { x: -1.5, y: 17.2, detail: 0, glow: 0.9 }).halo(-1.5, 17.2, 0, C.candle, 8, 0.6);
  b.pop();
  wreath(b, -1.3, 56.6, 4.8, 2.1);
  b.push(6.8, 36, 1.4); xmasTree(b, 0.2, 0, 1.4, 6, { size: 0.7 }); b.pop();
};

/** The sail: storeys that step back from the lake along one long curve. */
const sail: Tower = (b, rng) => {
  const W = 21, tiers = 11, th = 5.1, back = -14, H = tiers * th;
  const depth = (t: number) => 28 - 20.5 * t ** 1.7;
  pad(b, 23, 28);
  const front: [number, number, number][] = [];
  for (let i = 0; i < tiers; i++) {
    const d = depth(i / (tiers - 1)), y = 0.3 + i * th, w = W - i * 0.32, next = i < tiers - 1 ? depth((i + 1) / (tiers - 1)) : 0;
    b.push(0, y, back + d / 2);
    b.box(w, th, d, (_x, v) => mix(0x28427f, 0x8cc3e6, (y + v) / H), { snow: 0.9 });
    facade(b, rng, w, d, 0.2, th - 0.3, 9, Math.max(3, Math.round(d / 2.4)), 2, { fillX: 0.88, fillY: 0.66, glow: 0.4, colors: [0xffc67a, 0xffdcaa, 0xffb65c, 0xbfe2ff], dark: 0x2b4a86 });
    b.box(w + 0.5, 0.24, d + 0.5, 0xd5e4fb, { y: th - 0.2 }).box(w + 0.3, 0.16, d + 0.3, 0xa9c4ee, { y: th / 2 - 0.05, snow: 0.5 });
    if (i && d - next > 1.4) for (let k = -2; k <= 2; k++) b.sphere(0.55, C.pine, { x: k * 3.7, y: th + 0.45, z: d / 2 - 0.8, detail: 0 });
    b.pop();
    front.push([w / 2 + 0.3, y + th, back + d + 0.3]);
  }
  // the curve itself, drawn in light
  front.forEach((p, i) => { if (!i) return; const q = front[i - 1]; for (const s of [-1, 1]) b.rod([s * q[0], q[1], q[2]], [s * p[0], p[1], p[2]], 0.13, 0xcfeaff, { glow: 0.5 }); });
  const d = depth(1), y = H + 0.3;
  b.loft([[-8.9, y, back + d], [8.9, y, back + d], [8.9, y, back], [-8.9, y, back]], [[-8.9, y + 1.6, back + d - 2.4], [8.9, y + 5.4, back + d - 3.4], [8.9, y + 5.4, back + 0.5], [-8.9, y + 1.6, back + 0.5]], 0x9ccdf0, { glow: 0.26 });
  wash(b, 1, y + 2, back + d + 0.6, 12, C.ice, 0.25);
  shops(b, rng, W, 28, 4);
};

/** Tapering, stepped and the tallest of the group; its top glows violet for the City of the Violet Crown. */
const sixthGuadalupe: Tower = (b, rng) => {
  const fin = 0xb7c3ee, tiers = [[22, 24, 0, 18], [19.4, 21, 18, 34], [16.6, 17.6, 34, 48], [13.6, 14, 48, 60]] as const;
  pad(b, 22, 24);
  shops(b, rng, 22, 24, 4.4);
  tiers.forEach(([w, d, y0, y1], i) => {
    const x = (22 - w) * -0.32, z = (24 - d) * -0.42, h = y1 - y0, from = i ? 0.3 : 5, cw = Math.round(w / 2.1), cd = Math.round(d / 2.1);
    b.push(x, y0, z);
    b.box(w, h, d, (_x, y) => mix(0x232e6e, 0x5a79c6, (y0 + y) / 62), { snow: 0.9 });
    facade(b, rng, w, d, from, h - from - 0.8, cw, cd, Math.round((h - from) / 2.2), { fillX: 0.76, fillY: 0.62, glow: 0.42, dark: 0x202a66 });
    faces(b, w, d, (span, off, east) => { const n = east ? cd : cw; for (let k = 0; k <= n; k++) b.box(k % 3 ? 0.14 : 0.34, h - from + 0.9, east ? 0.2 : 0.42, fin, { x: -span / 2 + 0.25 + (k * (span - 0.5)) / n, y: from, z: off + 0.12, snow: 0.4 }); });
    b.box(w + 0.6, 0.6, d + 0.6, fin, { y: h - 0.5 });
    b.box(w + 0.2, 0.3, d + 0.2, 0xb79cff, { y: h - 0.95, glow: 0.5 });
    b.pop();
    if (i === 1 || i === 0) { b.push(x, y1, z + d / 2 - 1.3); for (let k = -2; k <= 2; k++) b.cone(0.75, 2, 6, C.pine, { x: k * 3.4, z: 0.2 }); b.pop(); }
  });
  b.push(-2.7, 60, -4.2);
  b.box(10, 5.4, 10.4, 0x8a6fe0, { glow: 0.3 });
  for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) b.box(0.42, 7.2, 0.9, fin, { x: k * 1.75, z: s * 5.4, snow: 0.6 }).box(0.9, 7.2, 0.42, fin, { x: s * 5.2, z: k * 1.75, snow: 0.6 });
  b.box(11.6, 0.6, 12, fin, { y: 5.4 }).box(5, 2.4, 5, 0x5a6bb4, { y: 6 });
  b.rod([1.5, 8, 0], [1.5, 13, 0], 0.14, C.ink, { snow: 0 }).bulb(1.5, 13.1, 0, 0xff4a4a, 1.8, 0.9);
  wash(b, 0, 3, 6.6, 13, 0xa98bff, 0.4); wash(b, 6.6, 3, 0, 13, 0xa98bff, 0.4, Math.PI / 2);
  b.pop();
};

/** Bronze hotel slab beside a lower glass wing with a rooftop pool. */
const hotel: Tower = (b, rng) => {
  const bronze = 0xa87b6c;
  pad(b, 25, 20);
  b.box(25, 6, 20, 0x6a5876).box(25.6, 0.5, 20.6, bronze, { y: 6 });
  shops(b, rng, 25, 20, 4.4);
  b.push(5, 0, -1.6).box(13, 34, 15, rise(0x5a4478, 0xa98a96, 40), { y: 6, snow: 0.9 });
  facade(b, rng, 13, 15, 6.8, 32, 6, 6, 13, { fillX: 0.84, fillY: 0.56 });
  for (let f = 0; f <= 13; f++) b.box(13.5, 0.26, 15.5, f % 4 ? bronze : C.cream, { y: 6.6 + f * 2.48, snow: 0.6 });
  // seasonal light ribbons up the corners
  for (const [x, z, c] of [[6.9, 7.9, C.red], [-6.9, 7.9, 0x35d36b], [6.9, -7.7, 0x35d36b]] as const) b.box(0.4, 33.4, 0.4, c, { x, y: 6.4, z, glow: 0.5 });
  b.box(9, 3, 10, 0x4a3e70, { y: 40 }).box(14, 0.7, 16, bronze, { y: 39.6 });
  edgeLights(b, 14, 16, 40.5, WARM_BULBS);
  b.pop();
  b.push(-7.4, 0, 1).box(9.4, 17, 15, rise(0x2f4180, 0x6488c8, 20), { y: 6, snow: 0.9 });
  facade(b, rng, 9.4, 15, 6.8, 15.6, 5, 7, 6, { fillX: 0.8, fillY: 0.6 });
  b.box(9.9, 0.6, 15.5, C.cream, { y: 22.8 }).box(5, 0.16, 7.4, 0x49d3e0, { x: -0.6, y: 23.4, z: 2, glow: 0.42 });
  for (const z of [-4.6]) b.box(6, 2.4, 3.6, bronze, { y: 23.4, z }).box(5, 1.4, 0.1, C.amber, { y: 23.8, z: z + 1.82, glow: 0.45 });
  for (const z of [0, 2.4, 4.8]) b.box(0.8, 0.3, 1.7, C.cream, { x: 3.4, y: 23.6, z });
  b.lights([-4.4, 26, 7], [4.4, 26, 7], WARM_BULBS, { sag: 0.6, wire: true });
  for (const x of [-4.4, 4.4]) b.cyl(0.1, 0.1, 2.8, 4, C.ink, { x, y: 23.4, z: 7, snow: 0 });
  b.pop();
};

/** Limestone ziggurat with a lit copper pyramid. */
const oneAmerican: Tower = (b, rng) => {
  const stone = 0xe2d3c6, shade = 0xb9a9b8, oct = (r: number, c: number): [number, number][] => [[-r + c, r], [r - c, r], [r, r - c], [r, -r + c], [r - c, -r], [-r + c, -r], [-r, -r + c], [-r, r - c]];
  pad(b, 26, 26);
  const steps = [[13, 0, 11], [11.2, 11, 21], [9.2, 21, 30], [7.2, 30, 37], [5.2, 37, 42]] as const;
  steps.forEach(([r, y0, y1], i) => {
    const c = r * 0.24, h = y1 - y0, from = i ? 0.5 : 4.6, n = Math.max(3, Math.round(r * 0.62));
    b.push(0, y0, 0).prism(oct(r, c), h, rise(shade, stone, h), { snow: 1 });
    facade(b, rng, (r - c) * 2 - 0.6, (r - c) * 2 - 0.6, from, h - from - 1, n, n, Math.round((h - from) / 2.4), { off: r, fillX: 0.46, fillY: 0.8, moods: [0.3, 0.55, 0.8] });
    faces(b, r * 2, r * 2, (_s, off) => { for (let k = 0; k <= n; k++) b.box(0.5, h - from + 0.4, 0.5, stone, { x: -(r - c) + 0.2 + (k * ((r - c) * 2 - 0.4)) / n, y: from, z: off + 0.02, snow: 0.7 }); });
    b.at(0, 0, 0, Math.PI / 4, () => b.windows({ y: from, z: (r - c / 2) * Math.SQRT2, w: c * 1.3, h: h - from - 1, cols: 1, rows: Math.round((h - from) / 2.4), rng, lit: 0.6 }));
    b.prism(oct(r + 0.35, c), 0.55, stone, { y: h - 0.35 });
    b.pop();
    if (i < 4) for (const ry of [0, Math.PI / 2]) b.at(0, 0, 0, ry, () => wash(b, 0, y1 + 1.2, steps[i + 1][0] + 0.5, r, i % 2 ? 0xff5a4a : 0x3fd07c, 0.55, 0, 5.5));
  });
  shops(b, rng, 19, 19.4, 4);
  b.push(0, 42.2, 0);
  b.hip(9, 6, 9, 0, 0x4fa89a, { snow: 0.55 }).sphere(0.7, C.gold, { y: 6.6, detail: 0, glow: 0.8 }).halo(0, 6.6, 0, C.candle, 6, 0.5);
  b.pop();
};

/** The tallest tower in Texas: three pale stacked shafts with a slanted glass prow. */
const waterline: Tower = (b, rng) => {
  const white = 0xe4ecfb, tiers = [[17, 19, 5.5, 25, 0, 0], [15, 16.4, 26.6, 47, -0.8, -1], [12.6, 13.6, 48.6, 63, -1.8, -2.2]] as const;
  pad(b, 17, 20);
  b.box(17, 5, 19.5, 0x5a6cae).box(18, 0.6, 20.4, white, { y: 5 });
  shops(b, rng, 17, 19.5, 4.2);
  for (const [w, d, y0, y1, x, z] of tiers) {
    const h = y1 - y0, n = Math.round(h / 2.3), cw = Math.round(w / 1.9), cd = Math.round(d / 1.9);
    b.push(x, y0, z);
    b.box(w - 2, 1.8, d - 2, 0x2a3570, { y: -1.7, snow: 0 }).box(w - 4, 0.8, d - 1.9, C.amber, { y: -1.2, glow: 0.4 }).box(w - 1.9, 0.8, d - 4, C.amber, { y: -1.2, glow: 0.4 });
    b.box(w, h, d, (_x, y) => mix(0x3a5a9e, 0x9cc4ec, (y0 + y) / 66), { snow: 0.9 });
    facade(b, rng, w, d, 0.3, h - 0.8, cw, cd, n, { fillX: 0.7, fillY: 0.62, dark: 0x30508f, glow: 0.42 });
    faces(b, w, d, (span, off, east) => { const m = east ? cd : cw; for (let k = 0; k <= m; k++) b.box(k % 2 ? 0.16 : 0.42, h, east ? 0.2 : 0.55, white, { x: -span / 2 + 0.25 + (k * (span - 0.5)) / m, z: off + 0.15, snow: 0.3 }); });
    b.box(w + 0.8, 0.6, d + 0.8, white, { y: h - 0.2 }).box(w + 0.6, 0.4, d + 0.6, white, { y: -0.1 });
    b.pop();
  }
  b.push(-1.8, 63.4, -2.2);
  b.loft([[-6, 0, 6.5], [6, 0, 6.5], [6, 0, -6.5], [-6, 0, -6.5]], [[-6, 3, 4.6], [6, 5.6, 3.4], [6, 8.8, -6.5], [-6, 6, -6.5]], 0x9fd6f5, { glow: 0.28 });
  for (const [p, q] of [[[-6, 0, 6.5], [-6, 3, 4.6]], [[-6, 3, 4.6], [6, 5.6, 3.4]], [[6, 0, 6.5], [6, 5.6, 3.4]], [[6, 5.6, 3.4], [6, 8.8, -6.5]], [[-2, 0.8, 6.1], [-2, 3.9, 4.2]], [[2, 0.8, 6.1], [2, 4.8, 3.8]]] as [number, number, number][][]) b.rod(p, q, 0.2, white, { glow: 0.45 });
  wash(b, 0, 3, 7, 12, C.ice, 0.25);
  b.bulb(5.5, 9.4, -6, 0xff4a4a, 1.8, 0.9).pop();
};

/** Convention hotel: a broad tan slab under a candy-striped mast. */
const mastHotel: Tower = (b, rng) => {
  const tan = 0xd3b3a6;
  pad(b, 23, 17);
  b.box(23, 6.5, 17, 0x8d7590).box(23.6, 0.5, 17.6, tan, { y: 6.5 });
  shops(b, rng, 23, 17, 4.4);
  b.box(21, 30, 12, rise(0x9b7f98, tan, 30), { y: 6.8, z: -1 }).box(8.4, 34, 13.4, rise(0x3c4f96, 0x7c9bdc, 34), { y: 6.8, x: 0.4, z: -0.8, snow: 0.9 });
  b.push(0, 0, -1);
  for (const x of [-7.1, 7.5]) b.windows({ x, y: 7.6, z: 6, w: 6, h: 28.4, cols: 4, rows: 12, rng, lit: 0.5, glow: 0.48, fillX: 0.5 });
  b.windows({ x: 10.5, y: 7.6, ry: Math.PI / 2, w: 11, h: 28.4, cols: 5, rows: 12, rng, lit: 0.55, glow: 0.48, fillX: 0.5 });
  b.windows({ x: 0.4, y: 7.6, z: 6.95, w: 8, h: 32, cols: 4, rows: 14, rng, lit: 0.62, glow: 0.44, fillX: 0.86 });
  b.pop();
  b.box(21.8, 0.8, 12.8, C.cream, { y: 36.6, z: -1 }).box(9, 0.8, 14, C.cream, { y: 40.6, x: 0.4, z: -0.8 });
  edgeLights(b.push(0, 0, -1), 21.8, 12.8, 37.9); b.pop();
  b.box(5, 3, 6, tan, { y: 41.4, x: 0.4, z: -1 });
  for (let i = 0; i < 9; i++) b.cyl(0.55 - i * 0.045, 0.6 - i * 0.045, 1.9, 8, i % 2 ? C.cream : C.red, { x: 0.4, y: 44.4 + i * 1.9, z: -1, snow: 0, glow: 0.16 });
  b.sphere(0.9, C.gold, { x: 0.4, y: 62, z: -1, detail: 0, glow: 0.9 }).halo(0.4, 62, -1, C.candle, 8, 0.55);
};

/** Art-deco power station with tall steel windows; its three stacks dress up for December. */
const seaholm: Tower = (b, rng) => {
  const wall = 0xd9cdc4, shade = 0xa99cb0;
  pad(b, 36, 24);
  b.box(36, 12, 17, rise(shade, wall, 12), { z: 1.5 }).box(36.6, 0.6, 17.6, wall, { y: 12, z: 1.5 }).box(27, 4, 11, wall, { y: 12.4, z: 0.6 }).box(27.6, 0.5, 11.6, wall, { y: 16.2, z: 0.6 });
  b.box(30, 7, 8, shade, { z: -9.4 }).box(10.5, 15, 1.6, wall, { x: 0, z: 10 }).box(8.5, 1, 1.4, wall, { y: 15, z: 10 });
  for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) {
    const x = -15 + i * 6;
    b.windows({ x, y: 2, z: 10, w: 3.9, h: 8.6, cols: 4, rows: 5, rng, lit: 0.95, glow: 0.46, fillX: 0.86, fillY: 0.86 }).box(4.7, 0.4, 0.7, wall, { x, y: 1.5, z: 10.1 });
  }
  for (let i = 0; i < 7; i++) if (i !== 3) b.box(0.9, 12.6, 0.8, wall, { x: -18 + i * 6, z: 10.1, snow: 0.8 });
  b.windows({ y: 1, z: 10.8, w: 6.6, h: 8.4, cols: 5, rows: 4, rng, lit: 1, glow: 0.52, fillX: 0.88, fillY: 0.88 });
  b.windows({ x: 18, y: 2, z: 1.5, ry: Math.PI / 2, w: 13, h: 8.6, cols: 8, rows: 5, rng, lit: 0.8, glow: 0.46, fillX: 0.8, fillY: 0.84 });
  b.windows({ x: 0, y: 13, z: 6.1, w: 25, h: 2.6, cols: 16, rows: 1, rng, lit: 0.7, fillX: 0.7 });
  b.sign('seaholm', 9.6, 2.2, (g, w, h) => {
    g.fillStyle = '#ffe2b0'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, 'SEAHOLM', w / 2, h * 0.55, w * 0.94, h * 1.05, FONT_SIGN, '700');
  }, { y: 11.3, z: 10.9, glow: 0.7 });
  garland(b, [-17.6, 11.6, 10.8], [-6, 11.6, 10.8], 0.7); garland(b, [6, 11.6, 10.8], [17.6, 11.6, 10.8], 0.7);
  [-9.5, 0, 9.5].forEach((x, i) => {
    b.push(x, 7, -9.4);
    b.cyl(2.3, 2.6, 2, 12, wall);
    for (let k = 0; k < 7; k++) b.cyl(1.85 - k * 0.05, 1.9 - k * 0.05, 2.6, 12, k % 2 ? C.red : C.cream, { y: 2 + k * 2.6, snow: 0 });
    b.cyl(1.9, 1.6, 0.8, 12, wall, { y: 20.2 });
    if (i === 1) santaHat(b, 0, 20.9, 0, 1.45); else b.bulb(0, 21.4, 0, 0xff4a4a, 1.6, 0.9);
    b.pop();
  });
  b.pool(0, 14, 17, C.amber, 0.5, 0.34, 6);
  wreath(b, 0, 10, 11.1, 0.95);
  for (const x of [-9, -3, 3, 9]) b.gable(4, 1.3, 3, 0xffc878, { x, y: 16.7, z: 0.6, glow: 0.28 });
};

/* ------------------------------ one-off low buildings ------------------------------ */

/** Grocery with an ice rink on the roof: a real Austin December tradition. */
const market: Tower = (b, rng) => {
  const w = 33, d = 27, h = 7.4, y = h + 0.5;
  pad(b, w, d);
  b.box(w, h, d, rise(0x7c5a72, 0xb0705c, h)).box(w + 0.8, 0.6, d + 0.8, C.limestone, { y: h - 0.1 });
  shops(b, rng, w, d, 4.6);
  b.sign('market', 13, 2, (g, sw, sh) => {
    g.fillStyle = '#ffe9bd'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'Lamar Market', sw / 2, sh * 0.54, sw * 0.94, sh * 0.98, FONT_DISPLAY);
  }, { x: 5, y: 5.05, z: d / 2 + 0.1, glow: 0.7 });
  // rink
  const rink = oval(11.6, 8, 24);
  b.prism(oval(12.4, 8.8, 24), 0.8, C.cream, { y, snow: 0.5 }).prism(rink, 0.1, 0xa9dcf5, { y: y + 0.76, snow: 0, glow: 0.22 });
  rink.forEach(([x, z], i) => { b.bulb(x * 1.05, y + 1.2, z * 1.05, BULBS[i % 5], 0.85, 0.6, i / 24); });
  xmasTree(b, 0, y + 0.8, 0, 7.5, { size: 0.8 });
  const coats = [C.red, C.teal, C.gold, 0x7a5bb0, C.pink, 0x3f8bff, C.pine];
  coats.forEach((c, i) => {
    const a = i * 0.9 + 0.35, r = i % 2 ? 0.8 : 0.58;
    b.push(Math.cos(a) * 11.6 * r, y + 0.85, Math.sin(a) * 8 * r, -a);
    b.cone(0.5, 1.35, 6, c, { rx: 0.16, snow: 0 }).sphere(0.3, 0xc98d6d, { y: 1.45, z: 0.22, snow: 0 }).cone(0.3, 0.45, 6, i % 2 ? C.cream : C.red, { y: 1.62, z: 0.24, snow: 0 });
    b.rod([-0.8, 1, 0.3], [0.8, 0.95, 0.1], 0.1, c, { snow: 0 }).pop();
  });
  for (const [x, z] of [[-13.4, -9.4], [13.4, -9.4], [13.4, 9.6], [-13.4, 9.6]]) {
    b.cyl(0.13, 0.16, 6, 5, C.ink, { x, y, z, snow: 0 }).lights([x, y + 6, z], [0, y + 8.4, 0], WARM_BULBS, { sag: 0.9, gap: 1, size: 0.85 });
  }
  b.box(5, 2.8, 3, C.wood, { x: -12.6, y, z: -11.4 }).gable(6, 1.4, 3.8, C.pine, { x: -12.6, y: y + 2.8, z: -11.4 }).box(3.4, 1.2, 0.1, C.amber, { x: -12.6, y: y + 1, z: -9.86, glow: 0.45 });
  b.pool(0, 0, 14, C.ice, 0.3, y + 0.9, 10);
};

/** Open parking decks, strings of lights fanning out from the big tree on top. */
const garage: Tower = (b, rng) => {
  const w = 24, d = 22, floors = 4, fh = 3.3, conc = 0xa7a6cc, top = 0.4 + floors * fh;
  pad(b, w, d);
  b.box(w - 2, top, d - 2, 0x2a2857, { snow: 0 });
  for (let f = 0; f <= floors; f++) {
    const y = 0.4 + f * fh;
    b.box(w, 0.5, d, conc, { y: y - 0.45, snow: f === floors ? 0.85 : 0.3 });
    faces(b, w, d, (span, off) => {
      b.box(span, 1.05, 0.3, f % 2 ? 0xb9b8da : conc, { y, z: off - 0.15 });
      if (f === floors) return;
      b.box(span - 3, 0.16, 0.2, 0xffd9a0, { y: y + fh - 0.75, z: off - 0.8, glow: 0.5 });
      for (let i = 0; i < 4; i++) if (rng.chance(0.75)) b.box(2.6, 0.75, 0.6, rng.pick([C.red, C.teal, C.gold, 0x7f8fd0, C.cream]), { x: -span / 2 + 3.4 + i * ((span - 6.8) / 3), y: y + 1, z: off - 0.95, snow: 0 });
    });
  }
  faces(b, w, d, (span, off) => { for (let i = 0; i <= 4; i++) b.box(0.7, top, 0.7, conc, { x: -span / 2 + 0.35 + (i * (span - 0.7)) / 4, z: off - 0.3, snow: 0 }); });
  b.box(4.6, top + 3.4, 4.6, C.brick, { x: -w / 2 + 2.6, z: -d / 2 + 2.6 }).hip(5.4, 1.8, 5.4, 0, C.teal, { x: -w / 2 + 2.6, y: top + 3.4, z: -d / 2 + 2.6 });
  b.sign('garage-park', 2.6, 2.6, (g, s) => {
    g.fillStyle = '#2f9c95'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.48, 0, 7); g.fill();
    g.fillStyle = '#fff1d6'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'P', s / 2, s * 0.55, s, s * 0.8, FONT_SIGN, '700');
  }, { x: -w / 2 + 2.6, y: top + 0.5, z: -d / 2 + 4.95, glow: 0.7 });
  xmasTree(b, 1, top, 0.5, 14, { size: 1.05 });
  for (const [x, z] of [[-w / 2, d / 2], [0, d / 2], [w / 2, d / 2], [w / 2, 0], [w / 2, -d / 2], [-w / 2, 1]]) b.cyl(0.1, 0.12, 2.4, 4, C.ink, { x: x * 0.97, y: top, z: z * 0.97, snow: 0 }).lights([x * 0.97, top + 2.4, z * 0.97], [1, top + 12.4, 0.5], BULBS, { sag: 1.2, gap: 0.95, size: 0.85 });
  b.push(0, top, 0); car(b, 8, 7.6, 0.1, C.red); car(b, -7.4, 7.4, Math.PI, C.teal, { tree: true }); car(b, 8.6, -6.6, 1.5, C.gold); b.pop();
  b.pool(1, 0.5, 11, C.candle, 0.5, top + 0.12);
};

/** Vaudeville theatre with a tall double-sided blade sign over the avenue. */
const theatre: Tower = (b, rng) => {
  const w = 19, d = 17, h = 13;
  pad(b, w, d);
  b.box(w, h, d, rise(0x8f4a4f, 0xc47a5c, h)).box(w + 0.7, 0.8, d + 0.7, C.limestone, { y: h - 0.6 }).box(12, 5.5, 8, 0xa85f55, { x: 2, y: h, z: -3 }).box(12.6, 0.5, 8.6, C.limestone, { x: 2, y: h + 5.4, z: -3 });
  facade(b, rng, w, d, 5, h - 6.2, 6, 5, 2, { arch: true, fillX: 0.5, fillY: 0.8, moods: [0.75, 0.95] });
  shops(b, rng, w, d, 4);
  b.box(4.2, 1.5, 9, C.berry, { x: -w / 2 - 1.8, y: 4, z: 1 }).box(4.4, 0.3, 9.2, C.gold, { x: -w / 2 - 1.8, y: 5.5, z: 1 });
  b.lights([-w / 2 - 3.9, 4.1, 5.7], [-w / 2, 4.1, 5.7], WARM_BULBS, { gap: 0.5, size: 0.7 });
  b.push(-w / 2 - 1.5, 6.4, 2);
  b.box(2.7, 13, 0.7, C.berry).box(3, 0.4, 0.9, C.gold, { y: -0.3 }).box(3, 0.4, 0.9, C.gold, { y: 13 });
  b.sign('paramount', 2.4, 12.6, (g, sw, sh) => {
    g.fillStyle = '#8f1f35'; g.fillRect(0, 0, sw, sh);
    g.fillStyle = '#ffdf95'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${sh / 9.6}px "${FONT_SIGN}"`;
    [...'PARAMOUNT'].forEach((c, i) => g.fillText(c, sw / 2, (sh * (i + 0.58)) / 9));
  }, { y: 0.2, z: 0.32, glow: 0.7, ppu: 34 });
  b.lights([-1.4, 0, 0.5], [-1.4, 13, 0.5], WARM_BULBS, { gap: 0.6, size: 0.55 }).lights([1.4, 0, 0.5], [1.4, 13, 0.5], WARM_BULBS, { gap: 0.6, size: 0.55 });
  wash(b, 0, 6.5, 0.7, 6, C.candle, 0.25, 0, 10);
  b.pop();
  waterTank(b, -5.5, h, -4, 0.8);
  edgeLights(b, w, d, h + 0.5, WARM_BULBS);
  for (const x of [-4.5, 1, 6.5]) b.gable(3.4, 1.2, 2.4, 0xffc878, { x, y: h + 0.2, z: 4.6, glow: 0.3 });
};

/** 1920s Gothic skyscraper in miniature: pointed bays, pinnacles and a tiled roof lit from below. */
const gothic: Tower = (b, rng) => {
  const w = 15, d = 15, h = 25, stone = 0xe4d3c0;
  pad(b, w, d);
  b.box(w, h, d, rise(0xa793a8, stone, h)).box(w - 3.4, 5, d - 3.4, stone, { y: h });
  facade(b, rng, w, d, 4.6, h - 6, 5, 5, 8, { fillX: 0.44, fillY: 0.72 });
  facade(b, rng, w - 3.4, d - 3.4, h + 0.6, 3.8, 4, 4, 1, { arch: true, fillX: 0.6, fillY: 0.9, moods: [1] });
  shops(b, rng, w, d);
  faces(b, w, d, (span, off) => { for (let i = 0; i <= 5; i++) b.box(0.55, h - 3.6, 0.6, stone, { x: -span / 2 + 0.3 + (i * (span - 0.6)) / 5, y: 4.4, z: off + 0.1, snow: 0 }).cone(0.5, 1.9, 4, stone, { x: -span / 2 + 0.3 + (i * (span - 0.6)) / 5, y: h + 0.8, z: off - 0.1, ry: Math.PI / 4 }); });
  b.hip(w - 2.6, 6.4, d - 2.6, 2, 0xb5564a, { y: h + 5, snow: 0.45 });
  wash(b, 0, h + 4.6, d / 2 - 0.4, 9, C.amber, 0.45); wash(b, w / 2 - 0.4, h + 4.6, 0, 9, C.amber, 0.45, Math.PI / 2);
  for (const x of [-1, 1]) b.cone(0.3, 2, 5, C.gold, { x, y: h + 11.2, snow: 0 });
};

/** Pocket park with a tiny Christmas market between Frost plaza and Cesar Chavez. */
const pocketPark: Tower = (b, rng) => {
  pad(b, 18, 9);
  const stall = (x: number, z: number, roofC: number, ry: number) => b.at(x, 0.3, z, ry, () => {
    b.box(4, 1.2, 2.2, C.wood).box(3.8, 1.6, 1.8, C.amber, { y: 1.2, z: -0.1, glow: 0.38 }).gable(4.8, 1.3, 3.2, roofC, { y: 2.8 });
    for (const s of [-1, 1]) b.box(0.18, 1.8, 0.18, C.cream, { x: s * 1.9, y: 1.1, z: 1.05, snow: 0 });
    b.lights([-2.3, 2.75, 1.7], [2.3, 2.75, 1.7], BULBS, { gap: 0.5, size: 0.6 });
    b.pool(0, 2.4, 4, C.amber, 0.5, 0.05);
  });
  stall(-6, -1.4, C.red, 0.12); stall(0, -2, C.teal, 0); stall(6, -1.4, C.pine, -0.12);
  oak(b, -8.6, 3.2, 0.5, rng, { wrapped: true, y: 0.3 }); snowman(b, 3.2, 3.4, 0.95, { hat: 'cowboy', ry: 0.4 });
  lamp(b, 8.4, 3.4);
};

/* ------------------------------ the map ------------------------------ */

interface Hero { x: number; z: number; build: Tower; seed: number; solids: [dx: number, dz: number, w: number, d: number, h: number][] }
interface Block { seed: number; heroes?: Hero[]; lots?: Lot[] }

/** Each entry is one Builder: a few neighbouring city blocks that are drawn and culled together. */
const BLOCKS: Block[] = [
  { // lakefront west of Congress
    seed: 11, heroes: [
      { x: -29, z: 78, build: austonian, seed: 1, solids: [[0, 0, 18, 16, 56], [0, 0, 11, 10, 62]] },
      { x: -44, z: 45, build: hotel, seed: 4, solids: [[5, -1.6, 14, 16, 43], [-7.4, 1, 10, 15, 24], [0, 0, 25, 20, 6]] },
    ], lots: [
      { x: -50, z: 78, w: 16, d: 17, h: 17, style: 'brick', roof: 'plant', lights: true, sign: 'Howdy' },
      { x: -22, z: 47, w: 12, d: 15, h: 23, style: 'glass', roof: 'deck' },
      { x: -49, z: 17, w: 16, d: 15, h: 23, style: 'condo', roof: 'tree', lights: true },
      { x: -26, z: 17, w: 17, d: 15, h: 30, style: 'glass', color: 0x3d4a98, roof: 'plant' },
    ],
  },
  { // Shoal Creek to Guadalupe
    seed: 22, heroes: [
      { x: -88, z: 76, build: sail, seed: 3, solids: [[0, 0, 21, 28, 10], [0, -3, 21, 21, 30], [0, -8, 19, 12, 57]] },
      { x: -89, z: 31, build: threeSixty, seed: 2, solids: [[0, 0, 21, 16, 8], [0, 0, 10, 13, 58], [-7, 1, 6, 12, 44], [6.8, 1.4, 6, 12, 36]] },
    ], lots: [
      { x: -110.5, z: 78, w: 12, d: 17, h: 11, style: 'loft', roof: 'deck' },
      { x: -111, z: 30, w: 13, d: 19, h: 17, style: 'brick', roof: 'tank' },
    ],
  },
  { // Seaholm and the market on Lamar
    seed: 33, heroes: [
      { x: -193.5, z: 80, build: seaholm, seed: 5, solids: [[0, 1.5, 36, 17, 13], [0, 0.6, 27, 11, 17], [0, -9.4, 23, 5, 29]] },
      { x: -190.5, z: 27, build: market, seed: 6, solids: [[0, 0, 33, 27, 8.7]] },
    ], lots: [{ x: -189, z: 55, w: 26, d: 11, h: 12, style: 'loft', roof: 'snowman', lights: true }],
  },
  { // West Sixth, near
    seed: 44, heroes: [{ x: -85, z: -24, build: sixthGuadalupe, seed: 7, solids: [[0, 0, 22, 24, 18.5], [-0.8, -1.3, 19.4, 21, 34], [-1.7, -2.7, 16.6, 17.6, 48], [-2.7, -4.2, 13.6, 14, 67]] }],
    lots: [
      { x: -112, z: -19, w: 20, d: 15, h: 15, style: 'brick', roof: 'deck', lights: true },
      { x: -137, z: -20, w: 19, d: 17, h: 31, style: 'condo', roof: 'tree' },
      { x: -112, z: -45, w: 19, d: 17, h: 26, style: 'glass', roof: 'plant' },
      { x: -136, z: -47, w: 18, d: 17, h: 18, style: 'deco', roof: 'tank' },
      { x: -84, z: -55, w: 18, d: 17, h: 22, style: 'loft', roof: 'deck', lights: true },
      { x: -88, z: -84, w: 20, d: 17, h: 15, style: 'brick', roof: 'tank' },
      { x: -117, z: -83, w: 22, d: 18, h: 19, style: 'condo', roof: 'snowman', lights: true },
    ],
  },
  { // West Sixth, toward Lamar
    seed: 55, lots: [
      { x: -163, z: -19, w: 20, d: 15, h: 13, style: 'loft', roof: 'tree', lights: true },
      { x: -191, z: -20, w: 24, d: 17, h: 17, style: 'brick', roof: 'tank', sign: 'Merry' },
      { x: -164, z: -47, w: 19, d: 18, h: 24, style: 'glass', color: 0x2f7088, roof: 'deck' },
      { x: -192, z: -49, w: 20, d: 18, h: 13, style: 'deco', roof: 'plant', lights: true },
      { x: -148, z: -84, w: 21, d: 17, h: 14, style: 'loft', roof: 'tank' },
      { x: -177, z: -85, w: 22, d: 18, h: 18, style: 'condo', roof: 'deck', lights: true },
      { x: -202, z: -84, w: 14, d: 16, h: 10, style: 'brick', roof: 'tree' },
    ],
  },
  { // Congress Avenue, west side
    seed: 66, heroes: [
      { x: -29.5, z: -23, build: oneAmerican, seed: 8, solids: [[0, 0, 26, 26, 11.5], [0, 0, 22.4, 22.4, 21.5], [0, 0, 18.4, 18.4, 30.5], [0, 0, 14, 14, 42], [0, 0, 6, 6, 48]] },
      { x: -51, z: -53, build: gothic, seed: 9, solids: [[0, 0, 15, 15, 30], [0, 0, 7, 9, 36]] },
    ], lots: [
      { x: -51.5, z: -18, w: 13, d: 17, h: 17, style: 'brick', roof: 'deck', lights: true },
      { x: -26, z: -55, w: 20, d: 17, h: 20, style: 'deco', roof: 'plant' },
      { x: -27, z: -84, w: 20, d: 18, h: 15, style: 'brick', roof: 'tree', lights: true },
      { x: -51, z: -83, w: 14, d: 18, h: 19, style: 'glass', roof: 'tank' },
    ],
  },
  { // Congress to Waller Creek, north of Sixth
    seed: 77, heroes: [{ x: 27, z: -43, build: theatre, seed: 10, solids: [[0, 0, 19, 17, 14], [2, -3, 12, 8, 19]] }],
    lots: [
      { x: 27, z: -76, w: 19, d: 20, h: 18, style: 'glass', color: 0x4a4f9c, roof: 'deck', lights: true },
      { x: 54, z: -42, w: 20, d: 18, h: 25, style: 'condo', roof: 'tree' },
      { x: 81, z: -41, w: 19, d: 17, h: 16, style: 'brick', roof: 'tank', lights: true },
      { x: 108, z: -41, w: 20, d: 18, h: 27, style: 'glass', roof: 'plant' },
      { x: 55, z: -75, w: 20, d: 18, h: 16, style: 'brick', roof: 'snowman', lights: true },
      { x: 83, z: -70, w: 18, d: 16, h: 20, style: 'deco', roof: 'tank' },
      { x: 126.5, z: -34, w: 10, d: 14, h: 12, style: 'loft', roof: 'deck' },
    ],
  },
  { // Frost's neighbours down to the lake
    seed: 88, heroes: [
      { x: 71, z: 64, build: mastHotel, seed: 11, solids: [[0, 0, 23, 17, 7], [0, -1, 21, 12, 38], [0.4, -0.8, 8.4, 13.4, 45]] },
      { x: 54, z: 92, build: garage, seed: 12, solids: [[0, 0, 24, 22, 13.6]] },
      { x: 26, z: 88, build: pocketPark, seed: 13, solids: [] },
    ], lots: [
      { x: 24, z: 16, w: 19, d: 12, h: 13, style: 'brick', roof: 'tank' },
      { x: 53, z: 37, w: 17, d: 19, h: 25, style: 'deco', roof: 'plant', lights: true },
      { x: 50, z: 66, w: 13, d: 15, h: 13, style: 'loft', roof: 'tree' },
      { x: 76, z: 37, w: 18, d: 17, h: 21, style: 'glass', color: 0x2f7088, roof: 'deck', lights: true },
    ],
  },
  { // Waterline and Red River
    seed: 99, heroes: [{ x: 128.5, z: 58, build: waterline, seed: 14, solids: [[0, 0, 17, 19.5, 26], [-0.8, -1, 15, 16.4, 48], [-1.8, -2.2, 12.6, 13.6, 69]] }],
    lots: [
      { x: 104, z: 56, w: 19, d: 15, h: 20, style: 'condo', roof: 'deck', lights: true },
      { x: 101, z: 34, w: 17, d: 13, h: 12, style: 'brick', roof: 'snowman' },
      { x: 125, z: 34, w: 16, d: 14, h: 15, style: 'loft', roof: 'tank', lights: true },
    ],
  },
];

export default function skyline(ctx: WorldCtx) {
  for (const blk of BLOCKS) {
    const b = new Builder(), rng = makeRng(blk.seed);
    for (const h of blk.heroes ?? []) {
      b.push(h.x, 0, h.z); h.build(b, makeRng(h.seed * 101)); b.pop();
      for (const [dx, dz, w, d, top] of h.solids) ctx.solid(h.x + dx, h.z + dz, w, d, top);
    }
    for (const l of blk.lots ?? []) {
      midrise(b, ctx, rng, l);
      // a street tree or lamp at the south-east kerb when there is room
      const x = l.x + l.w / 2 + 3.6, z = l.z + l.d / 2 + 3;
      if (isFree(x, z, 1.2)) { if (rng.chance(0.5)) lamp(b, x, z); else oak(b, x, z, 0.55, rng, { wrapped: true }); }
    }
    streetGlow(ctx.add(b));
  }
}
