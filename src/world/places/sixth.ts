import type * as THREE from 'three';
import { Builder, type Color, type P } from '../../kit/Builder';
import { makeRng, type Rng } from '../../core/rng';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { FACE_CAMERA, SITES } from '../layout';
import { awning, board, bulbFrame, candyCane, car, folk, garland, gift, haze, lamp, neon, OUTLINES, picnicTable, shopWindow, skin, snowman, strand, wisps, wreath, type OutlineId, type WindowScene } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';

type V2 = [number, number];
const DARK = 0x23264f;
/** Mostly lamplight, one cool television. */
const PANES = [0xffb65c, 0xffa246, 0xffc070, 0xff963e, 0xffae50, 0xffb65c, 0xffa246, 0x9fc4f0] as const;
/** Stone and brick at night are washed by street light: brightest near the pavement. */
const WASH = 0.13;

/** Round-headed outline, w wide, h tall, base at y = 0. */
const archPts = (w: number, h: number, n = 7): V2[] => {
  const r = w / 2, pts: V2[] = [[-r, 0], [r, 0]];
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; pts.push([Math.cos(a) * r, h - r + Math.sin(a) * r]); }
  return pts;
};
/** Arched sash window with stone surround, sill and hood mould, on a wall facing +z. */
function archWin(b: Builder, x: number, y: number, z: number, w: number, h: number, trim: number, rng: Rng, lit = 0.8) {
  const on = rng() < lit, r = w / 2;
  b.push(x, y, z);
  b.extrude(archPts(w + 0.34, h + 0.17), 0.12, trim, { y: 0, snow: 0, glow: WASH });
  b.extrude(archPts(w, h), 0.06, on ? rng.pick(PANES) : DARK, { z: 0.08, glow: on ? rng.range(0.3, 0.46) : 0.02, snow: 0, flicker: on && rng() < 0.3 ? rng() : 0 });
  b.box(0.08, h - 0.1, 0.05, trim, { z: 0.13, snow: 0 }).box(w, 0.08, 0.05, trim, { y: h * 0.48, z: 0.13, snow: 0 });
  b.torus(r + 0.24, 0.11, trim, { y: h - r, z: 0.08, arc: Math.PI, segs: 7, sides: 4, snow: 0.8, glow: WASH });
  b.box(w + 0.6, 0.18, 0.42, trim, { y: -0.18, z: 0.1, snow: 1 });
  b.pop();
}

interface Front {
  w: number; floors: number; wall: number; trim: number; accent: number; scene: WindowScene; bays: number;
  top: 'cornice' | 'stepped' | 'pediment' | 'arched'; name: string; nameBg: number; nameCol: number; canopy: 'awning' | 'gallery' | 'none';
}
const GF = 4.6, UF = 3.7, DEPTH = 14;
const frontHeight = (f: Front) => GF + (f.floors - 1) * UF + 1.3;

/** Victorian commercial front facing +z with its pavement line at local z = 0. */
function storefront(b: Builder, f: Front, rng: Rng) {
  const { w, floors, wall, trim, accent, bays } = f, H = GF + (floors - 1) * UF, bw = (w - 0.9) / bays;
  const shade: Color = (_x, y) => (y > H * 0.6 ? darker(wall, 0.86) : wall);
  b.box(w - 0.06, H, DEPTH, shade, { z: -DEPTH / 2, glow: WASH, snow: 1 });
  // parapet walls around a snowy roof
  for (const s of [-1, 1]) b.box(0.35, 1, DEPTH, wall, { x: s * (w / 2 - 0.2), y: H, z: -DEPTH / 2, glow: 0.06, snow: 1 });
  // ground floor: arches with fanlights, painted band, one door
  const door = rng.int(0, bays - 1), ow = bw * 0.76, r = ow / 2;
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + 0.45 + bw * (i + 0.5), sh = GF - 1.15 - r;
    b.extrude(archPts(ow + 0.1, GF - 1.1), 0.1, 0x3a2342, { x, z: 0.02, snow: 0 });
    if (i === door) {
      b.box(ow * 0.62, sh - 0.3, 0.12, accent, { x, y: 0.2, z: 0.12, glow: 0.2, snow: 0 }).box(ow * 0.4, sh * 0.42, 0.06, C.candle, { x, y: sh * 0.42, z: 0.18, glow: 0.55, snow: 0 });
      wreath(b, x, sh * 0.62, 0.3, 0.36);
      b.box(ow, 0.2, 0.8, C.limestone, { x, z: 0.4 }).halo(x, sh + 0.6, 0.9, C.amber, 4, 0.22);
    } else {
      shopWindow(b, f.scene, ow - 0.1, sh - 0.55, { x, y: 0.62, z: 0.05 });
      b.box(ow + 0.05, 0.6, 0.22, accent, { x, z: 0.08, snow: 0, glow: 0.12 });
    }
    b.extrude(archPts(ow - 0.24, r - 0.1, 7).map(([px, py]): V2 => [px, Math.max(0, py)]), 0.05, C.candle, { x, y: sh + 0.02, z: 0.1, glow: 0.5, snow: 0 });
    b.box(0.07, r - 0.1, 0.06, 0x3a2342, { x, y: sh, z: 0.14, snow: 0 });
    b.torus(r + 0.14, 0.15, accent, { x, y: sh, z: 0.06, arc: Math.PI, segs: 8, sides: 4, snow: 0.5, glow: 0.2 });
    for (const s of [-1, 1]) b.box(0.3, 0.26, 0.3, trim, { x: x + s * (r + 0.16), y: sh - 0.24, z: 0.08, snow: 0, glow: WASH });
  }
  b.box(w, 0.32, 0.5, trim, { y: GF - 0.55, z: 0.05, glow: WASH, snow: 1 });
  // upper floors
  for (let k = 1; k < floors; k++) {
    const y = GF + (k - 1) * UF;
    for (let i = 0; i < bays; i++) archWin(b, -w / 2 + 0.45 + bw * (i + 0.5), y + 0.55, 0, Math.min(1.35, bw * 0.55), 2.35, trim, rng);
    if (k < floors - 1) b.box(w, 0.22, 0.34, trim, { y: y + UF - 0.12, z: 0.02, glow: WASH, snow: 1 });
  }
  // corbel table and cornice
  const n = Math.round(w / 0.75);
  for (let i = 0; i < n; i++) b.box(0.28, 0.42, 0.42, trim, { x: -w / 2 + (w / n) * (i + 0.5), y: H - 0.62, z: 0.1, snow: 0, glow: WASH });
  b.box(w + 0.1, 0.3, 0.9, trim, { y: H - 0.22, z: 0.15, glow: WASH, snow: 1 });
  const pz = -0.2;
  if (f.top === 'cornice') { b.box(w - 0.1, 1, 0.4, wall, { y: H, z: pz, glow: WASH, snow: 1 }).box(w, 0.2, 0.7, trim, { y: H + 1, z: pz, glow: WASH, snow: 1 }); for (const s of [-1, 0, 1]) b.cyl(0.16, 0.24, 0.7, 6, trim, { x: s * (w / 2 - 0.4), y: H + 1.2, z: pz }).sphere(0.27, trim, { x: s * (w / 2 - 0.4), y: H + 2.1, z: pz }); }
  if (f.top === 'stepped') b.extrude([[-w / 2, 0], [w / 2, 0], [w / 2, 0.8], [w * 0.3, 0.8], [w * 0.3, 1.5], [w * 0.13, 1.5], [w * 0.13, 2.3], [-w * 0.13, 2.3], [-w * 0.13, 1.5], [-w * 0.3, 1.5], [-w * 0.3, 0.8], [-w / 2, 0.8]], 0.45, wall, { y: H, z: pz, glow: WASH, snow: 1 });
  if (f.top === 'pediment') { b.box(w - 0.1, 0.7, 0.4, wall, { y: H, z: pz, glow: WASH, snow: 1 }).extrude([[-w * 0.32, 0], [w * 0.32, 0], [0, 1.9]], 0.6, trim, { y: H + 0.7, z: pz, glow: WASH, snow: 1 }).extrude([[-w * 0.22, 0], [w * 0.22, 0], [0, 1.3]], 0.1, wall, { y: H + 0.92, z: pz + 0.32, glow: WASH, snow: 0 }); }
  if (f.top === 'arched') { b.box(w - 0.1, 0.7, 0.4, wall, { y: H, z: pz, glow: WASH, snow: 1 }).extrude(archPts(w * 0.5, 2.4, 9), 0.5, trim, { y: H + 0.1, z: pz, glow: WASH, snow: 1 }); wreath(b, 0, H + 1.15, 0.12, 0.72); }
  garland(b, [-w / 2 + 0.3, H - 0.55, 0.62], [0, H - 0.55, 0.62], 0.45);
  garland(b, [0, H - 0.55, 0.62], [w / 2 - 0.3, H - 0.55, 0.62], 0.45);
  // canopy and name board
  const ny = f.canopy === 'none' ? GF - 1.0 : GF - 0.35;
  if (f.canopy === 'awning') awning(b, 0, GF - 0.62, 0.2, w - 1, 1.7, accent, C.cream, 0.8);
  if (f.canopy === 'gallery') {
    b.box(w - 0.3, 0.16, 2.6, 0x5a4a5e, { y: GF - 0.72, z: 1.35, rx: 0.06, snow: 1 });
    for (const s of [-1, 0, 1]) b.cyl(0.08, 0.1, GF - 0.8, 5, 0x1f4a3c, { x: s * (w / 2 - 0.5), z: 2.5, snow: 0 });
    b.lights([-w / 2 + 0.3, GF - 0.85, 2.68], [w / 2 - 0.3, GF - 0.85, 2.68], BULBS, { gap: 0.6, size: 0.6 });
  }
  board(b, `sixth-${f.name}`, w * 0.86, 1.35, f.nameBg, [{ t: f.name, px: 0.66, y: 0.73, color: f.nameCol }], { y: ny, z: 0.55, border: f.nameCol, glow: 0.45 });
  b.pool(0, 2.6, w * 0.62, C.amber, 0.4, 0.3, 3.6);
}
const darker = (c: number, k: number) => ((((c >> 16) & 255) * k) << 16) | ((((c >> 8) & 255) * k) << 8) | ((c & 255) * k);

