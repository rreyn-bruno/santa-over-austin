import * as THREE from 'three';
import { C, WARM_BULBS, WINDOWS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';
import { Builder, type P } from '../../kit/Builder';
import { FONT_DISPLAY, FONT_SIGN, fitText } from '../../kit/signs';
import type { Surf } from '../../kit/shaders';
import { isFree } from '../layout';
import { blend, car, garland, lamp, light, snowman, wreath } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';

/* ------------------------------ shared helpers ------------------------------ */

/** Blend two hex colours. */
export const mix = (a: number, b: number, t: number) => blend(a, b, Math.min(1, Math.max(0, t)));
/** Vertical gradient for a shape of height h. */
const rise = (lo: number, hi: number, h: number) => (_x: number, y: number) => mix(lo, hi, y / h);

/* materials used again and again */
const IRON: P = { mat: 'plain', snow: 0 }, LEDGE: P = { mat: 'stone', snow: 1 }, GLASSY: P = { mat: 'gloss', snow: 0 };
/** Dark panes carry a trace of the night sky, or the lamplit street turns them brown from above. */
const PANE: P = { ...GLASSY, glow: 0.17 };
const COPING = 0xa39c8e, TAR = 0x33363c, STEEL = 0x767d87, GRAPHITE = 0x2b3038, FRAME = 0x3f4b59;
const HULL: P = { mat: 'plain', snow: 0 };
/** Office ceilings: neutral whites, a few warmer. Homes use WINDOWS. */
const OFFICE = [0xffd49a, 0xffcb8c, 0xffe0b4, 0xffc27c, 0xffe6c6, 0xf2e2cc] as const;
const HOMES = [...WINDOWS.slice(0, 6), 0xffc98a, 0xffb878, 0xb4c8e6] as const;

const QUAD = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
interface Curtain { x?: number; y: number; z?: number; ry?: number; w: number; h: number; cols: number; rows: number; rng: Rng; moods?: readonly number[]; colors?: readonly number[]; glass?: number; fillX?: number; fillY?: number; glow?: number }
/**
 * Curtain wall: every bay is a pane of dark reflective glass, no two hung at quite the same angle, and here and there
 * a run of neighbouring bays is lit, because offices light up by the room and by the floor.
 */
export function curtain(b: Builder, o: Curtain) {
  const { rng, cols, rows } = o, cw = o.w / cols, ch = o.h / rows, ww = cw * (o.fillX ?? 0.9), wh = ch * (o.fillY ?? 0.7), glass = o.glass ?? 0x3a5878;
  b.push(o.x ?? 0, o.y, o.z ?? 0, o.ry ?? 0);
  for (let r = 0; r < rows; r++) {
    const mood = rng.pick(o.moods ?? OFFICE_MOODS), tone = rng.pick(o.colors ?? OFFICE), level = (o.glow ?? 0.32) * rng.range(0.55, 1.15);
    let on = false;
    for (let c = 0; c < cols; c++) {
      on = rng() < (on ? 0.3 + mood * 0.65 : mood * 0.5);
      const x = -o.w / 2 + cw * (c + 0.5), y = ch * r + (ch - wh) * 0.6;
      if (on) b.pane(ww, wh, tone, { x, y, z: 0.05, glow: level * rng.range(0.7, 1.15) });
      else b.mesh(QUAD, mix(glass, 0x141e2c, rng() * 0.6), { x, y, z: 0.05, sx: ww, sy: wh, ry: rng.range(-0.02, 0.02), rx: rng.range(-0.02, 0.02), ...PANE });
    }
  }
  b.pop();
}
const OFFICE_MOODS = [0, 0.05, 0.08, 0.16, 0.3, 0.85] as const, HOME_MOODS = [0.12, 0.22, 0.35, 0.5] as const;

type WindowOpts = Omit<Partial<Parameters<Builder['windows']>[0]>, 'x' | 'y' | 'z' | 'ry' | 'w' | 'h' | 'rng'>;
/**
 * Windows on the two faces the camera sees (south and east), each floor with its own mood. `glass` makes it a
 * curtain wall instead of separate sashes. `inset` is the blank margin at each corner; `off` replaces the distance of
 * both walls from the centre.
 */
export function facade(b: Builder, rng: Rng, w: number, d: number, y: number, h: number, colsW: number, colsD: number, rows: number, o: WindowOpts & { off?: number; inset?: number; moods?: readonly number[]; glass?: number } = {}) {
  const rh = h / rows, m = 2 * (o.inset ?? 0.3);
  if (o.glass !== undefined) {
    const at = { rng, y, h, rows, glass: o.glass, moods: o.moods, colors: o.colors, glow: o.glow, fillX: o.fillX, fillY: o.fillY };
    curtain(b, { ...at, z: o.off ?? d / 2, w: w - m, cols: colsW }); curtain(b, { ...at, x: o.off ?? w / 2, ry: Math.PI / 2, w: d - m, cols: colsD });
    return;
  }
  for (let r = 0; r < rows; r++) {
    const lit = rng.pick(o.moods ?? HOME_MOODS), at = { colors: HOMES, ...o, glow: (o.glow ?? 0.34) * rng.range(0.75, 1.15), rng, lit, y: y + r * rh, h: rh, rows: 1 };
    b.windows({ ...at, z: o.off ?? d / 2, w: w - m, cols: colsW }).windows({ ...at, x: o.off ?? w / 2, ry: Math.PI / 2, w: d - m, cols: colsD });
  }
}
/** Soft light washing over a wall: a light pool stood upright, facing +z before ry. */
export function wash(b: Builder, x: number, y: number, z: number, r: number, color: number, strength: number, ry = 0, rv = r) {
  b.pushR(x, y, z, Math.PI / 2, ry, 0).pool(0, 0, r, color, strength, 0, rv).pop();
}
/** Floodlights tucked behind a ledge on the south and east sides of a w x d block, shining on whatever stands above it. */
export function floods(b: Builder, w: number, d: number, y: number, color: number = C.candle, k = 0.24, r = 5) {
  for (const u of [-0.32, 0.32]) { light(b, u * w, y, d / 2 + 0.8, r, color, k); light(b, w / 2 + 0.8, y, u * d, r, color, k); }
}
/** Floppy Santa hat in red felt; y is the brim. */
export function santaHat(b: Builder, x: number, y: number, z: number, s: number) {
  const felt: P = { mat: 'cloth', snow: 0.35, smooth: true };
  b.push(x, y, z, 0, s);
  b.torus(1.2, 0.36, 0xc2bdb2, { y: 0.25, rx: Math.PI / 2, segs: 16, sides: 7, snow: 0.6, mat: 'fur', smooth: true });
  b.cyl(0.85, 1.2, 1.1, 12, C.red, { ...felt, y: 0.3 }).cyl(0.42, 0.85, 1.05, 12, C.red, { ...felt, x: 0.02, y: 1.35, rz: -0.28 }).cyl(0.12, 0.42, 1, 10, C.red, { ...felt, x: 0.32, y: 2.3, rz: -1.15 });
  b.sphere(0.38, 0xc2bdb2, { x: 1.35, y: 2.65, snow: 0.6, mat: 'fur', smooth: true, detail: 0 }).pop();
}

/** The two visible faces of a w x d block, each as a local frame with +z pointing out of the wall. */
function faces(b: Builder, w: number, d: number, fn: (span: number, off: number, east: boolean) => void) {
  b.at(0, 0, 0, 0, () => fn(w, d / 2, false));
  b.at(0, 0, 0, Math.PI / 2, () => fn(d, w / 2, true));
}
const pad = (b: Builder, w: number, d: number) => b.box(w + 3.6, 0.3, d + 3.6, C.sidewalk, { snow: 0.75, mat: 'stone' });

const AWNINGS = [0x5a1f22, 0x22402f, 0x2a3f46, 0x4d4334, 0x33363c] as const;
const SHOPS = ['BAKERY', 'BOOTS', 'VINYL', 'KOLACHES', 'TAMALES', 'BOOKS', 'TOYS', 'COFFEE', 'FLOWERS', 'PIZZA', 'HATS', 'GIFTS', 'CANDY', 'GUITARS'] as const;
let shopNo = 0;

/** Ground floor: glazed shopfronts in dark joinery, some closed for the night, canvas awnings and a painted fascia. */
function shops(b: Builder, rng: Rng, w: number, d: number, h = 3.6) {
  faces(b, w, d, (span, off, east) => {
    const bays = Math.max(2, Math.round(span / 5)), bw = span / bays, frame = rng.pick([0x1d2420, 0x241a17, 0x1b1f28]), door = rng.int(0, bays - 1);
    for (let i = 0; i < bays; i++) {
      const x = -span / 2 + bw * (i + 0.5), gw = bw - 0.8, open = rng.chance(0.62), warm = rng.pick([0xffbe78, 0xffb062, 0xffd6a0]), glow = open ? rng.range(0.24, 0.4) : 0.09;
      // recess, stall riser, two or three lights of glass, transom bar with fanlights above
      b.box(gw + 0.25, h - 0.55, 0.1, frame, { x, y: 0.3, z: off, snow: 0, mat: 'wood' });
      const parts = i === door ? 3 : 2, pw = gw / parts;
      for (let k = 0; k < parts; k++) {
        const px = x - gw / 2 + pw * (k + 0.5), isDoor = i === door && k === 1;
        b.pane(pw - 0.12, h - (isDoor ? 1.25 : 1.75), warm, { x: px, y: isDoor ? 0.42 : 0.9, z: off + 0.07, glow: glow * rng.range(0.85, 1.1) }).pane(pw - 0.12, 0.42, warm, { x: px, y: h - 0.76, z: off + 0.07, glow: glow * 0.8 });
      }
      b.box(gw + 0.3, 0.14, 0.3, COPING, { x, y: 0.72, z: off + 0.1, ...LEDGE });
      if (rng.chance(east ? 0.4 : 0.6)) awning(b, x, h - 0.4, off + 0.05, bw - 0.6, rng.pick(AWNINGS));
      else if (i === door) wreath(b, x, h - 1.55, off + 0.16, 0.4);
    }
    b.box(span + 0.2, 0.22, 0.45, COPING, { y: h - 0.28, z: off + 0.05, ...LEDGE });
    if (!east) {
      const name = SHOPS[shopNo++ % SHOPS.length], x = -span / 2 + bw / 2;
      b.sign(`shop-${name}`, 4, 0.8, (g, sw, sh) => {
        g.fillStyle = ['#1f3027', '#3a1c1d', '#1e2530'][name.length % 3]; g.fillRect(0, 0, sw, sh);
        g.strokeStyle = 'rgba(214,190,140,.55)'; g.lineWidth = 1.5; g.strokeRect(4, 4, sw - 8, sh - 8);
        g.fillStyle = '#d9c393'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, name.split('').join('\u200a'), sw / 2, sh * 0.56, sw * 0.84, sh * 0.74, FONT_SIGN, '600');
      }, { x, y: h + 0.12, z: off + 0.12, glow: 0.2, ppu: 30 });
      for (const u of [-1.3, 1.3]) b.rod([x + u, h + 1.1, off], [x + u, h + 1.25, off + 0.6], 0.03, C.ink, { ...IRON, sides: 3 }).bulb(x + u, h + 1.1, off + 0.6, C.candle, 0.55, 0);
    }
    b.pool(0, off + 1.6, span * 0.42, C.amber, 0.16, 0.34, 2.6);
  });
}
/** One canvas awning with a valance and snow on its slope. */
function awning(b: Builder, x: number, y: number, z: number, w: number, color: number) {
  b.box(w, 0.06, 1.45, color, { x, y: y - 0.3, z: z + 0.6, rx: 0.44, snow: 0.6, mat: 'cloth' }).box(w, 0.26, 0.04, mix(color, 0xb9ab8c, 0.18), { x, y: y - 0.82, z: z + 1.25, snow: 0, mat: 'cloth' });
}

