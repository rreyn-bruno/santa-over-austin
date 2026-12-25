import type * as THREE from 'three';
import { Builder, type Color, type P } from '../../kit/Builder';
import type { Surf } from '../../kit/shaders';
import { makeRng, type Rng } from '../../core/rng';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { FACE_CAMERA, SITES } from '../layout';
import { awning, board, bulbFrame, candyCane, car, folk, garland, gift, haze, lamp, light, OUTLINES, picnicTable, shopWindow, skin, snowman, strand, wisps, wreath, type OutlineId, type WindowScene } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';

type V2 = [number, number];
const DARK = 0x1a1d22, IRON = 0x1c2a28;
/** Lamplight behind blinds and curtains; one cool television down the street. */
const PANES = [0xffbd74, 0xffb062, 0xffca8c, 0xffa858, 0xffc07a, 0xffbd74, 0xffb062, 0xb8c8dc] as const;
/** Dressed stone trim: dry on the uprights, snow on the ledges. */
const TRIM: P = { mat: 'plaster', snow: 0 }, LEDGE: P = { mat: 'plaster', snow: 1 }, PAINT: P = { mat: 'plain', snow: 0 };

/** Round-headed outline, w wide, h tall, base at y = 0. */
const archPts = (w: number, h: number, n = 7): V2[] => {
  const r = w / 2, pts: V2[] = [[-r, 0], [r, 0]];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; pts.push([Math.cos(a) * r, h - r + Math.sin(a) * r]); }
  return pts;
};
/** One arched, glazed opening. */
const archPane = (b: Builder, x: number, y: number, z: number, w: number, h: number, rng: Rng, lit: number, glow = 0.32) =>
  b.windows({ x, y, z, w, h, cols: 1, rows: 1, rng, lit, arch: true, fillX: 1, fillY: 1, glow, colors: PANES, dark: 0x27313d });
/** Arched sash window with stone surround, sill and hood mould, on a wall facing +z. */
function archWin(b: Builder, x: number, y: number, z: number, w: number, h: number, trim: number, rng: Rng, lit = 0.5) {
  b.push(x, y, z);
  b.extrude(archPts(w + 0.3, h + 0.15, 6), 0.12, trim, { ...TRIM });
  archPane(b, 0, 0, 0.04, w, h, rng, lit, rng.range(0.26, 0.38));
  b.torus(w / 2 + 0.22, 0.09, trim, { y: h - w / 2, z: 0.09, arc: Math.PI, segs: 6, sides: 4, mat: 'plaster', snow: 0.9 });
  b.box(w + 0.6, 0.16, 0.4, trim, { ...LEDGE, y: -0.16, z: 0.12 });
  b.pop();
}

interface Front {
  w: number; floors: number; wall: number; trim: number; accent: number; scene: WindowScene; bays: number; mat: Surf;
  top: 'cornice' | 'stepped' | 'pediment' | 'arched'; name: string; nameBg: number; nameCol: number; canopy: 'awning' | 'gallery' | 'none';
}
const GF = 4.6, UF = 3.7, DEPTH = 14;
const frontHeight = (f: Front) => GF + (f.floors - 1) * UF + 1.3;

/** Victorian commercial front facing +z with its pavement line at local z = 0. */
function storefront(b: Builder, f: Front, rng: Rng) {
  const { w, floors, wall, trim, accent, bays, mat } = f, H = GF + (floors - 1) * UF, bw = (w - 0.9) / bays, WALL: P = { mat, snow: 1 }, frame = darker(accent, 0.55);
  b.box(w - 0.06, H, DEPTH, wall, { ...WALL, z: -DEPTH / 2 });
  // parapet walls around a snowy roof, tar-dark on the inside
  for (const s of [-1, 1]) b.box(0.35, 1, DEPTH, wall, { ...WALL, x: s * (w / 2 - 0.2), y: H, z: -DEPTH / 2 });
  // piers at the party walls, and a downpipe with its hopper
  for (const s of [-1, 1]) b.box(0.42, H - 0.3, 0.2, wall, { mat, snow: 0, x: s * (w / 2 - 0.23), z: 0.05 });
  b.rod([w / 2 - 0.08, 0.1, 0.24], [w / 2 - 0.08, H - 0.9, 0.24], 0.06, 0x3a3f42, { ...PAINT, sides: 5 }).box(0.26, 0.24, 0.2, 0x3a3f42, { ...PAINT, x: w / 2 - 0.08, y: H - 0.95, z: 0.22 });
  // ground floor: panelled timber shopfronts under fanlights, one door
  const door = rng.int(0, bays - 1), ow = bw * 0.76, r = ow / 2;
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + 0.45 + bw * (i + 0.5), sh = GF - 1.15 - r;
    b.extrude(archPts(ow + 0.1, GF - 1.1), 0.1, frame, { x, z: 0.02, snow: 0, mat: 'wood' });
    if (i === door) {
      b.box(ow * 0.62, sh - 0.25, 0.1, accent, { x, y: 0.2, z: 0.1, snow: 0, mat: 'wood' }).pane(ow * 0.4, sh * 0.44, 0xffc27a, { x, y: sh * 0.42, z: 0.17, glow: 0.34 }).sphere(0.05, 0xb08a48, { ...PAINT, x: x + ow * 0.24, y: sh * 0.36, z: 0.2, detail: 0 });
      wreath(b, x, sh * 0.66, 0.26, 0.32);
      b.box(ow, 0.2, 0.8, 0x9a9284, { x, z: 0.4, mat: 'stone', snow: 0.5 });
    } else {
      shopWindow(b, f.scene, ow - 0.1, sh - 0.55, { x, y: 0.62, z: 0.05 });
      b.box(ow + 0.05, 0.6, 0.2, accent, { x, z: 0.08, snow: 0.6, mat: 'wood' });
    }
    archPane(b, x, sh + 0.04, 0.06, ow - 0.24, r - 0.1, rng, 1, 0.3);
    b.torus(r + 0.14, 0.13, trim, { x, y: sh, z: 0.06, arc: Math.PI, segs: 8, sides: 4, mat: 'plaster', snow: 0.6 });
    for (const s of [-1, 1]) b.box(0.28, 0.24, 0.28, trim, { ...TRIM, x: x + s * (r + 0.16), y: sh - 0.24, z: 0.08 });
  }
  b.box(w, 0.32, 0.5, trim, { ...LEDGE, y: GF - 0.55, z: 0.05 });
  // upper floors
  for (let k = 1; k < floors; k++) {
    const y = GF + (k - 1) * UF, lit = rng.pick([0.15, 0.35, 0.7]);
    for (let i = 0; i < bays; i++) archWin(b, -w / 2 + 0.45 + bw * (i + 0.5), y + 0.55, 0, Math.min(1.35, bw * 0.55), 2.35, trim, rng, lit);
    if (k < floors - 1) b.box(w, 0.2, 0.3, trim, { ...LEDGE, y: y + UF - 0.12, z: 0.02 });
  }
  // corbel table and cornice
  const n = Math.round(w / 0.75);
  for (let i = 0; i < n; i++) b.box(0.24, 0.42, 0.4, trim, { ...TRIM, x: -w / 2 + (w / n) * (i + 0.5), y: H - 0.62, z: 0.1 });
  b.box(w + 0.1, 0.28, 0.9, trim, { ...LEDGE, y: H - 0.22, z: 0.15 });
  const pz = -0.2;
  if (f.top === 'cornice') { b.box(w - 0.1, 1, 0.4, wall, { ...WALL, y: H, z: pz }).box(w, 0.2, 0.7, trim, { ...LEDGE, y: H + 1, z: pz }); for (const s of [-1, 0, 1]) b.cyl(0.16, 0.24, 0.7, 8, trim, { ...LEDGE, x: s * (w / 2 - 0.4), y: H + 1.2, z: pz }).sphere(0.25, trim, { ...LEDGE, x: s * (w / 2 - 0.4), y: H + 2.08, z: pz, smooth: true, detail: 0 }); }
  if (f.top === 'stepped') b.extrude([[-w / 2, 0], [w / 2, 0], [w / 2, 0.8], [w * 0.3, 0.8], [w * 0.3, 1.5], [w * 0.13, 1.5], [w * 0.13, 2.3], [-w * 0.13, 2.3], [-w * 0.13, 1.5], [-w * 0.3, 1.5], [-w * 0.3, 0.8], [-w / 2, 0.8]], 0.45, wall, { ...WALL, y: H, z: pz });
  if (f.top === 'pediment') { b.box(w - 0.1, 0.7, 0.4, wall, { ...WALL, y: H, z: pz }).extrude([[-w * 0.32, 0], [w * 0.32, 0], [0, 1.9]], 0.6, trim, { ...LEDGE, y: H + 0.7, z: pz }).extrude([[-w * 0.22, 0], [w * 0.22, 0], [0, 1.3]], 0.1, wall, { mat, y: H + 0.92, z: pz + 0.32, snow: 0 }); }
  if (f.top === 'arched') { b.box(w - 0.1, 0.7, 0.4, wall, { ...WALL, y: H, z: pz }).extrude(archPts(w * 0.5, 2.4, 9), 0.5, trim, { ...LEDGE, y: H + 0.1, z: pz }); wreath(b, 0, H + 1.15, 0.12, 0.72); }
  garland(b, [-w / 2 + 0.3, H - 0.55, 0.62], [0, H - 0.55, 0.62], 0.45);
  garland(b, [0, H - 0.55, 0.62], [w / 2 - 0.3, H - 0.55, 0.62], 0.45);
  // canopy and name board
  const ny = f.canopy === 'none' ? GF - 1.0 : GF - 0.35;
  if (f.canopy === 'awning') awning(b, 0, GF - 0.62, 0.2, w - 1, 1.7, accent, 0xb5aa92, 0.8);
  if (f.canopy === 'gallery') {
    b.box(w - 0.3, 0.14, 2.6, 0x4a3a2e, { y: GF - 0.72, z: 1.35, rx: 0.06, snow: 1, mat: 'wood' });
    for (const s of [-1, 0, 1]) b.cyl(0.07, 0.1, GF - 0.8, 7, IRON, { ...PAINT, x: s * (w / 2 - 0.5), z: 2.5 });
    b.lights([-w / 2 + 0.3, GF - 0.85, 2.68], [w / 2 - 0.3, GF - 0.85, 2.68], WARM_BULBS, { gap: 0.7, size: 0.5 });
  }
  board(b, `sixth-${f.name}`, w * 0.86, 1.35, f.nameBg, [{ t: f.name, px: 0.66, y: 0.73, color: f.nameCol }], { y: ny, z: 0.55, border: f.nameCol, glow: 0.4 });
  // two small gooseneck lamps, high enough to stay clear of the lettering
  for (const s of [-1, 1]) b.rod([s * w * 0.24, ny + 1.4, 0.4], [s * w * 0.24, ny + 2.12, 0.8], 0.035, IRON, { ...PAINT, sides: 3 }).cone(0.18, 0.2, 7, IRON, { ...PAINT, x: s * w * 0.24, y: ny + 1.92, z: 0.82 });
  light(b, 0, ny + 0.9, 1.3, w * 0.42, C.amber, 0.34); b.pool(0, 2.4, w * 0.5, C.amber, 0.26, 0.3, 2.8);
}
const darker = (c: number, k: number) => ((((c >> 16) & 255) * k) << 16) | ((((c >> 8) & 255) * k) << 8) | ((c & 255) * k);

