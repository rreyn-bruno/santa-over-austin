import * as THREE from 'three';
import { Builder, type P } from '../../kit/Builder';
import { FONT_SIGN, fitText } from '../../kit/signs';
import { C, WARM_BULBS } from '../../core/palette';
import { bus } from '../../core/bus';
import { makeRng, type Rng } from '../../core/rng';
import { DELIVERIES, SITES } from '../layout';
import type { WorldCtx } from '../types';
import { oak, xmasTree } from '../props/trees';
import { garland, lamp, light } from '../props/street';

const LIME = 0xb7a88b, LIME_HI = 0xc8bb9f, LIME_LO = 0x8f836e, TILE = 0x8a4a34, ORANGE = 0xff7418, INK = 0x15171a, BRASS = 0xa07f42;
const AMBERS = [0xffc06a, 0xffd296, 0xffb058, 0xffc98a] as const;
const OW = [0xff8a34, 0xffe2b8] as const;
const ROCK: P = { mat: 'stone', snow: 0 }, LEDGE: P = { mat: 'stone', snow: 1 }, SMOOTH: P = { mat: 'plaster', snow: 0 };
/** The orange of the floodlights themselves, hottest at the fittings and fading up the stone. */
const ember = (h: number, k = 1): ((x: number, y: number, z: number) => number) => {
  const lo = new THREE.Color(0xe8742a), hi = new THREE.Color(0x7a3416), c = new THREE.Color();
  return (_x, y) => c.copy(lo).lerp(hi, Math.min(1, Math.max(0, y / h)) * k).getHex();
};
/** Soft light thrown on a wall that faces local +z. */
const wash = (b: Builder, x: number, y: number, z: number, r: number, color: number, k: number, ry = r) => {
  b.pushR(x, y, z, Math.PI / 2, 0, 0).pool(0, 0, r, color, k, 0.12, ry).pop();
};
/** Repeat fn for the four sides of a square tower. */
const sides = (b: Builder, fn: (i: number) => void) => { for (let i = 0; i < 4; i++) { b.push(0, 0, 0, (i * Math.PI) / 2); fn(i); b.pop(); } };

/** Windows light up in the shape of a Christmas tree, the way the Tower spells out a "1" on big nights. */
const PICTURE = [
  '...O...', '...G...', '..GGG..', '..GGG..', '.GGGGG.', '..GGG..', '.GGGGG.', 'GGGGGGG', '.GGGGG.', 'GGGGGGG', '...T...', '...T...',
];
const SHAFT = 5.6, DECK = 34, SLIM = 0.91;

function clock(b: Builder, y: number, z: number) {
  b.cyl(2.25, 2.25, 0.3, 32, BRASS, { y, z, rx: Math.PI / 2, snow: 0, mat: 'metal' }).cyl(1.92, 1.92, 0.12, 32, 0xffe3ba, { y, z: z + 0.27, rx: Math.PI / 2, glow: 0.27, snow: 0, mat: 'plain' });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, l = i % 3 ? 0.24 : 0.42; b.box(i % 3 ? 0.08 : 0.13, l, 0.05, 0x24140a, { x: Math.sin(a) * (1.72 - l), y: y + Math.cos(a) * (1.72 - l), z: z + 0.41, rz: -a, snow: 0, mat: 'plain' }); }
  // a few minutes to midnight
  b.rod([0.1, y - 0.32, z + 0.47], [-0.46, y + 1.45, z + 0.47], 0.06, INK, { snow: 0, sides: 4, r2: 0.03, mat: 'plain' }).rod([0.03, y - 0.24, z + 0.47], [-0.12, y + 0.95, z + 0.47], 0.09, INK, { snow: 0, sides: 4, r2: 0.05, mat: 'plain' });
}

