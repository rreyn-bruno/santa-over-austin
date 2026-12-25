import { C, WARM_BULBS } from '../../core/palette';
import { makeRng } from '../../core/rng';
import { Builder, type P } from '../../kit/Builder';
import { FONT_SIGN, fitText, type SignDraw } from '../../kit/signs';
import { DELIVERIES, SITES } from '../layout';
import { garland, lamp, light, snowman, wreath } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';
import { santaHat } from './skyline';

const METAL = 0x707984, METAL_DARK = 0x31373f, STONE = 0xb3a68c, STONE_DARK = 0x9a8d76, DECK = 0x7a5842;
const IRON: P = { mat: 'metal', snow: 0 }, LEDGE: P = { mat: 'stone', snow: 1 };
/** Reading lamps and bookcases: all warm, some brighter than others. */
const LAMPLIT = [0xffc27a, 0xffb866, 0xffd6a0] as const;
const SPINES = ['#6e2622', '#2f4a48', '#8f6d34', '#2d3b52', '#a89a80', '#274233', '#7a4424', '#453a34', '#5a2c30'];

/** A row of book spines standing on a shelf. */
function books(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const r = makeRng(seed);
  g.fillStyle = '#2c1a12'; g.fillRect(x, y - h, w, h);
  for (let u = x + 3; u < x + w - 7;) {
    const bw = r.range(3, 7), bh = h * r.range(0.6, 0.9);
    if (r.chance(0.9)) { g.fillStyle = r.pick(SPINES); g.fillRect(u, y - bh, bw - 1, bh); }
    u += bw;
  }
  const sh = g.createLinearGradient(0, y - h, 0, y); sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(0.4, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(x, y - h, w, h);
  g.fillStyle = '#4e3020'; g.fillRect(x, y - 2, w, 4);
}
/** A reader, seen against the light. */
function person(g: CanvasRenderingContext2D, x: number, y: number, s: number, coat: string, hat?: string) {
  g.fillStyle = coat; g.beginPath(); g.moveTo(x - 6.5 * s, y); g.quadraticCurveTo(x - 8 * s, y - 17 * s, x, y - 20 * s); g.quadraticCurveTo(x + 8 * s, y - 17 * s, x + 6.5 * s, y); g.fill();
  g.fillStyle = '#4a2e20'; g.beginPath(); g.ellipse(x, y - 24.5 * s, 3.8 * s, 4.8 * s, 0, 0, 7); g.fill();
  if (hat) { g.fillStyle = hat; g.beginPath(); g.moveTo(x - 4.4 * s, y - 26 * s); g.lineTo(x + 4.4 * s, y - 26 * s); g.lineTo(x + 3 * s, y - 34 * s); g.fill(); }
}
const warmWall = (g: CanvasRenderingContext2D, w: number, h: number) => {
  const k = g.createLinearGradient(0, 0, 0, h);
  k.addColorStop(0, '#5a3820'); k.addColorStop(0.5, '#7d502a'); k.addColorStop(1, '#9a6738');
  g.fillStyle = k; g.fillRect(0, 0, w, h);
};
/** Soft bloom of a lamp on whatever is behind it. */
const lampAt = (g: CanvasRenderingContext2D, x: number, y: number, r: number, k = 0.9) => {
  const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,232,186,${k})`); q.addColorStop(0.16, `rgba(255,206,136,${k * 0.6})`); q.addColorStop(1, 'rgba(255,160,70,0)');
  g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
};

/** The six-storey atrium seen through the glass: criss-crossing stairs, shelves, lamps and a tall tree. */
const drawAtrium: SignDraw = (g, w, h) => {
  warmWall(g, w, h);
  const floors = 5, fh = h / floors;
  for (let i = 0; i < floors; i++) {
    const y = h - i * fh;
    books(g, 0, y - 6, w * 0.24, fh * 0.6, 10 + i); books(g, w * 0.76, y - 6, w * 0.24, fh * 0.6, 30 + i);
    lampAt(g, w * 0.12, y - fh * 0.82, fh * 0.5, 0.55); lampAt(g, w * 0.88, y - fh * 0.82, fh * 0.5, 0.55);
    g.fillStyle = '#3c2416'; g.fillRect(0, y - 6, w * 0.27, 7); g.fillRect(w * 0.73, y - 6, w * 0.27, 7);
    if (i < floors - 1) {
      const a = i % 2 ? w * 0.74 : w * 0.26, c = w - a;
      g.strokeStyle = '#3a2215'; g.lineWidth = 8; g.beginPath(); g.moveTo(a, y - 5); g.lineTo(c, y - fh - 4); g.stroke();
      g.strokeStyle = 'rgba(255,214,150,.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(a, y - 24); g.lineTo(c, y - fh - 23); g.stroke();
      g.lineWidth = 0.8; for (let k = 1; k < 9; k++) { const x = a + ((c - a) * k) / 9, yy = y - 5 - (fh * k) / 9; g.beginPath(); g.moveTo(x, yy); g.lineTo(x, yy - 19); g.stroke(); }
    }
  }
  person(g, w * 0.3, h - fh * 1.0 - 6, 1.0, '#26303a'); person(g, w * 0.68, h - fh * 2 - 6, 1.0, '#4c2020'); person(g, w * 0.32, h - fh * 3 - 6, 1.0, '#22342a');
  person(g, w * 0.3, h - 5, 1.1, '#3a2a30', '#7a1f22'); person(g, w * 0.72, h - 5, 1.05, '#2a2f38');
  // tree
  for (let i = 0; i < 11; i++) { const y = h - 20 - i * fh * 0.15, r = w * (0.165 - i * 0.0142); g.fillStyle = i % 2 ? '#1d4632' : '#143324'; g.beginPath(); g.moveTo(w / 2 - r, y); g.quadraticCurveTo(w / 2, y - 7, w / 2 + r, y); g.lineTo(w / 2, y - fh * 0.34); g.fill(); }
  const r = makeRng(5);
  for (let i = 0; i < 46; i++) { const t = r(), u = (r() - 0.5) * w * 0.3 * (1 - t); lampAt(g, w / 2 + u, h - 24 - t * fh * 1.6, 5, 1); }
  lampAt(g, w / 2, h - 24 - fh * 1.72, 16, 1);
  // globe lamps on long cords
  for (const [x, y] of [[0.38, 0.13], [0.5, 0.2], [0.62, 0.11], [0.44, 0.34], [0.58, 0.42]]) {
    g.strokeStyle = '#2a1810'; g.lineWidth = 1; g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * x, h * y); g.stroke();
    lampAt(g, w * x, h * y, 44, 0.9); g.fillStyle = '#ffeecb'; g.beginPath(); g.arc(w * x, h * y, 5, 0, 7); g.fill();
  }
};
/** Long reading-room window: shelves, tables and lamps. */
const drawShelves: SignDraw = (g, w, h) => {
  warmWall(g, w, h);
  for (const [y, k] of [[0.3, 71], [0.56, 74], [0.82, 72]]) { books(g, 0, h * y, w * 0.4, h * 0.22, k); books(g, w * 0.68, h * y, w * 0.32, h * 0.22, k + 9); }
  books(g, w * 0.4, h * 0.3, w * 0.28, h * 0.22, 90);
  for (const x of [0.1, 0.3, 0.47, 0.6, 0.78, 0.94]) lampAt(g, w * x, h * 0.06, h * 0.42, 0.62);
  g.fillStyle = '#2f1b10'; g.fillRect(w * 0.42, h * 0.8, w * 0.24, 4); lampAt(g, w * 0.54, h * 0.72, h * 0.22, 0.9);
  for (const [x, coat] of [[0.14, '#26303a'], [0.36, '#4c2020'], [0.49, '#22342a'], [0.6, '#33303a'], [0.86, '#2d2420']] as const) person(g, w * x, h, 1.25, coat, x === 0.49 ? '#7a1f22' : undefined);
};

export default function library(ctx: WorldCtx) {
  const { x: X, z: Z } = SITES.library, roof = DELIVERIES.find((d) => d.id === 'library')!.y;
  const b = new Builder(), rng = makeRng(710);
  b.push(X, 0, Z);
  b.box(46, 0.3, 32, C.sidewalk, { x: -0.5, z: -0.2 });

  /* limestone base, laid in courses */
  b.box(31, 5.3, 24, STONE, { x: -6, y: 0.2, mat: 'stone' });
  for (const y of [1.5, 3, 4.5]) b.box(31.25, 0.14, 24.25, STONE_DARK, { x: -6, y, ...LEDGE });
  b.box(31.8, 0.4, 24.8, STONE_DARK, { x: -6, y: 5.2, ...LEDGE });
  for (const x of [-18.6, -14.6, -10.6]) {
    b.box(2.9, 3.4, 0.3, METAL_DARK, { x, y: 0.9, z: 12, ...IRON });
    b.windows({ x, y: 1, z: 12.2, w: 2.6, h: 3.1, cols: 2, rows: 1, rng, lit: 1, glow: 0.3, colors: LAMPLIT, fillX: 0.88, fillY: 0.94 });
  }
  b.windows({ x: 9.5, y: 1, z: 1, ry: Math.PI / 2, w: 18, h: 3.4, cols: 7, rows: 1, rng, lit: 0.6, glow: 0.3, colors: LAMPLIT, fillX: 0.6, fillY: 0.9 });

  /* second level: a long metal-clad reading room pushed out over the street */
  b.box(32.6, 5, 26.6, METAL_DARK, { x: -6.2, y: 5.7, z: 0.9, ...IRON });
  b.box(33.2, 0.4, 27.2, METAL, { x: -6.2, y: 5.6, z: 0.9 }).box(33.2, 0.45, 27.2, METAL, { x: -6.2, y: 10.3, z: 0.9 });
  b.sign('library-shelves', 16, 3.7, drawShelves, { x: -13.6, y: 6.3, z: 14.2, glow: 0.5, ppu: 40 });
  for (let i = 0; i <= 12; i++) b.box(0.18, 4.3, 0.55, METAL, { x: -21.9 + i * 1.4, y: 6, z: 14.45, ...IRON });
  b.windows({ x: 10.1, y: 6.2, z: 0.8, ry: Math.PI / 2, w: 24, h: 3.9, cols: 14, rows: 1, rng, lit: 0.7, glow: 0.3, colors: LAMPLIT, fillX: 0.72, fillY: 0.94 });
  b.windows({ x: 8, y: 6.2, z: 14.2, w: 3.2, h: 3.9, cols: 2, rows: 1, rng, lit: 1, glow: 0.3, colors: LAMPLIT, fillX: 0.8, fillY: 0.94 });
  for (let i = 0; i <= 14; i++) b.box(0.55, 4.3, 0.16, METAL, { x: 10.35, y: 6, z: -11.2 + i * 1.714, ...IRON });

  /* top level, shifted back, carrying the name */
  b.box(30.4, 5.9, 25, 0x5a626c, { x: -5.2, y: 10.7, snow: 0, mat: 'metal' });
  for (let i = 0; i < 19; i++) b.box(0.14, 5.4, 0.2, 0x7f8893, { x: -19.9 + i * 0.82, y: 10.9, z: 12.55, ...IRON });
  b.box(15.2, 4, 0.35, C.ink, { x: -12.4, y: 11.5, z: 12.75, snow: 0.4 });
  b.sign('library-name', 14.4, 3.4, (g, w, h) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f2dcb0';
    fitText(g, 'LIBRARY', w / 2, h * 0.55, w * 0.96, h * 1.12, FONT_SIGN, '700');
  }, { x: -12.4, y: 11.8, z: 12.92, glow: 0.4 });
  light(b, -16, 12.4, 14.4, 5, C.candle, 0.2); light(b, -9, 12.4, 14.4, 5, C.candle, 0.2);
  b.windows({ x: 10, y: 11.1, z: 1, ry: Math.PI / 2, w: 21, h: 4.6, cols: 9, rows: 2, rng, lit: 0.35, glow: 0.3, colors: LAMPLIT, fillX: 0.84, fillY: 0.7 });
  // cantilevered corner room
  b.box(6.6, 5.1, 9, STONE, { x: 9.2, y: 11, z: 8.6, snow: 0, mat: 'stone' }).box(7, 0.35, 9.4, STONE_DARK, { x: 9.2, y: 10.7, z: 8.6, ...LEDGE });
  b.windows({ x: 9.2, y: 11.5, z: 13.1, w: 5.6, h: 4, cols: 3, rows: 1, rng, lit: 1, glow: 0.32, colors: LAMPLIT, fillX: 0.86, fillY: 0.95 });
  b.windows({ x: 12.5, y: 11.5, z: 8.6, ry: Math.PI / 2, w: 8, h: 4, cols: 4, rows: 1, rng, lit: 1, glow: 0.32, colors: LAMPLIT, fillX: 0.86, fillY: 0.95 });

  /* the atrium: a lantern of glass the full height of the building */
  b.box(10.4, 16, 3.4, METAL_DARK, { x: 0.6, y: 0.3, z: 13.2, ...IRON });
  b.sign('library-atrium', 9.4, 15.2, drawAtrium, { x: 0.6, y: 0.7, z: 14.9, glow: 0.56, ppu: 48 });
  for (let i = 0; i <= 4; i++) b.box(i % 4 ? 0.13 : 0.5, 15.8, 0.4, i % 4 ? METAL_DARK : METAL, { x: -4.1 + i * 2.35, y: 0.4, z: 15.05, snow: 0 });
  for (const y of [3.7, 6.8, 9.9, 13]) b.box(9.6, 0.13, 0.36, METAL_DARK, { x: 0.6, y, z: 15.02, snow: 0 });
  b.box(5.4, 0.3, 1.8, STONE_DARK, { x: 0.6, y: 3.6, z: 15.9 });
  wreath(b, 0.6, 4.75, 16.3, 0.75);
  light(b, 0.6, 7, 17, 6, C.amber, 0.2);
  b.pool(0.6, 17.2, 6, C.amber, 0.34, 0.36, 3.6);

  /* roof: exactly at the landing height */
  b.box(31.6, 0.5, 26.4, METAL_DARK, { x: -5.4, y: roof - 0.6, z: 0.2, snow: 0 });
  b.box(31, 0.1, 25.8, 0x3a3d42, { x: -5.4, y: roof - 0.12, z: 0.2, snow: 0.92 });
  b.box(11.4, 0.5, 3, METAL_DARK, { x: 0.6, y: roof - 0.6, z: 14, snow: 0.8 });
  b.cyl(5.7, 5.7, 0.11, 32, DECK, { y: roof - 0.1, snow: 0.25, mat: 'wood' });
  for (let i = -5; i <= 5; i++) { const w = 2 * Math.sqrt(5.6 ** 2 - i * i); b.box(w, 0.012, 0.1, 0x4e3626, { y: roof, z: i, snow: 0 }); }
  b.pool(0, 0, 5, C.candle, 0.26, roof + 0.03);
  // parapet and string-light posts around the garden, clear of the landing circle
  const x0 = -20.6, x1 = 9.8, z0 = -12.4, z1 = 12.6;
  for (const [x, z, w, d] of [[-5.4, z1, 31, 0.4], [-5.4, z0, 31, 0.4], [x0, 0.1, 0.4, 25], [x1, 0.1, 0.4, 25]]) b.box(w, 0.7, d, METAL, { x, y: roof, z, ...IRON }).box(w + 0.2, 0.1, d + 0.2, STONE_DARK, { x, y: roof + 0.7, z, ...LEDGE });
  const posts: [number, number][] = [[-7.2, z1 - 0.5], [0.6, z1 - 0.5], [x1 - 0.5, z1 - 0.5], [x1 - 0.5, 4], [x1 - 0.5, -4.5], [x1 - 0.5, z0 + 0.6], [0.6, z0 + 0.6], [-7.2, z0 + 0.6], [-7.2, -4.5], [-7.2, 4]];
  posts.forEach(([x, z], i) => {
    const [u, v] = posts[(i + 1) % posts.length];
    b.cyl(0.09, 0.12, 4.1, 5, C.ink, { x, y: roof, z, snow: 0 });
    b.lights([x, roof + 4, z], [u, roof + 4, v], WARM_BULBS, { sag: 0.7, gap: 0.8, size: 0.6, twinkle: 0.2, wire: true });
  });
  // planters with small trees
  const bed = (x: number, z: number, w: number, d: number) => b.box(w, 0.8, d, STONE_DARK, { x, y: roof, z, snow: 0.8, mat: 'stone' }).box(w - 0.4, 0.2, d - 0.4, C.pineDark, { x, y: roof + 0.75, z });
  bed(1.4, -10, 11, 2.6); bed(8, 0, 1.9, 13); bed(-0.6, 10.6, 9, 1.8);
  for (const x of [-2.4, 1.6, 5.4]) oak(b, x, -10, 0.42, rng, { y: roof + 0.8 });
  for (const z of [-4.6, 0, 4.6]) b.sphere(0.95, z ? C.oak : C.pine, { x: 8, y: roof + 1.5, z, sy: 0.85, smooth: true, detail: 0, mat: 'foliage' });
  for (const x of [-4, -1.8, 0.6, 2.8]) b.sphere(0.72, C.pine, { x, y: roof + 1.2, z: 10.6, sy: 0.8, smooth: true, detail: 0, mat: 'foliage' });
  xmasTree(b, 7.4, roof + 0.2, -9.9, 6.2, { size: 0.75 });
  snowman(b.push(6.8, roof, 9, 0.5), 0, 0, 0.75); b.pop();
  // garden pavilion: cedar trellis under a solar canopy, with reading chairs
  b.push(-13.8, roof, -0.5);
  for (const x of [-5.4, 0, 5.4]) for (const z of [-9.6, 0, 9.6]) b.box(0.4, 4, 0.4, C.wood, { x, z, snow: 0 });
  for (const x of [-5.4, 0, 5.4]) b.box(0.35, 0.45, 21, C.wood, { x, y: 4 });
  for (let i = 0; i < 12; i++) if (i < 5 || i > 7) b.box(12.4, 0.22, 0.3, 0x7d5638, { mat: 'wood', y: 4.45, z: -9.9 + i * 1.8 });
  for (const x of [-3.9, 0, 3.9]) b.box(3.4, 0.12, 8, 0x151d2c, { x, y: 5, z: -5.8, rx: 0.12, snow: 0.7, mat: 'gloss' });
  b.box(9.5, 3.4, 6, METAL_DARK, { z: -8, snow: 0 }).windows({ y: 0.4, z: -5, w: 8.6, h: 2.7, cols: 4, rows: 1, rng, lit: 1, glow: 0.3, colors: LAMPLIT, fillX: 0.86, fillY: 0.95 });
  for (const [x, c] of [[-3.6, 0x2d4a4a], [-1, 0x6b2226], [1.8, 0x7c6547]]) b.box(1.3, 0.35, 1.3, c, { x, y: 0.35, z: 4.6, snow: 0.7, mat: 'cloth' }).box(1.3, 1.3, 0.3, c, { x, y: 0.4, z: 3.9, rx: -0.2, snow: 0.7, mat: 'cloth' });
  garland(b, [-5.4, 3.9, 9.9], [0, 3.9, 9.9], 0.5); garland(b, [0, 3.9, 9.9], [5.4, 3.9, 9.9], 0.5);
  b.pool(0, 0, 4.5, C.amber, 0.3, 0.05);
  b.pop();

  /* east wing: a low terrace so the plaza behind stays in view */
  b.box(10.4, 3.4, 17, STONE, { x: 16, y: 0.2, z: 2.5, mat: 'stone', snow: 0 }).box(11, 0.35, 17.6, STONE_DARK, { x: 16, y: 3.55, z: 2.5, ...LEDGE });
  b.windows({ x: 16, y: 0.7, z: 11, w: 9, h: 2.5, cols: 5, rows: 1, rng, lit: 1, glow: 0.3, colors: LAMPLIT, fillX: 0.86, fillY: 0.95 });
  b.windows({ x: 21.2, y: 0.7, z: 2.5, ry: Math.PI / 2, w: 15, h: 2.5, cols: 8, rows: 1, rng, lit: 0.6, glow: 0.3, colors: LAMPLIT, fillX: 0.8, fillY: 0.95 });
  b.lights([10.9, 3.95, 11.4], [21.5, 3.95, 11.4], WARM_BULBS, { gap: 0.7, size: 0.48, twinkle: 0.2 }).lights([21.6, 3.95, 11.3], [21.6, 3.95, -6], WARM_BULBS, { gap: 0.7, size: 0.48, twinkle: 0.2 });
  // reading terrace on top: parasols, chairs and a string of lights
  ([[13.6, 7.6, 0x6b2226], [18.4, 6.2, 0x24443c], [14, 1.6, 0x7c6a4a], [18.6, 0, 0x6b2226]] as const).forEach(([x, z, c], i) => {
    // furled for the winter; one stubborn table still has a lamp on it
    const open = i % 3 === 0;
    b.cyl(0.05, 0.05, 2.5, 6, 0x4e3626, { x, y: 3.9, z, snow: 0 }).cyl(0.8, 0.8, 0.07, 12, 0x5a4232, { x, y: 4.8, z, snow: 0.7, mat: 'wood' });
    if (open) b.cone(1.75, 0.8, 8, c, { x, y: 6, z, snow: 1, mat: 'cloth' }); else b.cyl(0.07, 0.24, 1.5, 8, c, { x, y: 5, z, snow: 0.6, mat: 'cloth', smooth: true });
    for (const u of [-1, 1]) b.box(0.55, 0.08, 0.55, 0x5a4232, { x: x + u * 1.35, y: 4.35, z: z + 0.2, snow: 0.9, mat: 'wood' }).box(0.45, 0.45, 0.45, C.ink, { x: x + u * 1.35, y: 3.9, z: z + 0.2, ...IRON }).box(0.07, 0.6, 0.55, 0x5a4232, { x: x + u * 1.62, y: 4.35, z: z + 0.2, snow: 0.9, mat: 'wood' });
    if (open) b.pool(x, z, 2, C.amber, 0.34, 3.98).bulb(x, 5.85, z, WARM_BULBS[i % 3], 0.8, 0.1);
  });
  b.pool(16, 12.8, 5, C.amber, 0.2, 0.34, 2.6);

  /* a stack of enormous books by the door, dressed for the season */
  b.push(8.4, 0.3, 16.9);
  let y = 0;
  ([[4.6, 1, 0x5c1c22, 0.12], [4.1, 0.85, 0x24443c, -0.16], [3.7, 1.05, 0x7a5c2c, 0.2], [3.1, 0.8, 0x2b3950, -0.08]] as const).forEach(([w, h, c, ry]) => {
    b.push(0, y, 0, ry);
    b.box(w, 0.14, 3.1 * (w / 4.6), c, { snow: 0.8, mat: 'cloth' }).box(w, 0.14, 3.1 * (w / 4.6), c, { y: h - 0.14, mat: 'cloth' }).box(0.16, h, 3.1 * (w / 4.6), c, { x: -w / 2 + 0.08, snow: 0, mat: 'cloth' });
    b.box(w - 0.35, h - 0.28, 2.8 * (w / 4.6), 0xb5aa92, { x: 0.08, y: 0.14, snow: 0, mat: 'siding' }).pop();
    y += h;
  });
  santaHat(b, 0, y, 0, 1.15);
  b.pop();
  lamp(b, -8.6, 16.4); lamp(b, 20.6, 14.2);
  oak(b, -18.6, 15.4, 0.55, rng, { wrapped: true, y: 0.3 });
  b.pop();
  ctx.add(b);

  ctx.solid(X - 5.4, Z + 0.6, 31, 27, roof);
  ctx.solid(X - 13.8, Z - 0.5, 12, 21, roof + 5);
  ctx.solid(X + 16, Z + 2.5, 11, 17.6, 3.9);
}
