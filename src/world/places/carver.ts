import { Builder } from '../../kit/Builder';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng } from '../../core/rng';
import { DELIVERIES, SITES } from '../layout';
import { FONT_DISPLAY, FONT_SIGN, fitText, type SignDraw } from '../../kit/signs';
import { board, gift, lamp, wreath } from '../props/street';
import { agave, oak, xmasTree } from '../props/trees';
import { shade, siding } from '../props/houses';
import type { WorldCtx } from '../types';

type V3 = [number, number, number];
const BRICK = 0xdcbf8e, BRICK_LINE = 0xb8986c, RED = 0xd43a30, CREAM = 0xf0e2c6, STRUT = 0xa3a9cf, TAN = 0xc08058, OLD = 0xd4b580, TRIM = 0xf0e0cc;

/** Original tribute artwork: a warm-to-cool evening sky over a proud row of bright gabled houses, and a road of books and stars. */
const mural: SignDraw = (g, w, h) => {
  const sky = g.createLinearGradient(0, 0, w, h * 0.25);
  for (const [t, c] of [[0, '#ffc648'], [0.24, '#f98a3c'], [0.46, '#d8436a'], [0.7, '#7a48b4'], [1, '#2b63c4']] as const) sky.addColorStop(t, c);
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // rising sun with broad rays
  const sx = w * 0.17, sy = h * 0.66;
  for (let i = 0; i < 13; i++) { const a = Math.PI + (i / 12) * Math.PI; g.fillStyle = 'rgba(255,240,180,.26)'; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(a - 0.055) * w, sy + Math.sin(a - 0.055) * w); g.lineTo(sx + Math.cos(a + 0.055) * w, sy + Math.sin(a + 0.055) * w); g.fill(); }
  g.fillStyle = '#fff0b4'; g.beginPath(); g.arc(sx, sy, h * 0.24, 0, 7); g.fill();
  // stars on the cool side
  g.fillStyle = '#fff6dc';
  for (let i = 0; i < 15; i++) {
    const x = w * (0.6 + 0.38 * ((i * 0.618) % 1)), y = h * (0.05 + 0.3 * ((i * 0.377) % 1)), r = h * (0.016 + 0.018 * ((i * 0.71) % 1));
    g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283, q = k % 2 ? r * 0.4 : r * 1.7; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill();
  }
  // rolling hills
  g.fillStyle = '#7a2c5e'; g.beginPath(); g.moveTo(0, h * 0.7); for (let i = 0; i <= 24; i++) g.lineTo((i / 24) * w, h * (0.63 + Math.sin(i * 0.8) * 0.045)); g.lineTo(w, h); g.lineTo(0, h); g.fill();
  // gabled houses
  const cols = ['#ffd23f', '#2f8fe0', '#ff7a2f', '#e8363f', '#29b29a', '#ffd23f', '#e8569a', '#2f8fe0'], roofs = ['#c8323c', '#ffd23f', '#6b3fa0', '#2a4fae', '#ff9a3c', '#2f9c95', '#3b2a78', '#f2643c'];
  const n = cols.length, cw = (w * 0.96) / n;
  for (let i = 0; i < n; i++) {
    const x = w * 0.02 + i * cw, ph = h * (0.27 + 0.05 * Math.sin(i * 2.1)), y = h * 0.84, a = cw * 0.86;
    g.fillStyle = cols[i]; g.fillRect(x + cw * 0.07, y - ph, a, ph);
    g.beginPath(); g.moveTo(x + cw * 0.07, y - ph); g.lineTo(x + cw * 0.5, y - ph - h * 0.21); g.lineTo(x + cw * 0.93, y - ph); g.fill();
    g.strokeStyle = roofs[i]; g.lineWidth = h * 0.045; g.lineJoin = 'round'; g.beginPath(); g.moveTo(x, y - ph + h * 0.02); g.lineTo(x + cw * 0.5, y - ph - h * 0.215); g.lineTo(x + cw, y - ph + h * 0.02); g.stroke();
    g.fillStyle = '#fff3cf'; g.fillRect(x + cw * 0.2, y - ph * 0.72, cw * 0.22, ph * 0.34); g.beginPath(); g.arc(x + cw * 0.5, y - ph - h * 0.05, h * 0.035, 0, 7); g.fill();
    g.fillStyle = roofs[i]; g.fillRect(x + cw * 0.56, y - ph * 0.72, cw * 0.24, ph * 0.72);
  }
  // checkerboard ribbon with a gold edge
  const s = h * 0.075;
  for (let r = 0; r < 2; r++) for (let i = 0; i * s < w; i++) { g.fillStyle = (i + r) % 2 ? '#1c1638' : '#fff6e0'; g.fillRect(i * s, h * 0.85 + r * s, s + 1, s + 1); }
  g.fillStyle = '#ffc648'; g.fillRect(0, h * 0.835, w, h * 0.02);
};