/** Things that end up on flat roofs. */
function roofClutter(b: Builder, w: number, y: number, rng: Rng) {
  const x = rng.range(-w * 0.22, w * 0.22);
  if (rng.chance(0.5)) {
    for (const [a, c] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) b.box(0.13, 1.3, 0.13, 0x3a302a, { x: x + a, y, z: -9 + c, snow: 0, mat: 'wood' });
    b.cyl(1.05, 1.05, 1.7, 12, 0x6a4c36, { x, y: y + 1.3, z: -9, snow: 0, mat: 'wood' }).torus(1.06, 0.035, 0x2a2a2a, { ...PAINT, x, y: y + 1.75, z: -9, rx: Math.PI / 2, segs: 12, sides: 3 }).torus(1.06, 0.035, 0x2a2a2a, { ...PAINT, x, y: y + 2.5, z: -9, rx: Math.PI / 2, segs: 12, sides: 3 }).cone(1.25, 0.8, 12, 0x4a4038, { x, y: y + 3, z: -9, mat: 'shingle' });
  } else hvac(b, x, y, -9);
  b.box(1.4, 0.4, 2, 0x5a5f62, { ...PAINT, x: -x * 0.8 + 0.6, y, z: -4.6 }).box(1.15, 0.1, 1.75, 0xffc98a, { ...PAINT, x: -x * 0.8 + 0.6, y: y + 0.4, z: -4.6, glow: 0.19 });
  for (const k of [-0.29, 0.29]) b.box(1.2, 0.05, 0.06, 0x3a3f42, { ...PAINT, x: -x * 0.8 + 0.6, y: y + 0.49, z: -4.6 + k });
  b.box(0.8, 1.9, 0.8, 0x7a4334, { x: w * 0.36 * (x > 0 ? -1 : 1), y, z: -11.5, mat: 'brick' }).box(1, 0.16, 1, 0x8a8378, { x: w * 0.36 * (x > 0 ? -1 : 1), y: y + 1.9, z: -11.5, mat: 'plaster' });
}
/** Rooftop air handler: sheet-metal box, louvres, fan cowl. */
function hvac(b: Builder, x: number, y: number, z: number) {
  b.box(1.9, 1.1, 1.5, 0x6c7378, { x, y: y + 0.12, z, mat: 'plain' }).cyl(0.5, 0.5, 0.16, 12, 0x3a3f42, { x, y: y + 1.22, z, mat: 'plain', snow: 0.3 });
  for (let i = 0; i < 4; i++) b.box(1.5, 0.07, 0.04, 0x3a3f42, { ...PAINT, x, y: y + 0.35 + i * 0.2, z: z + 0.77 });
}
/** Strings lamps along an outline: how a sign was lit before neon. */
function lampOutline(b: Builder, id: OutlineId, s: number, z: number, gap: number, size: number) {
  const o = OUTLINES[id];
  o.forEach(([x, y], i) => { const [u, v] = o[(i + 1) % o.length]; b.lights([x * s, y * s, z], [u * s, v * s, z], WARM_BULBS, { gap, size, twinkle: 0.15 }); });
}
/** Big rooftop sign on a scaffold turned to the camera: painted sheet metal edged with lamps. */
function roofSign(b: Builder, id: OutlineId, x: number, y: number, z: number, s: number, paint: number, inlay?: number) {
  b.push(x, y, z, FACE_CAMERA * 0.8);
  for (const k of [-1, 1]) b.rod([k * s * 0.22, -0.2, -0.3], [k * s * 0.22, s * 0.9, -0.3], 0.07, DARK, PAINT).rod([k * s * 0.22, s * 0.6, -0.3], [k * s * 0.22, -0.2, -1.6], 0.05, DARK, { ...PAINT, sides: 3 });
  for (const v of [0.15, 0.5, 0.8]) b.rod([-s * 0.26, s * v, -0.32], [s * 0.26, s * v, -0.32], 0.045, DARK, { ...PAINT, sides: 3 });
  b.extrude(OUTLINES[id].map(([px, py]): V2 => [px * s, py * s]), 0.14, paint, { z: -0.16, snow: 1, mat: 'plain', glow: 0.17 });
  if (inlay === undefined) {
    // saxophone: key cups down the body, mouth of the bell, dark mouthpiece, small bulbs evenly round the edge
    for (let i = 0; i < 6; i++) { const r = 0.024 + i * 0.0045; b.cyl(r * s, r * s, 0.06, 9, 0xe2c27c, { ...PAINT, x: (-0.012 + i * 0.008) * s, y: (0.75 - i * 0.092) * s, z: -0.06, rx: Math.PI / 2, glow: 0.12 }); }
    b.cyl(0.036 * s, 0.036 * s, 0.06, 9, 0xe2c27c, { ...PAINT, x: 0.33 * s, y: 0.24 * s, z: -0.06, rx: Math.PI / 2, glow: 0.12 });
    b.cyl(0.19 * s, 0.19 * s, 0.05, 16, 0x4a2c14, { ...PAINT, x: 0.389 * s, y: 0.523 * s, z: -0.06, rx: Math.PI / 2, sz: 0.2 });
    b.rod([-0.425 * s, 0.793 * s, -0.08], [-0.33 * s, 0.855 * s, -0.08], 0.13, 0x17181a, { ...PAINT, r2: 0.17, sides: 6 });
    const o = OUTLINES[id], gap = 0.62; let left = 0, k = 0;
    o.forEach(([px, py], i) => { const [u, v] = o[(i + 1) % o.length], L = Math.hypot(u - px, v - py) * s; let d = left; for (; d < L; d += gap) b.bulb((px + ((u - px) * d) / L) * s, (py + ((v - py) * d) / L) * s, 0.03, WARM_BULBS[k++ % 3], 0.36, 0.15, (k * 0.37) % 1); left = d - L; });
    light(b, 0, s * 0.45, 1.2, s * 0.55, C.amber, 0.45);
  } else {
    b.extrude(OUTLINES[id].map(([px, py]): V2 => [px * s * 0.68, (0.5 + (py - 0.5) * 0.78) * s]), 0.05, inlay, { ...PAINT, z: -0.05, glow: 0.17 });
    lampOutline(b, id, s, 0.03, 0.42, 0.5); light(b, 0, s * 0.5, 1.2, s * 0.5, C.amber, 0.24);
  }
  b.pop();
}