/* ------------------------------ what lives on roofs ------------------------------ */

function waterTank(b: Builder, x: number, y: number, z: number, s = 1) {
  b.push(x, y, z, 0.3, s);
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.rod([u * 1.2, 0, v * 1.2], [u, 2.2, v], 0.1, C.ink, { ...IRON, sides: 4 });
  for (const v of [-1, 1]) b.rod([-1.1, 0.3, v * 1.1], [1.05, 2, v * 1.05], 0.05, C.ink, { ...IRON, sides: 3 }).rod([1.1, 0.3, v * 1.1], [-1.05, 2, v * 1.05], 0.05, C.ink, { ...IRON, sides: 3 });
  b.cyl(1.62, 1.7, 2.6, 14, 0x6b4a34, { y: 2.2, snow: 0, mat: 'wood', smooth: true }).cone(1.95, 1.2, 14, 0x4a3b33, { y: 4.8, mat: 'shingle' });
  for (const v of [2.5, 3.3, 4.2]) b.cyl(1.72, 1.72, 0.07, 14, C.ink, { y: v, ...IRON });
  b.pop();
}
/** Air handler: louvred steel box on skids with a fan cowl and a lid of snow. */
function hvac(b: Builder, x: number, y: number, z: number, w = 2.1, h = 1.3, d = 1.7) {
  b.box(w, h, d, STEEL, { x, y: y + 0.2, z, mat: 'metal' }).box(w * 0.8, h * 0.55, 0.05, GRAPHITE, { x, y: y + 0.45, z: z + d / 2, ...IRON });
  b.cyl(d * 0.32, d * 0.32, 0.22, 10, GRAPHITE, { x, y: y + h + 0.18, z, mat: 'metal', snow: 0.3 });
  for (const s of [-1, 1]) b.box(0.14, 0.2, d, GRAPHITE, { x: x + s * w * 0.35, y, z, ...IRON });
}
/** Glazed roof lantern, ridge along x, with a little light coming up from the stairwell below. */
function skylight(b: Builder, x: number, y: number, z: number, w: number, d: number, glow = 0.2, color = 0xffc98a) {
  const a = 0.92, L = d / 2 / Math.sin(a), n = Math.max(2, Math.round(w / 1.3));
  b.push(x, y, z).box(w + 0.2, 0.42, d + 0.2, GRAPHITE, { mat: 'metal', snow: 0.6 });
  for (const s of [0, Math.PI]) for (let i = 0; i < n; i++) { const u = -w / 2 + (w / n) * (i + 0.5); b.pushR(0, 0.42, 0, 0, s, 0).pane(w / n - 0.12, L - 0.08, color, { x: u, z: d / 2, rx: -a, glow: glow * (0.8 + 0.3 * ((i * 0.7) % 1)) }).pop(); }
  b.box(w + 0.1, 0.1, 0.16, GRAPHITE, { y: 0.42 + L * Math.cos(a) - 0.06, mat: 'metal', snow: 1 }).pop();
}
/** A few pipes and a hatch; every flat roof has them. */
function vents(b: Builder, rng: Rng, w: number, d: number) {
  for (let i = 0; i < 4; i++) { const x = rng.range(-0.4, 0.42) * w, z = rng.range(-0.05, 0.42) * d, h = rng.range(0.5, 1.2); b.cyl(0.1, 0.1, h, 6, STEEL, { x, z, ...IRON }); if (i < 2) b.cyl(0.24, 0.16, 0.18, 7, STEEL, { x, y: h, z, mat: 'metal' }); }
}
type Roof = 'tank' | 'deck' | 'tree' | 'plant' | 'snowman';
/** Parapet plus something worth looking down at. */
function roof(b: Builder, rng: Rng, w: number, d: number, h: number, trim: number, kind: Roof, wall: Surf = 'plaster') {
  for (const s of [-1, 1]) {
    b.box(w + 0.3, 0.85, 0.42, trim, { y: h, z: (s * (d - 0.1)) / 2, mat: wall, snow: 0 }).box(0.42, 0.85, d - 0.5, trim, { x: (s * (w - 0.1)) / 2, y: h, mat: wall, snow: 0 });
    b.box(w + 0.55, 0.14, 0.62, COPING, { y: h + 0.85, z: (s * (d - 0.1)) / 2, ...LEDGE }).box(0.62, 0.14, d - 0.6, COPING, { x: (s * (w - 0.1)) / 2, y: h + 0.85, ...LEDGE });
  }
  b.push(0, h, 0);
  b.box(w - 0.5, 0.1, d - 0.5, TAR, { snow: 0.86 });
  vents(b, rng, w, d);
  // stair house: steel door with a wired-glass light, and one lamp over it that nobody turned off
  const sx = -w * 0.26, sz = -d * 0.24, dz = sz + d * 0.14;
  b.box(w * 0.28, 2.5, d * 0.28, 0x6a5a50, { x: sx, z: sz, mat: 'brick' }).box(w * 0.28 + 0.4, 0.2, d * 0.28 + 0.4, COPING, { x: sx, y: 2.5, z: sz, ...LEDGE });
  b.box(1.25, 2.05, 0.08, GRAPHITE, { x: sx, y: 0.1, z: dz + 0.02, ...IRON }).box(1.02, 1.9, 0.08, 0x3c4a48, { x: sx, y: 0.1, z: dz + 0.05, ...IRON }).pane(0.42, 0.5, 0xffc27a, { x: sx, y: 1.25, z: dz + 0.1, glow: 0.24 });
  b.bulb(sx, 2.32, dz + 0.22, C.candle, 0.8, 0).pool(sx, dz + 0.9, 1.7, C.amber, 0.26, 0.16);
  if (kind === 'tank' || kind === 'plant') skylight(b, -w * 0.2, 0.08, d * 0.24, 3.8, 2.4, 0.18);
  if (kind === 'tank') { waterTank(b, w * 0.2, 0, -d * 0.12, 0.95); hvac(b, w * 0.28, 0.1, d * 0.28); }
  if (kind === 'plant') {
    for (let i = 0; i < 3; i++) hvac(b, w * (0.05 + i * 0.15), 0.1, d * 0.2, 2, 1.4, 1.8);
    b.box(w * 0.42, 0.45, 0.5, STEEL, { x: w * 0.2, y: 0.5, z: -d * 0.02, mat: 'metal' });
    b.rod([w * 0.3, 0, -d * 0.3], [w * 0.3, 6, -d * 0.3], 0.07, C.ink, { ...IRON, r2: 0.03 }).bulb(w * 0.3, 6.1, -d * 0.3, 0xff3a2e, 1, 0.8);
  }
  if (kind === 'deck') {
    b.box(w * 0.62, 0.16, d * 0.56, 0x6f5140, { x: w * 0.12, z: d * 0.14, snow: 0.5, mat: 'wood' });
    const x0 = -w * 0.17, x1 = w * 0.42, z0 = -d * 0.12, z1 = d * 0.41, y = 3;
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) b.cyl(0.06, 0.07, y, 5, C.ink, { x, z, ...IRON });
    for (const [p, q] of [[[x0, z0], [x1, z1]], [[x1, z0], [x0, z1]], [[x0, z1], [x1, z1]], [[x1, z0], [x1, z1]]]) b.lights([p[0], y, p[1]], [q[0], y, q[1]], WARM_BULBS, { sag: 0.6, gap: 0.95, size: 0.6, twinkle: 0.2 });
    // market umbrellas nobody took in, wearing the snow
    for (const x of [0.02, 0.28]) b.cone(1.3, 0.62, 10, rng.pick([0x5a1f22, 0x24473a, 0x7c6a4a]), { x: w * x, y: 1.95, z: d * 0.2, mat: 'cloth', snow: 0.55, smooth: true }).cyl(0.05, 0.05, 2.05, 5, 0x4e3626, { x: w * x, z: d * 0.2, snow: 0 }).cyl(0.7, 0.7, 0.07, 10, 0x5a4232, { x: w * x, y: 0.9, z: d * 0.2, mat: 'wood', snow: 0.6 });
    b.pool(w * 0.12, d * 0.14, w * 0.17, C.candle, 0.13, 0.2, d * 0.17);
  }
  if (kind === 'tree') { xmasTree(b, w * 0.16, 0, d * 0.12, Math.min(8, w * 0.48), { size: 0.7 }); b.pool(w * 0.16, d * 0.12, w * 0.22, C.candle, 0.26, 0.12); }
  if (kind === 'snowman') { b.push(w * 0.2, 0, d * 0.16); snowman(b, 0, 0, 1.15, { hat: 'cowboy', ry: 0.4 }); b.pop(); hvac(b, -w * 0.1, 0.1, d * 0.26); }
  b.pop();
}
/** Bulbs along the south and east roof edges. */
function edgeLights(b: Builder, w: number, d: number, y: number, colors: readonly number[] = WARM_BULBS, size = 0.55) {
  const o = { gap: 1, size, twinkle: 0.25 };
  b.lights([-w / 2, y, d / 2 + 0.35], [w / 2, y, d / 2 + 0.35], colors, o).lights([w / 2 + 0.35, y, d / 2], [w / 2 + 0.35, y, -d / 2], colors, o);
}
/** Free-standing channel letters on a rooftop scaffold, facing the lake. */
function roofSign(b: Builder, text: string, x: number, y: number, z: number, w: number, h: number, color: string, ry = 0) {
  b.push(x, y, z, ry);
  for (const u of [-0.42, -0.14, 0.14, 0.42]) b.rod([w * u, 0, -0.2], [w * u, h + 0.5, -0.2], 0.07, C.ink, { ...IRON, sides: 4 }).rod([w * u, 0, -1.7], [w * u, h * 0.8, -0.2], 0.06, C.ink, { ...IRON, sides: 4 });
  for (const v of [0.7, h * 0.5 + 0.7]) b.box(w, 0.1, 0.12, C.ink, { y: v, z: -0.2, mat: 'metal' });
  b.sign(`roof-${text}`, w, h, (g, sw, sh) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    let px = sh * 0.82;
    do { g.font = `400 ${px}px "${FONT_DISPLAY}"`; px -= 2; } while (g.measureText(text).width > sw * 0.88);
    g.strokeStyle = '#15100e'; g.lineWidth = sh * 0.11; g.strokeText(text, sw / 2, sh * 0.54); // sheet-metal returns
    g.fillStyle = '#3a1512'; g.fillText(text, sw / 2, sh * 0.54);
    g.shadowColor = color; g.shadowBlur = sh * 0.05; g.strokeStyle = color; g.lineWidth = sh * 0.022; g.strokeText(text, sw / 2, sh * 0.54); g.shadowBlur = 0; // tube round the edge
    g.fillStyle = color; g.globalAlpha = 0.5; g.fillText(text, sw / 2, sh * 0.54); g.globalAlpha = 1;
  }, { y: 0.9, glow: 0.62, ppu: 32 });
  b.pop();
}

