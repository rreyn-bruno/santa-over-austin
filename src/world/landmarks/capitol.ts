import * as THREE from 'three';
import { Builder, type Color, type P } from '../../kit/Builder';
import { C, WARM_BULBS } from '../../core/palette';
import { makeRng } from '../../core/rng';
import { DELIVERIES, SITES } from '../layout';
import type { WorldCtx } from '../types';
import { agave, oak, xmasTree } from '../props/trees';
import { garland, gift, lamp, light, snowman } from '../props/street';

/* sunset-red granite; the warmth comes from the floodlights at its foot */
const STONE = 0xb98c75, BASE = 0x94705f, TRIM = 0xc8a88f, DOME = 0xa67662, SLATE = 0x3c424a, FLOOD = 0xffb673, INK = 0x15171a;
const GOLDEN = [0xffc06a, 0xffd296, 0xffb058, 0xffc98a] as const;
const ROCK: P = { mat: 'stone', snow: 0 }, LEDGE: P = { mat: 'stone', snow: 1 }, GILT: P = { mat: 'metal', snow: 0 };
const star5 = (R: number, r = R * 0.42): [number, number][] => Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r : R;
  return [Math.cos(a) * q, Math.sin(a) * q];
});
/** Turned solid from a [radius, y] profile. */
function lathe(b: Builder, prof: [number, number][], sides: number, color: Color, p: P = {}) {
  const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), sides);
  b.mesh(g, color, p); g.dispose();
}
/** Evergreen wreath with a cloth bow, big enough to read from the sleigh. */
function bigWreath(b: Builder, x: number, y: number, z: number, r: number) {
  b.push(x, y, z).torus(r, r * 0.25, C.pine, { segs: 14, sides: 5, snow: 0.8, mat: 'needles', smooth: true });
  for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.3; if (i !== 8) b.bulb(Math.cos(a) * r, Math.sin(a) * r, r * 0.3, WARM_BULBS[i % 3], 0.42, 0.3); }
  const silk: P = { mat: 'cloth', snow: 0 };
  for (const s of [-1, 1]) b.cone(r * 0.2, r * 0.55, 6, C.red, { ...silk, x: s * r * 0.42, y: -r * 0.92, z: r * 0.26, rz: (s * Math.PI) / 2, sz: 0.55, smooth: true }).box(r * 0.17, r * 0.8, r * 0.05, C.berry, { ...silk, x: s * r * 0.18, y: -r * 1.75, z: r * 0.26, rz: s * 0.2 });
  b.pop();
}
/** Run fn at n evenly spaced stations on a circle, in a frame whose +z points outward. */
function around(b: Builder, n: number, r: number, y: number, fn: (i: number) => void, off = 0) {
  for (let i = 0; i < n; i++) { const a = ((i + off) / n) * Math.PI * 2; b.push(Math.sin(a) * r, y, Math.cos(a) * r, a); fn(i); b.pop(); }
}

const H1 = 3.4, H2 = 12.6; // top of the rusticated base, top of the walls