/** Things that end up on flat roofs. */
function roofClutter(b: Builder, w: number, y: number, rng: Rng) {
  const x = rng.range(-w * 0.22, w * 0.22);
  if (rng.chance(0.5)) {
    for (const [a, c] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) b.box(0.14, 1.3, 0.14, C.bark, { x: x + a, y, z: -9 + c, snow: 0 });
    b.cyl(1.05, 1.05, 1.7, 9, C.wood, { x, y: y + 1.3, z: -9, snow: 0 }).cone(1.25, 0.8, 9, 0x6d4532, { x, y: y + 3, z: -9 });
  } else b.box(1.9, 1.1, 1.5, 0x7d83b4, { x, y, z: -9 }).cyl(0.5, 0.5, 0.2, 8, DARK, { x, y: y + 1.1, z: -9, snow: 0 });
  b.box(1.4, 0.4, 2, 0x6a6f9f, { x: -x * 0.8 + 0.6, y, z: -4.6, snow: 0 }).box(1.15, 0.12, 1.75, C.candle, { x: -x * 0.8 + 0.6, y: y + 0.4, z: -4.6, glow: 0.4 });
  b.box(0.8, 1.9, 0.8, C.brick, { x: w * 0.36 * (x > 0 ? -1 : 1), y, z: -11.5 });
}
/** Big neon outline on a rooftop scaffold turned to the camera. */
function roofNeon(b: Builder, id: OutlineId, x: number, y: number, z: number, s: number, c1: number, c2: number) {
  b.push(x, y, z, FACE_CAMERA * 0.8);
  for (const k of [-1, 1]) b.rod([k * s * 0.22, -0.2, -0.3], [k * s * 0.22, s * 0.9, -0.3], 0.07, DARK, { snow: 0 }).rod([k * s * 0.22, s * 0.6, -0.3], [k * s * 0.22, -0.2, -1.6], 0.05, DARK, { snow: 0, sides: 3 });
  b.extrude(OUTLINES[id].map(([px, py]): V2 => [px * s, py * s]), 0.12, darker(c1, 0.32), { z: -0.16, snow: 1 });
  neon(b, OUTLINES[id], c1, { s, r: 0.1, z: 0.02 });
  if (id === 'sax') for (let i = 0; i < 5; i++) b.bulb((-0.155 + i * 0.012) * s, (0.78 - i * 0.12) * s, 0.15, c2, 1.1, 0.5, i * 0.2);
  else neon(b, OUTLINES[id].map(([px, py]): V2 => [px * 0.68, 0.5 + (py - 0.5) * 0.78]), c2, { s, r: 0.06, z: 0.02 });
  haze(b, 0, s * 0.5, 0.1, s * 0.95, c1, 0.4); b.pop();
}

