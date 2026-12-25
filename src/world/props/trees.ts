import * as THREE from 'three';
import type { Builder, P } from '../../kit/Builder';
import { C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';

/* Trees are modelled once per variant as small sprays of foliage over a darker mass, then copied, turned and scaled.
   Every spray borrows its normal from the crown it belongs to, so the crown shades as one soft mass while its outline
   stays ragged. Faces that look straight down are never made: the camera is always above. */

type V3 = [number, number, number];
const TAU = Math.PI * 2;
const mixHex = (a: number, b: number, t: number) => {
  const k = Math.min(1, Math.max(0, t));
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k) << s;
  return ch(16) | ch(8) | ch(0);
};
const unit = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

/** Triangles with their own normals and colours. */
class Leaves {
  private p: number[] = []; private n: number[] = []; readonly c: number[] = [];
  tri(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3, ca: number, cb: number, cc: number) {
    // wind it so that it faces the way its normals do
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const d = (uy * vz - uz * vy) * (na[0] + nb[0] + nc[0]) + (uz * vx - ux * vz) * (na[1] + nb[1] + nc[1]) + (ux * vy - uy * vx) * (na[2] + nb[2] + nc[2]);
    if (d < 0) { this.p.push(...a, ...c, ...b); this.n.push(...na, ...nc, ...nb); this.c.push(ca, cc, cb); }
    else { this.p.push(...a, ...b, ...c); this.n.push(...na, ...nb, ...nc); this.c.push(ca, cb, cc); }
  }
  /** Ready to stamp: call with a Builder, a placement and an optional overall tint. */
  done(mat: P['mat'], snow: number) {
    const g = new THREE.BufferGeometry(), cols = this.c;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    return (b: Builder, p: P = {}, tint = 0, amount = 0) => {
      if (!cols.length) return;
      let i = 0; b.mesh(g, () => { const c = cols[i++]; return amount ? mixHex(c, tint, amount) : c; }, { smooth: true, mat, snow, ...p });
    };
  }
}
/** Bent, tapering limb through points; open ended, so half the cost of a run of rods. */
function limb(L: Leaves, pts: V3[], r0: number, r1: number, sides: number, color: number) {
  const rings = pts.map((q, i) => {
    const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)], d = unit(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const u = Math.abs(d[1]) > 0.9 ? unit(0, -d[2], d[1]) : unit(d[2], 0, -d[0]), v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
    const r = r0 + (r1 - r0) * (i / (pts.length - 1));
    return Array.from({ length: sides }, (_, k) => { const w = (k / sides) * TAU, n = unit(u[0] * Math.cos(w) + v[0] * Math.sin(w), u[1] * Math.cos(w) + v[1] * Math.sin(w), u[2] * Math.cos(w) + v[2] * Math.sin(w)); return { n, p: [q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r] as V3 }; });
  });
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < sides; k++) {
    const a = rings[i][k], b = rings[i][(k + 1) % sides], c = rings[i + 1][(k + 1) % sides], d = rings[i + 1][k];
    L.tri(a.p, b.p, c.p, a.n, b.n, c.n, color, color, color); L.tri(a.p, c.p, d.p, a.n, c.n, d.n, color, color, color);
  }
}

/* ------------------------------------------------ live oaks ------------------------------------------------ */

const OAK_DEEP = 0x232e12, OAK_MID = 0x50632a, OAK_TIP = 0x707f38, OAK_BARK = 0x574b46, FLAT = 0.6;
interface Clump { c: V3; r: number }
/** Low wide crown on long limbs. `fine` = fuller model for trees seen close.
    The crown is one skin drawn over many flattened, overlapping masses, so it swells and dips but never breaks into balls. */