/* ------------------------------ everyday buildings ------------------------------ */

type Style = 'brick' | 'deco' | 'glass' | 'condo' | 'loft';
interface Lot { x: number; z: number; w: number; d: number; h: number; style: Style; color?: number; roof?: Roof; lights?: boolean; sign?: string }
const STYLE_COLORS: Record<Style, readonly number[]> = {
  brick: [0xa3533f, 0x8c4838, 0xae6a4c, 0x83503f], deco: [0xc9bca0, 0xbab0a0, 0xd0bd98], glass: [0x3f6288, 0x3d6474, 0x4a5a82, 0x3a6070],
  condo: [0xaaa598, 0x929eaa, 0xb08e7c, 0x929e90], loft: [0x5a636e, 0x73604f, 0x52646a],
};

function midrise(b: Builder, ctx: WorldCtx, rng: Rng, l: Lot) {
  const { w, d, h, style } = l, wall = l.color ?? rng.pick(STYLE_COLORS[style]), base = 4.2;
  const rows = Math.max(1, Math.round((h - base - 1) / 2.7)), cw = Math.round(w / 2.5), cd = Math.round(d / 2.5), wh = h - base - 1;
  b.push(l.x, 0, l.z);
  pad(b, w, d);
  let trim: number = COPING, skinMat: Surf = 'stone';
  /** Continuous sill course under each floor of windows: a line of stone with a line of snow on it. */
  const sills = (sw: number, sd: number, y0: number, rh: number, n: number, up: number, col: number, t = 0.13) => { for (let r = 0; r < n; r++) b.box(sw + 0.24, t, sd + 0.24, col, { y: y0 + r * rh + up, ...LEDGE }); };
  if (style === 'brick') {
    b.box(w, h, d, wall, { mat: 'brick', snow: 0 }).box(w + 0.4, 0.4, d + 0.4, COPING, { y: base - 0.4, ...LEDGE });
    facade(b, rng, w, d, base + 0.2, wh, cw, cd, rows, { arch: true, fillX: 0.44, fillY: 0.68, moods: [0.15, 0.3, 0.5] });
    sills(w, d, base + 0.2, wh / rows, rows, (wh / rows) * 0.16 - 0.14, 0x9a8f7c);
    // corbelled brick cornice
    b.box(w + 0.3, 0.3, d + 0.3, wall, { y: h - 1.5, mat: 'brick', snow: 0 }).box(w + 0.8, 0.45, d + 0.8, COPING, { y: h - 0.75, ...LEDGE });
    faces(b, w, d, (span, off) => { const n = Math.round(span / 1.25); for (let i = 0; i <= n; i++) b.box(0.26, 0.5, 0.36, COPING, { x: -span / 2 + 0.15 + (i * (span - 0.3)) / n, y: h - 1.25, z: off + 0.12, snow: 0, mat: 'stone' }); });
    // iron fire escape on the east wall
    for (let r = 1; r < rows; r++) {
      const y = base + (r * wh) / rows, s = r % 2 ? 1 : -1;
      b.box(1.1, 0.08, 4.6, C.ink, { x: w / 2 + 0.6, y, snow: 0.9, mat: 'metal' });
      for (const v of [0.45, 0.85]) b.box(0.05, 0.05, 4.6, C.ink, { x: w / 2 + 1.12, y: y + v, mat: 'metal', snow: 0.7 });
      for (const u of [-2.25, 0, 2.25]) b.box(0.05, 0.85, 0.05, C.ink, { x: w / 2 + 1.12, y, z: u, ...IRON });
      if (r > 1) b.rod([w / 2 + 0.7, y - wh / rows, s * 1.9], [w / 2 + 0.7, y, -s * 1.9], 0.1, C.ink, { ...IRON, sides: 4 });
    }
    trim = wall; skinMat = 'brick';
  } else if (style === 'deco') {
    const h1 = h * 0.74, w2 = w * 0.74, d2 = d * 0.74, r1 = Math.max(1, Math.round((h1 - base) / 2.7)), pier = mix(wall, 0xd8cdb8, 0.25);
    b.box(w, h1, d, wall, { mat: 'plaster' }).box(w2, h - h1, d2, wall, { y: h1, mat: 'plaster' }).box(w + 0.5, 0.35, d + 0.5, pier, { y: h1 - 0.2, ...LEDGE }).box(w2 + 0.4, 0.35, d2 + 0.4, pier, { y: h - 0.6, ...LEDGE });
    facade(b, rng, w, d, base, h1 - base - 0.6, cw, cd, r1, { fillX: 0.42, fillY: 0.7 });
    facade(b, rng, w2, d2, h1 + 0.4, h - h1 - 1, cw - 1, cd - 1, Math.max(1, Math.round((h - h1) / 2.8)), { fillX: 0.42, fillY: 0.7 });
    faces(b, w, d, (span, off, east) => { const n = east ? cd : cw; for (let i = 0; i <= n; i++) b.box(0.45, h1 - base + 0.75, 0.42, pier, { x: -span / 2 + 0.45 + (i * (span - 0.9)) / n, y: base, z: off + 0.05, mat: 'plaster', snow: 1 }); });
    floods(b, w2, d2, h1 + 0.6, 0xffdcb4, 0.11, 3.4); // the setback is quietly floodlit
    trim = pier;
  } else if (style === 'glass') {
    b.box(w, h, d, FRAME, { mat: 'plain', snow: 0 });
    facade(b, rng, w, d, base, wh + 0.4, cw + 2, cd + 2, rows, { glass: wall, inset: 0.15, fillX: 0.94, fillY: 0.76 });
    faces(b, w, d, (span, off, east) => { const n = east ? cd + 2 : cw + 2; for (let i = 0; i <= n; i += 2) b.box(0.1, wh + 0.8, 0.24, 0x6d7885, { ...HULL, x: -span / 2 + 0.15 + (i * (span - 0.3)) / n, y: base, z: off + 0.1 }); });
    b.box(w + 0.3, 0.5, d + 0.3, 0x6d7885, { y: h - 0.75, mat: 'plain' });
    trim = 0x6d7885; skinMat = 'plain';
  } else {
    const loft = style === 'loft', slab = loft ? 0x7b6350 : 0xa9a294, mat: Surf = loft ? 'metal' : 'plaster';
    b.box(w - 1, h, d - 1, wall, { snow: 0, mat: loft ? 'siding' : 'plaster' });
    facade(b, rng, w - 1, d - 1, base, wh, cw, cd, rows, { fillX: loft ? 0.7 : 0.5, fillY: 0.68, moods: [0.12, 0.25, 0.4] });
    faces(b, w - 1, d - 1, (span, off, east) => {
      const n = east ? cd : cw, s = span / n;
      for (let r = 0; r < rows; r++) for (let i = r % 2; i < n; i += 2) {
        const y = base + (r * wh) / rows, x = -span / 2 + s * (i + 0.5);
        // balcony: slab, glass or railing front, handrail with snow along it
        b.box(s * 1.05, 0.16, 1.25, slab, { x, y, z: off + 0.6, mat: 'stone' }).box(s * 1.05, 0.62, 0.05, loft ? C.ink : 0x39485a, { x, y: y + 0.2, z: off + 1.18, snow: 0, mat: loft ? 'metal' : 'gloss' }).box(s * 1.07, 0.06, 0.1, GRAPHITE, { x, y: y + 0.84, z: off + 1.18, mat: 'metal' });
        if (rng.chance(0.13)) b.lights([x - s * 0.45, y + 0.9, off + 1.28], [x + s * 0.45, y + 0.9, off + 1.28], WARM_BULBS, { gap: 0.55, size: 0.4, twinkle: 0.3 });
      }
    });
    trim = slab; skinMat = mat;
  }
  const slim = style === 'condo' || style === 'loft';
  shops(b, rng, slim ? w - 1 : w, slim ? d - 1 : d);
  const k = style === 'deco' ? 0.74 : slim ? 1 - 1 / w : 1;
  roof(b, rng, w * k, d * k, h, trim, l.roof ?? rng.pick(['tank', 'deck', 'plant', 'tree'] as const), skinMat);
  if (l.lights) edgeLights(b, w * k, d * k, h + 1.05);
  if (l.sign) roofSign(b, l.sign, 0, h + 0.4, (d * k) / 2 - 0.9, Math.min(w * 0.96, 15), 4.6, l.sign === 'Howdy' ? '#ff6a4a' : '#ffd9a0');
  b.pop();
  ctx.solid(l.x, l.z, w, d, h + 1);
}