/* ------------------------------------------------ the venue ------------------------------------------------ */
function venue(b: Builder, rng: Rng) {
  const W = 20, wall = 0x7c2f45, trim = C.gold;
  // shell with a real recess for the stage
  b.box(W - 0.1, 12.5, 7.5, wall, { z: -10.2, glow: 0.1, snow: 1 });
  for (const s of [-1, 1]) {
    b.box(2.6, 12.5, 6.6, wall, { x: s * (W / 2 - 1.35), z: -3.3, glow: WASH, snow: 1 });
    b.box(0.5, 11.6, 0.4, trim, { x: s * (W / 2 - 0.5), z: 0.1, glow: 0.18, snow: 0 }).box(0.5, 11.6, 0.4, trim, { x: s * (W / 2 - 2.4), z: 0.1, glow: 0.18, snow: 0 });
    // poster cases and a door in each flank
    b.box(1.35, 2.5, 0.12, C.teal, { x: s * (W / 2 - 1.45), y: 0.3, z: 0.06, glow: 0.22, snow: 0 }).box(0.85, 1, 0.08, C.candle, { x: s * (W / 2 - 1.45), y: 1.5, z: 0.12, glow: 0.5, snow: 0 });
    board(b, `poster-${s}`, 1.25, 1.9, s > 0 ? C.berry : 0x274a8a, [{ t: s > 0 ? 'HOLLY' : 'THE', px: 0.17, y: 0.62, font: 'sign' }, { t: s > 0 ? '& IVY' : 'ELVES', px: 0.17, y: 0.8, font: 'sign' }], { x: s * (W / 2 - 1.45), y: 3.7, z: 0.1, glow: 0.45, ppu: 48, extra: (g, w, h) => { g.fillStyle = '#f6c453'; g.beginPath(); g.arc(w / 2, h * 0.27, w * 0.24, 0, 7); g.fill(); } });
  }
  b.box(W - 5.2, 5.4, 6.6, wall, { y: 7.1, z: -3.3, glow: WASH, snow: 1 });
  // stage deck pushes out over the pavement, skirt with stars
  b.box(W - 5, 1, 9.3, 0x8c4f3a, { z: -1.95, snow: 0, glow: 0.22 }).box(W - 4.9, 0.14, 0.3, trim, { y: 0.95, z: 2.62, glow: 0.35, snow: 0 });
  for (let i = 0; i < 7; i++) b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 0.62, y * 0.62]), 0.06, C.gold, { x: -6 + i * 2, y: 0.2, z: 2.72, glow: 0.45, snow: 0 });
  // red curtain, warm at the bottom
  for (let i = 0; i < 20; i++) b.cyl(0.42, 0.46, 6, 6, (_x, y) => (y < 3 ? 0xe04848 : 0x9e1b32), { x: -7.1 + i * 0.75, y: 1, z: -6.2 + (i % 2) * 0.16, glow: 0.3, snow: 0 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.cyl(0.3, 0.44, 6, 6, 0xb52338, { x: s * (7.2 - i * 0.55), y: 1, z: -0.7 - i * 0.12, glow: 0.24, snow: 0 });
  b.box(W - 5.2, 0.9, 0.5, 0xb52338, { y: 6.3, z: -0.5, glow: 0.25, snow: 0 });
  for (let i = 0; i < 10; i++) b.sphere(0.16, C.gold, { x: -6.75 + i * 1.5, y: 6.25, z: -0.2, glow: 0.5, detail: 0, snow: 0 });
  // speakers, footlights, spots
  for (const s of [-1, 1]) {
    for (const y of [1, 2.7]) { b.box(1.5, 1.65, 1.2, 0x1f1a35, { x: s * 6.7, y, z: 0.7, snow: 0, glow: 0.05 }); b.cyl(0.52, 0.52, 0.1, 10, 0x574a78, { x: s * 6.7, y: y + 0.72, z: 1.3, rx: Math.PI / 2, snow: 0 }).cyl(0.2, 0.2, 0.12, 8, C.gold, { x: s * 6.7, y: y + 0.72, z: 1.33, rx: Math.PI / 2, snow: 0, glow: 0.2 }); }
    snowCap(b, s * 6.7, 4.35, 0.7, 1.6, 1.3);
  }
  for (let i = 0; i < 5; i++) { const x = -4.8 + i * 2.4, c = [C.pink, C.amber, C.mint, C.amber, C.pink][i]; b.cyl(0.22, 0.32, 0.6, 7, DARK, { x, y: 6.9, z: 0.55, rx: 0.5, snow: 0 }).halo(x, 6.75, 0.7, c, 2.6, 0.55); }
  haze(b, 0, 3.6, -5.4, 8.5, C.amber, 0.5, 0, 4.5); b.pool(0, 0.4, 7.5, C.amber, 0.55, 1.04, 2.6).pool(0, 5.5, 11, 0xff9a5a, 0.6, 0.3, 5);
  xmasTree(b, 5, 1, -3.2, 3.8, { size: 0.45, snow: 0 });
  // marquee lightbox
  b.box(17.2, 4.1, 1, 0x3b1f3f, { y: 7.55, z: 0.45, snow: 1 });
  b.sign('sixth-marquee', 16.4, 3.5, (g, w, h) => {
    g.fillStyle = '#fff1d6'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(90,40,70,.22)'; g.lineWidth = 2; for (const k of [0.36, 0.66, 0.92]) { g.beginPath(); g.moveTo(0, h * k); g.lineTo(w, h * k); g.stroke(); }
    g.textAlign = 'center'; g.fillStyle = '#9e1b32'; g.font = `700 ${h * 0.32}px "Barlow Condensed"`; g.fillText('★  TONIGHT:  ★', w / 2, h * 0.33);
    g.fillStyle = '#1a1838'; g.font = `700 ${h * 0.68}px "Barlow Condensed"`; g.save(); g.translate(w / 2, h * 0.91); const m = g.measureText('SLEIGH BELLES').width; g.scale(Math.min(1.25, (w * 0.93) / m), 1); g.fillText('SLEIGH BELLES', 0, 0); g.restore();
  }, { y: 7.85, z: 0.95, glow: 0.42, ppu: 34 });
    b.push(0, 7.68, 0); bulbFrame(b, 16.9, 3.85, 1.05, WARM_BULBS, 0.72, 0.8); b.pop();
  // crown with the house name in script neon
  b.extrude([[-10, 0], [10, 0], [10, 0.8], [7.4, 0.8], [6.6, 2.6], [4, 3.4], [0, 3.8], [-4, 3.4], [-6.6, 2.6], [-7.4, 0.8], [-10, 0.8]], 0.7, wall, { y: 12.4, z: -0.3, glow: WASH, snow: 1 });
  b.sign('sixth-jinglehorn', 12.6, 2.4, (g, w, h) => {
    g.fillStyle = '#3a1530'; g.beginPath(); g.roundRect(0, 0, w, h, h * 0.4); g.fill();
    neonTextLine(g, 'The Jingle Horn', w, h);
  }, { y: 12.9, z: 0.02, glow: 0.55, ppu: 34 });
  haze(b, 0, 14.1, 0.3, 8.5, C.pink, 0.32, 0, 3);
  b.push(0, 16, -0.2); b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 2.4, y * 2.4]), 0.3, C.gold, { glow: 0.6, snow: 0.6 }).halo(0, 1.2, 0.4, C.candle, 6, 0.45).pop();
  b.push(0, 12.5, -6); roofClutter(b, W * 0.8, 0, rng); b.pop();
}
const snowCap = (b: Builder, x: number, y: number, z: number, w: number, d: number) => b.box(w, 0.16, d, C.snow, { x, y, z });
function neonTextLine(g: CanvasRenderingContext2D, t: string, w: number, h: number) {
  g.textAlign = 'center'; g.font = `${h * 0.66}px Shrikhand`; const k = Math.min(1, (w * 0.9) / g.measureText(t).width); g.font = `${h * 0.66 * k}px Shrikhand`;
  g.shadowColor = '#ff6fa0'; g.shadowBlur = h * 0.22; g.fillStyle = '#ff7fa8'; g.fillText(t, w / 2, h * 0.7); g.fillText(t, w / 2, h * 0.7);
  g.shadowBlur = 0; g.fillStyle = 'rgba(255,240,225,.6)'; g.fillText(t, w / 2, h * 0.7);
}

/* ------------------------------------------------ the band ------------------------------------------------ */
const A: P = { snow: 0, glow: 0.2 };
const santaHat = (b: Builder, x: number, y: number, z: number, s: number) =>
  b.push(x, y, z, 0, s).cone(0.5, 0.95, 7, C.red, { ...A, rz: 0.25 }).cyl(0.54, 0.54, 0.22, 8, C.cream, { ...A, y: -0.06 }).sphere(0.18, C.cream, { ...A, x: -0.24, y: 0.95, detail: 0 }).pop();