/** Granite block: battered base, string course, walls, cornice, parapet. Origin at its floor centre. */
function block(b: Builder, w: number, d: number, h = H2) {
  b.box(w + 1.2, 0.7, d + 1.2, BASE, LEDGE).box(w + 0.5, H1 - 0.7, d + 0.5, BASE, { ...ROCK, y: 0.7 });
  b.box(w + 0.9, 0.35, d + 0.9, TRIM, { ...LEDGE, y: H1 }).box(w, h - H1, d, STONE, { ...ROCK, y: H1 });
  b.box(w + 0.5, 0.3, d + 0.5, TRIM, { ...LEDGE, y: H1 + (h - H1) * 0.53 });
  b.box(w + 0.7, 0.4, d + 0.7, STONE, { ...ROCK, y: h - 0.1 }).box(w + 1.7, 0.45, d + 1.7, TRIM, { ...LEDGE, y: h + 0.3 });
}
/** One facade: base windows, two floors of tall arched windows with sills and pilasters between bays, dentils under the cornice. */
function facade(b: Builder, w: number, cols: number, rng: ReturnType<typeof makeRng>, z: number, ry: number, h = H2, detail = true) {
  const floor = (h - H1) * 0.53, cw = w / cols;
  b.push(0, 0, 0, ry);
  const o = { z, w, cols, rng, colors: GOLDEN };
  b.windows({ ...o, y: 0.9, h: 2.2, rows: 1, lit: 0.3, fillX: 0.4, fillY: 0.7, glow: 0.3, z: z + 0.26 });
  b.windows({ ...o, y: H1 + 0.5, h: floor - 0.6, rows: 1, lit: 0.7, fillX: 0.44, fillY: 0.84, arch: true, glow: 0.36 });
  b.windows({ ...o, y: H1 + floor + 0.3, h: h - H1 - floor - 0.6, rows: 1, lit: 0.5, fillX: 0.4, fillY: 0.8, arch: true, glow: 0.33 });
  if (detail) {
    for (let i = 0; i <= cols; i++) b.box(0.42, h - H1 - 0.4, 0.26, TRIM, { ...ROCK, mat: 'plaster', x: -w / 2 + i * cw * 0.996 + (i ? 0 : 0.1), y: H1 + 0.35, z: z + 0.1 });
    for (let i = 0; i < cols; i++) b.box(cw * 0.6, 0.14, 0.34, TRIM, { ...LEDGE, x: -w / 2 + cw * (i + 0.5), y: H1 + 0.62, z: z + 0.12 });
    const n = Math.round(w / 1.05); for (let i = 0; i < n; i++) b.box(0.34, 0.28, 0.3, TRIM, { ...ROCK, x: -w / 2 + (w / n) * (i + 0.5), y: h + 0.02, z: z + 0.5 });
  }
  b.pop();
}
/** Open balustrade around a roof edge. */
function parapet(b: Builder, w: number, d: number, y: number) {
  b.push(0, y, 0);
  for (const s of [-1, 1]) {
    b.box(w, 0.2, 0.28, TRIM, { ...LEDGE, y: 0.75, z: (s * d) / 2 }).box(0.28, 0.2, d, TRIM, { ...LEDGE, y: 0.75, x: (s * w) / 2 });
    for (const [n, len, along] of [[Math.round(w / 1.9), w, true], [Math.round(d / 1.9), d, false]] as const) for (let i = 0; i <= n; i++) {
      const u = -len / 2 + (i / n) * len;
      b.box(0.2, 0.78, 0.2, STONE, along ? { x: u, z: (s * d) / 2, snow: 0 } : { x: (s * w) / 2, z: u, snow: 0 });
    }
    for (const t of [-1, 1]) b.box(0.7, 1.25, 0.7, STONE, { x: (s * w) / 2, z: (t * d) / 2 }).cone(0.32, 0.8, 5, TRIM, { x: (s * w) / 2, y: 1.25, z: (t * d) / 2 });
  }
  b.pop();
}
/** Classical column with base and capital. */
function column(b: Builder, x: number, y: number, z: number, h: number, r: number, sides = 12) {
  b.box(r * 2.7, r * 0.7, r * 2.7, TRIM, { ...ROCK, x, y, z }).cyl(r * 0.84, r, h - r * 1.5, sides, TRIM, { x, y: y + r * 0.7, z, snow: 0, smooth: true, mat: 'plain', glow: 0.18 });
  b.box(r * 2.9, r * 0.8, r * 2.9, TRIM, { x, y: y + h - r * 0.8, z, snow: 0 });
}
/** Triangular pediment facing +z with a carved star. */
function pediment(b: Builder, w: number, h: number, d: number, y: number, z: number, starR: number) {
  b.gable(d, h, w, SLATE, { mat: 'metal', ry: Math.PI / 2, y: y + 0.12, z: z - 0.7 });
  b.extrude([[-w / 2, 0], [w / 2, 0], [0, h]], 0.3, STONE, { ...ROCK, y, z: z + d / 2 - 0.4 });
  const L = Math.hypot(w / 2, h), a = Math.atan2(h, w / 2);
  for (const s of [-1, 1]) b.box(L + 0.5, 0.36, 0.8, TRIM, { x: (s * w) / 4, y: y + h / 2 - 0.05, z: z + d / 2, rz: -s * a, ...LEDGE });
  if (starR) b.extrude(star5(starR), 0.25, 0xb08a48, { y: y + h * 0.36, z: z + d / 2 - 0.15, ...GILT });
}

