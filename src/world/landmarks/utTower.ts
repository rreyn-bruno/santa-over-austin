import * as THREE from 'three';
import { Builder, type Color } from '../../kit/Builder';
import { FONT_SIGN, fitText } from '../../kit/signs';
import { C, WARM_BULBS } from '../../core/palette';
import { bus } from '../../core/bus';
import { makeRng, type Rng } from '../../core/rng';
import { DELIVERIES, SITES } from '../layout';
import type { WorldCtx } from '../types';
import { oak, xmasTree } from '../props/trees';
import { garland, lamp } from '../props/street';

const LIME = 0xe8d2a8, LIME_HI = 0xffecc4, LIME_LO = 0xb99f84, TILE = 0xd05a30, ORANGE = 0xff7418;
const AMBERS = [0xffc06a, 0xffcf8c, 0xffb050] as const;
const OW = [0xff7a1c, 0xfff1dc] as const;
const mixer = () => {
  const a = new THREE.Color(), c = new THREE.Color();
  return (lo: number, hi: number, h: number): Color => (_x, y) => a.setHex(lo).lerp(c.setHex(hi), Math.min(1, Math.max(0, y / h))).getHex();
};
const fade = mixer();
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
  b.cyl(2.25, 2.25, 0.3, 24, C.gold, { y, z, rx: Math.PI / 2, glow: 0.3, snow: 0 }).cyl(1.92, 1.92, 0.12, 24, 0xffe2b0, { y, z: z + 0.27, rx: Math.PI / 2, glow: 0.3, snow: 0 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; b.box(0.14, i % 3 ? 0.26 : 0.46, 0.06, 0x5a2408, { x: Math.sin(a) * 1.6 - Math.sin(a) * (i % 3 ? 0 : 0.1), y: y + Math.cos(a) * 1.6 - 0.12, z: z + 0.42, snow: 0 }); }
  // a few minutes to midnight
  b.rod([0, y, z + 0.47], [-0.46, y + 1.45, z + 0.47], 0.08, 0x2c1206, { snow: 0, sides: 4 }).rod([0, y, z + 0.47], [-0.12, y + 0.95, z + 0.47], 0.12, 0x2c1206, { snow: 0, sides: 4 });
}