/* ------------------------------ hero towers (origin = centre of the lot) ------------------------------ */
type Tower = (b: Builder, rng: Rng) => void;

/** Glass on every camera-facing facet of a many-sided plan. */
function facets(b: Builder, rng: Rng, plan: [number, number][], y: number, h: number, rows: number, o: Partial<Curtain> = {}) {
  plan.forEach(([x, z], i) => {
    const [u, v] = plan[(i + 1) % plan.length], nx = z - v, nz = u - x;
    if (nx * 0.41 + nz * 0.91 < 0.1 * Math.hypot(nx, nz)) return;
    curtain(b, { cols: 1, fillX: 0.92, ...o, x: (x + u) / 2, z: (z + v) / 2, y, ry: Math.atan2(nx, nz), w: Math.hypot(nx, nz), h, rows, rng });
  });
}
const oval = (rx: number, rz: number, n: number): [number, number][] => Array.from({ length: n }, (_, i) => { const a = Math.PI / 2 - ((i + 0.5) / n) * Math.PI * 2; return [Math.cos(a) * rx, Math.sin(a) * rz]; });
/** Frosted light box: brightest at the foot, where the fittings are. */
const lantern = (h: number, lo = 0xffd6a0, hi = 0x4d3a28) => rise(lo, hi, h);

/** Tall, slim and softly curved, with an angled lantern on top. */
const austonian: Tower = (b, rng) => {
  const stone = 0xa8a196, plan = oval(8.2, 7, 16), H = 55;
  pad(b, 18, 16);
  b.box(17.4, 5, 15.4, 0x7d766c, { mat: 'stone', snow: 0 }).box(18, 0.5, 16, stone, { y: 5, ...LEDGE });
  shops(b, rng, 17.4, 15.4, 4);
  b.prism(plan, H - 5, FRAME, { y: 5.2, ...HULL });
  facets(b, rng, plan, 6, H - 7, 21, { moods: HOME_MOODS, colors: HOMES, glow: 0.3, fillY: 0.66, glass: 0x41628a });
  for (let i = 0; i < 16; i++) { const [x, z] = plan[i]; b.box(0.3, H - 5, 0.34, stone, { x: x * 1.015, y: 5.2, z: z * 1.015, ry: Math.atan2(x, z), snow: 0, mat: 'stone' }); }
  for (let f = 1; f < 11; f++) b.prism(oval(8.5, 7.3, 16), 0.24, stone, { y: 5.2 + f * 4.55, ...LEDGE });
  // curved corner balconies climbing the lake side
  for (let f = 0; f < 20; f++) { const y = 6.8 + f * 2.3; b.box(4.2, 0.14, 1, stone, { y, z: 7, ...LEDGE }).box(4.2, 0.55, 0.05, 0x39485a, { y: y + 0.14, z: 7.48, ...GLASSY }).box(4.25, 0.05, 0.09, GRAPHITE, { y: y + 0.7, z: 7.48, mat: 'metal' }); }
  // crown: a sliced-off lantern of stone fins round softly lit frosted glass
  const lo = oval(7.6, 6.5, 16), cut = (x: number) => H + 6.5 + x * 0.42;
  b.prism(oval(8.7, 7.5, 16), 0.7, stone, { y: H, ...LEDGE });
  b.loft(oval(5.8, 4.9, 16).map(([x, z]) => [x, H + 0.6, z]), oval(5.8, 4.9, 16).map(([x, z]) => [x, cut(x) - 1.4, z]), (_x, y) => mix(0xffd6a0, 0x5a4430, (y - H) / 7), { glow: 0.24, mat: 'plain' });
  lo.forEach(([x, z], i) => {
    const [u, v] = lo[(i + 1) % 16];
    b.rod([x, H + 0.5, z], [x, cut(x), z], 0.2, stone, { mat: 'stone', snow: 0 }).rod([x, cut(x), z], [u, cut(u), v], 0.22, stone, { mat: 'stone', snow: 1 });
  });
  floods(b, 11, 9, H + 1, C.candle, 0.3, 4);
};

/** Stepped residential tower with a curved fin and a needle spire carrying a star. */
const threeSixty: Tower = (b, rng) => {
  const stone = 0xa3988a;
  pad(b, 21, 16);
  b.box(21, 7, 16, 0x6f665c, { mat: 'stone', snow: 0 }).box(21.6, 0.5, 16.6, stone, { y: 7, ...LEDGE });
  shops(b, rng, 21, 16, 4);
  const parts = [[0, 0, 9.4, 13, 52], [-7, 1, 6, 11.5, 43], [6.8, 1.4, 6, 11.5, 35]] as const;
  for (const [x, z, w, d, h] of parts) {
    const n = Math.round((h - 8) / 2.5), fh = (h - 7.5) / n;
    b.push(x, 0, z).box(w, h - 7, d, FRAME, { y: 7, ...HULL });
    facade(b, rng, w, d, 7.6, h - 8, Math.round(w / 1.6), 7, n, { glass: 0x446a90, moods: HOME_MOODS, colors: HOMES, glow: 0.3, fillX: 0.88, fillY: 0.68 });
    for (let f = 0; f <= n; f++) b.box(w + 0.5, 0.18, d + 0.5, stone, { y: 7.4 + f * fh, ...LEDGE });
    for (const u of [-1, 1]) b.box(0.6, h - 7, 0.6, stone, { x: u * (w / 2), y: 7, z: d / 2, snow: 0, mat: 'stone' });
    b.box(w + 0.8, 0.9, d + 0.8, stone, { y: h, ...LEDGE }).pop();
  }
  b.push(0, 53, 0);
  b.box(6.6, 3.4, 8, GRAPHITE, { mat: 'metal' });
  curtain(b, { rng, y: 0.7, z: 4, w: 6, h: 2, cols: 5, rows: 1, moods: [1], fillY: 0.9 }); curtain(b, { rng, x: 3.3, ry: Math.PI / 2, y: 0.7, w: 7.4, h: 2, cols: 6, rows: 1, moods: [1], fillY: 0.9 });
  const fin: [number, number][] = [[-4.4, 0]];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * (Math.PI / 2); fin.push([-4.4 + Math.sin(a) * 8.8, 1.2 + Math.cos(a) * 7]); }
  b.extrude([...fin, [4.4, 0]], 0.5, stone, { z: -3.4, mat: 'plaster' }).extrude([...fin, [4.4, 0]], 0.5, stone, { z: 4.2, mat: 'plaster' });
  light(b, -2, 1, 5.6, 5, C.candle, 0.3); light(b, 2.4, 1, 5.6, 4, C.candle, 0.2);
  b.cyl(0.08, 0.5, 13.5, 8, 0x8d96a3, { y: 3.4, x: -1.5, ...IRON, smooth: true }).extrude(STAR.map(([x, y]): [number, number] => [x * 1.05, y * 1.05]), 0.2, 0xffe0a8, { x: -1.5, y: 17.4, ry: 0.42, glow: 0.62, snow: 0, mat: 'plain' }).halo(-1.5, 17.4, 0, C.candle, 5, 0.3);
  b.pop();
  wreath(b, -1.3, 56.6, 4.8, 1.9);
  b.push(6.8, 36, 1.4); xmasTree(b, 0.2, 0, 1.4, 6, { size: 0.7 }); b.pop();
};
const STAR: [number, number][] = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; });