/** The 1979 branch: low chamfered brick wings, tall glazed entry, red slab and beam, and the tilted canopy on branching struts. */
function branch(b: Builder) {
  const rng = makeRng(1979), H = 6;
  for (const [x0, x1, cl, cr] of [[-14, -4.4, 1.6, 0], [4.4, 16.6, 0, 1.6]] as const) {
    const plan = (o: number): [number, number][] => [[x0 - o, -8 - o], [x1 + o, -8 - o], [x1 + o, 4 - cr + o], [x1 - cr + o, 4 + o], [x0 + cl - o, 4 + o], [x0 - o, 4 - cl + o]];
    b.prism(plan(0.18), 0.55, shade(BRICK, 0.7), { glow: 0.06 }).prism(plan(0), H, BRICK, { glow: 0.14 });
    b.prism(plan(0.16), 0.75, CREAM, { y: H - 0.15, glow: 0.1 }).prism(plan(0.22), 0.22, RED, { y: H + 0.55, glow: 0.18 }).prism(plan(-0.3), 0.16, C.snow, { y: H + 0.72 });
    siding(b, rng, (x0 + cl + x1 - cr) / 2, 0.6, 4, 0, x1 - x0 - cl - cr, 5.2, 7, BRICK_LINE);
  }
  siding(b, rng, 16.6, 0.6, -2.8, Math.PI / 2, 10.4, 5.2, 7, BRICK_LINE);
  // deep-set windows in the west wing, reading lamps on inside
  for (const x of [-11.2, -8.8, -6.4]) {
    b.box(1.75, 4, 0.3, 0x3a3158, { x, y: 1, z: 3.98, snow: 0 }).box(1.95, 0.22, 0.6, CREAM, { x, y: 0.85, z: 4.15, glow: 0.1, snow: 1 });
    b.windows({ x, y: 1.1, z: 4.11, w: 1.45, h: 3.8, cols: 2, rows: 3, fillX: 0.88, fillY: 0.9, lit: 1, glow: 0.5, colors: [C.amber], rng });
  }
  // shelves of books glowing behind the east side glass
  b.windows({ x: 16.6, y: 1.6, z: -2.6, ry: Math.PI / 2, w: 7.6, h: 2.6, cols: 6, rows: 2, fillX: 0.84, fillY: 0.84, lit: 0.92, glow: 0.5, rng });
  // entry: glass box with white mullions
  b.box(8.8, 8.2, 11.4, 0x42508c, { z: -1.8, snow: 0 }).box(9.3, 0.4, 11.9, CREAM, { y: 8.2, z: -1.8, glow: 0.08 }).box(8.7, 0.16, 11.3, C.snow, { y: 8.6, z: -1.8 }).box(9, 0.35, 0.35, RED, { y: 7.75, z: 3.95, glow: 0.3 });
  b.box(8.9, 7.5, 0.16, CREAM, { y: 0.2, z: 3.92, glow: 0.14 });
  b.windows({ y: 3.15, z: 4.02, w: 8.6, h: 4.5, cols: 6, rows: 2, fillX: 0.9, fillY: 0.9, lit: 1, glow: 0.5, colors: [0xffc476, 0xffb65c, 0xffd59a], rng });
  b.windows({ y: 0.3, z: 4.02, w: 8.6, h: 2.7, cols: 6, rows: 1, fillX: 0.9, fillY: 0.96, lit: 1, glow: 0.58, colors: [0xffc476, 0xffd59a], rng });
  b.box(0.16, 2.7, 0.2, RED, { x: -1.43, y: 0.3, z: 4.1, glow: 0.3 }).box(0.16, 2.7, 0.2, RED, { x: 1.43, y: 0.3, z: 4.1, glow: 0.3 }).box(3, 0.2, 0.2, RED, { y: 3, z: 4.1, glow: 0.3 }).box(0.12, 2.7, 0.2, RED, { y: 0.3, z: 4.1, glow: 0.3 });
  for (const x of [-0.72, 0.72]) wreath(b, x, 2, 4.25, 0.42);
  // red stucco slab driving up through the roof
  b.box(1.15, 10.4, 9.4, RED, { x: 5, z: 0.4, glow: 0.2 }).box(1.35, 0.22, 9.6, C.snow, { x: 5, y: 10.4, z: 0.4 });
  // canopy: lifts toward the street; warm soffit, snow on top, red fascia carries the name
  const z0 = 3.2, z1 = 11.2, y0 = 5.3, y1 = 7.5, a = Math.atan2(y1 - y0, z1 - z0), len = Math.hypot(y1 - y0, z1 - z0);
  b.pushR(0, (y0 + y1) / 2, (z0 + z1) / 2, -a, 0, 0);
  b.box(17, 0.14, len, 0xffe0ae, { glow: 0.3 }).box(17.3, 0.3, len + 0.2, CREAM, { y: 0.14, glow: 0.1, snow: 1 }).pop();
  b.box(17.6, 1.95, 0.42, RED, { y: y1 - 0.55, z: z1 + 0.2, glow: 0.2 }).box(17.6, 0.12, 0.5, C.snow, { y: y1 + 1.4, z: z1 + 0.18 });
  b.sign('carver-name', 17, 1.75, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#fff4dc'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'CARVER BRANCH LIBRARY', w / 2, h * 0.55, w * 0.95, h * 1.05, FONT_SIGN, '700'); }, { y: y1 - 0.45, z: z1 + 0.4, glow: 0.62, ppu: 56 });
  b.lights([-8.7, y1 + 1.5, z1 + 0.4], [8.7, y1 + 1.5, z1 + 0.4], WARM_BULBS, { gap: 0.55, size: 0.6 });
  // steel trees
  const soffit = (z: number) => y0 + ((z - z0) / (z1 - z0)) * (y1 - y0) - 0.08;
  for (const x of [-6, 6]) {
    const f: V3 = [x, 2.6, 8.2];
    b.cyl(0.6, 0.7, 0.45, 8, CREAM, { x, z: 8.2 }).rod([x, 0, 8.2], f, 0.24, STRUT, { sides: 6, glow: 0.1 });
    for (const [dx, z] of [[-2, 10.4], [2, 10.4], [-2, 6], [2, 6], [0, 10.8]]) b.rod(f, [x + dx, soffit(z), z], 0.15, STRUT, { r2: 0.1, sides: 5, glow: 0.1 });
    b.halo(x, 4.4, 8.8, C.amber, 5, 0.22);
  }
  b.pool(0, 9, 11, C.amber, 0.6, 0.16, 8);
  // tribute mural on the east wing
  b.box(10.3, 4.5, 0.2, CREAM, { x: 10.2, y: 0.85, z: 4.05, glow: 0.12, snow: 1 }).sign('carver-mural', 9.9, 4.1, mural, { x: 10.2, y: 1.05, z: 4.12, glow: 0.42, ppu: 64 });
  for (const x of [7.4, 10.2, 13]) b.rod([x, 5.5, 4.2], [x, 5.8, 5.1], 0.05, C.ink, { sides: 4, snow: 0 }).cone(0.28, 0.3, 6, C.ink, { x, y: 5.6, z: 5.1 }).bulb(x, 5.55, 5.1, C.candle, 1.3, 0.05);
  b.pool(10.2, 6.6, 5.5, C.amber, 0.34, 0.15, 3);
  // roof plant and skylight
  b.box(3, 1, 2.4, 0x8d93bd, { x: 11.5, y: H + 0.7, z: -4 }).box(1.4, 0.8, 1.4, 0x8d93bd, { x: -10.5, y: H + 0.7, z: -4.5 }).box(3.4, 0.6, 2, 0xffc476, { x: -9, y: H + 0.55, z: -0.4, glow: 0.42 });
  b.lights([-14, H + 0.95, 2.6], [-12.4, H + 0.95, 4.2], BULBS, { gap: 0.6, size: 0.6 }).lights([-12.4, H + 0.95, 4.2], [-4.6, H + 0.95, 4.2], BULBS, { gap: 0.6, size: 0.6 });
  b.lights([5.8, H + 0.95, 4.2], [15, H + 0.95, 4.2], BULBS, { gap: 0.6, size: 0.6 }).lights([16.8, H + 0.95, 2.4], [16.8, H + 0.95, -8], BULBS, { gap: 0.6, size: 0.6 });
}

/** The original 1926 library, now the Genealogy Center: symmetrical, hipped, with a cupola and a fanlit door. Front at z = +4. */
function original(b: Builder) {
  const rng = makeRng(1926);
  b.box(12.4, 0.7, 8.4, 0x9d8b86, { snow: 0.5 }).box(12, 3.7, 8, OLD, { y: 0.6, glow: 0.14 }).box(12.3, 0.55, 8.3, TRIM, { y: 3.95, glow: 0.12 });
  siding(b, rng, 0, 0.8, 4, 0, 12, 3.1, 5, 0xbb9a68); siding(b, rng, 6, 0.8, 0, Math.PI / 2, 8, 3.1, 5, 0xbb9a68);
  b.box(13.4, 0.22, 9.4, 0x6a5470, { y: 4.45 }).hip(13.4, 2.5, 9.4, 4.6, 0x6a5470, { y: 4.66, snow: 0.95 });
  // cupola: louvred drum, dark cap, gold ball
  b.box(1.7, 0.6, 1.7, TRIM, { y: 6.5, glow: 0.12 }).cyl(0.78, 0.78, 1.25, 8, TRIM, { y: 7, glow: 0.16 });
  for (const a of [0, 0.785, 1.57]) b.windows({ x: Math.sin(a) * 0.72, z: Math.cos(a) * 0.72, y: 7.15, ry: a, w: 0.42, h: 0.9, cols: 1, rows: 1, fillX: 1, fillY: 1, lit: 1, glow: 0.6, colors: [C.amber], arch: true, rng });
  b.cyl(1.02, 1.02, 0.16, 8, TRIM, { y: 8.2, glow: 0.12 }).dome(0.92, 0x4a4068, { y: 8.34, sides: 8, rings: 3, snow: 0.7 }).sphere(0.2, C.gold, { y: 9.45, detail: 0, glow: 0.8 }).halo(0, 7.7, 0.6, C.amber, 5, 0.32);
  // window ribbons, four sashes either side
  for (const x of [-3.75, 3.75]) {
    b.box(3.9, 2.4, 0.22, TRIM, { x, y: 1.35, z: 4, glow: 0.14 }).box(4.1, 0.18, 0.5, TRIM, { x, y: 1.2, z: 4.12, glow: 0.12, snow: 1 });
    b.windows({ x, y: 1.48, z: 4.09, w: 3.7, h: 2.14, cols: 4, rows: 2, fillX: 0.84, fillY: 0.92, lit: 1, glow: 0.5, colors: [0xffc476, 0xffb65c], rng });
    b.box(0.5, 0.5, 0.12, C.red, { x, y: 1.02, z: 4.45, glow: 0.2 });
    for (let i = 0; i < 7; i++) b.sphere(0.2, C.pine, { x: x - 1.8 + i * 0.6, y: 1.36, z: 4.34, detail: 0, snow: 0.6 });
    b.lights([x - 1.9, 1.5, 4.55], [x + 1.9, 1.5, 4.55], BULBS, { gap: 0.5, size: 0.45 });
  }
  b.windows({ x: 6, y: 1.4, z: 0, ry: Math.PI / 2, w: 4.6, h: 2.2, cols: 3, rows: 2, fillX: 0.84, fillY: 0.92, lit: 1, glow: 0.48, colors: [0xffb65c], rng });
  // doorway: sidelights, fanlight, scrolled pediment
  b.box(2.7, 3.1, 0.3, TRIM, { y: 0.7, z: 4.02, glow: 0.16 }).box(1.1, 2.2, 0.2, 0xb4525c, { y: 0.7, z: 4.16, glow: 0.24 });
  for (const x of [-0.95, 0.95]) b.windows({ x, y: 0.9, z: 4.15, w: 0.44, h: 1.9, cols: 1, rows: 3, fillX: 1, fillY: 0.86, lit: 1, glow: 0.55, colors: [C.amber], rng });
  b.windows({ y: 2.98, z: 4.15, w: 1.7, h: 0.72, cols: 1, rows: 1, fillX: 1, fillY: 1, lit: 1, glow: 0.6, colors: [C.candle], arch: true, rng });
  b.gable(1.6, 0.95, 3.6, TRIM, { y: 3.85, z: 4.55, ry: Math.PI / 2, glow: 0.14, snow: 1 }).box(3.7, 0.2, 1.6, TRIM, { y: 3.7, z: 4.55, glow: 0.14 });
  for (const x of [-1.55, 1.55]) b.box(0.24, 3.1, 0.24, TRIM, { x, y: 0.6, z: 5.1, glow: 0.14 });
  wreath(b, 0, 2, 4.32, 0.4);
  for (let i = 0; i < 3; i++) b.box(3.4, 0.6 - i * 0.2, 0.7, 0xb9b3d6, { z: 5.3 + i * 0.6 });
  b.sign('carver-1926', 1.5, 0.5, (g, w, h) => { g.fillStyle = '#5a2f3a'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, '1926', w / 2, h * 0.55, w, h, FONT_DISPLAY); }, { y: 3.98, z: 5.36, glow: 0.3, ppu: 60 });
  b.lights([-6.7, 4.75, 4.8], [6.7, 4.75, 4.8], WARM_BULBS, { gap: 0.55, size: 0.6 }).lights([6.8, 4.75, 4.7], [6.8, 4.75, -4.7], WARM_BULBS, { gap: 0.55, size: 0.6 }).pool(0, 7, 5.5, C.amber, 0.42);
}