function tower(b: Builder, rng: Rng) {
  const w = SHAFT * 2;
  b.box(w, DECK - 1, w, fade(LIME, 0xd9b48e, DECK), { glow: 0.13 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(1.5, DECK - 1.6, 1.5, fade(LIME_HI, 0xe3bd94, DECK), { x: s * (SHAFT - 0.45), z: t * (SHAFT - 0.45), glow: 0.14 });
  const rows = PICTURE.length, y0 = 17.4, dy = 1.255, dx = 1.18;
  sides(b, (i) => {
    // slim ribs between the window strips
    for (let c = 0; c <= 7; c++) b.box(0.26, 15.6, 0.3, fade(LIME_HI, 0xe9c49b, 16), { x: (c - 3.5) * dx, y: 17, z: SHAFT + 0.08, glow: 0.14, snow: 0 });
    for (let r = 0; r < rows; r++) for (let c = 0; c < 7; c++) {
      const k = PICTURE[r][c], on = k !== '.', col = k === 'O' ? 0xffe28a : k === 'T' ? 0xff9a4a : k === 'G' ? ((r * 3 + c * 4) % 11 === 0 ? 0xff3a2e : 0x2fce6a) : rng.chance(0.08) ? 0xffb65c : 0x453c63;
      const lit = on || col === 0xffb65c;
      b.box(0.78, 0.98, 0.1, col, { x: (c - 3) * dx, y: y0 + (rows - 1 - r) * dy, z: SHAFT + 0.05, glow: k === 'O' ? 0.95 : lit ? 0.55 : 0, snow: 0 });
    }
    if (i < 2) wash(b, 0, 30, SHAFT + 0.3, 7, ORANGE, 0.3, 7);
  });
  // corbelled cornice and observation deck, everything above it floodlit burnt orange
  b.box(w + 0.9, 0.5, w + 0.9, 0xeeaa78, { y: DECK - 1.4, glow: 0.16 }).box(w + 1.9, 0.9, w + 1.9, 0xf08a4a, { y: DECK - 0.9, glow: 0.22 });
  sides(b, () => {
    b.box(w + 1.7, 0.2, 0.25, 0xff9150, { y: DECK + 1, z: SHAFT + 0.75, glow: 0.16 });
    for (let i = 0; i < 12; i++) b.box(0.25, 1, 0.2, 0xf98040, { x: -5.9 + i * 1.07, y: DECK, z: SHAFT + 0.75, glow: 0.2, snow: 0 });
    b.box(0.9, 1.5, 0.9, 0xf98040, { x: SHAFT + 0.7, y: DECK, z: SHAFT + 0.7, glow: 0.2 }).sphere(0.42, 0xffb878, { x: SHAFT + 0.7, y: DECK + 1.9, z: SHAFT + 0.7, detail: 0, glow: 0.3 });
  });
  const L = (h: number) => fade(0xff6510, 0xc84204, h);
  // clock stage
  b.box(9, 6.4, 9, L(6.4), { y: DECK, glow: 0.38 });
  for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(1.3, 6.4, 1.3, L(6.4), { x: s * 4.2, y: DECK, z: t * 4.2, glow: 0.46 });
  sides(b, () => clock(b, DECK + 3.4, 4.55));
  b.box(10.4, 0.6, 10.4, 0xff7d2e, { y: DECK + 6.4, glow: 0.28, snow: 0.8 }).box(9.4, 0.5, 9.4, 0xe8600f, { y: DECK + 7, glow: 0.3, snow: 0.8 });
  // columned belfry around the carillon
  const by = DECK + 7.5;
  b.box(4.6, 4.2, 4.6, 0x8a3208, { y: by, glow: 0.3, snow: 0 });
  sides(b, () => {
    b.windows({ y: by + 0.2, z: 2.3, w: 4, h: 3.7, cols: 3, rows: 1, rng, lit: 1, arch: true, fillX: 0.62, fillY: 0.95, glow: 0.62, colors: [0xffc46a] });
    for (let i = 0; i < 5; i++) b.cyl(0.32, 0.38, 4.1, 7, L(4.1), { x: -3.4 + i * 1.7, y: by, z: 3.4, glow: 0.46, snow: 0 });
    for (const x of [-0.95, 0.95]) b.cone(0.42, 0.6, 7, C.gold, { x, y: by + 2.6, z: 2.75, glow: 0.35, snow: 0 });
  });
  b.box(8.6, 0.7, 8.6, 0xff7d2e, { y: by + 4.1, glow: 0.3, snow: 0.8 }).box(9.2, 0.25, 9.2, 0xff9a5a, { y: by + 4.8, glow: 0.25 });
  // stepped tile pyramid, lantern and finial
  b.hip(8.4, 2.1, 8.4, 0.01, 0xd2531c, { y: by + 5.05, glow: 0.2, snow: 0.35 }).box(3.2, 1.5, 3.2, 0xff7420, { y: by + 5.9, glow: 0.34, snow: 0.3 }).hip(3.8, 1.7, 3.8, 0.01, 0xd2531c, { y: by + 7.4, glow: 0.24, snow: 0.3 });
  b.rod([0, by + 8.9, 0], [0, by + 10.6, 0], 0.13, C.gold, { r2: 0.04, glow: 0.4 }).bulb(0, by + 10.6, 0, 0xffd9a0, 3.4, 0.25);
  for (const s of [-1, 1]) {
    b.lights([-5.2, DECK + 6.75, s * 5.25], [5.2, DECK + 6.75, s * 5.25], [0xffe0b0], { gap: 0.8, size: 0.75 });
    b.lights([s * 5.25, DECK + 6.75, -5.2], [s * 5.25, DECK + 6.75, 5.2], [0xffe0b0], { gap: 0.8, size: 0.75 });
  }
}

/** Limestone block with plinth, two window floors, cornice and hipped tile roof. */
function hall(b: Builder, rng: Rng, w: number, d: number, h: number, cols: number, colsD: number, roof: number, ridge: number) {
  b.box(w + 1, 1, d + 1, LIME_LO, { glow: 0.06, snow: 1 }).box(w, h - 1, d, fade(LIME_HI, 0xcbb497, h), { y: 1, glow: 0.14 });
  b.box(w + 0.5, 0.3, d + 0.5, LIME_HI, { y: h * 0.52, glow: 0.08, snow: 1 }).box(w + 1.3, 0.55, d + 1.3, LIME_HI, { y: h - 0.2, glow: 0.12, snow: 1 });
  b.hip(w + 1.9, roof, d + 1.9, ridge, TILE, { y: h + 0.35, snow: 0.26, glow: 0.07 });
  const o = { rng, colors: AMBERS, dark: 0x4a4068 };
  for (const [ry, len, off, n] of [[0, w, d / 2, cols], [Math.PI / 2, d, w / 2, colsD], [-Math.PI / 2, d, w / 2, colsD]] as const) {
    if (!n) continue;
    b.push(0, 0, 0, ry);
    b.windows({ ...o, y: 1.5, z: off, w: len - 1, h: h * 0.52 - 1.9, cols: n, rows: 1, lit: 0.8, arch: true, fillX: 0.46, fillY: 0.86, glow: 0.5 });
    b.windows({ ...o, y: h * 0.52 + 0.5, z: off, w: len - 1, h: h * 0.48 - 1.2, cols: n, rows: 1, lit: 0.6, fillX: 0.4, fillY: 0.76, glow: 0.45 });
    b.pop();
  }
}

function mainBuilding(b: Builder, rng: Rng) {
  for (const s of [-1, 1]) {
    b.push(s * 18.4, 0, -1); hall(b, rng, 14, 15, 9.6, 6, 6, 3, 5); b.pop();
    b.push(s * 27.6, 0, 1); hall(b, rng, 7.6, 21, 11, 3, 8, 3.2, 0.1); b.pop();
    b.box(1.2, 2.6, 1.2, LIME_LO, { x: s * 15, y: 10.4, z: -4 }).box(1.5, 0.3, 1.5, LIME, { x: s * 15, y: 13, z: -4 });
    b.lights([s * 11.4, 9.75, 7.2], [s * 23.6, 9.75, 7.2], WARM_BULBS, { gap: 0.8, size: 0.75 });
    b.lights([s * 23.2, 11.15, 12.2], [s * 32, 11.15, 12.2], WARM_BULBS, { gap: 0.8, size: 0.75 });
    wash(b, s * 18, 3.4, 6.7, 6.5, 0xffa14a, 0.34, 5); wash(b, s * 27.6, 3.6, 11.7, 5, 0xffa14a, 0.36, 6);
    b.pool(s * 19, 9.5, 8, C.amber, 0.38, 0.14, 5).pool(s * 27.6, 14.5, 6, C.amber, 0.42);
  }
  // grand entrance block with an arcade of tall arches under the carved inscription
  const f = 9.5;
  b.box(23.4, 1.2, 21, LIME_LO, { z: 0, glow: 0.07 }).box(22.4, 12.6, 19, fade(LIME_HI, 0xd6bd9b, 13), { y: 1, glow: 0.15 });
  b.box(23.3, 0.6, 20, LIME_HI, { y: 13.6, glow: 0.12, snow: 1 }).box(22, 1, 18.6, LIME, { y: 14.2, glow: 0.08, snow: 1 }).box(22.8, 0.3, 19.4, LIME_HI, { y: 15.2, glow: 0.08, snow: 1 });
  for (const x of [-9.4, 9.4]) for (const z of [-7.6, 7.6]) b.box(1.4, 1.4, 1.4, LIME_HI, { x, y: 15.4, z, glow: 0.08, snow: 1 }).sphere(0.6, LIME, { x, y: 17.2, z, detail: 0, glow: 0.08, snow: 1 });
  b.box(20, 7.6, 0.2, 0xffd79a, { y: 2.6, z: f + 0.02, glow: 0.24, snow: 0 });
  b.windows({ y: 2.6, z: f + 0.12, w: 19.6, h: 6.9, cols: 7, rows: 1, rng, lit: 1, arch: true, fillX: 0.62, fillY: 0.96, glow: 0.6, colors: [0xffb65c, 0xffc06a] });
  for (let i = 0; i <= 7; i++) b.cyl(0.32, 0.38, 7, 7, fade(LIME_HI, LIME, 7), { x: -9.8 + i * 2.8, y: 2.6, z: f + 0.5, glow: 0.18, snow: 0 }).box(0.95, 0.35, 0.95, LIME_HI, { x: -9.8 + i * 2.8, y: 9.6, z: f + 0.45, glow: 0.1, snow: 0 });
  b.box(20.8, 0.5, 1.1, LIME_HI, { y: 9.95, z: f + 0.45, glow: 0.1, snow: 1 });
  b.sign('ut-truth', 19.6, 1.7, (g, w, h) => {
    g.fillStyle = '#e2cda6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6b3d1d'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, 'YE SHALL KNOW THE TRUTH AND THE TRUTH SHALL MAKE YOU FREE', w / 2, h * 0.54, w * 0.95, 58, FONT_SIGN, '700');
  }, { y: 11.2, z: f + 0.05, glow: 0.32 });
  for (let i = 0; i < 7; i++) garland(b, [-9.8 + i * 2.8, 10.1, f + 1.1], [-7 + i * 2.8, 10.1, f + 1.1], 0.5, OW);
  b.lights([-11.7, 13.9, f + 0.6], [11.7, 13.9, f + 0.6], WARM_BULBS, { gap: 0.75, size: 0.8 }).lights([11.75, 13.9, f + 0.5], [11.75, 13.9, -f], WARM_BULBS, { gap: 0.75, size: 0.8 });
  // terrace and broad steps down to the mall
  b.box(25, 2.4, 5, LIME_LO, { z: f + 3, glow: 0.08 }).box(25.4, 0.25, 5.4, LIME_HI, { y: 2.35, z: f + 3, glow: 0.06 });
  for (let i = 0; i < 6; i++) b.box(13 + i * 0.5, 2.3 - i * 0.38, 0.85, i % 2 ? LIME : LIME_HI, { z: f + 6 + i * 0.82, glow: 0.05 });
  for (const s of [-1, 1]) {
    b.box(1.3, 2.7, 5.4, LIME, { x: s * 8.7, z: f + 7.8, glow: 0.1 }).box(1.7, 0.3, 5.8, LIME_HI, { x: s * 8.7, y: 2.7, z: f + 7.8, glow: 0.06, snow: 1 });
    b.box(3.2, 0.9, 0.3, LIME_HI, { x: s * 10.9, y: 2.6, z: f + 5.3, glow: 0.08 });
    xmasTree(b, s * 10.9, 2.6, f + 3, 6.4, { bulbs: OW, size: 0.85 });
    b.cyl(0.1, 0.18, 2, 6, C.ink, { x: s * 8.7, y: 3, z: f + 9.6, snow: 0 }).sphere(0.5, C.candle, { x: s * 8.7, y: 5.3, z: f + 9.6, glow: 0.95 }).halo(s * 8.7, 5.3, f + 9.6, C.amber, 7, 0.32);
  }
  b.pool(0, f + 3, 11, C.amber, 0.4, 2.75, 3.4).pool(0, f + 12, 11, C.amber, 0.42, 0.14, 6);
}

/** A well-read snowman: mortarboard, burnt-orange scarf and a stack of books. */
function graduate(b: Builder, x: number, z: number, ry: number) {
  const dot = { snow: 0 } as const;
  b.push(x, 0, z, ry, 1.2);
  b.sphere(0.95, C.snow, { y: 0.75, smooth: true }).sphere(0.68, C.snow, { y: 1.95, smooth: true }).sphere(0.48, C.snow, { y: 2.9, smooth: true });
  b.cone(0.1, 0.55, 5, 0xff8a3c, { y: 2.88, z: 0.42, rx: Math.PI / 2, ...dot });
  for (const s of [-1, 1]) b.sphere(0.07, C.ink, { x: s * 0.17, y: 3.06, z: 0.42, detail: 0, ...dot }).torus(0.15, 0.025, C.gold, { x: s * 0.18, y: 3.06, z: 0.47, segs: 10, sides: 3, ...dot }).rod([s * 0.6, 2.05, 0], [s * 1.35, 2.6, 0.15], 0.05, C.bark, { sides: 4, ...dot });
  b.torus(0.46, 0.13, 0xe86a14, { y: 2.46, rx: Math.PI / 2, segs: 12, glow: 0.12, ...dot }).box(0.24, 0.95, 0.1, 0xe86a14, { x: 0.26, y: 1.55, z: 0.62, rx: -0.12, glow: 0.12, ...dot });
  b.cyl(0.4, 0.44, 0.3, 8, C.ink, { y: 3.22, ...dot }).box(1.25, 0.09, 1.25, C.ink, { y: 3.5, ry: 0.4, snow: 0.35 }).rod([0, 3.62, 0], [0.62, 3.6, 0.3], 0.03, C.gold, dot).rod([0.62, 3.6, 0.3], [0.64, 3.15, 0.32], 0.05, C.gold, { glow: 0.2, ...dot });
  [[0xc0392b, 0], [0x3a7bd5, 0.3], [0xf0c14b, -0.2]].forEach(([c, r], i) => b.box(0.95 - i * 0.08, 0.24, 0.7, c, { x: 1.55, y: i * 0.25, z: 0.5, ry: r, snow: i === 2 ? 0.6 : 0 }));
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
  const front = cz + 20.3, pale = 0xefdcc8, disc = (r0: number, r1: number, n = 32) => new THREE.RingGeometry(r0, r1, n, 1).rotateX(-Math.PI / 2);
  b.strip([[s.x, front - 0.3], [s.x, drop.z + 9]], 9, pale, { y: 0.06, snow: 0.12 });
  b.mesh(disc(0.05, 5.6), 0xe9cdb0, { x: drop.x, y: 0.08, z: drop.z, snow: 0 }).mesh(disc(4.8, 5.6), C.burntOrange, { x: drop.x, y: 0.1, z: drop.z, snow: 0, glow: 0.12 });
  // snowflake inlay on the landing plaza
  for (let i = 0; i < 6; i++) {
    b.push(drop.x, 0.1, drop.z, (i * Math.PI) / 3);
    b.box(0.34, 0.03, 4.2, 0xffffff, { z: 2.1, snow: 0, glow: 0.1 });
    for (const [z, l] of [[1.9, 1.3], [3, 1]]) for (const k of [-1, 1]) b.push(0, 0, z, k * 0.85).box(0.28, 0.028, l, 0xffffff, { z: l / 2, snow: 0, glow: 0.1 }).pop();
    b.pop();
  }
  b.pool(drop.x, drop.z, 9, ORANGE, 0.34);
  for (const k of [-1, 1]) {
    for (const [dx, z, sc] of [[13, -271.5, 1.1], [14, -260.5, 1], [24, -274, 1.2]] as const) { if (k > 0 && z > -262) continue; const x = s.x + k * dx; oak(b, x, z, sc, rng, { wrapped: dx < 20 || k > 0 }); ctx.solid(x, z, 6 * sc, 6 * sc, 7 * sc); }
    for (const z of [-277, -261.5]) lamp(b, s.x + k * 6.6, z, { h: 4.6 });
  }
  graduate(b, s.x + 9.6, -264.5, 0.2);
  b.pool(s.x + 9.8, -263.5, 4, C.amber, 0.3);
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