function dome(b: Builder) {
  const N = 24;
  // square rotunda base with corner turrets, then the drum
  b.box(17.4, 4.6, 17.4, STONE, { ...ROCK, y: H2 }).box(18.4, 0.45, 18.4, TRIM, { ...LEDGE, y: 17.2 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl(1.1, 1.25, 1.7, 12, STONE, { ...ROCK, x: sx * 7.8, y: 17.6, z: sz * 7.8 }).dome(1.15, DOME, { x: sx * 7.8, y: 19.3, z: sz * 7.8, sides: 12, rings: 4, sy: 1.1, smooth: true, snow: 0.8 });
  lathe(b, [[8.5, 17.6], [8.5, 18.7], [8.15, 18.7], [8.15, 19.2], [6.3, 19.2]], N, TRIM, LEDGE);
  // colonnaded drum: a wall lit by lamps behind a ring of columns
  lathe(b, [[6.35, 19.2], [6.35, 24.9]], N, (_x, y) => (y < 20 ? 0xd9a077 : 0x7a5240), { glow: 0.17, snow: 0, smooth: true });
  around(b, 24, 7.55, 19.2, () => { b.cyl(0.28, 0.35, 5.4, 6, TRIM, { snow: 0, smooth: true, mat: 'plain', glow: 0.17 }).box(0.8, 0.3, 0.8, TRIM, { y: 5.35, snow: 0 }); }, 0.5);
  around(b, 24, 6.35, 19.8, (i) => { b.windows({ w: 1.5, h: 4.4, cols: 1, rows: 1, rng: makeRng(i + 3), lit: 1, arch: true, fillX: 0.56, fillY: 0.84, glow: 0.38, colors: GOLDEN }); });
  lathe(b, [[7.9, 24.8], [8.35, 25.1], [8.35, 25.75], [8, 25.75], [6.4, 26.1]], N, TRIM, LEDGE);
  around(b, 24, 7.95, 25.75, (i) => { if (i % 2) b.box(0.2, 0.75, 0.2, STONE, ROCK); b.box(1.95, 0.18, 0.24, TRIM, { ...LEDGE, y: 0.75 }); });
  // attic tier with round-headed windows and pilasters
  lathe(b, [[6.25, 25.8], [6.05, 29], [6.5, 29.2], [6.65, 29.75], [6.2, 29.75]], N, (_x, y) => (y > 29.1 ? TRIM : STONE), LEDGE);
  around(b, 16, 6.12, 26.3, (i) => { b.windows({ w: 1.6, h: 2.5, cols: 1, rows: 1, rng: makeRng(i + 60), lit: 0.8, arch: true, fillX: 0.5, fillY: 0.88, glow: 0.33, colors: GOLDEN, z: 0.05 }); });
  around(b, 16, 6.2, 26, () => { b.box(0.4, 3, 0.3, TRIM, { snow: 0 }); }, 0.5);
  // tall ribbed dome of painted iron: smooth panels, standing ribs, snow lying near the crown
  const prof: [number, number][] = Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = t * 1.31; return [6.15 * Math.cos(a), 29.7 + Math.sin(a) * 7.9]; });
  lathe(b, prof, N, (_x, y) => { const k = Math.min(1, Math.max(0, (y - 29.7) / 7.6)); return new THREE.Color(0xcf8f6c).lerp(new THREE.Color(0x6e4a42), k).getHex(); }, { glow: 0.16, snow: 0.7, smooth: true, mat: 'plaster' });
  around(b, 16, 0, 0, () => { for (let k = 0; k < 12; k += 3) b.rod([0, prof[k][1], prof[k][0] + 0.04], [0, prof[k + 3][1], prof[k + 3][0] + 0.04], 0.13, TRIM, { sides: 3, snow: 0.7, smooth: true }); }, 0.5);
  around(b, 8, 6.05, 31.2, () => { b.cyl(0.62, 0.62, 0.7, 10, TRIM, { rx: Math.PI / 2, z: -0.45, snow: 0.8 }).cyl(0.38, 0.38, 0.1, 8, GOLDEN[1], { rx: Math.PI / 2, z: 0.22, glow: 0.34, snow: 0, mat: 'plain' }); });
  // lantern
  lathe(b, [[2.1, 37.1], [2.35, 37.3], [2.35, 37.7], [1.2, 37.75]], 16, TRIM, LEDGE);
  b.cyl(1.0, 1.0, 2.5, 12, (_x, y) => (y < 1 ? 0xffd9a0 : 0xd98a48), { y: 37.7, glow: 0.42, snow: 0, mat: 'plain', smooth: true });
  around(b, 8, 1.5, 37.7, () => { b.cyl(0.13, 0.16, 2.4, 6, TRIM, { snow: 0, smooth: true }); }, 0.5);
  lathe(b, [[1.85, 40.05], [1.95, 40.4], [1.5, 40.45], [1.25, 41.1], [0.55, 41.7], [0.45, 42]], 14, DOME, { snow: 0.8, smooth: true });
  b.halo(0, 39, 0, C.candle, 7, 0.18);
  goddess(b, 42);
  // strings of warm bulbs on the two great cornices
  for (const [r, y, n] of [[8.45, 25.3, 60], [6.7, 29.5, 44]]) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; b.bulb(Math.sin(a) * r, y, Math.cos(a) * r, WARM_BULBS[i % 3], 0.5, 0.25, (i * 0.381) % 1); }
  // floodlights hidden behind the parapets: one ring for the drum, one for the dome
  around(b, 10, 9, 0, () => { light(b, 0, 21, 0, 2.8, FLOOD, 0.26); }, 0.5);
  around(b, 8, 6.4, 0, () => { light(b, 0, 31.5, 0, 2.6, FLOOD, 0.2); });
}
/** Goddess of Liberty: gown, sword at her side, lone star raised high. */
function goddess(b: Builder, y: number) {
  const pale = 0xb9b1a4, o: P = { snow: 0.6, smooth: true, mat: 'plaster', glow: 0.09 };
  b.push(0, y, 0);
  lathe(b, [[0.62, 0], [0.5, 0.5], [0.36, 1.15], [0.26, 1.35], [0.38, 1.75], [0.34, 2.02], [0.12, 2.15]], 12, pale, o);
  b.sphere(0.21, pale, { y: 2.34, detail: 0, ...o }).cone(0.18, 0.22, 7, 0xb08a48, { y: 2.48, ...GILT });
  b.rod([-0.3, 1.95, 0], [-0.58, 2.85, 0.1], 0.1, pale, { ...o, r2: 0.07 }).rod([0.32, 1.92, 0], [0.62, 1.2, 0.15], 0.1, pale, { ...o, r2: 0.07 });
  b.rod([0.62, 1.45, 0.18], [0.72, 0.15, 0.3], 0.04, 0xb08a48, { ...GILT, sides: 4 });
  b.extrude(star5(0.46), 0.14, 0xffe0a8, { x: -0.62, y: 3.28, z: 0.1, ry: 0.42, glow: 0.6, mat: 'plain' }).halo(-0.62, 3.3, 0.2, C.candle, 4.6, 0.28);
  b.pop();
}