function tower(b: Builder, rng: Rng) {
  const w = SHAFT * 2;
  b.box(w, DECK - 1, w, LIME, ROCK);
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(1.5, DECK - 1.6, 1.5, LIME_HI, { ...ROCK, x: s * (SHAFT - 0.45), z: t * (SHAFT - 0.45) });
  const rows = PICTURE.length, y0 = 17.4, dy = 1.255, dx = 1.18;
  sides(b, (i) => {
    // slim ribs between the window strips
    for (let c = 0; c <= 7; c++) b.box(0.24, 15.6, 0.3, LIME_HI, { ...SMOOTH, x: (c - 3.5) * dx, y: 17, z: SHAFT + 0.08 });
    // the picture is made the way the Tower really does it: blinds up and lamps on in the right offices
    for (let r = 0; r < rows; r++) for (let c = 0; c < 7; c++) {
      const k = PICTURE[r][c], x = (c - 3) * dx, y = y0 + (rows - 1 - r) * dy, z = SHAFT + 0.05;
      const red = k === 'G' && (r * 3 + c * 4) % 11 === 0, col = red ? 0xff6a3c : k === 'O' ? 0xfff0cc : k === 'T' ? 0xff9a4a : 0xffd08a;
      b.pane(0.84, 1.0, col, { x, y, z, glow: k === '.' ? 0 : k === 'O' ? 0.5 : k === 'T' ? 0.24 : rng.range(0.3, 0.42) });
    }
    if (i < 2) { light(b, 0, 29, SHAFT + 1.4, 5, ORANGE, 0.24); wash(b, 0, 30.5, SHAFT + 0.3, 6, ORANGE, 0.16, 5); }
  });
  // corbelled cornice and observation deck; everything above it is limestone floodlit burnt orange
  const HOT = 0xb98a62;
  b.box(w + 0.9, 0.5, w + 0.9, HOT, { ...ROCK, y: DECK - 1.4 }).box(w + 1.9, 0.9, w + 1.9, HOT, { ...LEDGE, y: DECK - 0.9 });
  sides(b, () => {
    for (let i = 0; i < 10; i++) b.box(0.4, 0.55, 0.5, HOT, { ...ROCK, x: -5.8 + i * 1.289, y: DECK - 1.45, z: SHAFT + 0.6 });
    b.box(w + 1.7, 0.18, 0.28, HOT, { ...LEDGE, y: DECK + 1, z: SHAFT + 0.75 });
    for (let i = 0; i < 9; i++) b.box(0.22, 1, 0.18, HOT, { ...SMOOTH, x: -5.9 + i * 1.47, y: DECK, z: SHAFT + 0.75 });
    b.box(0.9, 1.4, 0.9, HOT, { ...LEDGE, x: SHAFT + 0.7, y: DECK, z: SHAFT + 0.7 }).sphere(0.36, HOT, { x: SHAFT + 0.7, y: DECK + 1.72, z: SHAFT + 0.7, detail: 0, smooth: true, snow: 0.7 });
  });
  // clock stage
  b.box(9, 6.4, 9, ember(6.4), { y: DECK, glow: 0.2, mat: 'stone', snow: 0 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(1.3, 6.4, 1.3, ember(6.4, 0.85), { x: s * 4.2, y: DECK, z: t * 4.2, glow: 0.21, mat: 'stone', snow: 0 });
  sides(b, () => clock(b, DECK + 3.4, 4.55));
  b.box(10.4, 0.5, 10.4, HOT, { ...LEDGE, y: DECK + 6.4 }).box(9.4, 0.5, 9.4, HOT, { ...LEDGE, y: DECK + 6.9 });
  // columned belfry around the carillon
  const by = DECK + 7.4;
  b.box(4.6, 4.3, 4.6, 0x4a2414, { ...SMOOTH, y: by });
  sides(b, () => {
    b.windows({ y: by + 0.2, z: 2.3, w: 4, h: 3.7, cols: 3, rows: 1, rng, lit: 1, arch: true, fillX: 0.62, fillY: 0.95, glow: 0.4, colors: [0xffb45a] });
    for (let i = 0; i < 5; i++) b.cyl(0.3, 0.37, 4.1, 10, ember(4.1, 0.8), { x: -3.4 + i * 1.7, y: by, z: 3.4, glow: 0.21, snow: 0, smooth: true, mat: 'plaster' });
    for (const x of [-0.95, 0.95]) b.cyl(0.1, 0.4, 0.6, 9, BRASS, { x, y: by + 2.6, z: 2.75, snow: 0, smooth: true, mat: 'metal' });
  });
  b.box(8.6, 0.7, 8.6, HOT, { ...ROCK, y: by + 4.1 }).box(9.2, 0.25, 9.2, HOT, { ...LEDGE, y: by + 4.8 });
  // stepped tile pyramid, lantern and finial
  b.hip(8.4, 2.1, 8.4, 0.01, 0x9a4a26, { y: by + 5.05, snow: 0.8, mat: 'shingle' }).box(3.2, 1.5, 3.2, ember(1.5, 0.6), { y: by + 5.9, glow: 0.2, snow: 0, mat: 'stone' }).hip(3.8, 1.7, 3.8, 0.01, 0x9a4a26, { y: by + 7.4, snow: 0.7, mat: 'shingle' });
  b.rod([0, by + 8.9, 0], [0, by + 10.6, 0], 0.1, BRASS, { r2: 0.03, mat: 'metal', snow: 0 }).bulb(0, by + 10.6, 0, 0xffd9a0, 2.4, 0.2);
  // the floodlights: on the deck, on the clock cornice, under the belfry roof
  sides(b, () => { for (const x of [-3.4, 0, 3.4]) light(b, x, DECK + 1.6, 6.4, 3, ORANGE, 0.34); light(b, 0, by + 1.4, 4.9, 3.4, ORANGE, 0.34); light(b, 0, by + 5.6, 3.4, 3, ORANGE, 0.26); });
  for (const s of [-1, 1]) {
    b.lights([-5.2, DECK + 6.95, s * 5.25], [5.2, DECK + 6.95, s * 5.25], [0xffe0b0], { gap: 0.8, size: 0.45, twinkle: 0.2 });
    b.lights([s * 5.25, DECK + 6.95, -5.2], [s * 5.25, DECK + 6.95, 5.2], [0xffe0b0], { gap: 0.8, size: 0.45, twinkle: 0.2 });
  }
}

/** Limestone block with plinth, two window floors, cornice, bracketed eaves and a hipped tile roof. */
function hall(b: Builder, rng: Rng, w: number, d: number, h: number, cols: number, colsD: number, roof: number, ridge: number) {
  b.box(w + 1, 1, d + 1, LIME_LO, LEDGE).box(w, h - 1, d, LIME, { ...ROCK, y: 1 });
  b.box(w + 0.5, 0.3, d + 0.5, LIME_HI, { ...LEDGE, y: h * 0.52 }).box(w + 1.3, 0.45, d + 1.3, LIME_HI, { ...ROCK, y: h - 0.1 }).box(w + 1.9, 0.12, d + 1.9, 0x4a3a30, { y: h + 0.3, snow: 0, mat: 'wood' });
  b.hip(w + 1.9, roof, d + 1.9, ridge, TILE, { y: h + 0.4, snow: 0.85, mat: 'shingle' });
  const o = { rng, colors: AMBERS };
  for (const [ry, len, off, n] of [[0, w, d / 2, cols], [Math.PI / 2, d, w / 2, colsD], [-Math.PI / 2, d, w / 2, colsD]] as const) {
    if (!n) continue;
    b.push(0, 0, 0, ry);
    b.windows({ ...o, y: 1.5, z: off, w: len - 1, h: h * 0.52 - 1.9, cols: n, rows: 1, lit: 0.55, arch: true, fillX: 0.46, fillY: 0.86, glow: 0.33 });
    b.windows({ ...o, y: h * 0.52 + 0.5, z: off, w: len - 1, h: h * 0.48 - 1.2, cols: n, rows: 1, lit: 0.35, fillX: 0.4, fillY: 0.76, glow: 0.3 });
    if (ry >= 0) for (let i = 0; i < n; i++) b.box(((len - 1) / n) * 0.62, 0.12, 0.3, LIME_HI, { ...LEDGE, x: -(len - 1) / 2 + ((len - 1) / n) * (i + 0.5), y: h * 0.52 + 0.55, z: off + 0.1 });
    const m = Math.round(len / 1.1); if (ry >= 0) for (let i = 0; i <= m; i++) b.box(0.18, 0.24, 0.7, 0x4a3a30, { x: -len / 2 + (len * i) / m, y: h + 0.08, z: off + 0.6, snow: 0, mat: 'wood' });
    b.pop();
  }
}

function mainBuilding(b: Builder, rng: Rng) {
  for (const s of [-1, 1]) {
    b.push(s * 18.4, 0, -1); hall(b, rng, 14, 15, 9.6, 6, 6, 3, 5); b.pop();
    b.push(s * 27.6, 0, 1); hall(b, rng, 7.6, 21, 11, 3, 8, 3.2, 0.1); b.pop();
    b.box(1.2, 2.6, 1.2, LIME_LO, { ...ROCK, x: s * 15, y: 10.4, z: -4 }).box(1.5, 0.3, 1.5, LIME, { ...LEDGE, x: s * 15, y: 13, z: -4 });
    b.lights([s * 11.4, 9.75, 7.2], [s * 23.6, 9.75, 7.2], WARM_BULBS, { gap: 0.78, size: 0.48, twinkle: 0.2 });
    b.lights([s * 23.2, 11.15, 12.2], [s * 32, 11.15, 12.2], WARM_BULBS, { gap: 0.78, size: 0.48, twinkle: 0.2 });
    for (const [x, z] of [[14.5, 8.6], [21, 8.6], [27.6, 13.6]]) { light(b, s * x, 3.4, z, 3.6, 0xffb673, 0.28); b.box(0.5, 0.3, 0.4, INK, { x: s * x, z: z + 0.5, rx: -0.4, snow: 0, mat: 'plain' }).bulb(s * x, 0.4, z + 0.3, 0xffb673, 0.6, 0); }
  }
  // grand entrance block with an arcade of tall arches under the carved inscription
  const f = 9.5;
  b.box(23.4, 1.2, 21, LIME_LO, LEDGE).box(22.4, 12.6, 19, LIME, { ...ROCK, y: 1 });
  b.box(23.3, 0.6, 20, LIME_HI, { ...LEDGE, y: 13.6 }).box(22, 1, 18.6, LIME, { ...LEDGE, y: 14.2 }).box(22.8, 0.3, 19.4, LIME_HI, { ...LEDGE, y: 15.2 });
  for (let i = 0; i < 20; i++) b.box(0.42, 0.3, 0.3, LIME_HI, { ...SMOOTH, x: -11 + i * 1.158, y: 13.32, z: f + 0.15 });
  for (const x of [-9.4, 9.4]) for (const z of [-7.6, 7.6]) b.box(1.4, 1.4, 1.4, LIME_HI, { ...LEDGE, x, y: 15.4, z }).sphere(0.55, LIME, { x, y: 17.2, z, detail: 0, smooth: true, snow: 0.8 });
  b.box(20, 7.6, 0.2, 0x4a3f33, { ...SMOOTH, y: 2.6, z: f + 0.02 });
  b.windows({ y: 2.6, z: f + 0.12, w: 19.6, h: 6.9, cols: 7, rows: 1, rng, lit: 1, arch: true, fillX: 0.62, fillY: 0.96, glow: 0.4, colors: [0xffbd70, 0xffc98a] });
  for (let i = 0; i <= 7; i++) b.cyl(0.31, 0.38, 7, 12, LIME_HI, { ...SMOOTH, x: -9.8 + i * 2.8, y: 2.6, z: f + 0.5, smooth: true, mat: 'plain', glow: 0.17 }).box(0.95, 0.35, 0.95, LIME_HI, { ...ROCK, x: -9.8 + i * 2.8, y: 9.6, z: f + 0.45 });
  b.box(20.8, 0.5, 1.1, LIME_HI, { ...LEDGE, y: 9.95, z: f + 0.45 });
  for (const x of [-7, 0, 7]) light(b, x, 8.5, f + 3, 4.4, 0xffc58a, 0.28);
  b.sign('ut-truth', 19.6, 1.7, (g, w, h) => {
    // letters cut into the frieze: a lit lower lip, a dark upper edge
    g.fillStyle = '#b3a487'; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = 'YE SHALL KNOW THE TRUTH AND THE TRUTH SHALL MAKE YOU FREE';
    g.fillStyle = '#e6d9bc'; fitText(g, t, w / 2, h * 0.54 + 2, w * 0.95, 58, FONT_SIGN, '700'); g.fillStyle = '#3c2c1c'; fitText(g, t, w / 2, h * 0.54, w * 0.95, 58, FONT_SIGN, '700');
  }, { y: 11.2, z: f + 0.05, glow: 0.1 });
  for (let i = 0; i < 7; i++) garland(b, [-9.8 + i * 2.8, 10.1, f + 1.1], [-7 + i * 2.8, 10.1, f + 1.1], 0.5, OW);
  b.lights([-11.7, 13.9, f + 0.6], [11.7, 13.9, f + 0.6], WARM_BULBS, { gap: 0.78, size: 0.48, twinkle: 0.2 }).lights([11.75, 13.9, f + 0.5], [11.75, 13.9, -f], WARM_BULBS, { gap: 0.78, size: 0.48, twinkle: 0.2 });
  // terrace and broad steps down to the mall
  b.box(25, 2.4, 5, LIME_LO, { ...ROCK, z: f + 3 }).box(25.4, 0.25, 5.4, LIME_HI, { ...LEDGE, y: 2.35, z: f + 3 });
  for (let i = 0; i < 6; i++) b.box(13 + i * 0.5, 2.3 - i * 0.38, 0.85, i % 2 ? 0xa3967d : 0xad9f85, { z: f + 6 + i * 0.82, mat: 'stone', snow: 0.5 });
  for (const s of [-1, 1]) {
    b.box(1.3, 2.7, 5.4, LIME, { ...ROCK, x: s * 8.7, z: f + 7.8 }).box(1.7, 0.3, 5.8, LIME_HI, { ...LEDGE, x: s * 8.7, y: 2.7, z: f + 7.8 });
    b.box(3.2, 0.9, 0.3, LIME_HI, { ...LEDGE, x: s * 10.9, y: 2.6, z: f + 5.3 });
    xmasTree(b, s * 10.9, 2.6, f + 3, 6.4, { bulbs: OW, size: 0.7 });
    b.cyl(0.08, 0.18, 2, 8, INK, { x: s * 8.7, y: 3, z: f + 9.6, snow: 0, smooth: true, mat: 'plain' }).sphere(0.38, C.candle, { x: s * 8.7, y: 5.3, z: f + 9.6, glow: 0.5, smooth: true, mat: 'plain' }).halo(s * 8.7, 5.3, f + 9.6, C.amber, 5, 0.18); light(b, s * 8.7, 4.5, f + 10.4, 4, C.amber, 0.3);
  }
  b.pool(0, f + 2.4, 6, C.amber, 0.2, 2.75, 2).pool(0, f + 12, 6, C.amber, 0.2, 0.14, 3.4);
}

/** A well-read snowman: mortarboard, burnt-orange scarf and a stack of books. */
function graduate(b: Builder, x: number, z: number, ry: number) {
  const dot: P = { snow: 0, mat: 'plain' }, wool: P = { snow: 0, mat: 'cloth', smooth: true }, pack: P = { smooth: true, mat: 'plain' }, S = 0xc4cedd;
  b.push(x, 0, z, ry, 1.2);
  b.sphere(0.95, S, { ...pack, y: 0.72, sy: 0.88, sx: 1.04 }).sphere(0.68, S, { ...pack, x: -0.04, y: 1.9 }).sphere(0.47, S, { ...pack, y: 2.82 });
  b.cone(0.075, 0.5, 6, 0xc26a2c, { ...dot, y: 2.8, z: 0.42, rx: Math.PI / 2, smooth: true });
  for (const s of [-1, 1]) b.sphere(0.06, INK, { ...dot, x: s * 0.17, y: 2.98, z: 0.42, detail: 0 }).torus(0.14, 0.018, BRASS, { x: s * 0.17, y: 2.98, z: 0.47, segs: 14, sides: 3, snow: 0, mat: 'metal' }).rod([s * 0.6, 2.05, 0], [s * 1.35, 2.6, 0.15], 0.04, C.bark, { sides: 4, r2: 0.025, snow: 0.6 });
  b.torus(0.43, 0.11, 0xa8501c, { ...wool, y: 2.4, rx: Math.PI / 2, segs: 14 }).box(0.22, 0.9, 0.07, 0xa8501c, { x: 0.26, y: 1.55, z: 0.62, rx: -0.12, snow: 0, mat: 'cloth' });
  b.cyl(0.38, 0.42, 0.28, 12, INK, { ...wool, y: 3.14 }).box(1.2, 0.06, 1.2, INK, { y: 3.42, ry: 0.4, snow: 0.9, mat: 'cloth' }).rod([0, 3.5, 0], [0.62, 3.48, 0.3], 0.02, BRASS, dot).rod([0.62, 3.48, 0.3], [0.64, 3.05, 0.32], 0.035, BRASS, dot);
  [[0x6b2226, 0], [0x2b3f5c, 0.3], [0x8f7440, -0.2]].forEach(([c, r], i) => b.box(0.95 - i * 0.08, 0.24, 0.7, c, { x: 1.55, y: i * 0.25, z: 0.5, ry: r, snow: i === 2 ? 0.9 : 0, mat: 'cloth' }));
  b.pop();
}

export default function utTower(ctx: WorldCtx) {
  const s = SITES.utTower, rng = makeRng(1937), drop = DELIVERIES.find((d) => d.id === 'ut')!, cz = s.z - 6;
  const b = new Builder();
  b.push(s.x, 0, cz);
  mainBuilding(b, rng);
  b.push(0, 0, -3.6, 0, SLIM); tower(b, rng); b.pop();
  b.pop();

  // the south mall
  const front = cz + 20.3, pale = 0x9a9184, disc = (r0: number, r1: number, n = 32) => new THREE.RingGeometry(r0, r1, n, 1).rotateX(-Math.PI / 2);
  b.strip([[s.x, front - 0.3], [s.x, drop.z + 9]], 9, pale, { y: 0.06, snow: 0.45, mat: 'stone' });
  b.mesh(disc(0.05, 5.6), 0x9c8c78, { x: drop.x, y: 0.08, z: drop.z, snow: 0.15, mat: 'stone' }).mesh(disc(4.8, 5.6), 0x9a4c14, { x: drop.x, y: 0.1, z: drop.z, snow: 0.1, mat: 'stone' });
  // snowflake inlay on the landing plaza
  for (let i = 0; i < 6; i++) {
    b.push(drop.x, 0.1, drop.z, (i * Math.PI) / 3);
    b.box(0.34, 0.03, 4.2, 0xc2c0ba, { z: 2.1, snow: 0 });
    for (const [z, l] of [[1.9, 1.3], [3, 1]]) for (const k of [-1, 1]) b.push(0, 0, z, k * 0.85).box(0.28, 0.028, l, 0xc2c0ba, { z: l / 2, snow: 0 }).pop();
    b.pop();
  }
  b.pool(drop.x, drop.z, 6, 0xffa45a, 0.24);
  for (const k of [-1, 1]) {
    for (const [dx, z, sc] of [[13, -271.5, 1.1], [14, -260.5, 1], [24, -274, 1.2]] as const) { if (k > 0 && z > -262) continue; const x = s.x + k * dx; oak(b, x, z, sc, rng, { wrapped: dx < 20 || k > 0 }); ctx.solid(x, z, 6 * sc, 6 * sc, 7 * sc); }
    for (const z of [-277, -261.5]) lamp(b, s.x + k * 6.6, z, { h: 4.6 });
  }
  graduate(b, s.x + 9.6, -264.5, 0.2);
  b.pool(s.x + 9.8, -263, 2.6, C.amber, 0.24);
  for (const [dx, z, sc] of [[-31, -322, 1.3], [-17, -325, 1.2], [16, -325, 1.3], [31, -321, 1.1]] as const) { oak(b, s.x + dx, z, sc, rng); ctx.solid(s.x + dx, z, 7, 7, 8); }
  ctx.add(b);

  // victory lights: the whole shaft turns orange once the present lands
  const v = new Builder();
  v.push(s.x, 0, cz - 3.6, 0, SLIM);
  sides(v, (i) => { if (i < 2) { wash(v, 0, 24, SHAFT + 0.45, 9, ORANGE, 0.95, 14); wash(v, 0, 16, SHAFT + 0.5, 8, ORANGE, 0.7, 10); } });
  v.halo(0, DECK + 14, 0, ORANGE, 34, 0.3).pop();
  const lights = v.build({ actor: true });
  lights.visible = false;
  ctx.add(lights);
  let since = -1;
  bus.on('delivered', (e) => { if (e.id === 'ut') since = 0; });
  bus.on('reset', () => { since = -1; lights.visible = false; });
  ctx.onFrame((f) => {
    if (since < 0 || since > 2) return;
    since += f.dt;
    lights.visible = since > 0.9 || Math.floor(since * 9) % 2 === 1; // old floodlights stuttering on
  });

  ctx.solid(s.x, cz, 64, 22, 14); ctx.solid(s.x, cz + 2, 24, 22, 16);
  ctx.solid(s.x, cz - 3.6, 13, 13, 40); ctx.solid(s.x, cz - 3.6, 5, 5, 49);
}