/** The sail: storeys that step back from the lake along one long curve. */
const sail: Tower = (b, rng) => {
  const W = 21, tiers = 11, th = 5.1, back = -14, H = tiers * th, line = 0x8a97a6;
  const depth = (t: number) => 28 - 20.5 * t ** 1.7;
  pad(b, 23, 28);
  const front: [number, number, number][] = [];
  for (let i = 0; i < tiers; i++) {
    const d = depth(i / (tiers - 1)), y = 0.3 + i * th, w = W - i * 0.32, next = i < tiers - 1 ? depth((i + 1) / (tiers - 1)) : 0;
    b.push(0, y, back + d / 2);
    b.box(w, th, d, FRAME, { snow: 0.95, mat: 'plain' });
    facade(b, rng, w, d, 0.2, th - 0.3, 13, Math.max(3, Math.round(d / 1.7)), 2, { glass: 0x4a769c, inset: 0.1, fillX: 0.95, fillY: 0.78 });
    b.box(w + 0.35, 0.16, d + 0.35, line, { y: th - 0.16, mat: 'metal' });
    if (i && d - next > 1.4) for (let k = -2; k <= 2; k++) b.sphere(0.5, C.pine, { x: k * 3.7, y: th + 0.35, z: d / 2 - 0.8, detail: 0, smooth: true, mat: 'foliage' });
    b.pop();
    front.push([w / 2 + 0.2, y + th, back + d + 0.2]);
  }
  // the curve itself: a slim steel edge with a thread of light in it
  front.forEach((p, i) => { if (!i) return; const q = front[i - 1]; for (const s of [-1, 1]) b.rod([s * q[0], q[1], q[2]], [s * p[0], p[1], p[2]], 0.09, 0xe6d8c0, { glow: 0.2, sides: 4, mat: 'plain' }); });
  const d = depth(1), y = H + 0.3;
  b.loft([[-8.9, y, back + d], [8.9, y, back + d], [8.9, y, back], [-8.9, y, back]], [[-8.9, y + 1.6, back + d - 2.4], [8.9, y + 5.4, back + d - 3.4], [8.9, y + 5.4, back + 0.5], [-8.9, y + 1.6, back + 0.5]], (_x, v) => mix(0xd9e2ea, 0x36444f, (v - y) / 5.4), { glow: 0.2, mat: 'plain' });
  shops(b, rng, W, 28, 4);
};

/** Tapering, stepped and the tallest of the group; the crown is a quiet cage of fins round a lit core. */
const sixthGuadalupe: Tower = (b, rng) => {
  const fin = 0x8792a0, tiers = [[22, 24, 0, 18], [19.4, 21, 18, 34], [16.6, 17.6, 34, 48], [13.6, 14, 48, 60]] as const;
  pad(b, 22, 24);
  shops(b, rng, 22, 24, 4.4);
  tiers.forEach(([w, d, y0, y1], i) => {
    const x = (22 - w) * -0.32, z = (24 - d) * -0.42, h = y1 - y0, from = i ? 0.3 : 5, cw = Math.round(w / 1.6), cd = Math.round(d / 1.6);
    b.push(x, y0, z);
    b.box(w, h, d, FRAME, { snow: 0.95, mat: 'plain' });
    facade(b, rng, w, d, from, h - from - 0.8, cw, cd, Math.round((h - from) / 2.2), { glass: 0x3c5a86, fillX: 0.94, fillY: 0.72, inset: 0.15 });
    faces(b, w, d, (span, off, east) => { const n = east ? cd : cw; for (let k = 0; k <= n; k += 2) b.box(k % 4 ? 0.09 : 0.22, h - from + 0.7, east ? 0.16 : 0.34, fin, { x: -span / 2 + 0.15 + (k * (span - 0.3)) / n, y: from, z: off + 0.12, ...IRON }); });
    b.box(w + 0.5, 0.5, d + 0.5, fin, { y: h - 0.4, mat: 'metal' });
    b.pop();
    if (i === 1 || i === 0) { b.push(x, y1, z + d / 2 - 1.3); for (let k = -2; k <= 2; k++) b.cone(0.7, 2, 8, C.pine, { x: k * 3.4, z: 0.2, mat: 'needles', smooth: true }); b.pop(); }
  });
  b.push(-2.7, 60, -4.2);
  b.box(10, 5.4, 10.4, lantern(5.4, 0xe9e4dc, 0x343a4a), { glow: 0.24, mat: 'plain' });
  for (const s of [-1, 1]) for (let k = -4; k <= 4; k++) b.box(0.26, 7.2, 0.8, fin, { x: k * 1.33, z: s * 5.4, mat: 'metal' }).box(0.8, 7.2, 0.26, fin, { x: s * 5.2, z: k * 1.33, mat: 'metal' });
  b.box(11.6, 0.5, 12, fin, { y: 5.4, mat: 'metal' }).box(5, 2.4, 5, GRAPHITE, { y: 5.9, mat: 'metal' });
  b.rod([1.5, 8, 0], [1.5, 13, 0], 0.1, C.ink, { ...IRON, r2: 0.04 }).bulb(1.5, 13.1, 0, 0xff3a2e, 1.3, 0.8);
  floods(b, 10, 10.4, 1.2, 0xf0e8da, 0.3, 4);
  b.pop();
};

/** Bronze hotel slab beside a lower glass wing with a rooftop pool. */
const hotel: Tower = (b, rng) => {
  const bronze = 0x6e5646;
  pad(b, 25, 20);
  b.box(25, 6, 20, 0x57504a, { mat: 'stone', snow: 0 }).box(25.6, 0.5, 20.6, bronze, { y: 6, mat: 'metal' });
  shops(b, rng, 25, 20, 4.4);
  b.push(5, 0, -1.6).box(13, 34, 15, 0x5e524c, { y: 6, ...HULL });
  facade(b, rng, 13, 15, 6.8, 32, 7, 8, 13, { glass: 0x4a5870, moods: [0.1, 0.2, 0.35, 0.5], colors: HOMES, glow: 0.3, fillX: 0.86, fillY: 0.6 });
  for (let f = 0; f <= 13; f++) b.box(13.35, 0.18, 15.35, bronze, { y: 6.6 + f * 2.48, mat: 'metal', snow: 0.9 });
  // bronze corner fins, with a cove of light at the very top instead of ribbons
  for (const [x, z] of [[6.75, 7.75], [-6.75, 7.75], [6.75, -7.7]] as const) b.box(0.32, 33.6, 0.32, bronze, { x, y: 6.4, z, ...IRON });
  b.box(14, 0.6, 16, bronze, { y: 39.6, mat: 'metal' }).box(9, 3, 10, GRAPHITE, { y: 40.2, mat: 'siding' });
  wreath(b, 0, 36.4, 7.8, 1.5);
  floods(b, 9, 10, 41, C.candle, 0.26, 4);
  edgeLights(b, 14, 16, 40.4);
  b.pop();
  b.push(-7.4, 0, 1).box(9.4, 17, 15, FRAME, { y: 6, ...HULL });
  facade(b, rng, 9.4, 15, 6.8, 15.6, 6, 9, 6, { glass: 0x446a90, fillX: 0.92, fillY: 0.72 });
  b.box(9.8, 0.5, 15.4, COPING, { y: 22.9, ...LEDGE });
  // heated pool, lit from under the water and steaming a little in theory
  b.box(5.6, 0.14, 8, COPING, { x: -0.6, y: 23.4, z: 2, mat: 'stone', snow: 0.5 }).box(5, 0.1, 7.4, 0x2f7f8e, { x: -0.6, y: 23.47, z: 2, glow: 0.2, mat: 'plain' });
  b.box(6, 2.4, 3.6, bronze, { y: 23.4, z: -4.6, mat: 'siding' }).pane(1.5, 1.7, C.candle, { x: -1.4, y: 23.6, z: -2.76, glow: 0.3 }).pane(1.5, 1.7, C.candle, { x: 0.6, y: 23.6, z: -2.76, glow: 0.26 });
  for (const z of [0, 2.4, 4.8]) b.box(0.8, 0.12, 1.7, 0x8a7558, { x: 3.4, y: 23.75, z, mat: 'wood' });
  b.lights([-4.4, 26, 7], [4.4, 26, 7], WARM_BULBS, { sag: 0.6, wire: true, size: 0.6, twinkle: 0.2 });
  for (const x of [-4.4, 4.4]) b.cyl(0.07, 0.07, 2.8, 5, C.ink, { x, y: 23.4, z: 7, ...IRON });
  b.pop();
};