/** Flat patch from four corners; flip = -1 faces the other way. */
function quad3(a: number[], c: number[], d: number[], e: number[], flip: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(flip > 0 ? [...a, ...c, ...d, ...a, ...d, ...e] : [...a, ...d, ...c, ...a, ...e, ...d], 3)); g.computeVertexNormals();
  return g;
}

/** Grand south front: stairs, triple doors, giant-order columns and pediment. */
function portico(b: Builder, rng: ReturnType<typeof makeRng>) {
  const z0 = 13; // face of the central block
  b.box(17, H1, 5.4, BASE, { ...ROCK, z: z0 + 2.7 }).box(17.8, 0.35, 6.2, TRIM, { ...LEDGE, y: H1, z: z0 + 2.7 });
  for (let i = 0; i < 8; i++) b.box(11 + i * 0.55, H1 - i * 0.43, 0.75, i % 2 ? 0xa98c7a : 0xb39783, { z: z0 + 5.6 + i * 0.72, snow: i > 5 ? 0.7 : 0.45, mat: 'stone' });
  for (const s of [-1, 1]) {
    b.box(1.5, H1 + 0.2, 5.6, BASE, { ...ROCK, x: s * 8.1, z: z0 + 8 }).box(1.9, 0.3, 6, TRIM, { ...LEDGE, x: s * 8.1, y: H1 + 0.2, z: z0 + 8 });
    // lamp standard on each cheek wall
    b.cyl(0.09, 0.2, 2.8, 8, INK, { x: s * 8.1, y: H1 + 0.5, z: z0 + 10, snow: 0, mat: 'plain', smooth: true }).box(1.3, 0.07, 0.07, INK, { x: s * 8.1, y: H1 + 2.75, z: z0 + 10, snow: 0.6, mat: 'plain' });
    for (const [dx, dy] of [[0, 3.2], [-0.6, 2.5], [0.6, 2.5]]) b.sphere(0.27, C.candle, { x: s * 8.1 + dx, y: H1 + 0.5 + dy, z: z0 + 10, glow: 0.5, smooth: true, detail: 0, mat: 'plain' });
    b.halo(s * 8.1, H1 + 3.4, z0 + 10, C.amber, 5, 0.18); light(b, s * 8.1, H1 + 2, z0 + 11, 4, C.amber, 0.3);
  }
  // recessed wall glow and three tall arched doorways
  b.box(15.6, 8.6, 0.3, STONE, { ...ROCK, y: H1 + 0.3, z: z0 + 0.2 });
  b.windows({ z: z0 + 0.36, y: H1 + 0.35, w: 14, h: 5.6, cols: 3, rows: 1, rng, lit: 1, arch: true, fillX: 0.52, fillY: 0.96, glow: 0.42, colors: [0xffc27a] });
  b.windows({ z: z0 + 0.36, y: H1 + 6.2, w: 14, h: 2.4, cols: 3, rows: 1, rng, lit: 1, arch: true, fillX: 0.36, fillY: 0.8, glow: 0.34, colors: GOLDEN });
  for (const dx of [-4.67, 0, 4.67]) { b.box(0.1, 4, 0.12, 0x2a1712, { x: dx, y: H1 + 0.6, z: z0 + 0.42, snow: 0 }); bigWreath(b, dx, H1 + 3.3, z0 + 0.6, 0.75); }
  const xs = [-7.6, -5.2, -2.35, 2.35, 5.2, 7.6];
  for (const x of xs) column(b, x, H1 + 0.35, z0 + 4.6, 9, 0.48);
  b.box(16.8, 1.1, 1.6, STONE, { ...ROCK, y: 12.7, z: z0 + 4.6 }).box(17.6, 0.4, 6.4, TRIM, { ...LEDGE, y: 13.75, z: z0 + 2.6 }).box(16.8, 1.1, 4, BASE, { ...ROCK, y: 12.7, z: z0 + 2 });
  pediment(b, 17.6, 3.7, 6.2, 14.15, z0 + 2.6, 0.95);
  // evergreen swags and red bows between the columns
  for (let i = 0; i < 5; i++) garland(b, [xs[i], 12.4, z0 + 5.3], [xs[i + 1], 12.4, z0 + 5.3], 0.95, WARM_BULBS);
  for (const x of xs) for (const s of [-1, 1]) b.cone(0.15, 0.4, 6, C.red, { x: x + s * 0.24, y: 12.35, z: z0 + 5.4, rz: (s * Math.PI) / 2, sz: 0.6, snow: 0, mat: 'cloth', smooth: true }).box(0.13, 0.8, 0.04, C.berry, { x: x + s * 0.1, y: 11.5, z: z0 + 5.4, rz: s * 0.14, snow: 0, mat: 'cloth' });
  // the porch is lit by lanterns hung between the columns, shining back on the wall and the doors
  for (const x of [-6.4, 0, 6.4]) light(b, x, H1 + 4, z0 + 2.2, 4, FLOOD, 0.34);
  for (const x of [-6.4, 0, 6.4]) light(b, x, H1 + 5, z0 + 7, 3.4, FLOOD, 0.24);
  // Texas flag on the ridge
  b.push(0, 17.6, z0 + 1).cyl(0.05, 0.08, 5.4, 6, 0xa8a59c, { snow: 0, mat: 'plain' }).sphere(0.15, 0xb08a48, { y: 5.45, detail: 0, ...GILT });
  // cloth with a slow ripple in it: hoist blue, white over red
  const wave = (x: number) => Math.sin(x * 1.9) * 0.16 * Math.min(1, x), bolt = (x0: number, x1: number, y0: number, y1: number, col: number) => { const n = 4; for (let i = 0; i < n; i++) { const p = x0 + ((x1 - x0) * i) / n, u = x0 + ((x1 - x0) * (i + 1)) / n; for (const f of [1, -1]) b.mesh(quad3([p, y0, wave(p)], [u, y0, wave(u)], [u, y1, wave(u)], [p, y1, wave(p)], f), col, { snow: 0, mat: 'cloth' }); } };
  b.push(0.08, 3.2, 0, -0.35); bolt(0, 1.15, 0, 2, 0x22386e); bolt(1.15, 3.45, 1, 2, 0xb4b0a8); bolt(1.15, 3.45, 0, 1, 0x8f2028);
  for (const f of [0, Math.PI]) b.extrude(star5(0.38), 0.05, 0xc8c5bd, { x: 0.58, y: 1, z: f ? 0.06 : 0.2, snow: 0, mat: 'cloth' });
  light(b, 1.6, 2.4, 1.6, 3, C.candle, 0.2); b.pop().pop();
}