/** Lobby drum of the museum: glass and fins, stepped-pyramid frieze, oversailing cream ring, curved portico. */
function museum(b: Builder) {
  const rng = makeRng(2005), R = 5.6, n = 16;
  b.cyl(R + 0.3, R + 0.3, 0.6, 24, CREAM, { glow: 0.06 }).cyl(R, R, 7.4, n, 0x3e5a8e, { y: 0.5, ry: Math.PI / n, snow: 0, glow: 0.08 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283; if (Math.cos(a - 0.42) < -0.35) continue;
    const w = 2 * R * Math.tan(Math.PI / n), r = R * Math.cos(Math.PI / n);
    b.push(Math.sin(a) * r, 0, Math.cos(a) * r, a).windows({ y: 0.8, w: w * 0.94, h: 5, cols: 1, rows: 2, fillX: 0.9, fillY: 0.92, lit: 0.95, glow: 0.46, colors: [0xffb65c, 0xffc476, 0xffa04e], rng });
    b.box(0.2, 5.6, 0.5, STRUT, { x: w / 2, y: 0.5, z: 0.12, glow: 0.12 });
    // ziggurat cut-out in the frieze
    b.box(w * 0.98, 1.6, 0.18, 0xa9b0d6, { y: 6.1, z: 0.05, glow: 0.12 });
    for (let k = 0; k < 3; k++) b.box(1.5 - k * 0.48, 0.36, 0.1, 0xffb65c, { y: 6.28 + k * 0.36, z: 0.14, glow: 0.42 });
    b.pop();
  }
  b.cyl(R + 1, R + 0.75, 1.7, 28, CREAM, { y: 7.8, glow: 0.14, snow: 1 }).cyl(R - 0.4, R - 0.2, 0.5, 20, 0x8d93bd, { y: 9.5 });
  for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; if (Math.cos(a - 0.42) > -0.4) b.bulb(Math.sin(a) * (R + 1.08), 9.45, Math.cos(a) * (R + 1.08), WARM_BULBS[i % 3], 0.6, 0.6, (i * 0.381) % 1); }
  xmasTree(b, 0, 9.9, 0, 4.4, { bulbs: WARM_BULBS });
  b.pool(0, 6.5, 6.5, C.amber, 0.45);
}