/* ------------------------------------------------ the venue ------------------------------------------------ */
function venue(b: Builder, rng: Rng) {
  const W = 20, wall = 0x7c3f34, trim = 0xb0a080, brass = 0x9a7a44, BRICK: P = { mat: 'brick', snow: 1 }, VELVET: P = { mat: 'cloth', snow: 0, smooth: true };
  // shell with a real recess for the stage
  b.box(W - 0.1, 12.5, 7.5, wall, { ...BRICK, z: -10.2 });
  for (const s of [-1, 1]) {
    b.box(2.6, 12.5, 6.6, wall, { ...BRICK, x: s * (W / 2 - 1.35), z: -3.3 });
    b.box(0.45, 11.6, 0.35, trim, { ...TRIM, x: s * (W / 2 - 0.5), z: 0.1 }).box(0.45, 11.6, 0.35, trim, { ...TRIM, x: s * (W / 2 - 2.4), z: 0.1 });
    // poster cases and a door in each flank
    b.box(1.35, 2.5, 0.12, 0x24403a, { x: s * (W / 2 - 1.45), y: 0.3, z: 0.06, snow: 0, mat: 'wood' }).pane(0.85, 1, 0xffc27a, { x: s * (W / 2 - 1.45), y: 1.5, z: 0.14, glow: 0.32 });
    board(b, `poster-${s}`, 1.25, 1.9, s > 0 ? 0x6e2028 : 0x22344c, [{ t: s > 0 ? 'HOLLY' : 'THE', px: 0.17, y: 0.62, font: 'sign' }, { t: s > 0 ? '& IVY' : 'ELVES', px: 0.17, y: 0.8, font: 'sign' }], { x: s * (W / 2 - 1.45), y: 3.7, z: 0.1, glow: 0.4, ppu: 48, extra: (g, w, h) => { g.fillStyle = '#c9a85c'; g.beginPath(); g.arc(w / 2, h * 0.27, w * 0.24, 0, 7); g.fill(); } });
  }
  b.box(W - 5.2, 5.4, 6.6, wall, { ...BRICK, y: 7.1, z: -3.3 });
  // stage deck pushes out over the pavement, skirt with stars
  b.box(W - 5, 1, 9.3, 0x6b4630, { z: -1.95, snow: 0, mat: 'wood' }).box(W - 4.9, 0.12, 0.26, brass, { ...PAINT, y: 0.95, z: 2.62 });
  for (let i = 0; i < 7; i++) b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 0.62, y * 0.62]), 0.06, 0xb08a48, { ...PAINT, x: -6 + i * 2, y: 0.2, z: 2.72 });
  // red velvet, lit from the footlights up
  for (let i = 0; i < 20; i++) b.cyl(0.42, 0.46, 6, 7, i % 2 ? 0x8e2026 : 0xa02a2c, { ...VELVET, x: -7.1 + i * 0.75, y: 1, z: -6.2 + (i % 2) * 0.16 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.cyl(0.3, 0.44, 6, 7, 0x8e2026, { ...VELVET, x: s * (7.2 - i * 0.55), y: 1, z: -0.7 - i * 0.12 });
  b.box(W - 5.2, 0.9, 0.5, 0x7c1c22, { y: 6.3, z: -0.5, snow: 0, mat: 'cloth' });
  for (let i = 0; i < 10; i++) b.sphere(0.13, brass, { ...PAINT, x: -6.75 + i * 1.5, y: 6.25, z: -0.2, detail: 0 });
  // speakers, footlights, spots
  for (const s of [-1, 1]) {
    for (const y of [1, 2.7]) { b.box(1.5, 1.65, 1.2, 0x1c1a18, { ...PAINT, x: s * 6.7, y, z: 0.7 }); b.cyl(0.52, 0.52, 0.1, 14, 0x3c3a38, { ...PAINT, x: s * 6.7, y: y + 0.72, z: 1.3, rx: Math.PI / 2 }).cyl(0.18, 0.18, 0.12, 10, 0x6a665e, { ...PAINT, x: s * 6.7, y: y + 0.72, z: 1.33, rx: Math.PI / 2 }); }
    snowCap(b, s * 6.7, 4.35, 0.7, 1.6, 1.3);
  }
  for (let i = 0; i < 5; i++) { const x = -4.8 + i * 2.4; b.cyl(0.2, 0.28, 0.6, 9, DARK, { ...PAINT, x, y: 6.9, z: 0.55, rx: 0.5 }).halo(x, 6.75, 0.7, i % 2 ? C.amber : C.candle, 1.8, 0.4); }
  for (let i = 0; i < 9; i++) b.bulb(-6 + i * 1.5, 1.15, 2.45, C.candle, 0.7, 0);
  haze(b, 0, 3.6, -5.4, 7, C.amber, 0.24, 0, 4); for (const x of [-5, 0, 5]) { light(b, x, 3.6, -3.6, 4.6, 0xffbe7a, 0.42); light(b, x, 3, 1.6, 3.6, 0xffcf98, 0.4); }
  b.pool(0, 5, 7, C.amber, 0.24, 0.3, 2.6);
  xmasTree(b, 5, 1, -3.2, 3.8, { size: 0.45, snow: 0 });
  // marquee lightbox: milk glass with letters on rails, a little grubby, a tube or two on the way out
  b.box(17.2, 4.1, 1, 0x3a2a24, { y: 7.55, z: 0.45, snow: 1, mat: 'plain' });
  b.sign('sixth-marquee', 16.4, 3.5, (g, w, h) => {
    const m0 = g.createLinearGradient(0, 0, 0, h); m0.addColorStop(0, '#d2bc92'); m0.addColorStop(0.45, '#efdcb4'); m0.addColorStop(1, '#c2a87c'); g.fillStyle = m0; g.fillRect(0, 0, w, h);
    for (let i = 0; i <= 8; i++) { g.fillStyle = `rgba(70,45,20,${i % 3 === 1 ? 0.16 : 0.07})`; g.fillRect((i / 8) * w - 3, 0, 6, h); if (i === 5) { g.fillStyle = 'rgba(60,40,20,.14)'; g.fillRect((i / 8) * w, 0, w / 8, h); } }
    g.strokeStyle = 'rgba(60,40,24,.4)'; g.lineWidth = 2; for (const k of [0.36, 0.66, 0.92]) { g.beginPath(); g.moveTo(0, h * k); g.lineTo(w, h * k); g.stroke(); }
    g.textAlign = 'center'; g.fillStyle = '#7c1a1e'; g.font = `700 ${h * 0.32}px "Barlow Condensed"`; g.fillText('★  TONIGHT:  ★', w / 2, h * 0.33);
    g.fillStyle = '#17130f'; g.font = `700 ${h * 0.68}px "Barlow Condensed"`; g.save(); g.translate(w / 2, h * 0.91); const m = g.measureText('SLEIGH BELLES').width; g.scale(Math.min(1.25, (w * 0.93) / m), 1); g.fillText('SLEIGH BELLES', 0, 0); g.restore();
  }, { y: 7.85, z: 0.95, glow: 0.27, ppu: 34 });
  b.push(0, 7.68, 0); bulbFrame(b, 16.9, 3.85, 1.05, WARM_BULBS, 0.72, 0.55); b.pop();
  // crown with the house name in script neon
  b.extrude([[-10, 0], [10, 0], [10, 0.8], [7.4, 0.8], [6.6, 2.6], [4, 3.4], [0, 3.8], [-4, 3.4], [-6.6, 2.6], [-7.4, 0.8], [-10, 0.8]], 0.7, wall, { ...BRICK, y: 12.4, z: -0.3 });
  b.box(20.4, 0.3, 1, trim, { ...LEDGE, y: 12.2, z: -0.2 });
  b.sign('sixth-jinglehorn', 12.6, 2.4, (g, w, h) => {
    g.fillStyle = '#1c1311'; g.beginPath(); g.roundRect(0, 0, w, h, h * 0.4); g.fill(); g.strokeStyle = '#6a4a2a'; g.lineWidth = h * 0.03; g.stroke();
    neonTextLine(g, 'The Jingle Horn', w, h);
  }, { y: 12.9, z: 0.1, glow: 0.44, ppu: 34 });
  haze(b, 0, 14.1, 0.3, 7.5, 0xff5a34, 0.14, 0, 2.4);
  b.push(0, 16, -0.2); b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 2.4, y * 2.4]), 0.3, 0xffd694, { ...PAINT, glow: 0.27, snow: 0.7 }).halo(0, 1.2, 0.4, C.candle, 5, 0.24); lampOutline(b, 'star', 2.4, 0.2, 0.36, 0.45); b.pop();
  b.push(0, 12.5, -6); roofClutter(b, W * 0.8, 0, rng); b.pop();
}
const snowCap = (b: Builder, x: number, y: number, z: number, w: number, d: number) => b.box(w, 0.16, d, 0xdfe6ee, { x, y, z, mat: 'plain' });
function neonTextLine(g: CanvasRenderingContext2D, t: string, w: number, h: number) {
  g.textAlign = 'center'; g.font = `${h * 0.66}px Shrikhand`; const k = Math.min(1, (w * 0.9) / g.measureText(t).width); g.font = `${h * 0.66 * k}px Shrikhand`;
  g.shadowColor = '#ff3a20'; g.shadowBlur = h * 0.13; g.fillStyle = '#ff5236'; g.fillText(t, w / 2, h * 0.7); g.fillText(t, w / 2, h * 0.7);
  g.shadowBlur = 0; g.fillStyle = 'rgba(255,205,180,.42)'; g.fillText(t, w / 2, h * 0.7);
}

/* ------------------------------------------------ the band ------------------------------------------------ */
const A: P = { snow: 0, mat: 'plain' }, AS: P = { ...A, smooth: true }, WOOL: P = { snow: 0, mat: 'cloth', smooth: true };
const santaHat = (b: Builder, x: number, y: number, z: number, s: number) =>
  b.push(x, y, z, 0, s).cone(0.5, 0.95, 10, 0xa02226, { ...WOOL, rz: 0.25 }).cyl(0.54, 0.54, 0.22, 10, 0xd8d0c0, { snow: 0, mat: 'fur', y: -0.06 }).sphere(0.18, 0xd8d0c0, { snow: 0, mat: 'fur', x: -0.24, y: 0.95, detail: 0 }).pop();