function building(b: Builder, rng: ReturnType<typeof makeRng>) {
  // long wings
  for (const s of [-1, 1]) {
    b.push(s * 15.2, 0, 0); block(b, 13, 16);
    facade(b, 11.6, 5, rng, 8, 0); facade(b, 11.6, 5, rng, 8, Math.PI, H2, false);
    parapet(b, 13, 16.4, H2 + 0.75);
    b.hip(12.4, 2.2, 14, 7, SLATE, { y: H2 + 0.75, mat: 'metal' }).box(1.3, 2.2, 1.3, BASE, { ...ROCK, x: s * 2.5, y: H2 + 1.6, z: -3 }).box(1.6, 0.25, 1.6, TRIM, { ...LEDGE, x: s * 2.5, y: H2 + 3.8, z: -3 });
    b.pop();
    // end pavilions, taller and deeper, with their own pediments
    b.push(s * 25.4, 0, 0); block(b, 9.6, 23, 13.8);
    facade(b, 8.4, 3, rng, 11.5, 0, 13.8); facade(b, 8.4, 3, rng, 11.5, Math.PI, 13.8, false); facade(b, 21, 8, rng, 4.8, (s * Math.PI) / 2, 13.8, s > 0);
    pediment(b, 9.9, 2.6, 2.6, 14.5, 10.4, 0.62);
    b.hip(9.8, 3.6, 20.6, 0.1, SLATE, { y: 14.5, z: -1, mat: 'metal' }).box(3.4, 0.9, 7, TRIM, { ...LEDGE, y: 17.1, z: -1 }).box(2.5, 1.1, 5.9, INK, { y: 18, z: -1, snow: 0, mat: 'plain' }).hip(3.2, 0.7, 6.6, 0.1, SLATE, { y: 19.1, z: -1, mat: 'metal' });
    b.windows({ y: 18.05, z: 1.97, w: 2.4, h: 1, cols: 3, rows: 1, rng, lit: 1, glow: 0.24, colors: GOLDEN, fillX: 0.84, fillY: 0.9 }).windows({ x: 1.26, y: 18.05, z: -1, ry: Math.PI / 2, w: 5.6, h: 1, cols: 6, rows: 1, rng, lit: 1, glow: 0.24, colors: GOLDEN, fillX: 0.84, fillY: 0.9 });
    bigWreath(b, 0, 10.3, 11.95, 1.05);
    b.lights([-5.6, 14.25, 12.45], [5.6, 14.25, 12.45], WARM_BULBS, { gap: 0.75, size: 0.5, twinkle: 0.2 });
    if (s > 0) b.lights([5.75, 14.25, 12.2], [5.75, 14.25, -12.2], WARM_BULBS, { gap: 0.75, size: 0.5, twinkle: 0.2 });
    b.pop();
    b.lights([s * 9.6, H2 + 0.45, 9], [s * 20.2, H2 + 0.45, 9], WARM_BULBS, { gap: 0.75, size: 0.5, twinkle: 0.2 });
  }
  // central block, stepping up to the rotunda
  block(b, 19, 26, 13.6);
  facade(b, 18, 7, rng, 13, Math.PI, 13.6, false);
  for (const s of [-1, 1]) { b.push(0, 0, 0); facade(b, 4.4, 2, rng, 9.5, (s * Math.PI) / 2, 13.6, false); b.pop(); }
  b.box(17.4, 1.2, 24, STONE, { ...LEDGE, y: 14.2 });
  dome(b);
  portico(b, rng);
  // ground floodlights in the planting beds, aimed up the walls; dark between the wings and the lawn
  for (const x of [-27.5, -23.5, -18, -13, 13, 18, 23.5, 27.5]) { const end = Math.abs(x) > 21, z = end ? 14.2 : 10.6; b.box(0.6, 0.35, 0.45, INK, { x, z, snow: 0, mat: 'plain', rx: -0.4 }); light(b, x, 4, z - 0.6, 3.6, FLOOD, 0.3); b.bulb(x, 0.45, z - 0.2, FLOOD, 0.7, 0); }
  for (const z of [-8, -2.7, 2.7, 8]) light(b, 31.6, 4, z, 3.6, FLOOD, 0.26);
  b.pool(0, 23.5, 7, C.amber, 0.3);
}