/** Long low museum wings behind the library: tan block with a red-brown stepped zig-zag. */
function museumWing(b: Builder) {
  const rng = makeRng(36);
  b.box(30, 5.2, 7.5, TAN, { glow: 0.12 }).box(30.3, 1, 7.8, CREAM, { y: 5, glow: 0.1 }).box(30.5, 0.2, 8, RED, { y: 6, glow: 0.2 }).box(29.8, 0.16, 7.3, C.snow, { y: 6.18 });
  for (let i = 0; i < 14; i++) for (const k of [0, 1, 2]) b.windows({ x: -14 + i * 2.15, y: 5.1 + k * 0.27, z: 3.88, w: 1.95 - k * 0.62, h: 0.28, cols: 1, rows: 1, fillX: 1, fillY: 1, lit: 1, glow: 0.16, colors: [0xb5483a], rng });
  b.box(2.4, 1, 2, 0x8d93bd, { x: -8, y: 6.1, z: -1 }).box(1.6, 1.3, 1.6, 0x8d93bd, { x: 3, y: 6.1, z: -1 });
}

const HIDE = 0xb07a4e, HIDE_LIGHT = 0xe3bf94;
/** Story time: a seated reindeer in reading glasses, with a rug full of very small snow people. Returns moving parts. */
function storyTime(b: Builder) {
  // rug
  b.cyl(3.7, 3.7, 0.08, 20, 0xa83a4a, { y: 0.05, glow: 0.12 }).cyl(3.1, 3.1, 0.05, 20, 0xf0d9a8, { y: 0.11, glow: 0.12 }).cyl(2.5, 2.5, 0.05, 20, 0x2f7f86, { y: 0.14, glow: 0.12 });
  // armchair-sized stump of stacked books
  for (const [i, c] of [C.berry, C.teal, 0xd99a2f].entries()) b.box(2.5 - i * 0.12, 0.38, 1.9, c, { y: 0.16 + i * 0.4, z: -1.25, ry: (i - 1) * 0.09, glow: 0.16 }).box(2.4 - i * 0.12, 0.26, 1.94, C.cream, { x: 0.08, y: 0.22 + i * 0.4, z: -1.23, ry: (i - 1) * 0.09, glow: 0.12 });
  // body, haunches, hooves
  b.sphere(1, HIDE, { y: 2.45, z: -1.2, sx: 0.88, sy: 1.15, sz: 0.82, detail: 2, glow: 0.14 }).sphere(0.7, HIDE_LIGHT, { y: 2.35, z: -0.72, sx: 0.78, sy: 1.12, sz: 0.62, detail: 1, glow: 0.14 });
  for (const s of [-1, 1]) {
    b.rod([s * 0.5, 1.65, -0.9], [s * 0.72, 1.5, 0.55], 0.36, HIDE, { r2: 0.24, sides: 6, glow: 0.14 }).rod([s * 0.72, 1.5, 0.55], [s * 0.74, 0.35, 0.8], 0.22, HIDE, { r2: 0.17, sides: 6, glow: 0.14 }).box(0.42, 0.26, 0.6, 0x3b2a3a, { x: s * 0.74, y: 0.16, z: 0.92, snow: 0 });
    b.rod([s * 0.78, 2.95, -0.9], [s * 0.95, 2.35, 0], 0.22, HIDE, { sides: 6, glow: 0.14 }).rod([s * 0.95, 2.35, 0], [s * 0.6, 2.4, 0.62], 0.19, HIDE, { r2: 0.15, sides: 6, glow: 0.14 }).sphere(0.17, 0x3b2a3a, { x: s * 0.58, y: 2.4, z: 0.7, detail: 0, snow: 0 });
  }
  b.torus(0.6, 0.2, C.red, { y: 3.5, z: -1.05, rx: Math.PI / 2 - 0.15, segs: 12, sides: 5, glow: 0.2 }).box(0.34, 0.95, 0.14, C.red, { x: 0.35, y: 2.55, z: -0.36, rz: 0.1, glow: 0.2 });
  // the book: a red cover and two fanned page blocks that light the reader's face
  for (const s of [-1, 1]) b.pushR(s * 0.42, 2.45, 0.82, -0.6, 0, s * 0.18).box(0.86, 0.07, 1.15, C.berry, { glow: 0.22 }).box(0.78, 0.1, 1.05, 0xffe6bc, { y: 0.07, glow: 0.2 }).pop();
  b.pool(0, 0.6, 4.4, C.amber, 0.6, 0.24);
  // the audience
  const seats: [number, number, number, number][] = [[-2.7, 0.2, 0.42, C.teal], [-2, 1.9, 0.36, C.gold], [0.2, 2.75, 0.34, C.red], [2.1, 1.8, 0.4, 0x7fb4ff], [2.75, 0.1, 0.36, 0xff7fae]];
  for (const [x, z, s, c] of seats) {
    b.push(x, 0.14, z, Math.atan2(-x, -1 - z), s).sphere(0.95, C.snow, { y: 0.8, detail: 0, smooth: true, glow: 0.08, snow: 1 }).sphere(0.7, C.snow, { y: 2, detail: 0, smooth: true, glow: 0.08, snow: 1 });
    b.cyl(0.6, 0.62, 0.26, 7, c, { y: 1.45, glow: 0.25 }).dome(0.68, c, { y: 2.15, sides: 7, rings: 2, glow: 0.22 }).sphere(0.2, C.cream, { y: 2.9, detail: 0, glow: 0.2 }).cone(0.12, 0.5, 4, 0xff8a3c, { y: 2, z: 0.6, rx: Math.PI / 2, glow: 0.3 }).pop();
  }
  for (const [i, c] of [0x3f6fc0, C.red, C.gold, C.pine].entries()) b.box(0.9, 0.22, 0.7, c, { x: 1.75, y: 0.2 + i * 0.23, z: -1.7, ry: i * 0.5, glow: 0.16 });
}
/** Reader's head, pivoting at the neck. */
function readerHead(): Builder {
  const b = new Builder();
  b.rod([0, -0.2, -0.05], [0, 0.65, 0.12], 0.4, HIDE, { r2: 0.34, sides: 7, glow: 0.14 }).sphere(0.56, HIDE, { y: 0.95, z: 0.2, sz: 1.08, detail: 2, glow: 0.14 }).rod([0, 0.85, 0.5], [0, 0.68, 1.12], 0.36, HIDE_LIGHT, { r2: 0.27, sides: 7, glow: 0.16 });
  b.sphere(0.2, 0xff4a3a, { y: 0.78, z: 1.25, glow: 0.85 }).halo(0, 0.78, 1.35, 0xff4a3a, 1.8, 0.3);
  for (const s of [-1, 1]) {
    b.sphere(0.1, 0x1c1430, { x: s * 0.25, y: 1.1, z: 0.72, snow: 0 }).torus(0.22, 0.035, C.gold, { x: s * 0.25, y: 1.08, z: 0.78, segs: 12, sides: 4, glow: 0.5 });
    b.cone(0.17, 0.62, 5, HIDE, { x: s * 0.5, y: 1.2, z: 0.05, rz: -s * 1.15, glow: 0.14 });
    const p: V3[] = [[s * 0.25, 1.4, 0.1], [s * 0.62, 2, -0.05], [s * 0.72, 2.7, 0.1]];
    b.rod(p[0], p[1], 0.1, 0xe8d3b0, { sides: 5, glow: 0.12 }).rod(p[1], p[2], 0.08, 0xe8d3b0, { r2: 0.04, sides: 5, glow: 0.12 }).rod(p[1], [s * 1.15, 2.35, 0.1], 0.07, 0xe8d3b0, { r2: 0.04, sides: 4, glow: 0.12 }).rod([s * 0.42, 1.7, 0.03], [s * 0.35, 2.1, 0.45], 0.07, 0xe8d3b0, { r2: 0.04, sides: 4, glow: 0.12 });
    b.bulb(s * 0.72, 2.75, 0.1, C.gold, 0.55).bulb(s * 1.17, 2.4, 0.1, C.red, 0.55);
  }
  return b;
}