function armadillo() {
  const b = new Builder(), hide: Color = (_x, y) => (Math.floor(y * 6) % 2 ? 0xa07a68 : 0x7c5a4e);
  skin(b, [{ y: 0.1, z: -0.1, a: 0.5, b: 0.5 }, { y: 0.45, z: -0.12, a: 0.82, b: 0.78 }, { y: 0.8, z: -0.14, a: 0.9, b: 0.84 }, { y: 1.15, z: -0.12, a: 0.86, b: 0.8 }, { y: 1.5, z: -0.06, a: 0.68, b: 0.64 }, { y: 1.85, z: 0, a: 0.36, b: 0.38 }], 10, hide, AS);
  b.sphere(0.6, 0xcaa58c, { ...AS, y: 0.85, z: 0.24, sy: 1.15, sx: 0.95 });
  // long face, tall ears
  b.sphere(0.42, 0xa07a68, { ...AS, y: 2.15, z: 0.12, sz: 1.1 }).cone(0.3, 1, 7, 0xb08a78, { ...AS, y: 2.1, z: 0.32, rx: 1.75 }).sphere(0.12, 0x4a2a38, { ...AS, y: 1.95, z: 1.28, detail: 0 });
  for (const s of [-1, 1]) b.cone(0.17, 0.72, 5, 0xb58a7c, { ...AS, x: s * 0.33, y: 2.38, rz: -s * 0.5 }).sphere(0.07, C.ink, { x: s * 0.22, y: 2.3, z: 0.46, snow: 0, detail: 0 });
  santaHat(b, 0, 2.42, 0.02, 0.72);
  // drum kit
  b.cyl(0.86, 0.86, 0.8, 14, 0x92242a, { ...AS, y: 0.86, z: 0.95, rx: Math.PI / 2 }).cyl(0.78, 0.78, 0.05, 14, 0xd8cdb4, { snow: 0, mat: 'plain', y: 0.86, z: 1.75, rx: Math.PI / 2 }).torus(0.84, 0.07, 0xb08a48, { ...AS, y: 0.86, z: 1.77, segs: 14, sides: 4 });
  b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 1.1, y * 1.1]), 0.04, 0x92242a, { y: 0.31, z: 1.83, snow: 0 });
  for (const s of [-1, 1]) {
    b.cyl(0.42, 0.4, 0.45, 10, 0x92242a, { ...AS, x: s * 0.52, y: 1.68, z: 1.2, rx: 0.3 }).cyl(0.4, 0.4, 0.04, 10, 0xd8cdb4, { snow: 0, mat: 'plain', x: s * 0.52, y: 2.11, z: 1.33, rx: 0.3 });
    b.cyl(0.5, 0.48, 0.5, 10, 0x2f4f4c, { ...AS, x: s * 1.45, y: 0.72, z: 0.85 }).cyl(0.48, 0.48, 0.04, 10, 0xd8cdb4, { snow: 0, mat: 'plain', x: s * 1.45, y: 1.22, z: 0.85 });
    b.rod([s * 1.7, 0, 0.5], [s * 1.6, 2.3, 0.6], 0.04, C.snowShade, AS).cyl(0.62, 0.62, 0.05, 12, 0xb08a48, { snow: 0, x: s * 1.6, y: 2.3, z: 0.6, rx: 0.25, rz: -s * 0.15 });
  }
  return b;
}
const drumArm = () => new Builder().rod([0, 0, 0], [0, -0.3, 0.55], 0.16, 0xa07a68, { ...AS, r2: 0.13 }).rod([0, -0.3, 0.45], [0, 0.12, 1.3], 0.045, C.candle, { ...AS });

function longhorn() {
  const b = new Builder(), coat = 0xc4703a, cream = 0xf3dfbf;
  for (const s of [-1, 1]) b.cyl(0.24, 0.2, 0.95, 6, 0x43608c, { ...AS, x: s * 0.32 }).box(0.42, 0.24, 0.6, 0x2a1c16, { ...A, x: s * 0.32, z: 0.08 });
  skin(b, [{ y: 0.85, a: 0.55, b: 0.42 }, { y: 1.3, a: 0.68, b: 0.52 }, { y: 1.9, a: 0.72, b: 0.5 }, { y: 2.3, a: 0.4, b: 0.36 }], 9, (_x, y) => (y < 1 ? 0x43608c : 0x44827c), AS);
  b.cyl(0.5, 0.42, 0.24, 8, 0x92242a, { ...AS, y: 2.22 });
  skin(b, [{ y: 3.12, z: 0, a: 0.36, b: 0.3 }, { y: 2.92, z: 0.12, a: 0.48, b: 0.42 }, { y: 2.6, z: 0.34, a: 0.36, b: 0.36 }, { y: 2.38, z: 0.5, a: 0.36, b: 0.3 }], 9, (_x, y) => (y < 2.5 ? cream : coat), AS);
  b.box(0.2, 0.6, 0.05, cream, { ...A, y: 2.6, z: 0.62, rx: -0.45 });
  for (const s of [-1, 1]) {
    b.sphere(0.07, C.ink, { x: s * 0.27, y: 2.86, z: 0.5, snow: 0, detail: 0 }).sphere(0.05, C.ink, { x: s * 0.13, y: 2.44, z: 0.8, snow: 0, detail: 0 }).cone(0.14, 0.5, 5, coat, { ...AS, x: s * 0.42, y: 2.88, rz: -s * 1.7 });
    b.rod([s * 0.3, 3.1, 0], [s * 1.05, 3.2, 0], 0.14, cream, { ...AS, r2: 0.12 }).rod([s * 1.05, 3.2, 0], [s * 1.6, 3.42, 0.06], 0.12, cream, { ...AS, r2: 0.08 }).rod([s * 1.6, 3.42, 0.06], [s * 1.8, 3.85, 0.1], 0.08, 0x8a5a3c, { ...AS, r2: 0.02 });
    b.bulb(s * 1.05, 3.4, 0.1, BULBS[0], 0.5).bulb(s * 1.6, 3.6, 0.1, BULBS[1], 0.5).bulb(s * 0.65, 3.3, 0.1, BULBS[3], 0.5);
  }
  santaHat(b, 0, 3.15, -0.04, 0.7);
  // upright bass
  b.pushR(0.95, 0.1, 0.55, -0.12, 0.25, -0.1);
  const o = OUTLINES.guitar.map(([x, y]): V2 => [x * 3.1, y * 3.5]);
  b.extrude(o, 0.5, 0x7a3c20, A).extrude(o.map(([x, y]): V2 => [x * 0.86, y * 0.97 + 0.04]), 0.06, 0xb0703a, { ...A, z: 0.27 });
  b.box(0.12, 2.3, 0.08, DARK, { snow: 0, y: 0.9, z: 0.34 }).box(0.5, 0.1, 0.16, C.cream, { ...A, y: 0.75, z: 0.36 });
  for (const s of [-1, 1]) b.box(0.05, 0.45, 0.03, C.ink, { snow: 0, x: s * 0.38, y: 0.7, z: 0.32, rz: s * 0.15 });
  b.pop();
  b.rod([0.62, 2.05, 0.1], [1.05, 2.5, 0.7], 0.17, 0x44827c, { ...AS, r2: 0.13 });
  return b;
}
const bassArm = () => new Builder().rod([0, 0, 0], [0.12, -0.7, 0.42], 0.17, 0x44827c, { ...AS, r2: 0.13 }).rod([0.12, -0.7, 0.42], [0.95, -0.72, 0.75], 0.13, 0xc4703a, AS);

function snowGuitarist() {
  const b = new Builder();
  snowman(b, 0, 0, 1.02, { hat: 'cowboy' });
  b.pushR(0.05, 1.55, 0.78, 0, 0, -1.15);
  const o = OUTLINES.guitar.map(([x, y]): V2 => [x * 2.3, y * 2.9 - 0.75]);
  b.extrude(o, 0.26, 0x7e1f24, { ...A }).extrude(o.map(([x, y]): V2 => [x * 0.84, y * 0.97]), 0.05, 0xb08a48, { ...A, z: 0.15 });
  b.cyl(0.18, 0.18, 0.05, 9, C.ink, { snow: 0, y: 0.12, z: 0.17, rx: Math.PI / 2 }).box(0.13, 1.5, 0.08, 0x4a2a38, { snow: 0, y: 0.35, z: 0.18 });
  b.pop();
  return b;
}
const strumArm = () => new Builder().rod([0, 0, 0], [0.1, -0.55, 0.62], 0.075, C.bark, AS).sphere(0.17, 0x92242a, { ...AS, x: 0.12, y: -0.6, z: 0.68 });