function growOak(seed: number, fine: boolean) {
  const rng = makeRng(seed), wood = new Leaves(), leaf = new Leaves(), clumps: Clump[] = [], arms: V3[][] = [], sparkle: V3[] = [], limbs = fine ? 4 : 3;
  const lean = rng.range(-0.3, 0.3), fork: V3 = [lean, 1.75, lean * 0.6];
  limb(wood, [[0, -0.15, 0], [lean * 0.25, 0.8, lean * 0.1], fork], 0.66, 0.44, fine ? 6 : 5, OAK_BARK);
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * TAU + rng.range(-0.3, 0.3), r = rng.range(2.2, 2.9), cs = Math.cos(a), sn = Math.sin(a), k = rng.range(-0.5, 0.5);
    const tip: V3 = [cs * r, rng.range(3.7, 4.1), sn * r], bend: V3 = [cs * r * 0.42 - sn * k, rng.range(2.35, 2.75), sn * r * 0.42 + cs * k], arm = [fork, bend, tip];
    arms.push(arm); limb(wood, arm, 0.34, 0.12, fine ? 4 : 3, OAK_BARK);
    clumps.push({ c: [tip[0], tip[1] + rng.range(0.1, 0.7), tip[2]], r: rng.range(1.6, 2.0) });
    const a2 = a + (Math.PI / limbs) * rng.range(0.7, 1.3), r2 = rng.range(2.7, 3.5); // smaller masses reaching past and between the limbs
    clumps.push({ c: [Math.cos(a2) * r2, rng.range(4.0, 4.9), Math.sin(a2) * r2], r: rng.range(1.15, 1.5) });
  }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + rng(), r = rng.range(1.2, 1.7); clumps.push({ c: [Math.cos(a) * r, rng.range(5.1, 5.7), Math.sin(a) * r], r: rng.range(1.4, 1.75) }); }
  clumps.push({ c: [lean, 5.95, lean], r: 1.35 });
  // distance to the nearest mass, with neighbours melted together
  const K = 0.2, gap = (x: number, y: number, z: number) => {
    let sum = 0; for (const o of clumps) sum += Math.exp(-(Math.hypot(x - o.c[0], (y - o.c[1]) / FLAT, z - o.c[2]) - o.r) / K);
    return -K * Math.log(sum);
  };
  const EYE = 4.15; // the skin is found by looking outward from here
  const skin = (f: number, e: number): V3 => {
    const dx = Math.cos(f) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(f) * Math.cos(e);
    let hi = 6.5; while (hi > 0.6 && gap(dx * hi, EYE + dy * hi, dz * hi) > 0) hi -= 0.25;
    let lo = hi; hi += 0.25; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (gap(dx * m, EYE + dy * m, dz * m) > 0) hi = m; else lo = m; }
    return [dx * lo, EYE + dy * lo, dz * lo];
  };
  // mostly the whole crown's own roundness, with a little of the swell underfoot
  const normalAt = (q: V3): V3 => {
    const w = unit(q[0] / 17, (q[1] - 3.0) / 12, q[2] / 17), h = 0.12, g = gap(q[0], q[1], q[2]);
    const a = unit(gap(q[0] + h, q[1], q[2]) - g, gap(q[0], q[1] + h, q[2]) - g, gap(q[0], q[1], q[2] + h) - g);
    return unit(w[0] * 0.7 + a[0] * 0.3, w[1] * 0.7 + a[1] * 0.3, w[2] * 0.7 + a[2] * 0.3);
  };
  const shadeAt = (q: V3, d: V3, extra = 0) => {
    const dip = Math.max(0, 1 - gap(q[0] + d[0] * 0.8, q[1] + d[1] * 0.8, q[2] + d[2] * 0.8) / 0.7); // softly darker between the masses
    const t = 0.27 + extra - dip * 0.62 + ((q[1] - 3.5) / 3.2) * 0.62 + rng.range(-0.06, 0.06);
    return t < 0.5 ? mixHex(OAK_DEEP, OAK_MID, t * 2) : mixHex(OAK_MID, OAK_TIP, (t - 0.5) * 2);
  };
  const sides = fine ? 18 : 11, rings = fine ? [1.12, 0.74, 0.42, 0.14, -0.16] : [1.0, 0.52, 0.16, -0.14], off = rng() * TAU;
  const at = (p: V3) => { const n = normalAt(p); return { p, n, c: shadeAt(p, n) }; }, top = at(skin(0, Math.PI / 2));
  const grid = rings.map((e, j) => Array.from({ length: sides }, (_, i) => at(skin(off + ((i + (j % 2) * 0.5 + rng.range(-0.18, 0.18)) / sides) * TAU, e + rng.range(-0.04, 0.04)))));
  const faces: [V3, V3, V3][] = [], area: number[] = []; let total = 0;
  const put = (a: typeof top, b: typeof top, c: typeof top) => {
    leaf.tri(a.p, b.p, c.p, a.n, b.n, c.n, a.c, b.c, c.c);
    const [p, q, r] = [a.p, b.p, c.p], ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = r[0] - p[0], vy = r[1] - p[1], vz = r[2] - p[2];
    faces.push([p, q, r]); area.push(total += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx));
  };
  for (let i = 0; i < sides; i++) {
    const n = (i + 1) % sides; put(top, grid[0][i], grid[0][n]);
    for (let j = 0; j < rings.length - 1; j++) {
      const A = grid[j], B = grid[j + 1];
      if (j % 2) { put(A[i], B[i], B[n]); put(A[i], B[n], A[n]); } else { put(A[i], B[i], A[n]); put(A[n], B[i], B[n]); }
    }
  }
  // closed underneath, so that it throws a whole shadow
  const low = grid[rings.length - 1], hub: V3 = [0, 3.7, 0], down: V3 = [0, -1, 0];
  for (let i = 0; i < sides; i++) leaf.tri(hub, low[i].p, low[(i + 1) % sides].p, down, down, down, OAK_DEEP, OAK_DEEP, OAK_DEEP);
  // small sprigs lying in the skin: they roughen the edge without hanging off it
  const n = fine ? 430 : 120, every = fine ? 9 : 6;
  for (let i = 0; i < n; i++) {
    const pick = ((i + rng()) / n) * total, [A, B, D] = faces[Math.max(0, area.findIndex((q) => q >= pick))], h = Math.sqrt(rng()), k2 = rng() * h, k0 = 1 - h, k1 = h - k2;
    const p: V3 = [A[0] * k0 + B[0] * k1 + D[0] * k2, A[1] * k0 + B[1] * k1 + D[1] * k2, A[2] * k0 + B[2] * k1 + D[2] * k2], m = normalAt(p), d = unit(m[0] + rng.range(-0.3, 0.3), m[1] + rng.range(-0.3, 0.3), m[2] + rng.range(-0.3, 0.3));
    const u = unit(d[2], 0, -d[0]), v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], spin = rng() * TAU, s = rng.range(0.2, 0.36) * (fine ? 1 : 1.5), tone = rng.range(-0.2, 0.24);
    const vs = [0, 1, 2].map((k): V3 => {
      const g = spin + (k / 3) * TAU + rng.range(-0.4, 0.4), z = k ? rng.range(-0.05, 0.06) : rng.range(0.14, 0.32), cu = Math.cos(g) * s, cv = Math.sin(g) * s;
      return [p[0] + u[0] * cu + v[0] * cv + d[0] * z, Math.max(p[1] - 0.12, p[1] + u[1] * cu + v[1] * cv + d[1] * z), p[2] + u[2] * cu + v[2] * cv + d[2] * z];
    });
    leaf.tri(vs[0], vs[1], vs[2], d, d, d, shadeAt(vs[0], m, tone + 0.1), shadeAt(vs[1], m, tone), shadeAt(vs[2], m, tone));
    if (i % every === 5 && p[1] > 4) sparkle.push(p);
  }
  return { fork, arms, sparkle, wood: wood.done('bark', 0.5), leaf: leaf.done('foliage', 0.2) };
}
let oaksNear: ReturnType<typeof growOak>[] | undefined, oaksFar: ReturnType<typeof growOak>[] | undefined;