function grounds(ctx: WorldCtx, b: Builder, rng: ReturnType<typeof makeRng>, front: number) {
  const drop = DELIVERIES.find((d) => d.id === 'capitol')!, gate = -116.6;
  // the Great Walk with its diamond paving
  const pale = 0x9c938c, dark = 0x3f3d40;
  b.strip([[0, gate + 2.5], [0, front]], 8.4, pale, { y: 0.06, snow: 0.4, mat: 'stone' });
  const diamond: [number, number][] = [[0, 0.95], [-0.95, 0], [0, -0.95], [0.95, 0]];
  for (let z = drop.z - 7.6; z > front + 1; z -= 2.1) for (const x of [-2.8, -0.93, 0.93, 2.8]) b.prism(diamond, 0.03, dark, { x, y: 0.07, z, snow: 0.25 });
  for (const s of [-1, 1]) for (const [z0, z1] of [[gate + 1, drop.z + 3.9], [drop.z - 3.9, front]]) b.strip([[s * 4.5, z0], [s * 4.5, z1]], 0.45, C.graniteDark, { y: 0.12, snow: 0.6 });
  // landing plaza: a lone star set in a granite ring
  const disc = (r0: number, r1: number, segs: number) => new THREE.RingGeometry(r0, r1, segs, 1).rotateX(-Math.PI / 2);
  b.mesh(disc(0.05, 5.6, 32), 0xa07f70, { y: 0.08, z: drop.z, snow: 0.2, mat: 'stone' }).mesh(disc(4.7, 5.6, 32), dark, { y: 0.1, z: drop.z, snow: 0 }).mesh(disc(5, 5.3, 32), 0xa07f42, { y: 0.115, z: drop.z, ...GILT });
  b.prism(star5(3.9, 1.6).map(([x, z]): [number, number] => [x, -z]).reverse(), 0.03, 0xb8a88c, { y: 0.09, z: drop.z, snow: 0.1, mat: 'stone' });
  b.pool(0, drop.z, 6, C.amber, 0.24);

  // oaks wound with lights down both sides
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (10.8 + (i % 2) * 0.8), z = -131.5 - i * 8.6, k = 0.92 + rng() * 0.14;
    oak(b, x, z, k, rng, { wrapped: true }); ctx.solid(x, z, 6, 6, 7);
  }
  for (const s of [-1, 1]) for (const z of [-129.5, -137.5, -146]) lamp(b, s * 5.9, z, { h: 4.4 });

  // Capitol Christmas tree by the south gate
  const tx = -20.5, tz = -127;
  b.cyl(4.6, 5, 0.7, 16, C.graniteDark, { x: tx, z: tz }).cyl(4.3, 4.3, 0.1, 16, 0x5a1c22, { x: tx, y: 0.66, z: tz, snow: 0.8, mat: 'cloth' });
  xmasTree(b, tx, 0.7, tz, 15, { size: 1.15 }); ctx.solid(tx, tz, 9, 9, 17);
  b.pool(tx, tz, 7.5, C.amber, 0.34);
  ([[-3.6, 2.6, 1.3, C.red, 0x9a7a3c], [-1.6, 3.9, 1.1, 0x2b3f5c, 0xb5aa92], [0.6, 4, 1.4, 0x2c4a3a, C.red], [2.8, 3.2, 1, 0x8f7440, C.berry], [4, 1.4, 1.2, C.berry, 0xb5aa92]] as const)
    .forEach(([x, z, s, c, r], i) => gift(b, tx + x, 0.7, tz + z * 0.82, s, c, r, i * 0.7));

  // iron fence with gold stars, and granite gate piers
  const iron = INK;
  for (const s of [-1, 1]) {
    for (const y of [0.45, 1.75]) b.box(42.6, 0.12, 0.12, iron, { x: s * 28.4, y, z: gate, snow: 0.8, mat: 'plain' }).box(0.12, 0.12, 30, iron, { x: s * 49.7, y, z: gate - 15, snow: 0.8, mat: 'plain' });
    for (let i = 0; i <= 28; i++) b.rod([s * (7.4 + i * 1.5), 0, gate], [s * (7.4 + i * 1.5), 2.1, gate], 0.06, iron, { sides: 3, snow: 0, mat: 'plain' });
    for (let i = 0; i <= 28; i++) if (i % 4) b.cone(0.09, 0.26, 4, iron, { x: s * (7.4 + i * 1.5), y: 2.08, z: gate, snow: 0, mat: 'plain' }); else b.extrude(star5(0.27), 0.06, 0x9a7a3c, { x: s * (7.4 + i * 1.5), y: 2.25, z: gate, ...GILT });
    for (let i = 1; i <= 12; i++) b.rod([s * 49.7, 0, gate - i * 2.5], [s * 49.7, 2.1, gate - i * 2.5], 0.07, iron, { sides: 3, snow: 0, mat: 'plain' });
    for (const x of [6.4, 28.4, 49.7]) {
      const big = x < 7, h = big ? 3.6 : 2.5;
      b.box(1.5, h, 1.5, STONE, { ...ROCK, x: s * x, z: gate }).box(1.9, 0.35, 1.9, TRIM, { ...LEDGE, x: s * x, y: h, z: gate });
      if (!big) { b.cone(0.55, 0.8, 4, STONE, { x: s * x, y: h + 0.35, z: gate, ry: 0.785 }); continue; }
      b.cyl(0.16, 0.3, 0.3, 8, INK, { x: s * x, y: h + 0.35, z: gate, snow: 0, mat: 'plain' }).sphere(0.42, C.candle, { x: s * x, y: h + 0.98, z: gate, glow: 0.5, smooth: true, mat: 'plain' }).halo(s * x, h + 0.95, gate, C.amber, 5, 0.18).pool(s * x, gate + 0.6, 4, C.amber, 0.34);
      bigWreath(b, s * x, 2.4, gate + 0.85, 0.6);
    }
    garland(b, [s * 7.2, 1.95, gate + 0.12], [s * 13.4, 1.95, gate + 0.12], 0.45);
  }

  // lawns: big old oaks, a snowman in a Stetson, dry-garden corners
  for (const [x, z, k, w] of [[-34, -133, 1.25, false], [-43, -146, 1.35, false], [34, -131, 1.3, true], [44, -143, 1.2, false], [23, -141, 1.05, false], [-28, -145, 1, false], [45, -170, 1.2, false], [-45, -172, 1.2, false], [43, -194, 1.2, false], [-40, -199, 1.3, false], [16, -204, 1.1, false], [-15, -203, 1.2, false]] as const) {
    oak(b, x, z, k, rng, { wrapped: w }); ctx.solid(x, z, 6 * k, 6 * k, 7 * k);
  }
  snowman(b, 19.5, -124.5, 1.25, { hat: 'cowboy', ry: 0.35 });
  b.pool(19.5, -123.4, 2.6, C.amber, 0.24);
  for (const [x, z] of [[14.5, -121], [24.5, -127], [-9, -120.5], [9, -120.5]]) agave(b, x, z, 0.75, rng);
}

export default function capitol(ctx: WorldCtx) {
  const s = SITES.capitol, rng = makeRng(1888), cz = s.z - 14;
  const b = new Builder();
  b.push(s.x, 0, cz); building(b, rng); b.pop();
  ctx.add(b);
  const g = new Builder();
  grounds(ctx, g, rng, cz + 24);
  ctx.add(g);
  ctx.solid(s.x, cz, 62, 25, 15); ctx.solid(s.x, cz + 6, 20, 26, 18); ctx.solid(s.x, cz, 17, 17, 31); ctx.solid(s.x, cz, 9, 9, 38); ctx.solid(s.x, cz, 3, 3, 46);
}