function band(ctx: WorldCtx, x: number, z: number) {
  const S = 1.42, riser = 1.55, mk = (b: Builder) => b.build({ castShadow: false });
  ctx.add(new Builder().box(5.4, riser - 1, 2.6, 0x4a3224, { x, y: 1, z: z - 1.3, snow: 0, mat: 'wood' }).box(5.5, 0.12, 0.14, 0x9a7a44, { ...PAINT, x, y: riser - 0.14, z: z + 0.02 }));
  const place = (g: THREE.Object3D, dx: number, dz: number, ry: number) => { g.position.set(x + dx, 1, z + dz); g.rotation.y = ry; g.scale.setScalar(S); ctx.add(g); return g; };
  const arm = (p: THREE.Object3D, b: Builder, ax: number, ay: number, az: number) => { const g = mk(b); g.position.set(ax, ay, az); p.add(g); return g; };
  const drums = place(mk(armadillo()), 0, -1.9, 0.12), bass = place(mk(longhorn()), -4.2, 0.35, 0.3), gtr = place(mk(snowGuitarist()), 3.9, 0.7, 0.16);
  const dl = arm(drums, drumArm(), -0.72, 1.55, 0.25), dr = arm(drums, drumArm(), 0.72, 1.55, 0.25), ba = arm(bass, bassArm(), -0.6, 2.05, 0.05), ga = arm(gtr, strumArm(), -0.6, 2.1, 0.15);
  ctx.onFrame((f) => {
    if (Math.hypot(f.sleigh.x - x, f.sleigh.z) > (f.low ? 80 : 140) && f.sleigh.x < 9000) return;
    const beat = f.t * 2.1 * Math.PI, s = Math.sin(beat), hop = Math.abs(Math.sin(beat));
    drums.position.y = riser + hop * 0.07; bass.position.y = 1 + hop * 0.1; gtr.position.y = 1 + Math.abs(Math.sin(beat * 0.5)) * 0.22;
    dl.rotation.x = 0.1 - Math.max(0, s) * 0.75; dr.rotation.x = 0.1 - Math.max(0, -Math.sin(beat * 2)) * 0.75;
    dl.rotation.y = -0.25; dr.rotation.y = 0.1 + Math.sin(beat * 0.25) * 0.5;
    bass.rotation.z = Math.sin(beat * 0.5) * 0.07; ba.rotation.x = Math.sin(beat) * 0.22;
    gtr.rotation.z = Math.sin(beat * 0.5 + 1) * 0.09; gtr.rotation.y = 0.16 + Math.sin(beat * 0.25) * 0.25; ga.rotation.x = Math.sin(beat * 2) * 0.4;
  });
}

/* ------------------------------------------------ south side: low roofs, decks and patios ------------------------------------------------ */
function lowBlock(b: Builder, x: number, w: number, h: number, wall: number) {
  // world z 10..22; the camera sees the roof and the back wall
  b.push(x, 0, 16);
  b.box(w, h, 12, wall, { mat: 'brick', snow: 1 });
  for (const [bw, bd, bx, bz] of [[w + 0.2, 0.4, 0, 5.9], [w + 0.2, 0.4, 0, -5.9], [0.4, 12, w / 2 - 0.1, 0], [0.4, 12, -w / 2 + 0.1, 0]]) b.box(bw, 0.6, bd, darker(wall, 0.9), { x: bx, y: h, z: bz, mat: 'brick', snow: 1 });
  b.box(w + 0.3, 0.12, 0.5, 0x8a8378, { y: h + 0.58, z: 5.9, mat: 'plaster', snow: 1 }).box(0.5, 0.12, 12, 0x8a8378, { x: w / 2 - 0.1, y: h + 0.58, mat: 'plaster', snow: 1 });
  b.pop();
}
function southSide(b: Builder, rng: Rng) {
  // A. rooftop deck bar
  lowBlock(b, 49.5, 15, 3.6, 0x5c7078);
  b.push(49.5, 3.65, 16);
  b.box(13.6, 0.18, 10.6, 0x7a5a42, { snow: 0.55, mat: 'wood' });
  for (const [ax, az] of [[-6.6, 5.2], [0, 5.2], [6.6, 5.2], [6.6, -5.2], [-6.6, -5.2], [0, -5.2]]) b.cyl(0.08, 0.1, 3.1, 6, IRON, { ...PAINT, x: ax, z: az });
  strand(b, [-6.6, 3, 5.2], [6.6, 3, -5.2], WARM_BULBS, { sag: 0.5 }); strand(b, [-6.6, 3, -5.2], [6.6, 3, 5.2], WARM_BULBS, { sag: 0.5 }); strand(b, [-6.6, 3, 5.2], [6.6, 3, 5.2], BULBS, { sag: 0.4 }); strand(b, [6.6, 3, 5.2], [6.6, 3, -5.2], WARM_BULBS, { sag: 0.3 });
  picnicTable(b, -3.6, 1.6, 0.1, 0x6e4a34); picnicTable(b, 3.4, 2.4, -0.15, 0x3a4f4a);
  b.box(5, 1.2, 1, 0x5a3426, { x: -2, z: -3.6, mat: 'wood', snow: 0 }).box(5.3, 0.1, 1.3, 0x8a6a48, { x: -2, y: 1.2, z: -3.6, mat: 'wood', snow: 0.2 });
  for (const [px, pz, ry] of [[-4.6, 3, 2.9], [-2.7, 3.1, 3.3], [2.6, 3.9, 3], [4.3, 0.8, 0], [-3.6, -2.4, 3.1], [-1.4, -2.4, 3.3], [5.4, -2.6, 0.6]]) folk(b, px, pz, ry, rng, { y: 0.18 });
  xmasTree(b, 5, 0.18, -3.6, 3.6, { size: 0.45 }); b.pool(0, 0, 6, C.amber, 0.28, 0.3, 4.6).pop();
  board(b, 'sixth-yallidays', 12.5, 2.6, 0x6e2028, [{ t: "HAPPY Y'ALL-IDAYS", px: 0.5, y: 0.66, color: C.cream }], { x: 49.5, y: 0.55, z: 22.15, border: C.gold, glow: 0.42, back: -1 });

  // B. barbecue joint with a steel smoker
  lowBlock(b, 63.6, 11.4, 3.4, 0x8f4a3a);
  b.push(63.6, 3.4, 16);
  hvac(b, -2.6, 0, -1.5); b.cyl(0.4, 0.4, 2.6, 10, 0x3c3836, { ...PAINT, x: 3, z: 1, smooth: true }).cone(0.6, 0.3, 10, 0x3c3836, { x: 3, y: 2.75, z: 1, mat: 'plain' }).box(1.3, 0.3, 1.3, 0x4a4644, { x: 3, z: 1, mat: 'plain' });
  board(b, 'sixth-bbq', 8.6, 2.7, 0xb8964e, [{ t: "NOEL'S", px: 0.34, y: 0.37, color: C.berry }, { t: 'BAR-B-Q', px: 0.6, y: 0.87, color: C.berry, font: 'sign' }], { x: -0.4, y: 0.7, z: 3.6, ry: FACE_CAMERA * 0.6, border: C.berry, glow: 0.46 });
  b.pop();
  b.windows({ x: 61, y: 0.8, z: 22, w: 5, h: 2.2, cols: 2, rows: 1, rng, lit: 1, colors: PANES.slice(0, 5) }).box(1.3, 2.4, 0.12, 0x24403a, { x: 66.4, z: 22.06, mat: 'wood', snow: 0 }).halo(66.4, 2.8, 22.8, C.amber, 3, 0.2);

  // C. beer garden: open view to the stage
  b.box(33, 0.12, 12.4, 0x7c7466, { x: 87, y: 0, z: 16.1, snow: 0.65, mat: 'stone' });
  for (let i = 0; i < 24; i++) if (i < 10 || i > 13) b.box(1.1, 1.15 + (i % 3) * 0.08, 0.12, 0x6a4a36, { x: 71 + i * 1.4, z: 22.3, snow: 1, mat: 'wood' });
  for (const [x, z, ry] of [[75.5, 14, 0.1], [82, 17.2, -0.1], [93.6, 17.4, 0.08], [100.2, 14, -0.12], [75.8, 19.3, 0]]) {
    picnicTable(b, x, z, ry, x > 90 ? 0x3a4f4a : 0x6e4a34, 3.8); folk(b, x - 0.8, z + 1.2, Math.PI, rng); if (rng.chance(0.75)) folk(b, x + 1, z + 1.25, Math.PI + 0.3, rng); if (rng.chance(0.6)) folk(b, x + 0.4, z - 1.2, 0.2, rng);
  }
  oak(b, 101, 19.6, 0.62, rng, { wrapped: true });
  // root beer trailer
  b.push(87.6, 0, 19.6, 0);
  b.box(6.2, 2.7, 2.6, (_x, y) => (y < 1 ? 0xb8ae98 : 0x7e2a2a), { y: 0.6, mat: 'siding', snow: 1 }).box(6.4, 0.2, 2.8, 0xa89e8a, { y: 3.3, mat: 'plain', snow: 1 });
  for (const s of [-1, 1]) b.cyl(0.5, 0.5, 0.25, 9, DARK, { x: s * 1.3, y: 0.5, z: 1.2, rx: Math.PI / 2, snow: 0 });
  board(b, 'sixth-rootbeer', 5.8, 1.7, 0x4a2420, [{ t: 'ROOT BEER', px: 0.62, y: 0.7, color: C.gold }], { y: 1.35, z: 1.42, border: C.gold, glow: 0.46 });
  // frothy mug on the roof
  b.push(1.4, 3.5, 0).cyl(0.85, 0.75, 1.7, 14, 0x8a4a1e, { mat: 'gloss', glow: 0.14, snow: 0, smooth: true }).torus(0.5, 0.12, 0xb0b4b0, { x: 1, y: 0.9, segs: 11, sides: 6, snow: 0.6, mat: 'plain', smooth: true });
  for (const [px, py, pz, r] of [[0, 1.75, 0, 0.75], [0.5, 1.7, 0.4, 0.45], [-0.55, 1.65, 0.35, 0.5], [-0.3, 2.1, -0.1, 0.5]]) b.sphere(r, 0xd8ceb8, { x: px, y: py, z: pz, sy: 0.7, mat: 'plain', smooth: true });
  santaHat(b, 0, 2.3, 0, 0.9); light(b, 0, 1.6, 1.6, 2.6, C.amber, 0.3); b.pop().pop();

  // D. rooftop winter garden
  lowBlock(b, 111.6, 13.6, 3.6, 0x5e6e5c);
  b.push(111.6, 3.65, 16);
  b.box(12.2, 0.18, 10.6, 0x5c4636, { snow: 0.6, mat: 'wood' });
  // little ice rink
  b.cyl(3.6, 3.6, 0.3, 28, 0x7a6450, { x: -1.6, y: 0.1, z: 0.4, snow: 0.6, mat: 'wood' }).cyl(3.3, 3.3, 0.06, 28, 0x8ea6b8, { x: -1.6, y: 0.4, z: 0.4, snow: 0.12, mat: 'gloss' }); light(b, -1.6, 2.6, 0.4, 4.4, C.candle, 0.3);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; b.bulb(-1.6 + Math.cos(a) * 3.6, 0.75, 0.4 + Math.sin(a) * 3.6, WARM_BULBS[i % 3], 0.5); }
  folk(b, -2.8, 0.2, 1.2, rng, { y: 0.45, hat: 'santa' }); folk(b, -0.4, -0.9, -1, rng, { y: 0.45 }); folk(b, -1.5, 2, 2, rng, { y: 0.45, hat: 'cowboy' });
  snowman(b, 4.2, 3, 0.95, { hat: 'cowboy', ry: 0.4 }); xmasTree(b, 4.3, 0.18, -2.4, 4.4, { size: 0.5 });
  b.pop();
  board(b, 'sixth-rink', 11.6, 2.5, 0x174c3c, [{ t: 'ROOFTOP RINK', px: 0.56, y: 0.68, color: 0xc8d4d8 }], { x: 111.6, y: 0.6, z: 22.15, border: 0x9aaab0, glow: 0.45, back: -1 });

  // E. boot repair
  lowBlock(b, 126.8, 14.4, 3.4, 0xa68a60);
  roofSign(b, 'boot', 128.5, 3.9, 17, 6.4, 0x9c3428, 0xc89a52);
  hvac(b, 122.6, 3.4, 13);
  b.box(2.4, 0.4, 3.4, 0x4a4e50, { ...PAINT, x: 123.4, y: 3.4, z: 17.6 }).box(2, 0.12, 3, 0xffc98a, { ...PAINT, x: 123.4, y: 3.8, z: 17.6, glow: 0.19 });
  for (const k of [-0.75, 0, 0.75]) b.box(2.05, 0.06, 0.07, 0x3a3f42, { ...PAINT, x: 123.4, y: 3.91, z: 17.6 + k });
  // one plain string along every parapet on this side
  for (const [cx, w, y] of [[63.6, 11.4, 4.05], [111.6, 13.6, 4.3], [126.8, 14.4, 4.05]]) b.lights([cx - w / 2, y, 22.15], [cx + w / 2, y, 22.15], WARM_BULBS, { gap: 0.9, size: 0.5 }).lights([cx + w / 2 + 0.1, y, 22.1], [cx + w / 2 + 0.1, y, 10], WARM_BULBS, { gap: 0.9, size: 0.5 });
  board(b, 'sixth-boots', 7.4, 2.3, 0x24384e, [{ t: 'BOOTS RESOLED', px: 0.44, y: 0.45, font: 'sign' }, { t: 'souls also', px: 0.4, y: 0.86, color: C.gold }], { x: 124.6, y: 0.6, z: 22.15, border: C.cream, glow: 0.4, back: -1 });
  shopWindow(b, 'boots', 4, 2.2, { x: 131.2, y: 0.7, z: 22.02 });
}

