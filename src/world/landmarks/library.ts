import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng } from '../../core/rng';
import { Builder } from '../../kit/Builder';
import { FONT_SIGN, fitText, type SignDraw } from '../../kit/signs';
import { DELIVERIES, SITES } from '../layout';
import { garland, lamp, snowman, wreath } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';
import { santaHat, streetGlow, wash } from './skyline';

const METAL = 0x7f8fc4, METAL_DARK = 0x4b5794, STONE = C.limestone, STONE_DARK = 0xc4b196, DECK = 0xa9785a;
const SPINES = ['#d8323c', '#2f9c95', '#f6c453', '#35508f', '#fff1d6', '#1f6b4a', '#bf5700', '#9c86c4', '#f08aa8'];

/** A row of book spines standing on a shelf. */
function books(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const r = makeRng(seed);
  g.fillStyle = '#6b3b2a'; g.fillRect(x, y - h, w, h);
  for (let u = x + 3; u < x + w - 7;) {
    const bw = r.range(5, 11), bh = h * r.range(0.62, 0.92);
    if (r.chance(0.9)) { g.fillStyle = r.pick(SPINES); g.fillRect(u, y - bh, bw - 1, bh); }
    u += bw;
  }
  g.fillStyle = '#8f5638'; g.fillRect(x, y - 2, w, 4);
}
/** A little reader in silhouette. */
function person(g: CanvasRenderingContext2D, x: number, y: number, s: number, coat: string, hat?: string) {
  g.fillStyle = coat; g.beginPath(); g.moveTo(x - 7 * s, y); g.lineTo(x - 5 * s, y - 20 * s); g.lineTo(x + 5 * s, y - 20 * s); g.lineTo(x + 7 * s, y); g.fill();
  g.fillStyle = '#5a2f2a'; g.beginPath(); g.arc(x, y - 25 * s, 5.5 * s, 0, 7); g.fill();
  if (hat) { g.fillStyle = hat; g.beginPath(); g.moveTo(x - 6 * s, y - 27 * s); g.lineTo(x + 6 * s, y - 27 * s); g.lineTo(x + 2 * s, y - 38 * s); g.fill(); }
}
const warmWall = (g: CanvasRenderingContext2D, w: number, h: number) => {
  const k = g.createLinearGradient(0, 0, 0, h);
  k.addColorStop(0, '#c97a35'); k.addColorStop(0.5, '#e79a48'); k.addColorStop(1, '#ffc873');
  g.fillStyle = k; g.fillRect(0, 0, w, h);
};