/** Skip numbers so that callers who share one generator keep every later position. */
const burn = (rng: Rng, n: number) => { for (let i = 0; i < n; i++) rng(); };

/** Spreading Texas live oak. s=1 is about 7 units tall and 9 wide. wrapped = trunk and limbs wound with lights; far = lighter model for distant streets. */
export function oak(b: Builder, x: number, z: number, s: number, rng: Rng, o: { wrapped?: boolean; y?: number; far?: boolean } = {}) {
  const ry = rng() * TAU, pick = rng(), tone = rng(); burn(rng, 24);
  const set = o.far ? (oaksFar ??= [61, 62, 63].map((q) => growOak(q, false))) : (oaksNear ??= [71, 72, 73, 74].map((q) => growOak(q, true))), t = set[Math.floor(pick * set.length)];
  b.push(x, o.y ?? 0, z, ry, s);
  t.wood(b); t.leaf(b, {}, tone < 0.5 ? 0x4a4522 : 0x1c2f22, 0.05 + Math.abs(tone - 0.5) * 0.4);
  if (o.wrapped) {
    const wind = (a: V3, c: V3, n: number, r0: number, r1: number, turn: number, from = 0) => {
      for (let i = from; i < n; i++) { const k = i / n, w = i * turn, r = r0 + (r1 - r0) * k; b.bulb(a[0] + (c[0] - a[0]) * k + Math.cos(w) * r, a[1] + (c[1] - a[1]) * k + 0.05, a[2] + (c[2] - a[2]) * k + Math.sin(w) * r, WARM_BULBS[i % 3], 0.5, 0.2, (i * 0.381) % 1); }
    };
    wind([0, 0.15, 0], t.fork, 26, 0.74, 0.52, 1.35);
    for (const a of t.arms) { wind(a[0], a[1], 6, 0.36, 0.3, 2.1, 1); wind(a[1], a[2], 7, 0.28, 0.2, 2.1); }
    t.sparkle.slice(0, 20).forEach((q, i) => b.bulb(q[0] * 1.03, q[1] + 0.12, q[2] * 1.03, WARM_BULBS[i % 3], 0.42, 0.5, (i * 0.381) % 1));
    b.pool(0, 0, 4.2, C.amber, 0.3);
  }
  b.pop();
}