/** Limestone ziggurat with a floodlit copper pyramid. */
const oneAmerican: Tower = (b, rng) => {
  const stone = 0xcdbfa4, oct = (r: number, c: number): [number, number][] => [[-r + c, r], [r - c, r], [r, r - c], [r, -r + c], [r - c, -r], [-r + c, -r], [-r, -r + c], [-r, r - c]];
  pad(b, 26, 26);
  const steps = [[13, 0, 11], [11.2, 11, 21], [9.2, 21, 30], [7.2, 30, 37], [5.2, 37, 42]] as const;
  steps.forEach(([r, y0, y1], i) => {
    const c = r * 0.24, h = y1 - y0, from = i ? 0.5 : 4.6, n = Math.max(3, Math.round(r * 0.62));
    b.push(0, y0, 0).prism(oct(r, c), h, stone, { snow: 1, mat: 'plaster' });
    facade(b, rng, (r - c) * 2 - 0.6, (r - c) * 2 - 0.6, from, h - from - 1, n, n, Math.round((h - from) / 2.4), { off: r, fillX: 0.42, fillY: 0.76, colors: OFFICE, moods: [0.04, 0.12, 0.25, 0.6] });
    faces(b, r * 2, r * 2, (_s, off) => { for (let k = 0; k <= n; k++) b.box(0.45, h - from + 0.4, 0.45, stone, { x: -(r - c) + 0.2 + (k * ((r - c) * 2 - 0.4)) / n, y: from, z: off + 0.02, ...LEDGE }); });
    b.at(0, 0, 0, Math.PI / 4, () => b.windows({ y: from, z: (r - c / 2) * Math.SQRT2, w: c * 1.3, h: h - from - 1, cols: 1, rows: Math.round((h - from) / 2.4), rng, lit: 0.25, glow: 0.3, colors: OFFICE }));
    b.prism(oct(r + 0.35, c), 0.5, stone, { y: h - 0.35, ...LEDGE });
    b.pop();
    // each setback hides floodlights that wash the tier above
    if (i < 4) floods(b, steps[i + 1][0] * 2, steps[i + 1][0] * 2, y1 + 0.8, i > 1 ? 0xffc98a : C.candle, 0.14 + i * 0.05, 4);
  });
  shops(b, rng, 19, 19.4, 4);
  b.push(0, 42.2, 0);
  b.hip(9, 6, 9, 0, 0x4c7a6c, { snow: 0.5, mat: 'metal' }).cyl(0.06, 0.1, 1.6, 6, C.gold, { y: 5.8, snow: 0 }).bulb(0, 7.5, 0, C.candle, 2.2, 0.15);
  floods(b, 8, 8, 1.4, 0xffd9a4, 0.3, 4);
  b.pop();
};

/** The tallest tower in Texas: three pale stacked shafts with a slanted glass prow. */
const waterline: Tower = (b, rng) => {
  const white = 0xb2bcc8, tiers = [[17, 19, 5.5, 25, 0, 0], [15, 16.4, 26.6, 47, -0.8, -1], [12.6, 13.6, 48.6, 63, -1.8, -2.2]] as const;
  pad(b, 17, 20);
  b.box(17, 5, 19.5, 0x5b6067, { mat: 'stone', snow: 0 }).box(18, 0.6, 20.4, white, { y: 5, mat: 'metal' });
  shops(b, rng, 17, 19.5, 4.2);
  for (const [w, d, y0, y1, x, z] of tiers) {
    const h = y1 - y0, n = Math.round(h / 2.3), cw = Math.round(w / 1.6), cd = Math.round(d / 1.6);
    b.push(x, y0, z);
    // open amenity floor between shafts, lit like a lobby
    b.box(w - 2, 1.8, d - 2, GRAPHITE, { y: -1.7, ...IRON });
    faces(b, w - 2, d - 2, (span, off) => { for (let k = 0; k < 5; k++) b.pane(span / 5 - 0.25, 1.1, 0xffd6a0, { x: -span / 2 + (span / 5) * (k + 0.5), y: -1.45, z: off + 0.04, glow: 0.3 }); });
    b.box(w, h, d, FRAME, { snow: 0.9, mat: 'plain' });
    facade(b, rng, w, d, 0.3, h - 0.8, cw, cd, n, { glass: 0x5484ac, fillX: 0.94, fillY: 0.72, inset: 0.15 });
    faces(b, w, d, (span, off, east) => { const m = east ? cd : cw; for (let k = 0; k <= m; k++) b.box(k % 2 ? 0.08 : 0.26, h, east ? 0.16 : 0.4, white, { x: -span / 2 + 0.15 + (k * (span - 0.3)) / m, z: off + 0.15, ...IRON }); });
    b.box(w + 0.7, 0.45, d + 0.7, white, { y: h - 0.2, mat: 'metal' }).box(w + 0.5, 0.3, d + 0.5, white, { y: -0.1, mat: 'metal' });
    b.pop();
  }
  b.push(-1.8, 63.4, -2.2);
  b.loft([[-6, 0, 6.5], [6, 0, 6.5], [6, 0, -6.5], [-6, 0, -6.5]], [[-6, 3, 4.6], [6, 5.6, 3.4], [6, 8.8, -6.5], [-6, 6, -6.5]], lantern(8.8, 0xf2e2c6, 0x3a4a5a), { glow: 0.22, mat: 'plain' });
  for (const [p, q] of [[[-6, 0, 6.5], [-6, 3, 4.6]], [[-6, 3, 4.6], [6, 5.6, 3.4]], [[6, 0, 6.5], [6, 5.6, 3.4]], [[6, 5.6, 3.4], [6, 8.8, -6.5]], [[-2, 0.8, 6.1], [-2, 3.9, 4.2]], [[2, 0.8, 6.1], [2, 4.8, 3.8]]] as [number, number, number][][]) b.rod(p, q, 0.14, white, { ...IRON, sides: 4 });
  b.bulb(5.5, 9.4, -6, 0xff3a2e, 1.4, 0.8).pop();
};

/** Convention hotel: a broad tan slab under a red and white mast. */
const mastHotel: Tower = (b, rng) => {
  const tan = 0xb8a088;
  pad(b, 23, 17);
  b.box(23, 6.5, 17, 0x6c6258, { mat: 'stone', snow: 0 }).box(23.6, 0.5, 17.6, tan, { y: 6.5, ...LEDGE });
  shops(b, rng, 23, 17, 4.4);
  b.box(21, 30, 12, tan, { y: 6.8, z: -1, mat: 'plaster' }).box(8.4, 34, 13.4, FRAME, { y: 6.8, x: 0.4, z: -0.8, snow: 0.9, mat: 'plain' });
  b.push(0, 0, -1);
  const room = { rng, lit: 0.26, glow: 0.32, fillX: 0.46, fillY: 0.56, colors: HOMES };
  for (const x of [-7.1, 7.5]) b.windows({ ...room, x, y: 7.6, z: 6, w: 6, h: 28.4, cols: 4, rows: 12 });
  b.windows({ ...room, x: 10.5, y: 7.6, ry: Math.PI / 2, w: 11, h: 28.4, cols: 5, rows: 12 });
  curtain(b, { rng, x: 0.4, y: 7.6, z: 6.95, w: 8, h: 32, cols: 6, rows: 14, moods: [0.08, 0.2, 0.5, 0.9], glow: 0.3 });
  for (let f = 0; f < 6; f++) b.box(21.25, 0.16, 12.25, mix(tan, 0xd0c0a8, 0.3), { y: 7.7 + f * 4.73, ...LEDGE });
  b.pop();
  b.box(21.8, 0.6, 12.8, COPING, { y: 36.7, z: -1, ...LEDGE }).box(9, 0.6, 14, COPING, { y: 40.7, x: 0.4, z: -0.8, ...LEDGE });
  edgeLights(b.push(0, 0, -1), 21.8, 12.8, 37.6); b.pop();
  hvac(b, -7, 37.3, -1.4, 3, 1.5, 2.2); hvac(b, 7.4, 37.3, -1.4, 3, 1.5, 2.2);
  b.box(5, 3, 6, tan, { y: 41.3, x: 0.4, z: -1, mat: 'stone' });
  for (let i = 0; i < 9; i++) b.cyl(0.42 - i * 0.04, 0.46 - i * 0.04, 1.9, 10, i % 2 ? 0xb8b2a6 : 0x8a2420, { x: 0.4, y: 44.3 + i * 1.9, z: -1, snow: 0, mat: 'metal', smooth: true });
  light(b, 0.4, 45.5, 0.8, 4, C.candle, 0.35);
  b.extrude(STAR, 0.2, 0xffe0a8, { x: 0.4, y: 62.4, z: -1, ry: 0.42, glow: 0.62, snow: 0, mat: 'plain' }).halo(0.4, 62.4, -1, C.candle, 5, 0.3);
};

