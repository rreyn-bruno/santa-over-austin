import * as THREE from 'three';
import type { Builder } from '../../kit/Builder';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';

/* ---- shared low-poly foliage shapes (open underneath to save triangles) ---- */

/** Surface of revolution through rings of [radius, y]; `wobble` nudges vertices, `teeth` makes the last ring jagged. */
function shell(sides: number, rings: [number, number][], seed: number, wobble: number, teeth = 0): THREE.BufferGeometry {
  const r = makeRng(seed), top = rings[0], v: number[][][] = [];
  for (let i = 1; i < rings.length; i++) {
    const last = i === rings.length - 1;
    v.push(Array.from({ length: sides }, (_, k) => {
      const a = (k / sides) * Math.PI * 2 + (i % 2) * (Math.PI / sides) * (teeth ? 0 : 1);
      const j = 1 + (r() - 0.5) * wobble, tooth = last && teeth ? (k % 2 ? 1 - teeth : 1 + teeth * 0.4) : 1;
      return [Math.cos(a) * rings[i][0] * j * tooth, rings[i][1] + (r() - 0.5) * wobble * 0.5 + (last && teeth && !(k % 2) ? -teeth * 0.35 : 0), Math.sin(a) * rings[i][0] * j * tooth];
    }));
  }
  const t: number[] = [], apex = [0, top[1], 0];
  for (let k = 0; k < sides; k++) {
    const n = (k + 1) % sides;
    t.push(...apex, ...v[0][n], ...v[0][k]);
    for (let i = 0; i < v.length - 1; i++) {
      const shift = !teeth && i % 2 === 0; // staggered rings zig-zag, which reads as leafy clumps
      if (shift) t.push(...v[i][k], ...v[i][n], ...v[i + 1][n], ...v[i][k], ...v[i + 1][n], ...v[i + 1][k]);
      else t.push(...v[i][k], ...v[i][n], ...v[i + 1][k], ...v[i][n], ...v[i + 1][n], ...v[i + 1][k]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3));
  g.computeVertexNormals();
  return g;
}
/** Billowy canopy clumps, radius ~1, 35 triangles each. */
const CLUMPS = [11, 12, 13].map((s) => shell(7, [[0, 0.8], [0.64, 0.68], [1.05, -0.02], [0.68, -0.5]], s, 0.26));
/** Drooping evergreen skirt with jagged boughs, radius 1, height 1. */
const SKIRTS = [21, 22].map((s) => shell(12, [[0, 1], [0.42, 0.36], [1, 0]], s, 0.12, 0.2));
/** Coarser skirt for background trees. */
const TUFTS = [31, 32, 33].map((s) => shell(10, [[0, 1], [0.48, 0.42], [1, 0]], s, 0.24, 0.26));

const mixHex = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, t));
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k) << s;
  return ch(16) | ch(8) | ch(0);
};
/** Vertical two-tone gradient in local y. */
const grade = (lo: number, hi: number, y0: number, y1: number) => (_x: number, y: number) => mixHex(lo, hi, (y - y0) / (y1 - y0));

/** Boughs whose outermost tips are dusted with snow. */
const frosted = (lo: number, hi: number, frost = 0.85) => (x: number, y: number, z: number) =>
  Math.hypot(x, z) > 0.9 ? mixHex(lo, 0xaab4ea, frost) : mixHex(lo, hi, y * 1.8);

const OAK_TONES = [[0x2f6240, 0x86bb58], [0x3a643a, 0x9cc558], [0x2a5c46, 0x70ab5e]].map(([a, b]) => grade(a, b, -0.5, 0.7));
const FIR = [frosted(0x1c6a4c, 0x2f9466), frosted(0x176046, 0x38a06c)];
/** A breath of self-light keeps foliage green under the blue moon. */
const LEAF = 0.07;