/* ------------------------------------------------ evergreens ------------------------------------------------ */

interface Fir { whorls: number; n0: number; n1: number; deep: number; mid: number; tip: number; snow: number; snowy: number; rise?: number; droop?: number; shape?: number; ragged?: number; core?: number; slim?: number; loose?: number }
/** Whorls of slender drooping boughs round a dark core; radius 1 and height 1, standing on y = 0.
    Snow is only shading: boughs that hold it are tilted further toward the sky at the tip (steeply, since these models are stretched tall when placed). */
function growFir(seed: number, o: Fir) {
  const rng = makeRng(seed), leaf = new Leaves(), rise = o.rise ?? 0.13, droop = o.droop ?? 0.03, rag = o.ragged ?? 0.16, core = o.core ?? 0.56, slim = o.slim ?? 1, loose = o.loose ?? 0.02;
  if (core) for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU, c = ((k + 1) / 6) * TAU;
    const n = (w: number): V3 => unit(Math.cos(w), 0.4, Math.sin(w)), pt = (w: number): V3 => [Math.cos(w) * core, 0.03, Math.sin(w) * core];
    leaf.tri([0, 0.95, 0], pt(a), pt(c), n((a + c) / 2), n(a), n(c), o.deep, o.deep, o.deep);
  }
  for (let j = 0; j < o.whorls; j++) {
    const t = Math.pow(j / o.whorls, 0.94), R = Math.pow(1 - t, o.shape ?? 0.9) * 0.97 + 0.03, n = Math.round(o.n0 + (o.n1 - o.n0) * t), off = rng() * TAU;
    for (let i = 0; i < n; i++) {
      const a = off + ((i + rng.range(-0.3, 0.3)) / n) * TAU, long = i % 2 ? 1 : 0.92, r = R * long * rng.range(1 - rag, 1 + rag * 0.7), y = t + rng.range(-loose, loose), up = rise * (0.45 + 0.55 * (1 - t));
      const at = (rad: number, ang: number, h: number): V3 => [Math.cos(ang) * rad, h, Math.sin(ang) * rad];
      const nm = (ang: number, u: number, side: number): V3 => unit(Math.cos(ang) * 0.6 - Math.sin(ang) * side, u, Math.sin(ang) * 0.6 + Math.cos(ang) * side);
      const inner = r * rng.range(0.42, 0.56), w = Math.min(1.1, (Math.PI / n) * rng.range(2.1, 3.0) * slim), h = y + up * 0.5, tip = at(r, a + rng.range(-0.05, 0.05), y - droop * (1 - t * 0.6) + 0.01);
      const v = rng.range(0.72, 1.12), c = (q: number, k: number) => mixHex(0, q, Math.min(1, k * v)), hold = rng() < o.snowy ? rng.range(1.5, 2.2) : rng.range(0.6, 1.1), cr = mixHex(o.deep, o.mid, 0.3);
      leaf.tri(at(inner, a - w, h), at(inner, a + w, h), tip, nm(a, 0.62, -0.5), nm(a, 0.62, 0.5), nm(a, hold, 0), cr, c(o.mid, 0.6), c(o.tip, 1));
    }
  }
  return { leaf: leaf.done('needles', o.snow) };
}
const PINE = { deep: 0x14291f, mid: 0x417d58, tip: 0x79a87a, snow: 0.75, snowy: 0.4 }, JUNIPER = { deep: 0x1d2b1a, mid: 0x4c6a41, tip: 0x7c9160, snow: 0.6, snowy: 0.4 }, RUST = { deep: 0x2a1f19, mid: 0x7a5540, tip: 0xa07a62, snow: 0.08, snowy: 0 };
const lazy = <T>(make: () => T) => { let v: T | undefined; return () => (v ??= make()); };
const firs = lazy(() => [41, 42].map((q) => growFir(q, { ...PINE, whorls: 12, n0: 27, n1: 7 })));
const bigFirs = lazy(() => [43, 44].map((q) => growFir(q, { ...PINE, whorls: 18, n0: 32, n1: 7, rise: 0.10 })));
const smallFirs = lazy(() => [45, 46].map((q) => growFir(q, { ...PINE, whorls: 8, n0: 17, n1: 6 })));
const cedars = lazy(() => [51, 52, 53].map((q) => growFir(q, { ...JUNIPER, whorls: 9, n0: 15, n1: 7, shape: 0.72, ragged: 0.26, rise: 0.17 })));
const wilds = lazy(() => [54, 55, 56].map((q) => growFir(q, { ...PINE, whorls: 5, n0: 9, n1: 5, rise: 0.2, ragged: 0.22 })));
// no core: the trunk shows between the sprays
const cypresses = lazy(() => [57, 58].map((q) => growFir(q, { ...RUST, whorls: 14, n0: 8, n1: 5, shape: 0.62, ragged: 0.34, rise: 0.12, droop: 0.02, core: 0, slim: 0.55, loose: 0.05 })));