/** Art-deco power station with tall steel windows; its three stacks dress up for December. */
const seaholm: Tower = (b, rng) => {
  const wall = 0xc8bda6, shade = 0xa89e8e, conc: P = { mat: 'plaster', snow: 1 };
  pad(b, 36, 24);
  b.box(36, 12, 17, wall, { ...conc, z: 1.5 }).box(36.5, 0.5, 17.5, COPING, { y: 12, z: 1.5, ...LEDGE }).box(27, 4, 11, wall, { ...conc, y: 12.4, z: 0.6 }).box(27.5, 0.4, 11.5, COPING, { y: 16.3, z: 0.6, ...LEDGE });
  b.box(30, 7, 8, shade, { ...conc, z: -9.4 }).box(10.5, 15, 1.6, wall, { ...conc, x: 0, z: 10 }).box(8.5, 1, 1.4, wall, { ...conc, y: 15, z: 10 });
  // the turbine hall still has its lights on, and they are not all the same age
  const hall = { rng, colors: [0xffc884, 0xffb866, 0xffd8a4] };
  for (let i = 0; i < 6; i++) if (i !== 2 && i !== 3) {
    const x = -15 + i * 6;
    b.box(4.1, 8.8, 0.06, GRAPHITE, { x, y: 1.9, z: 10, ...IRON }).windows({ ...hall, x, y: 2, z: 10.02, w: 3.9, h: 8.6, cols: 3, rows: 4, lit: 0.8, glow: 0.3, fillX: 0.94, fillY: 0.95 }).box(4.7, 0.3, 0.6, COPING, { x, y: 1.6, z: 10.1, ...LEDGE });
  }
  for (let i = 0; i < 7; i++) if (i !== 3) b.box(0.8, 12.4, 0.7, wall, { ...conc, x: -18 + i * 6, z: 10.1 });
  b.box(6.8, 8.6, 0.06, GRAPHITE, { y: 0.9, z: 10.8, ...IRON }).windows({ ...hall, y: 1, z: 10.82, w: 6.6, h: 8.4, cols: 4, rows: 4, lit: 1, glow: 0.34, fillX: 0.94, fillY: 0.95 });
  b.windows({ ...hall, x: 18, y: 2, z: 1.5, ry: Math.PI / 2, w: 13, h: 8.6, cols: 7, rows: 4, lit: 0.6, glow: 0.3, fillX: 0.86, fillY: 0.92 });
  b.windows({ ...hall, x: 0, y: 13, z: 6.1, w: 25, h: 2.6, cols: 14, rows: 1, lit: 0.35, fillX: 0.8, glow: 0.28 });
  b.sign('seaholm', 9.6, 2.2, (g, w, h) => {
    g.fillStyle = 'rgba(20,14,10,.9)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, 'SEAHOLM', w / 2 + 3, h * 0.55 + 4, w * 0.94, h * 1.05, FONT_SIGN, '700');
    g.fillStyle = '#ecd3a2'; fitText(g, 'SEAHOLM', w / 2, h * 0.55, w * 0.94, h * 1.05, FONT_SIGN, '700');
  }, { y: 11.3, z: 10.9, glow: 0.4 });
  garland(b, [-17.6, 11.6, 10.8], [-6, 11.6, 10.8], 0.7); garland(b, [6, 11.6, 10.8], [17.6, 11.6, 10.8], 0.7);
  [-9.5, 0, 9.5].forEach((x, i) => {
    b.push(x, 7, -9.4);
    // slip-formed concrete with three painted bands near the top
    b.cyl(2.2, 2.6, 2, 18, shade, { ...conc, smooth: true }).cyl(1.62, 1.9, 18.2, 18, 0xb3aa9c, { ...conc, y: 2, snow: 0, smooth: true });
    for (let k = 0; k < 3; k++) b.cyl(1.68 - k * 0.03, 1.7 - k * 0.03, 1.7, 18, 0x96302a, { y: 9.4 + k * 3.5, snow: 0, smooth: true, mat: 'plaster' });
    b.cyl(1.8, 1.65, 0.7, 18, shade, { ...conc, y: 20.2 });
    light(b, 0, 11, 3, 4.4, C.candle, 0.3);
    if (i === 1) santaHat(b, 0, 20.9, 0, 1.4); else b.bulb(0, 21.4, 0, 0xff3a2e, 1.3, 0.8);
    b.pop();
  });
  b.pool(0, 13, 9, C.amber, 0.24, 0.34, 4);
  for (const x of [-12, 12]) b.pool(x, 12.4, 5, C.amber, 0.2, 0.34, 3);
  wreath(b, 0, 10, 11.1, 0.95);
  for (const x of [-9, -3, 3, 9]) skylight(b, x, 16.7, 0.6, 4, 3, 0.18);
};

/* ------------------------------ one-off low buildings ------------------------------ */

/** Grocery with an ice rink on the roof: a real Austin December tradition. */
const market: Tower = (b, rng) => {
  const w = 33, d = 27, h = 7.4, y = h + 0.5;
  pad(b, w, d);
  b.box(w, h, d, 0x7a4a3c, { mat: 'brick', snow: 0 }).box(w + 0.8, 0.6, d + 0.8, COPING, { y: h - 0.1, ...LEDGE });
  shops(b, rng, w, d, 4.6);
  b.sign('market', 13, 2, (g, sw, sh) => {
    g.fillStyle = '#e8cfa0'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'Lamar Market', sw / 2, sh * 0.54, sw * 0.94, sh * 0.98, FONT_DISPLAY);
  }, { x: 5, y: 5.05, z: d / 2 + 0.1, glow: 0.42 });
  // rink: boards, worn grey-blue ice with skate marks, and the light coming from the strings overhead
  const rink = oval(11.6, 8, 28);
  b.prism(oval(12.3, 8.7, 28), 0.95, 0xb4b4ae, { y, snow: 0.8, mat: 'wood' }).prism(rink, 0.1, 0x7f97a8, { y: y + 0.76, snow: 0.12, mat: 'plain' });
  for (let i = 0; i < 5; i++) b.torus(3 + i * 1.6, 0.03, 0xb4c4d0, { y: y + 0.87, x: (i % 2) * 0.8 - 0.4, rx: Math.PI / 2, sy: 0.62, segs: 22, sides: 3, arc: 4.4 + (i % 3) * 0.6, rz: i * 1.3, snow: 0, mat: 'plain' });
  rink.forEach(([x, z], i) => { if (i % 2) b.bulb(x * 1.05, y + 1.15, z * 1.05, WARM_BULBS[i % 3], 0.55, 0.3, i / 28); });
  xmasTree(b, 0, y + 0.8, 0, 7.5, { size: 0.75 });
  const coats = [0x7a2226, 0x2d4438, 0x7c6547, 0x34383f, 0x6b2b2a, 0x2f3d55, 0x4b3a33];
  coats.forEach((c, i) => {
    const a = i * 0.9 + 0.35, r = i % 2 ? 0.8 : 0.58, wool: P = { snow: 0, mat: 'cloth', smooth: true };
    b.push(Math.cos(a) * 11.6 * r, y + 0.85, Math.sin(a) * 8 * r, -a);
    // one leg pushing, leaning into the turn
    b.rod([-0.1, 0.05, 0.05], [-0.05, 0.75, 0.05], 0.08, 0x20242e, { ...wool, sides: 5 }).rod([0.22, 0.12, -0.45], [0.06, 0.75, 0], 0.08, 0x20242e, { ...wool, sides: 5 });
    b.cyl(0.24, 0.2, 0.62, 8, c, { ...wool, y: 0.7, rx: 0.2, sz: 0.75 }).sphere(0.19, 0xb58a68, { y: 1.58, z: 0.22, snow: 0, smooth: true, detail: 0, mat: 'plain' }).cyl(0.1, 0.2, 0.17, 7, i % 2 ? 0x8a8478 : C.berry, { ...wool, y: 1.66, z: 0.2 });
    b.rod([-0.62, 1.02, 0.35], [0.62, 1.05, 0.1], 0.075, c, { ...wool, sides: 5 }).pop();
  });
  for (const [x, z] of [[-13.4, -9.4], [13.4, -9.4], [13.4, 9.6], [-13.4, 9.6]]) {
    b.cyl(0.09, 0.12, 6, 6, C.ink, { x, y, z, ...IRON }).lights([x, y + 6, z], [0, y + 8.4, 0], WARM_BULBS, { sag: 0.9, gap: 1, size: 0.65, twinkle: 0.2 });
  }
  b.box(5, 2.8, 3, C.wood, { x: -12.6, y, z: -11.4, snow: 0, mat: 'siding' }).gable(6, 1.4, 3.8, 0x3f4a42, { x: -12.6, y: y + 2.8, z: -11.4, mat: 'shingle' }).pane(3.2, 1.2, C.amber, { x: -12.6, y: y + 1, z: -9.86, glow: 0.32 });
  b.pool(0, 0, 9, C.candle, 0.24, y + 0.9, 6);
};

/** Open parking decks, strings of lights fanning out from the big tree on top. */
const garage: Tower = (b, rng) => {
  const w = 24, d = 22, floors = 4, fh = 3.3, conc = 0x86837d, top = 0.4 + floors * fh;
  pad(b, w, d);
  b.box(w - 2, top, d - 2, 0x1d1e22, { snow: 0 });
  for (let f = 0; f <= floors; f++) {
    const y = 0.4 + f * fh;
    b.box(w, 0.5, d, conc, { y: y - 0.45, snow: f === floors ? 0.9 : 0.3 });
    faces(b, w, d, (span, off) => {
      b.box(span, 1, 0.26, conc, { y, z: off - 0.13 });
      if (f === floors) return;
      for (let i = 0; i < 5; i++) if ((i + f) % 4) b.box(1.5, 0.07, 0.14, 0xf2ead6, { x: -span / 2 + 2.4 + i * ((span - 4.8) / 4), y: y + fh - 0.72, z: off - 0.7, glow: 0.4, mat: 'plain' }); // strip lights, a couple dead
      for (let i = 0; i < 4; i++) if (rng.chance(0.6)) b.box(2.5, 0.55, 0.6, rng.pick([0x5a1f22, 0x2c3a40, 0x6b6250, 0x4a4f58, 0x8b8a85]), { x: -span / 2 + 3.4 + i * ((span - 6.8) / 3), y: y + 0.85, z: off - 0.95, ...GLASSY }).box(1.4, 0.34, 0.56, 0x11151b, { x: -span / 2 + 3.4 + i * ((span - 6.8) / 3), y: y + 1.4, z: off - 0.95, ...GLASSY });
    });
  }
  faces(b, w, d, (span, off) => { for (let i = 0; i <= 4; i++) b.box(0.6, top, 0.6, conc, { x: -span / 2 + 0.3 + (i * (span - 0.6)) / 4, z: off - 0.28, snow: 0 }); });
  b.box(4.6, top + 3.4, 4.6, C.brick, { x: -w / 2 + 2.6, z: -d / 2 + 2.6, snow: 0 }).hip(5.4, 1.8, 5.4, 0, 0x4a4f50, { x: -w / 2 + 2.6, y: top + 3.4, z: -d / 2 + 2.6, mat: 'shingle' });
  b.sign('garage-park', 2.2, 2.2, (g, s) => {
    g.fillStyle = '#1d4a4c'; g.beginPath(); g.arc(s / 2, s / 2, s * 0.48, 0, 7); g.fill(); g.strokeStyle = '#cfc4aa'; g.lineWidth = s * 0.03; g.beginPath(); g.arc(s / 2, s / 2, s * 0.43, 0, 7); g.stroke();
    g.fillStyle = '#e6dcc2'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'P', s / 2, s * 0.55, s, s * 0.74, FONT_SIGN, '700');
  }, { x: -w / 2 + 2.6, y: top + 0.6, z: -d / 2 + 4.95, glow: 0.4 });
  xmasTree(b, 1, top, 0.5, 14, { size: 1 });
  for (const [x, z] of [[-w / 2, d / 2], [0, d / 2], [w / 2, d / 2], [w / 2, 0], [w / 2, -d / 2], [-w / 2, 1]]) b.cyl(0.07, 0.09, 2.4, 5, C.ink, { x: x * 0.97, y: top, z: z * 0.97, ...IRON }).lights([x * 0.97, top + 2.4, z * 0.97], [1, top + 12.4, 0.5], WARM_BULBS, { sag: 1.2, gap: 0.95, size: 0.6, twinkle: 0.25 });
  b.push(0, top, 0); car(b, 8, 7.6, 0.1, C.red); car(b, -7.4, 7.4, Math.PI, C.teal, { tree: true }); car(b, 8.6, -6.6, 1.5, C.gold); b.pop();
  b.pool(1, 0.5, 7, C.candle, 0.3, top + 0.12);
};