function armadillo() {
  const b = new Builder(), hide: Color = (_x, y) => (Math.floor(y * 6) % 2 ? 0xc79a8e : 0x94686c);
  skin(b, [{ y: 0.1, z: -0.1, a: 0.5, b: 0.5 }, { y: 0.45, z: -0.12, a: 0.82, b: 0.78 }, { y: 0.8, z: -0.14, a: 0.9, b: 0.84 }, { y: 1.15, z: -0.12, a: 0.86, b: 0.8 }, { y: 1.5, z: -0.06, a: 0.68, b: 0.64 }, { y: 1.85, z: 0, a: 0.36, b: 0.38 }], 10, hide, A);
  b.sphere(0.6, 0xf0cdb8, { ...A, y: 0.85, z: 0.24, sy: 1.15, sx: 0.95 });
  // long face, tall ears
  b.sphere(0.42, 0xc79a8e, { ...A, y: 2.15, z: 0.12, sz: 1.1 }).cone(0.3, 1, 7, 0xd9b0a2, { ...A, y: 2.1, z: 0.32, rx: 1.75 }).sphere(0.12, 0x4a2a38, { ...A, y: 1.95, z: 1.28, detail: 0 });
  for (const s of [-1, 1]) b.cone(0.17, 0.72, 5, 0xe8b7ac, { ...A, x: s * 0.33, y: 2.38, rz: -s * 0.5 }).sphere(0.07, C.ink, { x: s * 0.22, y: 2.3, z: 0.46, snow: 0, detail: 0 });
  santaHat(b, 0, 2.42, 0.02, 0.72);
  // drum kit
  b.cyl(0.86, 0.86, 0.8, 14, C.red, { ...A, y: 0.86, z: 0.95, rx: Math.PI / 2 }).cyl(0.78, 0.78, 0.05, 14, C.cream, { snow: 0, glow: 0.4, y: 0.86, z: 1.75, rx: Math.PI / 2 }).torus(0.84, 0.07, C.gold, { ...A, y: 0.86, z: 1.77, segs: 14, sides: 4 });
  b.extrude(OUTLINES.star.map(([x, y]): V2 => [x * 1.1, y * 1.1]), 0.04, C.red, { y: 0.31, z: 1.83, glow: 0.35, snow: 0 });
  for (const s of [-1, 1]) {
    b.cyl(0.42, 0.4, 0.45, 10, C.red, { ...A, x: s * 0.52, y: 1.68, z: 1.2, rx: 0.3 }).cyl(0.4, 0.4, 0.04, 10, C.cream, { snow: 0, glow: 0.35, x: s * 0.52, y: 2.11, z: 1.33, rx: 0.3 });
    b.cyl(0.5, 0.48, 0.5, 10, C.teal, { ...A, x: s * 1.45, y: 0.72, z: 0.85 }).cyl(0.48, 0.48, 0.04, 10, C.cream, { snow: 0, glow: 0.35, x: s * 1.45, y: 1.22, z: 0.85 });
    b.rod([s * 1.7, 0, 0.5], [s * 1.6, 2.3, 0.6], 0.04, C.snowShade, A).cyl(0.62, 0.62, 0.05, 12, C.gold, { snow: 0, glow: 0.45, x: s * 1.6, y: 2.3, z: 0.6, rx: 0.25, rz: -s * 0.15 });
  }
  return b;
}
const drumArm = () => new Builder().rod([0, 0, 0], [0, -0.3, 0.55], 0.16, 0xc79a8e, { ...A, r2: 0.13 }).rod([0, -0.3, 0.45], [0, 0.12, 1.3], 0.045, C.candle, { ...A, glow: 0.4 });

function longhorn() {
  const b = new Builder(), coat = 0xc4703a, cream = 0xf3dfbf;
  for (const s of [-1, 1]) b.cyl(0.24, 0.2, 0.95, 6, 0x3c5a9c, { ...A, x: s * 0.32 }).box(0.42, 0.24, 0.6, 0x3a2342, { ...A, x: s * 0.32, z: 0.08 });
  skin(b, [{ y: 0.85, a: 0.55, b: 0.42 }, { y: 1.3, a: 0.68, b: 0.52 }, { y: 1.9, a: 0.72, b: 0.5 }, { y: 2.3, a: 0.4, b: 0.36 }], 9, (_x, y) => (y < 1 ? 0x3c5a9c : 0x2f9c95), A);
  b.cyl(0.5, 0.42, 0.24, 8, C.red, { ...A, y: 2.22 });
  skin(b, [{ y: 3.12, z: 0, a: 0.36, b: 0.3 }, { y: 2.92, z: 0.12, a: 0.48, b: 0.42 }, { y: 2.6, z: 0.34, a: 0.36, b: 0.36 }, { y: 2.38, z: 0.5, a: 0.36, b: 0.3 }], 9, (_x, y) => (y < 2.5 ? cream : coat), A);
  b.box(0.2, 0.6, 0.05, cream, { ...A, y: 2.6, z: 0.62, rx: -0.45 });
  for (const s of [-1, 1]) {
    b.sphere(0.07, C.ink, { x: s * 0.27, y: 2.86, z: 0.5, snow: 0, detail: 0 }).sphere(0.05, C.ink, { x: s * 0.13, y: 2.44, z: 0.8, snow: 0, detail: 0 }).cone(0.14, 0.5, 5, coat, { ...A, x: s * 0.42, y: 2.88, rz: -s * 1.7 });
    b.rod([s * 0.3, 3.1, 0], [s * 1.05, 3.2, 0], 0.14, cream, { ...A, r2: 0.12 }).rod([s * 1.05, 3.2, 0], [s * 1.6, 3.42, 0.06], 0.12, cream, { ...A, r2: 0.08 }).rod([s * 1.6, 3.42, 0.06], [s * 1.8, 3.85, 0.1], 0.08, 0x8a5a3c, { ...A, r2: 0.02 });
    b.bulb(s * 1.05, 3.4, 0.1, BULBS[0], 0.5).bulb(s * 1.6, 3.6, 0.1, BULBS[1], 0.5).bulb(s * 0.65, 3.3, 0.1, BULBS[3], 0.5);
  }
  santaHat(b, 0, 3.15, -0.04, 0.7);
  // upright bass
  b.pushR(0.95, 0.1, 0.55, -0.12, 0.25, -0.1);
  const o = OUTLINES.guitar.map(([x, y]): V2 => [x * 3.1, y * 3.5]);
  b.extrude(o, 0.5, 0x9c4a26, A).extrude(o.map(([x, y]): V2 => [x * 0.86, y * 0.97 + 0.04]), 0.06, 0xd98438, { ...A, z: 0.27, glow: 0.28 });
  b.box(0.12, 2.3, 0.08, DARK, { snow: 0, y: 0.9, z: 0.34 }).box(0.5, 0.1, 0.16, C.cream, { ...A, y: 0.75, z: 0.36 });
  for (const s of [-1, 1]) b.box(0.05, 0.45, 0.03, C.ink, { snow: 0, x: s * 0.38, y: 0.7, z: 0.32, rz: s * 0.15 });
  b.pop();
  b.rod([0.62, 2.05, 0.1], [1.05, 2.5, 0.7], 0.17, 0x2f9c95, { ...A, r2: 0.13 });
  return b;
}
const bassArm = () => new Builder().rod([0, 0, 0], [0.12, -0.7, 0.42], 0.17, 0x2f9c95, { ...A, r2: 0.13 }).rod([0.12, -0.7, 0.42], [0.95, -0.72, 0.75], 0.13, 0xc4703a, A);

function snowGuitarist() {
  const b = new Builder();
  snowman(b, 0, 0, 1.02, { hat: 'cowboy' });
  b.pushR(0.05, 1.55, 0.78, 0, 0, -1.15);
  const o = OUTLINES.guitar.map(([x, y]): V2 => [x * 2.3, y * 2.9 - 0.75]);
  b.extrude(o, 0.26, 0xa8242e, { ...A, glow: 0.3 }).extrude(o.map(([x, y]): V2 => [x * 0.84, y * 0.97]), 0.05, C.gold, { ...A, glow: 0.4, z: 0.15 });
  b.cyl(0.18, 0.18, 0.05, 9, C.ink, { snow: 0, y: 0.12, z: 0.17, rx: Math.PI / 2 }).box(0.13, 1.5, 0.08, 0x4a2a38, { snow: 0, y: 0.35, z: 0.18 });
  b.pop();
  return b;
}
const strumArm = () => new Builder().rod([0, 0, 0], [0.1, -0.55, 0.62], 0.075, C.bark, A).sphere(0.17, C.red, { ...A, x: 0.12, y: -0.6, z: 0.68 });