/** Spreading Texas live oak. s=1 is about 7 units tall and 9 wide. wrapped = trunk and limbs wound with lights. */
export function oak(b: Builder, x: number, z: number, s: number, rng: Rng, o: { wrapped?: boolean; y?: number } = {}) {
  b.push(x, o.y ?? 0, z, rng() * 6.28, s);
  // short leaning trunk that forks low into long bent limbs
  const lean = rng.range(-0.25, 0.25), fork: [number, number, number] = [lean, 1.9, lean * 0.6];
  b.rod([0, -0.1, 0], fork, 0.72, C.bark, { r2: 0.46, sides: 6, snow: 0 });
  const limbs: [number, number, number][] = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * 6.28 + rng() * 0.7, r = rng.range(2.1, 2.7), tip: [number, number, number] = [Math.cos(a) * r, rng.range(3.7, 4.2), Math.sin(a) * r];
    limbs.push(tip);
    b.rod(fork, tip, 0.34, C.bark, { r2: 0.16, sides: 4, snow: 0.5 });
    b.mesh(CLUMPS[i], rng.pick(OAK_TONES), { x: tip[0], y: tip[1] + 0.55, z: tip[2], ry: rng() * 6.28, s: rng.range(2.05, 2.5), sy: 0.86, glow: 0.1, snow: 0.72 });
  }
  b.mesh(CLUMPS[rng.int(0, 2)], rng.pick(OAK_TONES), { x: lean, y: 5.45, z: lean, ry: rng() * 6.28, s: rng.range(2.4, 2.7), sy: 0.8, glow: 0.1, snow: 0.72 });
  const a4 = rng() * 6.28;
  b.mesh(CLUMPS[rng.int(0, 2)], OAK_TONES[2], { x: Math.cos(a4) * 1.7, y: 4.35, z: Math.sin(a4) * 1.7, ry: rng() * 6.28, s: 2.2, sy: 0.82, glow: 0.1, snow: 0.72 });
  if (o.wrapped) {
    for (let i = 0; i < 17; i++) { const a = i * 1.15, t = i / 16; b.bulb(Math.cos(a) * (0.78 - t * 0.24) + lean * t, 0.25 + t * 1.75, Math.sin(a) * (0.78 - t * 0.24) + lean * 0.6 * t, WARM_BULBS[i % 3], 0.75, 0.35); }
    for (const l of limbs) for (let i = 1; i < 7; i++) { const t = i / 7, a = i * 2.1; b.bulb(fork[0] + (l[0] - fork[0]) * t + Math.cos(a) * 0.34, fork[1] + (l[1] - fork[1]) * t, fork[2] + (l[2] - fork[2]) * t + Math.sin(a) * 0.34, WARM_BULBS[i % 3], 0.65, 0.35); }
    // a few strands thrown over the canopy so the tree still sparkles from above
    for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.5 + Math.sqrt(i / 15) * 3; b.bulb(Math.cos(a) * r, 7 - r * r * 0.17, Math.sin(a) * r, WARM_BULBS[i % 3], 0.55, 0.8); }
    b.pool(0, 0, 5.5, C.amber, 0.34);
  }
  b.pop();
}
const RUST = [frosted(0x8f4a3a, 0xcc7f52, 0.5), frosted(0x9c553f, 0xdd965e, 0.5)];
/** Bald cypress for the lakeshore: tall, feathery, rust coloured. ~10 tall at s=1. */
export function cypress(b: Builder, x: number, z: number, s: number, rng: Rng) {
  b.push(x, 0, z, rng() * 6.28, s);
  b.rod([0, -0.1, 0], [0, 1.1, 0], 0.95, C.bark, { r2: 0.38, sides: 4, snow: 0 }); // fluted, flared foot
  b.rod([0, 1, 0], [0, 4, 0], 0.36, 0x6d5150, { r2: 0.24, sides: 3, snow: 0 });
  const w = rng.range(0.9, 1.12);
  [[2.35, 3.6, 2], [1.8, 3.4, 4.3], [1.15, 3.3, 6.6]].forEach(([r, h, y], i) =>
    b.mesh(TUFTS[i], RUST[i % 2], { x: rng.range(-0.15, 0.15), y, ry: rng() * 6.28, sx: r * w, sy: h, sz: r * w, glow: LEAF, snow: 0.15 }));
  b.pop();
}
const CEDAR = [frosted(0x27574a, 0x4f8a5e, 0.9), frosted(0x2c6048, 0x5f9a62, 0.9)];
/** Undecorated evergreen (Ashe juniper / "cedar"). ~6 tall at s=1. */
export function cedar(b: Builder, x: number, z: number, s: number, rng: Rng) {
  b.push(x, 0, z, rng() * 6.28, s);
  b.rod([0, -0.1, 0], [0, 1.2, 0], 0.36, C.bark, { r2: 0.25, sides: 4, snow: 0 });
  const w = rng.range(0.88, 1.12);
  [[2.05, 2.6, 0.55], [1.6, 2.4, 2.1], [1.05, 2.4, 3.7]].forEach(([r, h, y], i) =>
    b.mesh(TUFTS[(i + 1) % 3], CEDAR[i % 2], { x: rng.range(-0.12, 0.12), y, z: rng.range(-0.12, 0.12), ry: rng() * 6.28, sx: r * w, sy: h, sz: r * w, glow: LEAF, snow: 0.15 }));
  b.pop();
}
const STAR: [number, number][] = Array.from({ length: 10 }, (_, i) => {
  const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.44 : 1;
  return [Math.cos(a) * r, Math.sin(a) * r];
});
/** Decorated Christmas tree of height h standing at y. */
export function xmasTree(b: Builder, x: number, y: number, z: number, h: number, o: { bulbs?: readonly number[]; star?: boolean; snow?: number; size?: number } = {}) {
  const k = h / 10, n = 4, bulbs = o.bulbs ?? BULBS, size = o.size ?? 0.35 + h * 0.05;
  b.push(x, y, z);
  b.rod([0, 0, 0], [0, 1.6 * k, 0], 0.55 * k, C.bark, { r2: 0.42 * k, sides: 6, snow: 0 });
  const tier = (i: number) => ({ y: (0.95 + i * 2.05) * k, r: (3.55 - i * 0.78) * k, h: (3.7 - i * 0.18) * k });
  for (let i = 0; i < n; i++) { const t = tier(i); b.mesh(SKIRTS[i % 2], FIR[i % 2], { y: t.y, ry: i * 0.7, sx: t.r, sy: t.h, sz: t.r, glow: 0.12, snow: (o.snow ?? 1) * 0.15 }); }
  // one looping strand along the hem of every skirt, plus baubles scattered between
  for (let i = 0, c = 0; i < n; i++) {
    const t = tier(i), m = Math.max(5, Math.round((t.r * 6.28) / (0.55 + h * 0.055)));
    for (let j = 0; j < m; j++, c++) { const a = (j / m) * 6.283 + i * 0.5; b.bulb(Math.cos(a) * t.r * 0.97, t.y + t.h * (0.03 + 0.04 * Math.sin(a * 6)), Math.sin(a) * t.r * 0.97, bulbs[c % bulbs.length], size, 0.6); }
    const q = Math.max(3, m >> 1);
    for (let j = 0; j < q; j++, c++) { const a = (j / q) * 6.283 + i * 1.3; b.bulb(Math.cos(a) * t.r * 0.62, t.y + t.h * 0.3, Math.sin(a) * t.r * 0.62, bulbs[(c * 2) % bulbs.length], size * 0.85, 0.75); }
  }
  if (o.star !== false) b.extrude(STAR.map(([p, q]) => [p * 0.95 * k, q * 0.95 * k]), 0.3 * k, C.gold, { y: 11.1 * k, ry: 0.42, glow: 0.85 }).halo(0, 11.1 * k, 0, C.candle, 5 * k, 0.45);
  b.pop();
}
const AGAVE = grade(0x3f7a72, 0x9cc9ae, 0, 1.4);
/** Agave / prickly pear for dry-garden corners. */
export function agave(b: Builder, x: number, z: number, s: number, rng: Rng) {
  for (let i = 0; i < 10; i++) {
    const outer = i < 6, a = (i / (outer ? 6 : 4)) * 6.28 + rng() * 0.3 + (outer ? 0 : 0.5);
    b.push(x, 0, z, a, s).cone(outer ? 0.24 : 0.2, outer ? 1.6 : 1.35, 4, AGAVE, { rx: outer ? 0.98 : 0.42, sz: 0.55, glow: LEAF, snow: 0.35 }).pop();
  }
}