/** Vaudeville theatre with a tall double-sided blade sign over the avenue. */
const theatre: Tower = (b, rng) => {
  const w = 19, d = 17, h = 13, oxblood = 0x5c1c22;
  pad(b, w, d);
  b.box(w, h, d, 0x86503f, { mat: 'brick', snow: 0 }).box(w + 0.7, 0.6, d + 0.7, COPING, { y: h - 0.6, ...LEDGE }).box(12, 5.5, 8, 0x74463a, { x: 2, y: h, z: -3, mat: 'brick' }).box(12.5, 0.4, 8.5, COPING, { x: 2, y: h + 5.4, z: -3, ...LEDGE });
  b.box(w + 0.3, 0.3, d + 0.3, COPING, { y: 4.4, ...LEDGE }).box(w - 0.4, 0.08, d - 0.4, TAR, { y: h, snow: 0.9 });
  facade(b, rng, w, d, 5, h - 6.2, 6, 5, 2, { arch: true, fillX: 0.5, fillY: 0.8, moods: [0.5, 0.75] });
  shops(b, rng, w, d, 4);
  b.box(4.2, 1.3, 9, oxblood, { x: -w / 2 - 1.8, y: 4.1, z: 1, mat: 'metal' });
  for (const y of [4.02, 5.4]) b.box(4.35, 0.12, 9.15, 0x8a6a34, { x: -w / 2 - 1.8, y, z: 1, mat: 'metal' });
  b.lights([-w / 2 - 3.9, 4.0, 5.65], [-w / 2, 4.0, 5.65], WARM_BULBS, { gap: 0.5, size: 0.5, twinkle: 0.2 });
  b.push(-w / 2 - 1.5, 6.4, 2);
  b.box(2.7, 13, 0.6, oxblood, { mat: 'metal', snow: 1 });
  for (const y of [-0.2, 13]) b.box(2.9, 0.25, 0.8, 0x8a6a34, { y, mat: 'metal' });
  b.sign('paramount', 2.4, 12.6, (g, sw, sh) => {
    g.fillStyle = '#4a161b'; g.fillRect(0, 0, sw, sh); g.strokeStyle = 'rgba(216,178,104,.5)'; g.lineWidth = 2; g.strokeRect(5, 5, sw - 10, sh - 10);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${sh / 9.8}px "${FONT_SIGN}"`;
    [...'PARAMOUNT'].forEach((c, i) => { const y = (sh * (i + 0.58)) / 9; g.shadowColor = '#ff9a3a'; g.shadowBlur = 7; g.fillStyle = '#ffd595'; g.fillText(c, sw / 2, y); g.shadowBlur = 0; });
  }, { y: 0.2, z: 0.27, glow: 0.52, ppu: 34 });
  for (const s of [-1, 1]) b.lights([s * 1.4, 0.1, 0.45], [s * 1.4, 12.9, 0.45], WARM_BULBS, { gap: 0.6, size: 0.4, twinkle: 0.2 });
  b.pop();
  waterTank(b, -5.5, h, -4, 0.8);
  edgeLights(b, w, d, h + 0.2);
  for (const x of [-4.5, 1, 6.5]) skylight(b, x, h + 0.05, 4.6, 3.4, 2.4, 0.18);
};

/** 1920s Gothic skyscraper in miniature: pointed bays, pinnacles and a tiled roof lit from below. */
const gothic: Tower = (b, rng) => {
  const w = 15, d = 15, h = 25, stone = 0xc9b9a0;
  pad(b, w, d);
  b.box(w, h, d, stone, { mat: 'plaster' }).box(w - 3.4, 5, d - 3.4, stone, { y: h, mat: 'plaster' });
  facade(b, rng, w, d, 4.6, h - 6, 5, 5, 8, { fillX: 0.44, fillY: 0.7, colors: OFFICE, moods: [0.05, 0.15, 0.3] });
  facade(b, rng, w - 3.4, d - 3.4, h + 0.6, 3.8, 4, 4, 1, { arch: true, fillX: 0.6, fillY: 0.9, moods: [1] });
  shops(b, rng, w, d);
  b.box(w + 0.5, 0.35, d + 0.5, stone, { y: h - 0.4, ...LEDGE });
  faces(b, w, d, (span, off) => { for (let i = 0; i <= 5; i++) { const x = -span / 2 + 0.3 + (i * (span - 0.6)) / 5; b.box(0.5, h - 3.6, 0.5, stone, { x, y: 4.4, z: off + 0.1, snow: 0, mat: 'stone' }).box(0.42, 0.9, 0.42, stone, { x, y: h, z: off - 0.1, mat: 'stone', snow: 0 }).cone(0.36, 1.5, 4, stone, { x, y: h + 0.9, z: off - 0.1, ry: Math.PI / 4, mat: 'stone', snow: 0.6 }); } });
  b.hip(w - 2.6, 6.4, d - 2.6, 2, 0x6b3b30, { y: h + 5, snow: 0.7, mat: 'shingle' });
  floods(b, w - 3.4, d - 3.4, h + 1.2, C.amber, 0.3, 5);
  for (const x of [-1, 1]) b.cone(0.12, 1.8, 6, C.gold, { x, y: h + 11.2, snow: 0 });
};

/** Pocket park with a tiny Christmas market between Frost plaza and Cesar Chavez. */
const pocketPark: Tower = (b, rng) => {
  pad(b, 18, 9);
  const stall = (x: number, z: number, cloth: number, ry: number) => b.at(x, 0.3, z, ry, () => {
    const plank: P = { mat: 'siding', snow: 0 };
    // open-fronted timber hut: walls, counter with goods, a lit back wall, shingles under snow
    b.box(4, 1.15, 2.2, 0x6a4730, plank).box(4.2, 0.1, 0.7, 0x7d5638, { y: 1.15, z: 1, mat: 'wood', snow: 0.3 }).box(3.9, 1.6, 0.1, 0x5a3c28, { ...plank, y: 1.2, z: -1 });
    for (const s of [-1, 1]) b.box(0.1, 1.6, 2, 0x5a3c28, { ...plank, x: s * 1.95, y: 1.2 });
    b.pane(3.6, 1.4, 0xffb766, { y: 1.3, z: -0.9, glow: 0.26 });
    for (let i = 0; i < 6; i++) b.sphere(0.16, [C.berry, C.gold, C.pine, 0xb9b0a0][i % 4], { x: -1.6 + i * 0.64, y: 1.4, z: 0.9, detail: 0, smooth: true, snow: 0, mat: 'plain' });
    b.gable(4.8, 1.25, 3.2, 0x4c4038, { y: 2.8, mat: 'shingle' }).box(4.4, 0.34, 0.05, cloth, { y: 2.45, z: 1.5, snow: 0, mat: 'cloth' });
    b.lights([-2.3, 2.78, 1.66], [2.3, 2.78, 1.66], WARM_BULBS, { gap: 0.5, size: 0.42, twinkle: 0.3 });
    b.pool(0, 1.6, 2.5, C.amber, 0.34, 0.05);
  });
  stall(-6, -1.4, 0x6b2226, 0.12); stall(0, -2, 0x2a3f46, 0); stall(6, -1.4, 0x22402f, -0.12);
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
      { x: -26, z: 17, w: 17, d: 15, h: 30, style: 'glass', color: 0x44587c, roof: 'plant' },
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
      { x: -164, z: -47, w: 19, d: 18, h: 24, style: 'glass', color: 0x3a6474, roof: 'deck' },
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
      { x: 27, z: -76, w: 19, d: 20, h: 18, style: 'glass', color: 0x4a5a82, roof: 'deck', lights: true },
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
      { x: 76, z: 37, w: 18, d: 17, h: 21, style: 'glass', color: 0x3a6474, roof: 'deck', lights: true },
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
    ctx.add(b);
  }
}