/** Bald cypress for the lakeshore: tall, feathery, rust coloured. ~10 tall at s=1. */
export function cypress(b: Builder, x: number, z: number, s: number, rng: Rng) {
  const ry = rng() * TAU, w = rng.range(0.9, 1.12), pick = rng(); burn(rng, 5);
  b.push(x, 0, z, ry, s);
  b.rod([0, -0.1, 0], [0, 1.1, 0], 0.85, C.bark, { r2: 0.34, sides: 5, snow: 0, mat: 'bark' }).rod([0, 1, 0], [0, 4, 0], 0.32, C.bark, { r2: 0.23, sides: 4, snow: 0, mat: 'bark' }).rod([0, 4, 0], [0, 9.6, 0], 0.23, C.bark, { r2: 0.05, sides: 3, snow: 0, mat: 'bark' });
  const t = cypresses()[pick < 0.5 ? 0 : 1], p = { y: 1.9, sx: 2.3 * w, sy: 8.1, sz: 2.3 * w };
  t.leaf(b, p); b.pop();
}
/** Undecorated evergreen (Ashe juniper / "cedar"). ~6 tall at s=1. */
export function cedar(b: Builder, x: number, z: number, s: number, rng: Rng) {
  const ry = rng() * TAU, w = rng.range(0.88, 1.12), pick = rng(), tone = rng(); burn(rng, 7);
  b.push(x, 0, z, ry, s);
  b.rod([0, -0.1, 0], [0, 1.2, 0], 0.3, C.bark, { r2: 0.22, sides: 4, snow: 0, mat: 'bark' });
  const t = cedars()[Math.floor(pick * 3)], p = { y: 0.45, sx: 1.95 * w, sy: 5.7, sz: 1.95 * w };
  t.leaf(b, p, 0x0f1c18, tone * 0.35); b.pop();
}
/** Slim wild conifer, light enough to plant by the hundred. ~6 tall. */
export function pine(b: Builder, variant: number) {
  const t = wilds()[variant % 3], p = { y: 0.45, sx: 1.75, sy: 5.9, sz: 1.75 };
  b.rod([0, -0.1, 0], [0, 0.9, 0], 0.22, C.bark, { sides: 3, snow: 0, mat: 'bark' }); t.leaf(b, p);
}
/** Winter branches: one trunk dividing into finer and finer twigs. ~9 tall. Returns the main limbs, for hanging lights. */
export function bareTree(b: Builder, rng: Rng): V3[][] {
  const L = new Leaves(), bark = 0x4b4240, fork: V3 = [rng.range(-0.15, 0.2), 2.5, 0.05], runs: V3[][] = [];
  limb(L, [[0, -0.15, 0], [0.08, 1.2, 0.04], fork], 0.40, 0.27, 5, bark);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + rng() * 0.8, cs = Math.cos(a), sn = Math.sin(a), r = rng.range(1.2, 1.7), k: V3 = [cs * r, rng.range(4.7, 5.9), sn * r], mid: V3 = [cs * r * 0.62, 3.6, sn * r * 0.62];
    limb(L, [fork, mid, k], 0.19, 0.10, 3, bark); runs.push([fork, k]);
    for (let j = 0; j < 3; j++) {
      const c = a + (j - 1) * rng.range(0.5, 0.85), m = rng.range(2.0, 3.2), tip: V3 = [Math.cos(c) * m, rng.range(6.6, 8.8) - Math.abs(j - 1) * 0.5, Math.sin(c) * m], from: V3 = j === 1 ? k : [(mid[0] + k[0]) / 2, (mid[1] + k[1]) / 2, (mid[2] + k[2]) / 2];
      const knee: V3 = [(from[0] + tip[0]) / 2 + Math.cos(c) * 0.25, (from[1] + tip[1]) / 2 - 0.15, (from[2] + tip[2]) / 2 + Math.sin(c) * 0.25];
      limb(L, [from, knee, tip], 0.085, 0.02, 3, bark); if (j === 1) runs.push([k, tip]);
      { const e = c + (j % 2 ? 0.75 : -0.75) + rng.range(-0.2, 0.2), g = rng.range(0.8, 1.3); limb(L, [knee, [knee[0] + Math.cos(e) * g, knee[1] + rng.range(0.6, 1.3), knee[2] + Math.sin(e) * g]], 0.05, 0.015, 3, bark); }
    }
  }
  L.done('bark', 0.75)(b);
  return runs;
}