/** The six-storey atrium seen through the glass: criss-crossing stairs, shelves, lamps and a tall tree. */
const drawAtrium: SignDraw = (g, w, h) => {
  warmWall(g, w, h);
  const floors = 5, fh = h / floors;
  for (let i = 0; i < floors; i++) {
    const y = h - i * fh;
    books(g, 0, y - 6, w * 0.24, fh * 0.6, 10 + i); books(g, w * 0.76, y - 6, w * 0.24, fh * 0.6, 30 + i);
    g.fillStyle = '#7d4630'; g.fillRect(0, y - 6, w * 0.27, 7); g.fillRect(w * 0.73, y - 6, w * 0.27, 7);
    if (i < floors - 1) {
      const a = i % 2 ? w * 0.74 : w * 0.26, c = w - a;
      g.strokeStyle = '#6d3a29'; g.lineWidth = 11; g.beginPath(); g.moveTo(a, y - 5); g.lineTo(c, y - fh - 4); g.stroke();
      g.strokeStyle = '#ffe3ae'; g.lineWidth = 3; g.beginPath(); g.moveTo(a, y - 24); g.lineTo(c, y - fh - 23); g.stroke();
    }
  }
  person(g, w * 0.3, h - fh * 1.0 - 6, 1.15, '#2f5f8f'); person(g, w * 0.68, h - fh * 2 - 6, 1.1, '#a3323c'); person(g, w * 0.32, h - fh * 3 - 6, 1.1, '#2c6b52');
  person(g, w * 0.3, h - 5, 1.3, '#9c3d6e', '#d8323c'); person(g, w * 0.72, h - 5, 1.1, '#35508f');
  // tree
  for (let i = 0; i < 4; i++) { const y = h - 22 - i * fh * 0.36, r = w * (0.17 - i * 0.034); g.fillStyle = i % 2 ? '#1f6b4a' : '#17553d'; g.beginPath(); g.moveTo(w / 2 - r, y); g.lineTo(w / 2 + r, y); g.lineTo(w / 2, y - fh * 0.62); g.fill(); }
  const r = makeRng(5);
  for (let i = 0; i < 26; i++) { const t = r(), u = (r() - 0.5) * w * 0.28 * (1 - t); g.fillStyle = r.pick(['#ff5a4a', '#ffe08a', '#7fd0ff', '#fff']); g.beginPath(); g.arc(w / 2 + u, h - 26 - t * fh * 1.45, 3.2, 0, 7); g.fill(); }
  g.fillStyle = '#fff3c0'; g.beginPath(); g.arc(w / 2, h - 24 - fh * 1.7, 7, 0, 7); g.fill();
  // globe lamps on long cords
  for (const [x, y] of [[0.38, 0.13], [0.5, 0.2], [0.62, 0.11], [0.44, 0.34], [0.58, 0.42]]) {
    g.strokeStyle = '#8a4e2e'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * x, h * y); g.stroke();
    g.fillStyle = '#fff6da'; g.beginPath(); g.arc(w * x, h * y, 8, 0, 7); g.fill();
  }
};
/** Long reading-room window: shelves, tables and lamps. */
const drawShelves: SignDraw = (g, w, h) => {
  warmWall(g, w, h);
  books(g, 0, h * 0.36, w, h * 0.3, 71); books(g, 0, h * 0.7, w * 0.42, h * 0.3, 72); books(g, w * 0.66, h * 0.7, w * 0.34, h * 0.3, 73);
  for (const [x, coat] of [[0.14, '#35508f'], [0.36, '#a3323c'], [0.53, '#2c6b52'], [0.6, '#7a4d9c'], [0.86, '#2f9c95']] as const) person(g, w * x, h, 1.35, coat, x === 0.53 ? '#d8323c' : undefined);
  g.fillStyle = '#6d3a29'; g.fillRect(w * 0.42, h * 0.8, w * 0.26, 5);
};