function band(ctx: WorldCtx, x: number, z: number) {
  const S = 1.42, riser = 1.55, mk = (b: Builder) => b.build({ castShadow: false });
  ctx.add(new Builder().box(5.4, riser - 1, 2.6, 0x5a2f4a, { x, y: 1, z: z - 1.3, snow: 0, glow: 0.18 }).box(5.5, 0.12, 0.14, C.gold, { x, y: riser - 0.14, z: z + 0.02, snow: 0, glow: 0.4 }));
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
  b.box(w, h, 12, wall, { glow: WASH, snow: 1 });
  for (const [bw, bd, bx, bz] of [[w + 0.2, 0.4, 0, 5.9], [w + 0.2, 0.4, 0, -5.9], [0.4, 12, w / 2 - 0.1, 0], [0.4, 12, -w / 2 + 0.1, 0]]) b.box(bw, 0.6, bd, darker(wall, 0.9), { x: bx, y: h, z: bz, glow: 0.1, snow: 1 });
  b.pop();
}
function southSide(b: Builder, rng: Rng) {
  // A. rooftop deck bar
  lowBlock(b, 49.5, 15, 3.6, 0x3f7f9c);
  b.push(49.5, 3.65, 16);
  b.box(13.6, 0.18, 10.6, C.wood, { snow: 0.35, glow: 0.12 });
  for (const [ax, az] of [[-6.6, 5.2], [0, 5.2], [6.6, 5.2], [6.6, -5.2], [-6.6, -5.2], [0, -5.2]]) b.cyl(0.08, 0.1, 3.1, 5, 0x1f4a3c, { x: ax, z: az, snow: 0 });
  strand(b, [-6.6, 3, 5.2], [6.6, 3, -5.2], WARM_BULBS, { sag: 0.5 }); strand(b, [-6.6, 3, -5.2], [6.6, 3, 5.2], WARM_BULBS, { sag: 0.5 }); strand(b, [-6.6, 3, 5.2], [6.6, 3, 5.2], BULBS, { sag: 0.4 }); strand(b, [6.6, 3, 5.2], [6.6, 3, -5.2], BULBS, { sag: 0.3 });
  picnicTable(b, -3.6, 1.6, 0.1, 0xb5533c); picnicTable(b, 3.4, 2.4, -0.15, C.teal);
  b.box(5, 1.2, 1, 0x7a3340, { x: -2, z: -3.6, glow: 0.14, snow: 0 }).box(5.3, 0.12, 1.3, C.gold, { x: -2, y: 1.2, z: -3.6, glow: 0.25, snow: 0 });
  for (const [px, pz, ry] of [[-4.6, 3, 2.9], [-2.7, 3.1, 3.3], [2.6, 3.9, 3], [4.3, 0.8, 0], [-3.6, -2.4, 3.1], [-1.4, -2.4, 3.3], [5.4, -2.6, 0.6]]) folk(b, px, pz, ry, rng, { y: 0.18 });
  xmasTree(b, 5, 0.18, -3.6, 3.6, { size: 0.45 }); b.pool(0, 0, 8, C.amber, 0.4, 0.3, 6).pop();
  board(b, 'sixth-yallidays', 12.5, 2.6, 0x8e2438, [{ t: "HAPPY Y'ALL-IDAYS", px: 0.5, y: 0.66, color: C.cream }], { x: 49.5, y: 0.55, z: 22.15, border: C.gold, glow: 0.42, back: -1 });

  // B. barbecue joint with a steel smoker
  lowBlock(b, 63.6, 11.4, 3.4, 0xa24c3a);
  b.push(63.6, 3.4, 16);
  b.box(3, 1.1, 2.2, 0x8086b8, { x: -2.6, z: -1.5 }).cyl(0.4, 0.4, 2.6, 8, 0x3a3560, { x: 3, z: 1, snow: 0 }).cyl(0.55, 0.55, 0.18, 8, 0x3a3560, { x: 3, y: 2.7, z: 1 });
  board(b, 'sixth-bbq', 8.6, 2.7, 0xf6c453, [{ t: "NOEL'S", px: 0.34, y: 0.37, color: C.berry }, { t: 'BAR-B-Q', px: 0.6, y: 0.87, color: C.berry, font: 'sign' }], { x: -0.4, y: 0.7, z: 3.6, ry: FACE_CAMERA * 0.6, border: C.berry, glow: 0.46 });
  b.pop();
  b.windows({ x: 61, y: 0.8, z: 22, w: 5, h: 2.2, cols: 2, rows: 1, rng, lit: 1, colors: PANES.slice(0, 5) }).box(1.3, 2.4, 0.12, C.teal, { x: 66.4, z: 22.06, glow: 0.18, snow: 0 }).halo(66.4, 2.8, 22.8, C.amber, 4, 0.3);

  // C. beer garden: open view to the stage
  b.box(33, 0.12, 12.4, 0xb59a86, { x: 87, y: 0, z: 16.1, snow: 0.55, glow: 0.05 });
  for (let i = 0; i < 24; i++) if (i < 10 || i > 13) b.box(1.1, 1.15 + (i % 3) * 0.08, 0.12, 0x9a6646, { x: 71 + i * 1.4, z: 22.3, snow: 1, glow: 0.08 });
  for (const [x, z, ry] of [[75.5, 14, 0.1], [82, 17.2, -0.1], [93.6, 17.4, 0.08], [100.2, 14, -0.12], [75.8, 19.3, 0]]) {
    picnicTable(b, x, z, ry, x > 90 ? C.teal : 0xb5533c, 3.8); folk(b, x - 0.8, z + 1.2, Math.PI, rng); if (rng.chance(0.75)) folk(b, x + 1, z + 1.25, Math.PI + 0.3, rng); if (rng.chance(0.6)) folk(b, x + 0.4, z - 1.2, 0.2, rng);
  }
  oak(b, 101, 19.6, 0.62, rng, { wrapped: true });
  // root beer trailer
  b.push(87.6, 0, 19.6, 0);
  b.box(6.2, 2.7, 2.6, (_x, y) => (y < 1 ? C.cream : 0xd8323c), { y: 0.6, glow: 0.14, snow: 1 }).box(6.4, 0.2, 2.8, C.cream, { y: 3.3, glow: 0.1, snow: 1 });
  for (const s of [-1, 1]) b.cyl(0.5, 0.5, 0.25, 9, DARK, { x: s * 1.3, y: 0.5, z: 1.2, rx: Math.PI / 2, snow: 0 });
  board(b, 'sixth-rootbeer', 5.8, 1.7, 0x5c2536, [{ t: 'ROOT BEER', px: 0.62, y: 0.7, color: C.gold }], { y: 1.35, z: 1.42, border: C.gold, glow: 0.46 });
  // frothy mug on the roof
  b.push(1.4, 3.5, 0).cyl(0.85, 0.75, 1.7, 10, 0xc7752c, { glow: 0.42, snow: 0 }).torus(0.5, 0.14, C.candle, { x: 1, y: 0.9, segs: 9, sides: 5, snow: 0, glow: 0.25 });
  for (const [px, py, pz, r] of [[0, 1.75, 0, 0.75], [0.5, 1.7, 0.4, 0.45], [-0.55, 1.65, 0.35, 0.5], [-0.3, 2.1, -0.1, 0.5]]) b.sphere(r, C.cream, { x: px, y: py, z: pz, sy: 0.7, glow: 0.16 });
  santaHat(b, 0, 2.3, 0, 0.9); haze(b, 0, 1.2, 1, 3, C.amber, 0.35); b.pop().pop();

  // D. rooftop winter garden
  lowBlock(b, 111.6, 13.6, 3.6, 0x4c7a5c);
  b.push(111.6, 3.65, 16);
  b.box(12.2, 0.18, 10.6, 0x6d4e74, { snow: 0.3, glow: 0.12 });
  // little ice rink
  b.cyl(3.6, 3.6, 0.3, 18, C.cream, { x: -1.6, y: 0.1, z: 0.4, snow: 0, glow: 0.1 }).cyl(3.3, 3.3, 0.06, 18, C.ice, { x: -1.6, y: 0.4, z: 0.4, snow: 0, glow: 0.3 });
  for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; b.bulb(-1.6 + Math.cos(a) * 3.6, 0.75, 0.4 + Math.sin(a) * 3.6, BULBS[i % 5], 0.7); }
  folk(b, -2.8, 0.2, 1.2, rng, { y: 0.45, hat: 'santa' }); folk(b, -0.4, -0.9, -1, rng, { y: 0.45 }); folk(b, -1.5, 2, 2, rng, { y: 0.45, hat: 'cowboy' });
  snowman(b, 4.2, 3, 0.95, { hat: 'cowboy', ry: 0.4 }); xmasTree(b, 4.3, 0.18, -2.4, 4.4, { size: 0.5 });
  b.pop();
  board(b, 'sixth-rink', 11.6, 2.5, 0x174c3c, [{ t: 'ROOFTOP RINK', px: 0.56, y: 0.68, color: C.ice }], { x: 111.6, y: 0.6, z: 22.15, border: C.ice, glow: 0.45, back: -1 });

  // E. boot repair
  lowBlock(b, 126.8, 14.4, 3.4, 0xd0a052);
  roofNeon(b, 'boot', 128.5, 3.9, 17, 6.4, C.red, C.gold);
  b.box(3.2, 1.1, 2, 0x8086b8, { x: 122.6, y: 3.4, z: 13 }).cyl(0.5, 0.5, 0.2, 8, DARK, { x: 122.6, y: 4.5, z: 13, snow: 0 });
  b.box(2.4, 0.4, 3.4, 0x8a6a3c, { x: 123.4, y: 3.4, z: 17.6, snow: 0 }).box(2, 0.12, 3, C.candle, { x: 123.4, y: 3.8, z: 17.6, glow: 0.35 });
  // coloured bulbs round every parapet on this side
  for (const [cx, w, y] of [[63.6, 11.4, 4.05], [111.6, 13.6, 4.3], [126.8, 14.4, 4.05]]) b.lights([cx - w / 2, y, 22.15], [cx + w / 2, y, 22.15], BULBS, { gap: 0.9, size: 0.75 }).lights([cx + w / 2 + 0.1, y, 22.1], [cx + w / 2 + 0.1, y, 10], BULBS, { gap: 0.9, size: 0.75 });
  board(b, 'sixth-boots', 7.4, 2.3, 0x274a8a, [{ t: 'BOOTS RESOLED', px: 0.44, y: 0.45, font: 'sign' }, { t: 'souls also', px: 0.4, y: 0.86, color: C.gold }], { x: 124.6, y: 0.6, z: 22.15, border: C.cream, glow: 0.4, back: -1 });
  shopWindow(b, 'boots', 4, 2.2, { x: 131.2, y: 0.7, z: 22.02 });
}