/** Five-pointed star with a raised centre, facing +-z; radius 1. */
const STAR = lazy(() => {
  const t: number[] = [], P = Array.from({ length: 10 }, (_, i): [number, number] => { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.42 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; });
  P.forEach((p, i) => { const q = P[(i + 1) % 10]; t.push(...p, 0, ...q, 0, 0, 0, 0.24, ...q, 0, ...p, 0, 0, 0, -0.24); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals(); return g;
});
const TREE_WHITES = [WARM_BULBS[0], WARM_BULBS[1], 0xffcf86, WARM_BULBS[2]] as const;
/** Decorated Christmas tree of height h standing at y. Warm white unless told otherwise. */
export function xmasTree(b: Builder, x: number, y: number, z: number, h: number, o: { bulbs?: readonly number[]; star?: boolean; snow?: number; size?: number } = {}) {
  const k = h / 10, bulbs = o.bulbs ?? TREE_WHITES, size = (o.size ?? 0.35 + h * 0.05) * 0.78, seed = Math.abs(Math.round(x * 7 + z * 13 + h * 5));
  b.push(x, y, z);
  b.rod([0, 0, 0], [0, 1.6 * k, 0], 0.42 * k, C.bark, { r2: 0.34 * k, sides: 5, snow: 0, mat: 'bark' });
  const t = (h > 9 ? bigFirs : h < 4.5 ? smallFirs : firs)()[seed % 2], p = { y: 0.85 * k, ry: seed * 1.7, sx: 3.6 * k, sy: 9.7 * k, sz: 3.6 * k };
  t.leaf(b, (o.snow ?? 1) > 0 ? p : { ...p, snow: 0 });
  // one long strand wound from the hem to the tip, riding on the boughs, with dull red ornaments between
  const gap = 0.6 + h * 0.055, N = Math.max(26, Math.round((Math.PI * 3.6 * k * 9.8 * k) / (gap * gap * 0.62))), turns = Math.sqrt(N) * 0.92, rng = makeRng(seed + 5);
  for (let i = 0; i < N; i++) {
    const v = 1 - Math.sqrt(1 - (i + 0.5) / N), a = v * turns * TAU + rng.range(-0.05, 0.05), r = (Math.pow(1 - v, 0.9) * 3.5 + 0.1) * k * rng.range(0.84, 1.0), u = (1.0 + v * 9.5) * k + (3.5 * (1 - v) * k - r) * 0.3 + rng.range(-0.1, 0.1) * k;
    if (i % 7 === 3 && !o.bulbs) b.bulb(Math.cos(a) * r, u, Math.sin(a) * r, 0x9c1f1c, size * 1.15, 0, 0);
    else b.bulb(Math.cos(a) * r, u, Math.sin(a) * r, bulbs[i % bulbs.length], size * rng.range(0.8, 1.05), 0.35, (i * 0.381) % 1);
  }
  if (o.star !== false) b.mesh(STAR(), C.candle, { y: 11.0 * k, ry: 0.42, s: 0.8 * k, glow: 0.55 }).halo(0, 11.0 * k, 0, C.candle, 4.2 * k, 0.34);
  b.pop();
}

/* ------------------------------------------------ dry garden ------------------------------------------------ */

const AGAVE = (_x: number, y: number) => mixHex(0x2f4c46, 0x7d9a86, y / 1.4);
/** Agave / prickly pear for dry-garden corners. */
export function agave(b: Builder, x: number, z: number, s: number, rng: Rng) {
  for (let i = 0; i < 10; i++) {
    const outer = i < 6, a = (i / (outer ? 6 : 4)) * TAU + rng() * 0.3 + (outer ? 0 : 0.5);
    b.push(x, 0, z, a, s).cone(outer ? 0.24 : 0.2, outer ? 1.6 : 1.35, 4, AGAVE, { rx: outer ? 0.98 : 0.42, sz: 0.55, snow: 0.55, smooth: true }).pop();
  }
}