export default function library(ctx: WorldCtx) {
  const { x: X, z: Z } = SITES.library, roof = DELIVERIES.find((d) => d.id === 'library')!.y;
  const b = new Builder(), rng = makeRng(710);
  b.push(X, 0, Z);
  b.box(46, 0.3, 32, C.sidewalk, { x: -0.5, z: -0.2 });

  /* limestone base, laid in courses */
  b.box(31, 5.3, 24, STONE, { x: -6, y: 0.2 });
  for (const y of [1.5, 3, 4.5]) b.box(31.25, 0.14, 24.25, STONE_DARK, { x: -6, y, snow: 0.3 });
  b.box(31.8, 0.5, 24.8, STONE_DARK, { x: -6, y: 5.2 });
  for (const x of [-18.6, -14.6, -10.6]) {
    b.box(2.9, 3.4, 0.3, STONE_DARK, { x, y: 0.9, z: 12, snow: 0 });
    b.windows({ x, y: 1, z: 12.2, w: 2.6, h: 3.1, cols: 2, rows: 1, rng, lit: 1, glow: 0.42, fillX: 0.88, fillY: 0.94 });
  }
  b.windows({ x: 9.5, y: 1, z: 1, ry: Math.PI / 2, w: 18, h: 3.4, cols: 7, rows: 1, rng, lit: 0.8, fillX: 0.6, fillY: 0.9 });

  /* second level: a long metal-clad reading room pushed out over the street */
  b.box(32.6, 5, 26.6, METAL_DARK, { x: -6.2, y: 5.7, z: 0.9, snow: 0 });
  b.box(33.2, 0.4, 27.2, METAL, { x: -6.2, y: 5.6, z: 0.9 }).box(33.2, 0.45, 27.2, METAL, { x: -6.2, y: 10.3, z: 0.9 });
  b.sign('library-shelves', 16, 3.7, drawShelves, { x: -13.6, y: 6.3, z: 14.2, glow: 0.42, ppu: 34 });
  for (let i = 0; i <= 12; i++) b.box(0.18, 4.3, 0.55, METAL, { x: -21.9 + i * 1.4, y: 6, z: 14.45, snow: 0 });
  b.windows({ x: 10.1, y: 6.2, z: 0.8, ry: Math.PI / 2, w: 24, h: 3.9, cols: 14, rows: 1, rng, lit: 0.85, glow: 0.42, fillX: 0.72, fillY: 0.94 });
  b.windows({ x: 8, y: 6.2, z: 14.2, w: 3.2, h: 3.9, cols: 2, rows: 1, rng, lit: 1, glow: 0.42, fillX: 0.8, fillY: 0.94 });
  for (let i = 0; i <= 14; i++) b.box(0.55, 4.3, 0.16, METAL, { x: 10.35, y: 6, z: -11.2 + i * 1.714, snow: 0 });

  /* top level, shifted back, carrying the name */
  b.box(30.4, 5.9, 25, METAL, { x: -5.2, y: 10.7, snow: 0 });
  for (let i = 0; i < 19; i++) b.box(0.14, 5.4, 0.2, 0x95a4d6, { x: -19.9 + i * 0.82, y: 10.9, z: 12.55, snow: 0 });
  b.box(15.2, 4, 0.35, C.ink, { x: -12.4, y: 11.5, z: 12.75, snow: 0.4 });
  b.sign('library-name', 14.4, 3.4, (g, w, h) => {
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffe9bd';
    fitText(g, 'LIBRARY', w / 2, h * 0.55, w * 0.96, h * 1.12, FONT_SIGN, '700');
  }, { x: -12.4, y: 11.8, z: 12.92, glow: 0.5 });
  wash(b, -12.4, 13.4, 13.4, 11, C.amber, 0.2, 0, 5);
  b.windows({ x: 10, y: 11.1, z: 1, ry: Math.PI / 2, w: 21, h: 4.6, cols: 9, rows: 2, rng, lit: 0.6, glow: 0.42, fillX: 0.8, fillY: 0.62, dark: 0x28356f });
  // cantilevered corner room
  b.box(6.6, 5.1, 9, STONE, { x: 9.2, y: 11, z: 8.6, snow: 0 }).box(7, 0.4, 9.4, STONE_DARK, { x: 9.2, y: 10.7, z: 8.6 });
  b.windows({ x: 9.2, y: 11.5, z: 13.1, w: 5.6, h: 4, cols: 3, rows: 1, rng, lit: 1, glow: 0.48, fillX: 0.86, fillY: 0.95 });
  b.windows({ x: 12.5, y: 11.5, z: 8.6, ry: Math.PI / 2, w: 8, h: 4, cols: 4, rows: 1, rng, lit: 1, glow: 0.48, fillX: 0.86, fillY: 0.95 });

  /* the atrium: a lantern of glass the full height of the building */
  b.box(10.4, 16, 3.4, METAL_DARK, { x: 0.6, y: 0.3, z: 13.2, snow: 0 });
  b.sign('library-atrium', 9.4, 15.2, drawAtrium, { x: 0.6, y: 0.7, z: 14.9, glow: 0.46, ppu: 44 });
  for (let i = 0; i <= 4; i++) b.box(i % 4 ? 0.13 : 0.5, 15.8, 0.4, i % 4 ? METAL_DARK : METAL, { x: -4.1 + i * 2.35, y: 0.4, z: 15.05, snow: 0 });
  for (const y of [3.7, 6.8, 9.9, 13]) b.box(9.6, 0.13, 0.36, METAL_DARK, { x: 0.6, y, z: 15.02, snow: 0 });
  b.box(5.4, 0.3, 1.8, STONE_DARK, { x: 0.6, y: 3.6, z: 15.9 });
  wreath(b, 0.6, 4.75, 16.3, 0.75);
  wash(b, 0.6, 7, 15.6, 12, C.amber, 0.16);
  b.pool(0.6, 17.6, 10, C.amber, 0.6, 0.36, 6);

  /* roof: exactly at the landing height */
  b.box(31.6, 0.5, 26.4, METAL_DARK, { x: -5.4, y: roof - 0.6, z: 0.2, snow: 0 });
  b.box(31, 0.1, 25.8, 0x7c86ba, { x: -5.4, y: roof - 0.12, z: 0.2, snow: 0.85 });
  b.box(11.4, 0.5, 3, METAL_DARK, { x: 0.6, y: roof - 0.6, z: 14, snow: 0.8 });
  b.cyl(5.7, 5.7, 0.11, 24, DECK, { y: roof - 0.1, snow: 0.05 });
  for (let i = -5; i <= 5; i++) { const w = 2 * Math.sqrt(5.6 ** 2 - i * i); b.box(w, 0.012, 0.1, 0x7d533f, { y: roof, z: i, snow: 0 }); }
  b.pool(0, 0, 7, C.candle, 0.4, roof + 0.03);
  // parapet and string-light posts around the garden, clear of the landing circle
  const x0 = -20.6, x1 = 9.8, z0 = -12.4, z1 = 12.6;
  for (const [x, z, w, d] of [[-5.4, z1, 31, 0.4], [-5.4, z0, 31, 0.4], [x0, 0.1, 0.4, 25], [x1, 0.1, 0.4, 25]]) b.box(w, 0.75, d, METAL, { x, y: roof, z });
  const posts: [number, number][] = [[-7.2, z1 - 0.5], [0.6, z1 - 0.5], [x1 - 0.5, z1 - 0.5], [x1 - 0.5, 4], [x1 - 0.5, -4.5], [x1 - 0.5, z0 + 0.6], [0.6, z0 + 0.6], [-7.2, z0 + 0.6], [-7.2, -4.5], [-7.2, 4]];
  posts.forEach(([x, z], i) => {
    const [u, v] = posts[(i + 1) % posts.length];
    b.cyl(0.09, 0.12, 4.1, 5, C.ink, { x, y: roof, z, snow: 0 });
    b.lights([x, roof + 4, z], [u, roof + 4, v], WARM_BULBS, { sag: 0.7, gap: 0.8, size: 0.85, twinkle: 0.4, wire: true });
  });
  // planters with small trees
  const bed = (x: number, z: number, w: number, d: number) => b.box(w, 0.8, d, STONE_DARK, { x, y: roof, z, snow: 0.3 }).box(w - 0.4, 0.2, d - 0.4, C.pineDark, { x, y: roof + 0.75, z });
  bed(1.4, -10, 11, 2.6); bed(8, 0, 1.9, 13); bed(-0.6, 10.6, 9, 1.8);
  for (const x of [-2.4, 1.6, 5.4]) oak(b, x, -10, 0.42, rng, { y: roof + 0.8 });
  for (const z of [-4.6, 0, 4.6]) b.sphere(0.95, z ? C.oak : C.pine, { x: 8, y: roof + 1.6, z, sy: 0.9 });
  for (const x of [-4, -1.8, 0.6, 2.8]) b.sphere(0.72, C.pine, { x, y: roof + 1.25, z: 10.6, sy: 0.85 });
  xmasTree(b, 7.4, roof + 0.2, -9.9, 6.2, { size: 0.75 });
  snowman(b.push(6.8, roof, 9, 0.5), 0, 0, 0.75); b.pop();
  // garden pavilion: cedar trellis under a solar canopy, with reading chairs
  b.push(-13.8, roof, -0.5);
  for (const x of [-5.4, 0, 5.4]) for (const z of [-9.6, 0, 9.6]) b.box(0.4, 4, 0.4, C.wood, { x, z, snow: 0 });
  for (const x of [-5.4, 0, 5.4]) b.box(0.35, 0.45, 21, C.wood, { x, y: 4 });
  for (let i = 0; i < 12; i++) if (i < 5 || i > 7) b.box(12.4, 0.22, 0.3, 0xb07a52, { y: 4.45, z: -9.9 + i * 1.8 });
  for (const x of [-3.9, 0, 3.9]) b.box(3.4, 0.16, 8, 0x2c3f86, { x, y: 5, z: -5.8, rx: 0.12, snow: 0.45 });
  b.box(9.5, 3.4, 6, METAL_DARK, { z: -8, snow: 0 }).windows({ y: 0.4, z: -5, w: 8.6, h: 2.7, cols: 4, rows: 1, rng, lit: 1, fillX: 0.86, fillY: 0.95 });
  for (const [x, c] of [[-3.6, C.teal], [-1, C.red], [1.8, C.gold]]) b.box(1.3, 0.35, 1.3, c, { x, y: 0.35, z: 4.6, snow: 0.3 }).box(1.3, 1.3, 0.3, c, { x, y: 0.4, z: 3.9, rx: -0.2, snow: 0.3 });
  garland(b, [-5.4, 3.9, 9.9], [0, 3.9, 9.9], 0.5); garland(b, [0, 3.9, 9.9], [5.4, 3.9, 9.9], 0.5);
  b.pool(0, 2, 7, C.amber, 0.5, 0.05);
  b.pop();

  /* east wing: a low terrace so the plaza behind stays in view */
  b.box(10.4, 3.4, 17, STONE, { x: 16, y: 0.2, z: 2.5 }).box(11, 0.4, 17.6, STONE_DARK, { x: 16, y: 3.5, z: 2.5 });
  b.windows({ x: 16, y: 0.7, z: 11, w: 9, h: 2.5, cols: 5, rows: 1, rng, lit: 1, glow: 0.45, fillX: 0.86, fillY: 0.95 });
  b.windows({ x: 21.2, y: 0.7, z: 2.5, ry: Math.PI / 2, w: 15, h: 2.5, cols: 8, rows: 1, rng, lit: 0.8, glow: 0.45, fillX: 0.8, fillY: 0.95 });
  b.lights([10.9, 3.95, 11.4], [21.5, 3.95, 11.4], BULBS, { gap: 0.7, size: 0.7 }).lights([21.6, 3.95, 11.3], [21.6, 3.95, -6], BULBS, { gap: 0.7, size: 0.7 });
  // reading terrace on top: parasols, chairs and a string of lights
  ([[13.6, 7.6, C.red], [18.4, 6.2, C.teal], [14, 1.6, C.gold], [18.6, 0, C.red]] as const).forEach(([x, z, c], i) => {
    b.cone(1.75, 0.95, 8, c, { x, y: 6, z, snow: 0, glow: 0.2 }).cyl(0.08, 0.08, 2.3, 5, C.cream, { x, y: 3.9, z, snow: 0 }).cyl(0.85, 0.85, 0.12, 8, C.cream, { x, y: 4.8, z, snow: 0 });
    for (const u of [-1, 1]) b.box(0.6, 0.55, 0.6, C.wood, { x: x + u * 1.35, y: 3.9, z: z + 0.2, snow: 0.2 });
    b.pool(x, z, 3, C.amber, 0.4, 3.98).bulb(x, 5.9, z, WARM_BULBS[i % 3], 1.1, 0.2);
  });
  b.pool(16, 13.5, 7, C.amber, 0.4, 0.34, 4);

  /* a stack of enormous books by the door, dressed for the season */
  b.push(8.4, 0.3, 16.9);
  let y = 0;
  ([[4.6, 1, C.berry, 0.12], [4.1, 0.85, C.teal, -0.16], [3.7, 1.05, C.gold, 0.2], [3.1, 0.8, 0x5c55b0, -0.08]] as const).forEach(([w, h, c, ry]) => {
    b.push(0, y, 0, ry);
    b.box(w, 0.14, 3.1 * (w / 4.6), c, { snow: 0.6 }).box(w, 0.14, 3.1 * (w / 4.6), c, { y: h - 0.14 }).box(0.16, h, 3.1 * (w / 4.6), c, { x: -w / 2 + 0.08, snow: 0 });
    b.box(w - 0.35, h - 0.28, 2.8 * (w / 4.6), C.cream, { x: 0.08, y: 0.14, snow: 0 }).pop();
    y += h;
  });
  santaHat(b, 0, y, 0, 1.15);
  b.pop();
  lamp(b, -8.6, 16.4); lamp(b, 20.6, 14.2);
  oak(b, -18.6, 15.4, 0.55, rng, { wrapped: true, y: 0.3 });
  b.pop();
  streetGlow(ctx.add(b));

  ctx.solid(X - 5.4, Z + 0.6, 31, 27, roof);
  ctx.solid(X - 13.8, Z - 0.5, 12, 21, roof + 5);
  ctx.solid(X + 16, Z + 2.5, 11, 17.6, 3.9);
}