/* ------------------------------------------------ the Driskill ------------------------------------------------ */
function driskill(ctx: WorldCtx) {
  const b = new Builder(), rng = makeRng(1886), { x, z } = SITES.driskill, wall = 0xdcb582, stone = 0xf0e2c4, dk = 0xb98a5e;
  const W = 23, D = 13.5, G = 5.2, F = 3.45, H = G + F * 4;
  b.push(x, 0, z - 1.6);
  b.box(W + 0.7, 0.6, D + 0.7, C.sidewalk, {});
  b.box(W, H, D, (_x, y) => (y < G ? stone : y > H * 0.8 ? darker(wall, 0.9) : wall), { glow: WASH, snow: 1 });
  // string courses all round
  for (const [y, e] of [[G - 0.25, 0.9], [G + F * 3 - 0.2, 0.6], [H - 0.35, 1.5]]) b.box(W + e, 0.4, D + e, stone, { y, glow: WASH, snow: 1 });
  // one wall's worth of windows: giant arches over floors 2-4, small arcade on 5
  const bay = (cx: number, w: number, zf: number, n: number) => {
    const k = w / n;
    for (let i = 0; i < n; i++) {
      const wx = cx - w / 2 + k * (i + 0.5), ow = k * 0.72, top = F * 3 - 0.55;
      b.extrude(archPts(ow + 0.5, top + 0.25, 8), 0.16, stone, { x: wx, y: G + 0.25, z: zf, glow: WASH, snow: 0 });
      b.extrude(archPts(ow, top, 8), 0.1, dk, { x: wx, y: G + 0.25, z: zf + 0.08, glow: 0.1, snow: 0 });
      b.torus(ow / 2 + 0.2, 0.17, stone, { x: wx, y: G + 0.25 + top - ow / 2, z: zf + 0.12, arc: Math.PI, segs: 9, sides: 4, glow: WASH, snow: 0.8 });
      for (let f = 0; f < 3; f++) {
        const h = f === 2 ? F - 0.8 - (ow > 2 ? 0.2 : 0) : F - 0.95, on = rng() < 0.82, y = G + 0.45 + f * F;
        const c = on ? rng.pick(PANES) : DARK;
        b.extrude(f === 2 ? archPts(ow - 0.5, h, 7) : [[-ow / 2 + 0.25, 0], [ow / 2 - 0.25, 0], [ow / 2 - 0.25, h], [-ow / 2 + 0.25, h]], 0.06, c, { x: wx, y, z: zf + 0.16, glow: on ? rng.range(0.3, 0.46) : 0.02, snow: 0, flicker: on && rng() < 0.3 ? rng() : 0 });
        b.box(0.08, h, 0.06, stone, { x: wx, y, z: zf + 0.21, snow: 0 });
        b.box(ow - 0.2, 0.14, 0.32, stone, { x: wx, y: y - 0.12, z: zf + 0.2, snow: 1, glow: WASH });
        if (on) b.bulb(wx, y + 0.35, zf + 0.35, C.candle, 0.7, 0.4);
      }
      for (const s of [-1, 1]) archWin(b, wx + s * k * 0.2, G + F * 3 + 0.45, zf, k * 0.26, F - 1.35, stone, rng, 0.7);
    }
  };
  const zf = D / 2 + 0.02;
  bay(-6.9, 5.2, zf, 2); bay(6.9, 5.2, zf, 2);
  // projecting centre bay with its great arch and gable
  b.box(6.2, H + 0.8, 1.5, wall, { z: D / 2 + 0.4, glow: WASH, snow: 1 });
  bay(0, 5.6, zf + 1.15, 2);
  b.extrude([[-3.6, 0], [3.6, 0], [3.6, 0.6], [0, 4], [-3.6, 0.6]], 1.7, stone, { y: H + 0.4, z: D / 2 + 0.4, glow: WASH, snow: 1 });
  b.extrude([[-2.9, 0.1], [2.9, 0.1], [2.9, 0.4], [0, 3.1], [-2.9, 0.4]], 0.1, dk, { y: H + 0.5, z: D / 2 + 1.28, glow: 0.1, snow: 0 });
  wreath(b, 0, H + 1.85, D / 2 + 1.5, 0.95); haze(b, 0, H + 1.8, D / 2 + 1.6, 2.6, C.candle, 0.35);
  // corner towers
  for (const s of [-1, 1]) {
    b.box(2.6, H + 1.6, 0.9, wall, { x: s * (W / 2 - 1), z: D / 2 + 0.1, glow: WASH, snow: 1 });
    b.box(3, 0.35, 1.5, stone, { x: s * (W / 2 - 1), y: H + 1.4, z: D / 2 + 0.1, glow: WASH, snow: 1 }).extrude([[-1.4, 0], [1.4, 0], [0, 1.6]], 1.1, stone, { x: s * (W / 2 - 1), y: H + 1.75, z: D / 2 + 0.1, glow: WASH, snow: 1 });
    for (let f = 0; f < 4; f++) archWin(b, s * (W / 2 - 1), G + 0.5 + f * F, D / 2 + 0.55, 1.05, 2.2, stone, rng);
  }
  // corner drum at the south-east, so the building turns the corner
  b.cyl(1.7, 1.7, H + 2.4, 12, wall, { x: W / 2 - 0.1, z: D / 2 - 0.6, glow: WASH, snow: 1 }).cone(2.2, 3.4, 12, 0x3e6b7a, { x: W / 2 - 0.1, y: H + 2.4, z: D / 2 - 0.6, glow: 0.08, snow: 0.7 }).cyl(2, 1.75, 0.5, 12, stone, { x: W / 2 - 0.1, y: H + 1.95, z: D / 2 - 0.6, glow: WASH });
  b.sphere(0.3, C.gold, { x: W / 2 - 0.1, y: H + 5.9, z: D / 2 - 0.6, glow: 0.7 }).halo(W / 2 - 0.1, H + 5.9, D / 2 - 0.6, C.candle, 2.4, 0.4);
  for (let f = 0; f < 5; f++) for (const a of [0.25, 1.1]) { b.push(W / 2 - 0.1, 0, D / 2 - 0.6, a); archWin(b, 0, G - 2.4 + f * F, 1.66, 0.62, 1.9, stone, rng, 0.9); b.pop(); }
  // east wall
  b.push(W / 2, 0, -1.2, Math.PI / 2); bay(0, D - 4.4, 0.02, 3); b.pop();
  for (let i = 0; i < 3; i++) { b.push(W / 2, 0, -5 + i * 3, Math.PI / 2).extrude(archPts(2, 3.4), 0.1, C.amber, { y: 0.8, z: 0.05, glow: 0.42, snow: 0 }).torus(1.12, 0.17, dk, { y: 3.2, z: 0.1, arc: Math.PI, segs: 8, sides: 4 }).pop(); }
  // ground-floor arcade and balcony
  const az = D / 2 + 2.4;
  b.box(W - 3, 0.35, 2.9, 0xe0a878, { z: D / 2 + 1.4, snow: 0.1, glow: 0.2 });
  b.box(W, 0.9, 0.4, wall, { y: H, z: D / 2 - 0.2, glow: WASH, snow: 1 }).box(0.4, 0.9, D, wall, { x: W / 2 - 0.2, y: H, glow: WASH, snow: 1 }).box(0.4, 0.9, D, wall, { x: 0.2 - W / 2, y: H, snow: 1 });
  for (let i = 0; i < 6; i++) {
    const cx = -8 + i * 3.2, mid = i === 2 || i === 3, zf = D / 2 + (mid ? 1.17 : 0.02);
    b.extrude(archPts(2.3, 3.7, 8), 0.1, mid ? C.candle : 0xffa851, { x: cx, y: 0.35, z: zf + 0.05, glow: 0.45, snow: 0 }).box(0.1, 3.6, 0.1, 0x5a2f3a, { x: cx, y: 0.35, z: zf + 0.14, snow: 0 }).box(2.3, 0.1, 0.1, 0x5a2f3a, { x: cx, y: 2.75, z: zf + 0.14, snow: 0 });
    b.torus(1.5, 0.2, stone, { x: cx, y: 2.7, z: az, arc: Math.PI, segs: 9, sides: 4, glow: 0.16, snow: 0 });
  }
  for (let i = 0; i < 7; i++) b.cyl(0.24, 0.3, 2.5, 7, dk, { x: -9.6 + i * 3.2, y: 0.35, z: az, glow: 0.12, snow: 0 }).box(0.75, 0.3, 0.75, stone, { x: -9.6 + i * 3.2, y: 2.7, z: az, glow: WASH, snow: 0 }).box(0.75, 0.35, 0.75, stone, { x: -9.6 + i * 3.2, y: 0.35, z: az, snow: 0 });
  b.box(20.6, 0.5, 3.2, stone, { y: 4.5, z: D / 2 + 1.4, glow: WASH, snow: 1 });
  b.box(20.6, 0.2, 0.3, stone, { y: 5.85, z: az + 0.25, glow: WASH, snow: 1 });
  for (let i = 0; i < 27; i++) b.cyl(0.08, 0.12, 0.85, 4, stone, { x: -10.1 + i * 0.777, y: 5, z: az + 0.25, glow: WASH, snow: 0 });
  for (let i = 0; i < 4; i++) garland(b, [-10.2 + i * 5.1, 5.9, az + 0.5], [-5.1 + i * 5.1, 5.9, az + 0.5], 0.6, WARM_BULBS);
  board(b, 'driskill', 10.6, 1.7, 0x7a1f33, [{ t: 'THE DRISKILL', px: 0.62, y: 0.72, color: C.gold }], { y: 6.3, z: az + 0.42, border: C.gold, glow: 0.5, radius: 0.3 });
  // roofscape
  b.box(5, 2, 4, wall, { x: -5, y: H, z: -2 }).hip(5.8, 1.6, 4.8, 2, 0x3e6b7a, { x: -5, y: H + 2, z: -2 }).box(3, 1.2, 3, 0x7d83b4, { x: 4.6, y: H, z: -3 });
  for (const cx of [-10, 1, 9]) b.box(1, 2.6, 1, C.brick, { x: cx, y: H, z: -5.4 }).box(1.3, 0.3, 1.3, stone, { x: cx, y: H + 2.6, z: -5.4 });
  xmasTree(b, 1, H, 1.4, 6.5, { bulbs: WARM_BULBS, size: 0.8 });
  b.lights([-W / 2 + 2, H + 0.2, zf + 0.75], [-3.4, H + 0.2, zf + 0.75], WARM_BULBS, { gap: 0.6, size: 0.7 }).lights([3.4, H + 0.2, zf + 0.75], [W / 2 - 2, H + 0.2, zf + 0.75], WARM_BULBS, { gap: 0.6, size: 0.7 }).lights([W / 2 + 0.8, H + 0.2, -6.5], [W / 2 + 0.8, H + 0.2, 4.5], WARM_BULBS, { gap: 0.6, size: 0.7 });
  b.pool(0, D / 2 + 3.4, 13, C.amber, 0.6, 0.2, 4.5).pool(W / 2 + 1.5, -1, 4, C.amber, 0.4, 0.2, 8);
  for (const s of [-1, 1]) xmasTree(b, s * 11, 0, D / 2 + 2.1, 3.2, { size: 0.42 });
  folk(b, -1.2, D / 2 + 3.2, 0.3, rng); folk(b, 0, D / 2 + 3.4, -0.4, rng, { hat: 'santa' });
  b.pop();
  ctx.solid(x, z - 1.6, W, D, H + 1); ctx.solid(x, z - 1.6 + D / 2 + 0.4, 6.5, 2, H + 4);
  ctx.add(b);
}