/* ------------------------------------------------ the Driskill ------------------------------------------------ */
function driskill(ctx: WorldCtx) {
  const b = new Builder(), rng = makeRng(1886), { x, z } = SITES.driskill, wall = 0xb08a64, stone = 0xc6b698, dk = 0x4a352a, roofC = 0x4a5a58;
  const W = 23, D = 13.5, G = 5.2, F = 3.45, H = G + F * 4;
  b.push(x, 0, z - 1.6);
  b.box(W + 0.7, 0.6, D + 0.7, C.sidewalk, {});
  b.box(W, H, D, wall, { mat: 'brick', snow: 1 });
  b.box(W + 0.16, G - 0.3, D + 0.16, stone, { mat: 'stone', snow: 0 });
  // string courses all round
  for (const [y, e] of [[G - 0.25, 0.9], [G + F * 3 - 0.2, 0.6], [H - 0.35, 1.5]]) b.box(W + e, 0.4, D + e, stone, { mat: 'plaster', y, snow: 1 });
  // one wall's worth of windows: giant arches over floors 2-4, small arcade on 5
  const bay = (cx: number, w: number, zf: number, n: number) => {
    const k = w / n;
    for (let i = 0; i < n; i++) {
      const wx = cx - w / 2 + k * (i + 0.5), ow = k * 0.72, top = F * 3 - 0.55;
      b.extrude(archPts(ow + 0.5, top + 0.25, 8), 0.16, stone, { mat: 'plaster', x: wx, y: G + 0.25, z: zf, snow: 0 });
      b.extrude(archPts(ow, top, 8), 0.1, dk, { x: wx, y: G + 0.25, z: zf + 0.08, mat: 'wood', snow: 0 });
      b.torus(ow / 2 + 0.2, 0.17, stone, { mat: 'plaster', x: wx, y: G + 0.25 + top - ow / 2, z: zf + 0.12, arc: Math.PI, segs: 9, sides: 4, snow: 0.8 });
      for (let f = 0; f < 3; f++) {
        const h = f === 2 ? F - 0.8 - (ow > 2 ? 0.2 : 0) : F - 0.95, y = G + 0.45 + f * F;
        const on = rng() < [0.75, 0.6, 0.45][f];
        if (f === 2) archPane(b, wx, y, zf + 0.12, ow - 0.5, h, rng, on ? 1 : 0, 0.32);
        else b.pane(ow - 0.5, h, on ? rng.pick(PANES) : 0x27313d, { x: wx, y, z: zf + 0.17, glow: on ? rng.range(0.26, 0.36) : 0 });
        b.box(0.08, h, 0.06, stone, { x: wx, y, z: zf + 0.21, snow: 0 });
        b.box(ow - 0.2, 0.14, 0.32, stone, { mat: 'plaster', x: wx, y: y - 0.12, z: zf + 0.2, snow: 1 });
        if (on) b.bulb(wx, y + 0.3, zf + 0.35, C.candle, 0.4, 0.3);
      }
      for (const s of [-1, 1]) archWin(b, wx + s * k * 0.2, G + F * 3 + 0.45, zf, k * 0.26, F - 1.35, stone, rng, 0.7);
    }
  };
  const zf = D / 2 + 0.02;
  bay(-6.9, 5.2, zf, 2); bay(6.9, 5.2, zf, 2);
  // projecting centre bay with its great arch and gable
  b.box(6.2, H + 0.8, 1.5, wall, { mat: 'brick', z: D / 2 + 0.4, snow: 1 });
  bay(0, 5.6, zf + 1.15, 2);
  b.extrude([[-3.6, 0], [3.6, 0], [3.6, 0.6], [0, 4], [-3.6, 0.6]], 1.7, stone, { ...LEDGE, y: H + 0.4, z: D / 2 + 0.4 });
  b.extrude([[-2.9, 0.1], [2.9, 0.1], [2.9, 0.4], [0, 3.1], [-2.9, 0.4]], 0.1, darker(wall, 0.8), { y: H + 0.5, z: D / 2 + 1.28, mat: 'brick', snow: 0 });
  wreath(b, 0, H + 1.85, D / 2 + 1.5, 0.95); light(b, 0, H + 1.6, D / 2 + 2.6, 3, C.candle, 0.26);
  // corner towers
  for (const s of [-1, 1]) {
    b.box(2.6, H + 1.6, 0.9, wall, { mat: 'brick', x: s * (W / 2 - 1), z: D / 2 + 0.1, snow: 1 });
    b.box(3, 0.35, 1.5, stone, { mat: 'plaster', x: s * (W / 2 - 1), y: H + 1.4, z: D / 2 + 0.1, snow: 1 }).extrude([[-1.4, 0], [1.4, 0], [0, 1.6]], 1.1, stone, { mat: 'plaster', x: s * (W / 2 - 1), y: H + 1.75, z: D / 2 + 0.1, snow: 1 });
    for (let f = 0; f < 4; f++) archWin(b, s * (W / 2 - 1), G + 0.5 + f * F, D / 2 + 0.55, 1.05, 2.2, stone, rng);
  }
  // corner drum at the south-east, so the building turns the corner
  b.cyl(1.7, 1.7, H + 2.4, 12, wall, { mat: 'brick', x: W / 2 - 0.1, z: D / 2 - 0.6, snow: 1 }).cone(2.2, 3.4, 12, roofC, { x: W / 2 - 0.1, y: H + 2.4, z: D / 2 - 0.6, mat: 'shingle', snow: 0.8 }).cyl(2, 1.75, 0.5, 12, stone, { mat: 'plaster', x: W / 2 - 0.1, y: H + 1.95, z: D / 2 - 0.6 });
  b.sphere(0.24, 0xb08a48, { ...PAINT, x: W / 2 - 0.1, y: H + 5.9, z: D / 2 - 0.6, smooth: true });
  for (let f = 0; f < 5; f++) for (const a of [0.25, 1.1]) { b.push(W / 2 - 0.1, 0, D / 2 - 0.6, a); archWin(b, 0, G - 2.4 + f * F, 1.66, 0.62, 1.9, stone, rng, 0.9); b.pop(); }
  // east wall
  b.push(W / 2, 0, -1.2, Math.PI / 2); bay(0, D - 4.4, 0.02, 3); b.pop();
  for (let i = 0; i < 3; i++) { b.push(W / 2, 0, -5 + i * 3, Math.PI / 2).box(2.2, 0.16, 0.4, stone, { ...LEDGE, y: 0.66, z: 0.2 }).torus(1.12, 0.17, stone, { ...LEDGE, y: 3.2, z: 0.12, arc: Math.PI, segs: 8, sides: 4 }); archPane(b, 0, 0.8, 0.12, 2, 3.4, rng, 1, 0.32); b.pop(); }
  // ground-floor arcade and balcony
  const az = D / 2 + 2.4;
  b.box(W - 3, 0.35, 2.9, 0x9a8a72, { z: D / 2 + 1.4, snow: 0.15, mat: 'stone' });
  b.box(W, 0.9, 0.4, wall, { mat: 'brick', y: H, z: D / 2 - 0.2, snow: 1 }).box(0.4, 0.9, D, wall, { mat: 'brick', x: W / 2 - 0.2, y: H, snow: 1 }).box(0.4, 0.9, D, wall, { mat: 'brick', x: 0.2 - W / 2, y: H, snow: 1 });
  for (let i = 0; i < 6; i++) {
    const cx = -8 + i * 3.2, mid = i === 2 || i === 3, zf = D / 2 + (mid ? 1.17 : 0.02);
    archPane(b, cx, 0.35, zf + 0.12, 2.3, 3.7, rng, 1, mid ? 0.4 : 0.33); b.box(0.1, 3.6, 0.08, dk, { ...PAINT, x: cx, y: 0.35, z: zf + 0.2 }).box(2.3, 0.1, 0.08, dk, { ...PAINT, x: cx, y: 2.75, z: zf + 0.2 });
    b.torus(1.5, 0.2, stone, { x: cx, y: 2.7, z: az, arc: Math.PI, segs: 9, sides: 4, ...TRIM });
  }
  for (let i = 0; i < 7; i++) b.cyl(0.24, 0.3, 2.5, 10, stone, { mat: 'plaster', ...TRIM, x: -9.6 + i * 3.2, y: 0.35, z: az, smooth: true }).box(0.75, 0.3, 0.75, stone, { mat: 'plaster', x: -9.6 + i * 3.2, y: 2.7, z: az, snow: 0 }).box(0.75, 0.35, 0.75, stone, { mat: 'plaster', x: -9.6 + i * 3.2, y: 0.35, z: az, snow: 0 });
  b.box(20.6, 0.5, 3.2, stone, { mat: 'plaster', y: 4.5, z: D / 2 + 1.4, snow: 1 });
  b.box(20.6, 0.2, 0.3, stone, { mat: 'plaster', y: 5.85, z: az + 0.25, snow: 1 });
  for (let i = 0; i < 27; i++) b.cyl(0.08, 0.12, 0.85, 4, stone, { mat: 'plaster', x: -10.1 + i * 0.777, y: 5, z: az + 0.25, snow: 0 });
  for (let i = 0; i < 4; i++) garland(b, [-10.2 + i * 5.1, 5.9, az + 0.5], [-5.1 + i * 5.1, 5.9, az + 0.5], 0.6, WARM_BULBS);
  board(b, 'driskill', 10.6, 1.7, 0x5c1c20, [{ t: 'THE DRISKILL', px: 0.62, y: 0.72, color: C.gold }], { y: 6.3, z: az + 0.42, border: C.gold, glow: 0.5, radius: 0.3 });
  // roofscape
  b.box(5, 2, 4, wall, { x: -5, y: H, z: -2 }).hip(5.8, 1.6, 4.8, 2, roofC, { x: -5, y: H + 2, z: -2, mat: 'shingle' }); hvac(b, 4.6, H, -3);
  for (const cx of [-10, 1, 9]) b.box(1, 2.6, 1, C.brick, { x: cx, y: H, z: -5.4 }).box(1.3, 0.3, 1.3, stone, { x: cx, y: H + 2.6, z: -5.4 });
  xmasTree(b, 1, H, 1.4, 6.5, { bulbs: WARM_BULBS, size: 0.6 });
  b.lights([-W / 2 + 2, H + 0.2, zf + 0.75], [-3.4, H + 0.2, zf + 0.75], WARM_BULBS, { gap: 0.6, size: 0.7 }).lights([3.4, H + 0.2, zf + 0.75], [W / 2 - 2, H + 0.2, zf + 0.75], WARM_BULBS, { gap: 0.6, size: 0.7 }).lights([W / 2 + 0.8, H + 0.2, -6.5], [W / 2 + 0.8, H + 0.2, 4.5], WARM_BULBS, { gap: 0.6, size: 0.7 });
  b.pool(0, D / 2 + 3.4, 10, C.amber, 0.34, 0.2, 3.2).pool(W / 2 + 1.5, -1, 2.8, C.amber, 0.24, 0.2, 6);
  // uplights on the balcony wash the great arches; the top floor stays in shadow
  for (const x of [-8, -2.7, 2.7, 8]) light(b, x, G + 3.2, D / 2 + 2.6, 4, 0xffb673, 0.3);
  for (const x of [-6, 0, 6]) light(b, x, 2.4, D / 2 + 1.6, 3, 0xffb673, 0.26);
  for (const s of [-1, 1]) xmasTree(b, s * 11, 0, D / 2 + 2.1, 3.2, { size: 0.42 });
  folk(b, -1.2, D / 2 + 3.2, 0.3, rng); folk(b, 0, D / 2 + 3.4, -0.4, rng, { hat: 'santa' });
  b.pop();
  ctx.solid(x, z - 1.6, W, D, H + 1); ctx.solid(x, z - 1.6 + D / 2 + 0.4, 6.5, 2, H + 4);
  ctx.add(b);
}