/** George Washington Carver Branch Library, the 1926 original library beside it, and the museum drum behind. */
export default function carver(ctx: WorldCtx) {
  const { x: X, z: Z } = SITES.carver, rng = makeRng(268), b = new Builder(), drop = DELIVERIES.find((d) => d.id === 'carver')!;
  b.push(X, 0, Z);
  branch(b);
  b.at(-21.6, 0, 0.6, 0, () => original(b));
  b.at(22, 0, -13.2, 0, () => museum(b));
  b.at(-0.5, 0, -15.6, 0, () => museumWing(b));

  // geometric paving from the street to the doors
  const tones = [0xb98d5c, 0xb4b1cc, 0x5c5a80, 0xb06a4a, 0xb4b1cc];
  for (let i = -3; i <= 3; i++) for (let j = 0; j < 7; j++) if (Math.abs(i) < 3 || j > 2) b.box(2.5, 0.06, 2.5, tones[(i * 3 + j * 2 + 21) % 5], { x: i * 2.55, z: 6 + j * 2.55, snow: 0.35 });
  b.pool(drop.x - X, drop.z - Z, 7, C.candle, 0.4, 0.15);
  // planting beds with limestone edging, agaves and lit shrubs
  for (const s of [-1, 1]) {
    b.box(6.2, 0.42, 2, 0xcfc4c0, { x: s * 13, z: 7.4 });
    for (let i = 0; i < 4; i++) { const x = s * 13 - 2.2 + i * 1.5; if (i % 2) agave(b, x, 7.4, 0.62, rng); else { b.sphere(0.72, 0x3a7a5c, { x, y: 0.8, z: 7.4, sy: 0.8, glow: 0.06, snow: 0.8 }); for (let k = 0; k < 6; k++) b.bulb(x + Math.cos(k) * 0.65, 0.95 + (k % 3) * 0.16, 7.4 + Math.sin(k) * 0.65, BULBS[k % 5], 0.45); } }
  }
  for (const x of [-9.3, 9.3]) { lamp(b, x, 13.5); lamp(b, x, 20); }
  // museum banners on slate posts
  for (const [x, z] of [[17.6, 11.8], [-16.4, 11.8]]) {
    b.box(0.2, 5.6, 0.2, 0x5a648e, { x, z, snow: 0.6 }).box(1.9, 0.14, 0.14, 0x5a648e, { x: x + 0.85, y: 5, z, snow: 0.6 }).cone(0.62, 0.35, 8, 0x5a648e, { x, y: 5.6, z }).halo(x, 5.4, z, C.amber, 3.5, 0.28);
    b.sign('carver-banner', 1.5, 3.4, (g, w, h) => {
      g.fillStyle = '#d9a63a'; g.fillRect(0, 0, w, h); g.fillStyle = '#8c2f2a'; g.fillRect(0, h * 0.9, w, h * 0.1); g.fillStyle = '#2a1c33'; g.textAlign = 'center';
      ['CARVER', 'MUSEUM'].forEach((t, i) => fitText(g, t, w / 2, h * (0.2 + i * 0.14), w * 0.86, h * 0.13, FONT_SIGN, '700'));
      for (let i = 0; i < 4; i++) g.fillRect(w * (0.14 + i * 0.09), h * (0.8 - i * 0.09), w * (0.72 - i * 0.18), h * 0.07);
    }, { x: x + 0.95, y: 1.5, z: z + 0.02, glow: 0.4, both: true, ppu: 60 });
  }
  board(b, 'carver-genealogy', 5.2, 1.5, 0xf4efe2, [{ t: 'GENEALOGY CENTER', px: 0.5, y: 0.62, color: 0x24305e, font: 'sign' }], { x: -22, y: 0.7, z: 11.4, border: 0x24305e, glow: 0.35, back: 0xb9a8a0, ppu: 50 });
  for (const s of [-1, 1]) b.box(0.3, 2.4, 0.4, 0xcfc4c0, { x: -22 + s * 2.8, z: 11.3 });
  // reading garden: lit oaks, a tall tree, story time
  xmasTree(b, -12.2, 0, 14.6, 7.4, { size: 0.75 });
  for (const [x, z, s, c, r, a] of [[-13.8, 17.4, 1, C.red, C.gold, 0.3], [-10.6, 17.2, 0.8, C.teal, C.cream, -0.4], [-14.9, 16.3, 0.7, 0x7a4ab0, C.gold, 0.8]] as const) gift(b, x, 0, z, s, c, r, a);
  oak(b, 26, 0.6, 0.78, rng, { wrapped: true }); oak(b, -26.6, 14, 0.72, rng, { wrapped: true });
  const sx = 21.6, sz = 14.6, sry = 0.12;
  b.at(sx, 0, sz, sry, () => storyTime(b), 1.2);
  b.pop();
  ctx.add(b);

  ctx.solid(X + 1.3, Z - 2, 31, 12, 7); ctx.solid(X, Z + 1, 9, 13, 9); ctx.solid(X, Z + 7.2, 17.5, 8, 8.8);
  ctx.solid(X - 21.6, Z + 0.6, 13, 10, 9); ctx.solid(X + 22, Z - 13.2, 13, 13, 14.5); ctx.solid(X - 0.5, Z - 15.6, 30, 7.5, 7); ctx.solid(X - 12.2, Z + 14.6, 4.5, 4.5, 8);

  // the reader follows the lines, and now and then looks up to do the voices
  const head = readerHead().build({ actor: true });
  head.position.set(X + sx - Math.sin(sry) * 1.32, 4.02, Z + sz - Math.cos(sry) * 1.32);
  head.scale.setScalar(1.2);
  head.rotation.set(0.42, sry, 0, 'YXZ');
  ctx.add(head);
  ctx.onFrame((f) => {
    if (f.low || Math.hypot(f.sleigh.x - X, f.sleigh.z - Z) > 140) return;
    const look = Math.max(0, Math.sin(f.t * 0.7)) ** 6;
    head.rotation.x = 0.42 - look * 0.5 + Math.sin(f.t * 2.2) * 0.03;
    head.rotation.y = sry + Math.sin(f.t * 1.4) * 0.14 * (1 - look) + look * Math.sin(f.t * 3.1) * 0.3;
    head.rotation.z = look * Math.sin(f.t * 4.3) * 0.12;
  });
}