/* ------------------------------------------------ assembly ------------------------------------------------ */
const FRONTS: Front[] = [
  { w: 9, floors: 3, wall: 0xdcc49c, trim: 0xf3e6c8, accent: 0x1f5a4a, scene: 'boots', bays: 3, top: 'cornice', name: "Blitzen's Boots", nameBg: 0x174c3c, nameCol: C.gold, canopy: 'awning' },
  { w: 9, floors: 2, wall: 0x4b98c0, trim: C.cream, accent: C.gold, scene: 'guitars', bays: 3, top: 'stepped', name: 'Six String Santa', nameBg: 0x8e2438, nameCol: C.cream, canopy: 'none' },
  { w: 10, floors: 3, wall: 0xb95c42, trim: 0xf0d9b4, accent: 0xd9a52e, scene: 'bar', bays: 3, top: 'pediment', name: 'The Tipsy Elf', nameBg: 0x1a1838, nameCol: C.mint, canopy: 'gallery' },
  { w: 8, floors: 2, wall: 0xeadcb8, trim: 0xc9973f, accent: C.red, scene: 'hats', bays: 2, top: 'arched', name: 'Yule Hats', nameBg: 0x2f6f9a, nameCol: C.cream, canopy: 'awning' },
  { w: 9, floors: 2, wall: 0x3a4b8c, trim: 0xd8c7f0, accent: 0x9fd8ff, scene: 'bar', bays: 3, top: 'stepped', name: 'The Blue Noel', nameBg: 0x151a48, nameCol: C.ice, canopy: 'none' },
  { w: 10, floors: 3, wall: 0xd2b184, trim: 0xf6ead0, accent: 0xb5452f, scene: 'bar', bays: 3, top: 'arched', name: 'Silent Nite Club', nameBg: 0x4a1f52, nameCol: C.pink, canopy: 'gallery' },
  { w: 9, floors: 2, wall: 0x2f7d74, trim: 0xf0e2c4, accent: 0xe98a3c, scene: 'records', bays: 3, top: 'cornice', name: 'Jingle Bell Rock Records', nameBg: 0x8e2438, nameCol: C.candle, canopy: 'none' },
  { w: 8, floors: 3, wall: 0xc06a50, trim: 0xf3dcb8, accent: 0x2f9c95, scene: 'tree', bays: 2, top: 'pediment', name: 'Mistle Toys', nameBg: 0x1f6b4a, nameCol: C.cream, canopy: 'awning' },
];