/* ------------------------------------------------ assembly ------------------------------------------------ */
const FRONTS: Front[] = [
  { w: 9, floors: 3, mat: 'brick', wall: 0xb89c74, trim: 0xc8bb9f, accent: 0x274a3e, scene: 'boots', bays: 3, top: 'cornice', name: "Blitzen's Boots", nameBg: 0x174c3c, nameCol: C.gold, canopy: 'awning' },
  { w: 9, floors: 2, mat: 'brick', wall: 0x647c88, trim: 0xbdb5a2, accent: 0x7a5a34, scene: 'guitars', bays: 3, top: 'stepped', name: 'Six String Santa', nameBg: 0x6e2028, nameCol: C.cream, canopy: 'none' },
  { w: 10, floors: 3, mat: 'brick', wall: 0x9e4f3c, trim: 0xc2ad8c, accent: 0x5c3a24, scene: 'bar', bays: 3, top: 'pediment', name: 'The Tipsy Elf', nameBg: 0x1a2220, nameCol: 0xb9cbb0, canopy: 'gallery' },
  { w: 8, floors: 2, mat: 'stone', wall: 0xb9ac90, trim: 0x9a8a6c, accent: 0x7c2226, scene: 'hats', bays: 2, top: 'arched', name: 'Yule Hats', nameBg: 0x2a4656, nameCol: C.cream, canopy: 'awning' },
  { w: 9, floors: 2, mat: 'brick', wall: 0x44546c, trim: 0xa8a69e, accent: 0x33465a, scene: 'bar', bays: 3, top: 'stepped', name: 'The Blue Noel', nameBg: 0x161e2c, nameCol: 0xb4c8d8, canopy: 'none' },
  { w: 10, floors: 3, mat: 'brick', wall: 0xad8c66, trim: 0xcabd9f, accent: 0x74301f, scene: 'bar', bays: 3, top: 'arched', name: 'Silent Nite Club', nameBg: 0x2c1e24, nameCol: 0xe0b890, canopy: 'gallery' },
  { w: 9, floors: 2, mat: 'brick', wall: 0x4c6660, trim: 0xb8ad94, accent: 0x7a4a26, scene: 'records', bays: 3, top: 'cornice', name: 'Jingle Bell Rock Records', nameBg: 0x6e2028, nameCol: C.candle, canopy: 'none' },
  { w: 8, floors: 3, mat: 'brick', wall: 0x9c5742, trim: 0xc4b292, accent: 0x2f4f4a, scene: 'tree', bays: 2, top: 'pediment', name: 'Mistle Toys', nameBg: 0x1f4a38, nameCol: C.cream, canopy: 'awning' },
];