export default function sixth(ctx: WorldCtx) {
  const s = SITES.sixth, rng = makeRng(612), west = new Builder(), east = new Builder(), low = new Builder();
  const zN = -8, x0 = s.x - 46;
  // pavements with a brick kerb
  for (const [b, x] of [[west, s.x - 24], [east, s.x + 24]] as const) {
    b.box(48, 0.2, 3.4, 0xa58f9c, { x, z: -6.6, snow: 0.25, glow: 0.05 }).box(48, 0.24, 0.3, C.brick, { x, z: -4.95, snow: 0.5 });
    b.box(48, 0.2, 5.2, 0xa58f9c, { x, z: 7.5, snow: 0.25, glow: 0.05 }).box(48, 0.24, 0.3, C.brick, { x, z: 4.95, snow: 0.5 });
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
    g.fillStyle = '#7a2c3a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f3dcb8'; g.lineWidth = h * 0.02; g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9);
    g.textAlign = 'center'; g.fillStyle = '#f6c453'; g.font = `${h * 0.19}px Shrikhand`; g.fillText('Drink Hot', w * 0.5, h * 0.27); g.fillStyle = '#fff1d6'; g.font = `${h * 0.33}px Shrikhand`; g.fillText('Cocoa', w * 0.5, h * 0.57);
    g.beginPath(); g.roundRect(w * 0.38, h * 0.68, w * 0.2, h * 0.22, [0, 0, h * 0.07, h * 0.07]); g.fill(); g.lineWidth = h * 0.035; g.strokeStyle = '#fff1d6'; g.beginPath(); g.arc(w * 0.59, h * 0.77, h * 0.055, -1.5, 1.6); g.stroke();
    for (const k of [0.43, 0.53]) { g.beginPath(); g.arc(w * k, h * 0.645, h * 0.03, 0, 7); g.fill(); }
  }, { x: x0 + 92 + 0.02, y: 3.2, z: zN - 6.6, ry: Math.PI / 2, glow: 0.3, ppu: 26 });
  east.box(11.4, 0.2, 0.4, C.limestone, { x: x0 + 92.1, y: 11.3, z: zN - 6.6, ry: Math.PI / 2 });

  // rooftop neon and the LIVE MUSIC arrow
  roofNeon(west, 'guitar', x0 + 13.5, GF + UF + 0.2, zN - 3.4, 6.6, C.gold, C.red);
  roofNeon(east, 'sax', s.x + 16, GF + UF + 0.2, zN - 5.5, 6, 0x57c8ff, C.pink);
  east.push(s.x + 32.8, GF + UF + 1.2, zN - 1.4, FACE_CAMERA * 0.5);
  for (const k of [-3.4, 3.4]) east.rod([k, -1.4, -0.3], [k, 4, -0.3], 0.1, DARK, { snow: 0 }).rod([k, 2.6, -0.3], [k, -1.4, -2.4], 0.07, DARK, { snow: 0 });
  board(east, 'sixth-livemusic', 8.6, 4.4, 0x24153f, [{ t: 'LIVE', px: 0.46, y: 0.45, neon: true, color: 0xff5a4a, font: 'sign' }, { t: 'MUSIC', px: 0.5, y: 0.89, neon: true, color: 0xffb648, font: 'sign' }], { glow: 0.6 });
  bulbFrame(east, 8.7, 4.5, 0.15, WARM_BULBS, 0.7, 0.75);
  for (const [i, k] of [-4.6, -5.5, -6.4].entries()) east.bulb(k, 2.2, 0.2, C.amber, 1.1, 0.8, i * 0.2);
  east.rod([-4.6, 2.2, 0], [-7, 2.2, 0], 0.12, C.red, { glow: 0.6 }).rod([-7.1, 2.2, 0], [-6, 3.2, 0], 0.12, C.red, { glow: 0.6 }).rod([-7.1, 2.2, 0], [-6, 1.2, 0], 0.12, C.red, { glow: 0.6 }).pop();

  // zig-zag lights over the street, hung from facades to iron poles
  const span = 9.2;
  for (let i = 0; i <= 10; i++) {
    const px = x0 + i * span, north = i % 2 === 1, b = i < 5 ? west : east;
    if (!north) low.cyl(0.09, 0.14, 7, 5, 0x1f4a3c, { x: px, z: 9.3, snow: 0 }).sphere(0.22, C.gold, { x: px, y: 7.1, z: 9.3, detail: 0 });
    if (i < 10) { // the two middle wires stop short so nothing crosses the marquee
      const nx = i === 4 ? s.x - 10.6 : i === 5 ? s.x + 10.6 : px + (north ? 0 : span), n: [number, number, number] = [nx, 7.6, zN + 0.7], t: [number, number, number] = [px + (north ? span : 0), 6.9, 9.3]; strand(b, n, t, i % 3 === 1 ? BULBS : WARM_BULBS, { sag: 1.1, gap: 1.05, size: 0.95 }); }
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
  car(low, s.x - 34, 3.2, Math.PI, C.teal, { rng }); car(low, s.x - 25, 3.2, Math.PI, 0xe9b44c, { tree: true }); car(low, s.x + 27, 3.2, Math.PI, C.red, { rng }); car(low, s.x + 35, 3.2, Math.PI, 0x7fa3d1, { tree: true });
  gift(low, s.x - 11.5, 0.2, -5.7, 1, C.red); gift(low, s.x - 12.6, 0.2, -5.4, 0.8, C.teal, C.cream, 0.4); gift(low, s.x + 11.6, 0.2, -5.6, 1, C.gold, C.red, 0.3);
  southSide(low, rng);
  low.pool(s.x, 0, 8, C.candle, 0.4, 0.14, 5);
  for (const [cx, w, h] of [[49.5, 15, 4.2], [63.6, 11.4, 6], [111.6, 13.6, 4.2], [126.8, 14.4, 4]]) ctx.solid(cx, 16, w, 12, h);
  ctx.add(west); ctx.add(east); ctx.add(low);
  ctx.add(wisps([{ x: 66.6, y: 6.3, z: 17, n: 12, r: 0.4 }], { rise: 7, size: 2.4, alpha: 0.26, speed: 0.13 }));
  band(ctx, s.x, zN + 1.2);
  driskill(ctx);
}