export default function sixth(ctx: WorldCtx) {
  const s = SITES.sixth, rng = makeRng(612), west = new Builder(), east = new Builder(), low = new Builder();
  const zN = -8, x0 = s.x - 46;
  // pavements with a brick kerb
  for (const [b, x] of [[west, s.x - 24], [east, s.x + 24]] as const) {
    b.box(48, 0.2, 3.4, 0x7e7970, { x, z: -6.6, snow: 0.5, mat: 'stone' }).box(48, 0.24, 0.3, C.brick, { x, z: -4.95, snow: 0.5 });
    b.box(48, 0.2, 5.2, 0x7e7970, { x, z: 7.5, snow: 0.5, mat: 'stone' }).box(48, 0.24, 0.3, C.brick, { x, z: 4.95, snow: 0.5 });
  }
  let x = x0;
  FRONTS.forEach((f, i) => {
    if (i === 4) x = s.x + 10; // the venue sits in the middle
    const b = i < 4 ? west : east;
    b.push(x + f.w / 2, 0.02, zN); storefront(b, f, rng); roofClutter(b, f.w, GF + (f.floors - 1) * UF, rng); b.pop();
    ctx.solid(x + f.w / 2, zN - DEPTH / 2, f.w, DEPTH, frontHeight(f));
    x += f.w;
  });
  west.push(s.x, 0, zN); venue(west, rng); west.pop();
  ctx.solid(s.x, zN - 7, 20, 14, 15);
  // painted advert on the last gable wall
  east.sign('sixth-cocoa', 11, 8, (g, w, h) => {
    g.fillStyle = '#5e2a26'; g.fillRect(0, 0, w, h); g.strokeStyle = '#b8a37e'; g.lineWidth = h * 0.02; g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9);
    g.textAlign = 'center'; g.fillStyle = '#c09a50'; g.font = `${h * 0.19}px Shrikhand`; g.fillText('Drink Hot', w * 0.5, h * 0.27); g.fillStyle = '#c8b894'; g.font = `${h * 0.33}px Shrikhand`; g.fillText('Cocoa', w * 0.5, h * 0.57);
    g.beginPath(); g.roundRect(w * 0.38, h * 0.68, w * 0.2, h * 0.22, [0, 0, h * 0.07, h * 0.07]); g.fill(); g.lineWidth = h * 0.035; g.strokeStyle = '#c8b894'; g.beginPath(); g.arc(w * 0.59, h * 0.77, h * 0.055, -1.5, 1.6); g.stroke();
    // brick courses and eighty years of weather show through the paint
    g.fillStyle = 'rgba(40,22,16,.28)'; for (let i = 0; i < 34; i++) g.fillRect(0, (i / 34) * h, w, h * 0.004); for (let i = 0; i < 60; i++) { const k = Math.abs(Math.sin(i * 78.2) * 43758.5) % 1, m = (k * 31) % 1; g.fillStyle = `rgba(94,42,38,${0.25 + 0.4 * m})`; g.fillRect(k * w, ((k * 97) % 1) * h, w * 0.05 * m, h * 0.03); }
    for (const k of [0.43, 0.53]) { g.beginPath(); g.arc(w * k, h * 0.645, h * 0.03, 0, 7); g.fill(); }
  }, { x: x0 + 92 + 0.02, y: 3.2, z: zN - 6.6, ry: Math.PI / 2, glow: 0.08, ppu: 26 });
  for (const k of [-3, 3]) light(east, x0 + 95, 8, zN - 6.6 + k, 4, C.amber, 0.3);
  east.box(11.4, 0.2, 0.4, 0x9a9284, { mat: 'plaster', x: x0 + 92.1, y: 11.3, z: zN - 6.6, ry: Math.PI / 2 });

  // rooftop signs: a lamp-lit guitar, a brass saxophone edged with bulbs, and the LIVE MUSIC arrow
  roofSign(west, 'guitar', x0 + 13.5, GF + UF + 0.2, zN - 3.4, 6.6, 0xc8863c, 0x9c3428);
  roofSign(east, 'sax', s.x + 16, GF + UF + 0.2, zN - 5.5, 7, 0xb8822e);
  east.push(s.x + 32.8, GF + UF + 1.2, zN - 1.4, FACE_CAMERA * 0.5);
  for (const k of [-3.4, 3.4]) east.rod([k, -1.4, -0.3], [k, 4, -0.3], 0.1, DARK, { snow: 0 }).rod([k, 2.6, -0.3], [k, -1.4, -2.4], 0.07, DARK, { snow: 0 });
  board(east, 'sixth-livemusic', 8.6, 4.4, 0x181a20, [{ t: 'LIVE', px: 0.46, y: 0.45, neon: true, color: 0xff5a4a, font: 'sign' }, { t: 'MUSIC', px: 0.5, y: 0.89, neon: true, color: 0xffb648, font: 'sign' }], { glow: 0.5 });
  bulbFrame(east, 8.7, 4.5, 0.15, WARM_BULBS, 0.7, 0.5);
  for (const [i, k] of [-4.6, -5.5, -6.4].entries()) east.bulb(k, 2.2, 0.2, C.amber, 0.7, 0.6, i * 0.2);
  east.rod([-4.6, 2.2, 0], [-7, 2.2, 0], 0.1, 0xe0442c, { ...PAINT, glow: 0.34, sides: 6 }).rod([-7.1, 2.2, 0], [-6, 3.2, 0], 0.1, 0xe0442c, { ...PAINT, glow: 0.34, sides: 6 }).rod([-7.1, 2.2, 0], [-6, 1.2, 0], 0.1, 0xe0442c, { ...PAINT, glow: 0.34, sides: 6 }).pop();

  // zig-zag lights over the street, hung from facades to iron poles
  const span = 9.2;
  for (let i = 0; i <= 10; i++) {
    const px = x0 + i * span, north = i % 2 === 1, b = i < 5 ? west : east;
    if (!north) low.cyl(0.09, 0.14, 7, 8, IRON, { ...PAINT, x: px, z: 9.3 }).sphere(0.18, IRON, { x: px, y: 7.1, z: 9.3, mat: 'plain', smooth: true, detail: 0 });
    if (i < 10) { // the two middle wires stop short so nothing crosses the marquee
      const nx = i === 4 ? s.x - 10.6 : i === 5 ? s.x + 10.6 : px + (north ? 0 : span), n: [number, number, number] = [nx, 7.6, zN + 0.7], t: [number, number, number] = [px + (north ? span : 0), 6.9, 9.3]; strand(b, n, t, WARM_BULBS, { sag: 1.1, gap: 1.05, size: 0.8 }); }
  }
  for (const lx of [-41, -29, -16, 16, 28, 41]) { lamp(low, s.x + lx, 5.9, { h: 4.6 }); }
  for (const lx of [-36, 22, 39]) candyCane(low, s.x + lx, -5.7, 2.4);
  // crowd gathered for the show, clear of the landing spot
  for (let i = 0; i < 24; i++) {
    const side = i % 2 ? 1 : -1, cx = s.x + side * rng.range(6, 13), cz = rng.range(-3.4, 3.2);
    folk(low, cx, cz, Math.atan2(s.x - cx, -6 - cz), rng);
  }
  for (let i = 0; i < 7; i++) folk(low, s.x - 8 + i * 2.7 + rng.range(-0.4, 0.4), 6.6 + rng.range(-0.4, 0.8), Math.PI, rng, { y: 0.2 });
  for (const [px, ry] of [[-38, 1.5], [-33, -1.4], [-24, 1.2], [24, 1.4], [31, -1.6], [38, 1.5]]) folk(low, s.x + px, -5.9, ry, rng, { y: 0.2 });
  car(low, s.x - 34, 3.2, Math.PI, 0xa8282a, { rng }); car(low, s.x - 25, 3.2, Math.PI, 0xb0904c, { tree: true }); car(low, s.x + 27, 3.2, Math.PI, 0x2f7058, { rng }); car(low, s.x + 35, 3.2, Math.PI, 0x6d8cb0, { tree: true });
  gift(low, s.x - 11.5, 0.2, -5.7, 1, C.red); gift(low, s.x - 12.6, 0.2, -5.4, 0.8, 0x2c4a3a, C.cream, 0.4); gift(low, s.x + 11.6, 0.2, -5.6, 1, 0x9a7a44, C.red, 0.3);
  southSide(low, rng);
  low.pool(s.x, 0, 6, C.candle, 0.16, 0.14, 4); for (const k of [-1, 1]) light(low, s.x + k * 9.5, 2.2, 0.5, 4, 0xffc88c, 0.22);
  for (const [cx, w, h] of [[49.5, 15, 4.2], [63.6, 11.4, 6], [111.6, 13.6, 4.2], [126.8, 14.4, 4]]) ctx.solid(cx, 16, w, 12, h);
  ctx.add(west); ctx.add(east); ctx.add(low);
  ctx.add(wisps([{ x: 66.6, y: 6.3, z: 17, n: 12, r: 0.4 }], { rise: 7, size: 2.4, alpha: 0.26, speed: 0.13 }));
  band(ctx, s.x, zN + 1.2);
  driskill(ctx);
}
