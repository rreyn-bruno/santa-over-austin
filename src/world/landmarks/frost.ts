import * as THREE from 'three';
import { bus } from '../../core/bus';
import { C, WARM_BULBS } from '../../core/palette';
import { makeRng } from '../../core/rng';
import { Builder, type P } from '../../kit/Builder';
import { FONT_SIGN, fitText } from '../../kit/signs';
import { DELIVERIES, SITES } from '../layout';
import { lamp, light, wreath } from '../props/street';
import { xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';
import { curtain, facade, mix } from './skyline';

type V3 = [number, number, number];
const PALE = 0xe2e9ee, INK = 0x15191f, SILVER = 0xa0abb8, STEEL = 0x5c6978, DARK = 0x3a4857, GLASS = 0x5682ae, GRANITE = 0x85878a;
const OWL_Y = 34.4;
const IRON: P = { mat: 'plain', snow: 0 };

/** Square floor plan with chamfered corners, counter-clockwise from above. */
const octagon = (r: number, c: number): [number, number][] =>
  [[-r + c, r], [r - c, r], [r, r - c], [r, -r + c], [r - c, -r], [-r + c, -r], [-r, -r + c], [-r, r - c]];

const at = (p: V3, q: V3, t: number): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
/**
 * One sheet of frosted glass from foot edge a-b up to head edge d-c (d = c makes a point), lit from inside: brightest at
 * the foot where the fittings are, fading upward. Visible from behind as well.
 */
function sheet(b: Builder, a: V3, c0: V3, c: V3, d: V3, base: number, top: number, tone: number, glow: number) {
  const n = 3, t: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = at(a, d, i / n), q = at(c0, c, i / n), r = at(c0, c, (i + 1) / n), u = at(a, d, (i + 1) / n);
    t.push(...p, ...q, ...r, ...p, ...r, ...q); if (i < n - 1 || d !== c) t.push(...p, ...r, ...u, ...p, ...u, ...r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals();
  b.mesh(g, (_x, y) => { const k = Math.max(0, 1 - (y - base) / (top - base)); return mix(mix(0x16263a, tone, 0.2), tone, 0.06 + 0.94 * k ** 1.7); }, { glow, snow: 0, mat: 'plain' });
  g.dispose();
}

interface Petal { base: number; hw: number; z: number; shoulder: number; shw: number; sz: number; apex: number; az: number; fold: number }
/** A folded gable of glass leaning in toward the spire: the piece the whole crown is made of. Steel glazing bars on the seen ones. */
function petal(b: Builder, ry: number, o: Petal, tone: number, glow: number, seen: boolean) {
  const L: V3 = [-o.hw, o.base, o.z], R: V3 = [o.hw, o.base, o.z], F: V3 = [0, o.base, o.z + o.fold];
  const l: V3 = [-o.shw, o.shoulder, o.sz], r: V3 = [o.shw, o.shoulder, o.sz], f: V3 = [0, o.shoulder, o.sz + o.fold], a: V3 = [0, o.apex, o.az];
  b.at(0, 0, 0, ry, () => {
    sheet(b, L, F, f, l, o.base, o.apex, mix(tone, 0x5c7d9c, 0.4), glow); sheet(b, F, R, r, f, o.base, o.apex, tone, glow);
    sheet(b, l, f, a, a, o.base, o.apex, mix(tone, 0x5c7d9c, 0.4), glow); sheet(b, f, r, a, a, o.base, o.apex, tone, glow);
    for (const [p, q] of [[L, l], [l, a], [R, r], [r, a], [F, f], [f, a]] as [V3, V3][]) b.rod(p, q, 0.075, SILVER, { ...IRON, sides: 3 });
    if (!seen) return;
    const bar: P & { sides: number } = { ...IRON, sides: 3 };
    for (let i = 1; i <= 2; i++) { const t = i / 2; b.rod(at(L, l, t), at(F, f, t), 0.035, STEEL, bar).rod(at(F, f, t), at(R, r, t), 0.035, STEEL, bar); }
    for (let i = 1; i <= 2; i++) { const t = i / 3; b.rod(at(l, a, t), at(f, a, t), 0.035, STEEL, bar).rod(at(f, a, t), at(r, a, t), 0.035, STEEL, bar); }
    b.rod(at(L, F, 0.5), at(l, f, 0.5), 0.03, STEEL, bar).rod(at(F, R, 0.5), at(f, r, 0.5), 0.03, STEEL, bar);
  });
}

/** Snowflake of small warm-white lamps on a steel frame, in the local x/y plane, centred on the origin. */
export function snowflake(b: Builder, r: number, color: number = PALE, tube = 0.1) {
  for (let i = 0; i < 6; i++) {
    b.pushR(0, 0, 0, 0, 0, (i * Math.PI) / 3).rod([0, 0, 0], [0, r, 0], tube, color, { glow: 0.36, sides: 3, mat: 'plain' });
    for (const [t, len] of [[0.42, 0.26], [0.68, 0.24]]) for (const s of [-1, 1]) b.rod([0, r * t, 0], [s * r * len, r * (t + len * 0.8), 0], tube * 0.8, color, { glow: 0.33, sides: 3, mat: 'plain' });
    b.bulb(0, r, 0.1, C.candle, r * 0.13, 0.3, i / 6).pop();
  }
}

/** Real icicles off a ledge that runs along local x: a few clusters, not a fringe. */
function icicles(b: Builder, w: number, y: number, z: number, seed: number) {
  const rng = makeRng(seed);
  for (let x = -w / 2 + 0.3; x < w / 2; x += 0.42) {
    if (rng.chance(0.68)) continue;
    const len = rng.range(0.2, 0.55) * (rng.chance(0.2) ? 2 : 1);
    b.cyl(0.06, 0, len, 3, 0x9fb2c6, { x, y: y - len, z, snow: 0, mat: 'gloss' });
  }
}

/** Two lamps like clock dials, centred between them: opal glass, twelve ticks, a dark boss. From the street it is an owl. */
function owlEyes(b: Builder) {
  for (const s of [-1, 1]) {
    b.push(s * 1.16, 0, 0);
    b.cyl(0.94, 0.94, 0.12, 24, 0xe9b866, { rx: Math.PI / 2, glow: 0.36, snow: 0, mat: 'plain' });
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; b.box(i % 3 ? 0.05 : 0.09, i % 3 ? 0.14 : 0.24, 0.03, INK, { x: Math.sin(a) * 0.76, y: Math.cos(a) * 0.76, z: 0.13, rz: -a, ...IRON }); }
    b.cyl(0.36, 0.42, 0.12, 16, INK, { z: 0.1, rx: Math.PI / 2, ...IRON }).cyl(0.1, 0.1, 0.03, 8, 0xd8c8a8, { x: 0.12, y: 0.12, z: 0.22, rx: Math.PI / 2, snow: 0, mat: 'gloss' }).pop();
  }
}

export default function frost(ctx: WorldCtx) {
  const { x: X, z: Z } = SITES.frost, drop = DELIVERIES.find((d) => d.id === 'frost')!;
  const b = new Builder(), rng = makeRng(515);
  b.push(X, 0, Z);

  /* granite podium with a glowing lobby */
  b.box(25.5, 0.5, 25.5, C.sidewalk);
  b.box(23, 5, 23, GRANITE, { y: 0.5, mat: 'stone', snow: 0 }).box(24, 0.5, 24, 0x9a9b9c, { y: 5.5, mat: 'stone' });
  for (const ry of [0, Math.PI / 2]) b.at(0, 0, 0, ry, () => {
    b.box(9.3, 4.1, 0.1, DARK, { y: 0.5, z: 11.5, ...IRON });
    for (let i = 0; i < 6; i++) b.pane(1.36, 2.45, 0xffcf98, { x: -3.75 + i * 1.5, y: 0.62, z: 11.58, glow: 0.34 }).pane(1.36, 1.2, 0xffcf98, { x: -3.75 + i * 1.5, y: 3.25, z: 11.58, glow: 0.28 });
    b.box(10.4, 0.26, 2.6, SILVER, { y: 4.6, z: 12.4, mat: 'metal' });
    for (const x of [-8.4, 8.4]) {
      b.windows({ x, y: 1.2, z: 11.5, w: 4.4, h: 3.1, cols: 3, rows: 1, rng, lit: 0.6, glow: 0.3, fillX: 0.76, fillY: 0.92 });
      wreath(b, x, 4.7, 11.66, 0.5);
    }
    icicles(b, 24, 5.45, 12.05, 40 + Math.round(ry * 10));
    b.pool(0, 13.4, 5, C.candle, 0.24);
  });

  /* shaft: chamfered glass, with a taller silver bay on each face */
  b.prism(octagon(9, 2.3), 24.6, DARK, { y: 5.8, snow: 0.9, mat: 'plain' });
  b.prism(octagon(9.25, 2.3), 0.4, SILVER, { y: 30.25, mat: 'plain' });
  b.prism(octagon(7.7, 3.4), 7, 0x2a3a4d, { y: 30.4, mat: 'gloss', snow: 0.9 });
  for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) b.at(0, 0, 0, ry, () => {
    const seen = ry === 0 || ry === Math.PI / 2;
    b.box(9.6, 27, 1.4, DARK, { y: 5.8, z: 9.1, mat: 'plain' });
    b.box(9.9, 0.4, 1.8, SILVER, { y: 32.6, z: 9.05, mat: 'plain' });
    if (!seen) return;
    for (let i = 0; i <= 6; i++) b.box(i % 6 ? 0.1 : 0.3, 26.8, 0.26, i % 6 ? STEEL : SILVER, { x: -4.8 + i * 1.6, y: 5.9, z: 9.88, ...IRON });
    for (const x of [-5.75, 5.75]) curtain(b, { rng, x, y: 7, z: 9, w: 1.5, h: 22.4, cols: 1, rows: 13, glass: GLASS });
    for (const y of [11.6, 17.4, 23.2, 29]) b.box(9.7, 0.14, 0.3, SILVER, { y, z: 9.88, mat: 'plain', snow: 0.9 });
    icicles(b, 9.4, 32.6, 9.9, 60 + Math.round(ry * 10));
  });
  facade(b, rng, 9.6, 9.6, 6.1, 26.1, 6, 6, 18, { off: 9.8, inset: 0.05, glass: GLASS, fillX: 0.92, fillY: 0.7 });

  /* corners: a column of windows, and just under the crown the famous owl */
  for (const ry of [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4]) b.at(0, 0, 0, ry, () => {
    if (ry <= Math.PI / 4) curtain(b, { rng, y: 7, z: 11.1, w: 2.9, h: 22.4, cols: 2, rows: 13, glass: GLASS });
    const o = 8.5;
    b.push(0, OWL_Y, o);
    for (const s of [-1, 1]) b.torus(1.06, 0.1, SILVER, { x: s * 1.16, z: 0.08, segs: 18, sides: 4, snow: 0.7, mat: 'metal', smooth: true });
    if (ry !== Math.PI / 4) owlEyes(b);
    // a folded steel fin that happens to look like a beak
    b.cyl(0.36, 0, 1.2, 4, 0x8a7040, { y: -1.7, z: 0.16, rx: 0.12, ry: Math.PI / 4, ...IRON });
    b.pop();
  });

  /* the crown: interlocking rings of folded glass, their tips standing free of a lit core */
  b.push(0, 1.6, 0);
  b.loft([[-5.6, 33.4, 5.6], [5.6, 33.4, 5.6], [5.6, 33.4, -5.6], [-5.6, 33.4, -5.6]], [[-0.7, 49.5, 0.7], [0.7, 49.5, 0.7], [0.7, 49.5, -0.7], [-0.7, 49.5, -0.7]], (_x, y) => mix(0xe6eef2, 0x35546f, (y - 33) / 16), { glow: 0.3, mat: 'plain' });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, c = a + Math.PI / 4, sa = i < 2, sc = i !== 2;
    petal(b, a, { base: 32.6, hw: 4.5, z: 7.75, shoulder: 38.6, shw: 4.7, sz: 7.5, apex: 46.4, az: 4.3, fold: 1 }, 0xb8d2e6, 0.29, sa);
    petal(b, c, { base: 35.7, hw: 1.5, z: 8, shoulder: 39.4, shw: 2.3, sz: 8.2, apex: 45.6, az: 5.7, fold: 0.7 }, 0xb0cce2, 0.28, sc);
    petal(b, c, { base: 40, hw: 2.7, z: 5.5, shoulder: 44, shw: 2.6, sz: 4.9, apex: 50.6, az: 2.5, fold: 0.9 }, 0xc4daea, 0.28, sc);
    petal(b, a, { base: 43.4, hw: 2, z: 3.3, shoulder: 47, shw: 1.7, sz: 2.7, apex: 53, az: 0.7, fold: 0.6 }, 0xd0e2ee, 0.28, sa);
  }
  b.bulb(0, 53.2, 0.2, PALE, 1.6, 0.2);
  b.pop();

  /* a snowflake of light on each visible face */
  for (const ry of [0, Math.PI / 2]) b.at(0, 0, 0, ry, () => { b.push(0, 22, 10.25); snowflake(b, 3.9, PALE, 0.075); b.pop(); });
  b.sign('frost-name', 7, 1.1, (g, w, h) => {
    g.fillStyle = '#dfe6ea'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, 'FROST BANK TOWER', w / 2, h * 0.55, w * 0.96, h * 0.95, FONT_SIGN, '600');
  }, { y: 6.35, z: 12.02, glow: 0.42, ppu: 60 });

  /* plaza: pale paving with an inlaid snowflake exactly where the present lands */
  const pz = drop.z - Z;
  b.strip([[0, 13], [0, pz + 9]], 26, 0x73767c, { y: 0.03, snow: 0.6, mat: 'stone' });
  b.cyl(6.6, 6.6, 0.02, 32, 0x4b525c, { y: 0.04, z: pz, snow: 0.12, mat: 'stone' });
  for (let i = 0; i < 6; i++) {
    b.pushR(0, 0.075, pz, -Math.PI / 2, 0, (i * Math.PI) / 3);
    b.box(0.5, 5.7, 0.02, 0xa9b3bc, { snow: 0 });
    for (const [y, l] of [[2.2, 1.7], [3.7, 1.5]]) for (const s of [-1, 1]) b.box(0.36, l, 0.02, 0xa9b3bc, { y, rz: -s * 0.9, snow: 0 });
    b.pop();
  }
  b.pool(0, pz, 6, C.candle, 0.2);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; b.bulb(Math.cos(a) * 6.6, 0.25, pz + Math.sin(a) * 6.6, WARM_BULBS[i % 3], 0.4, 0.3, i / 20); }
  for (const s of [-1, 1]) {
    b.cyl(1.7, 1.4, 0.9, 12, GRANITE, { x: s * 9.6, z: pz - 4 });
    xmasTree(b, s * 9.6, 0.7, pz - 4, 7.5, { bulbs: WARM_BULBS, size: 0.62 });
    lamp(b, s * 10.6, pz + 5.5, { color: WARM_BULBS[0] });
    // slatted bench on cast legs
    for (const v of [-0.32, 0, 0.32]) b.box(3, 0.09, 0.26, C.wood, { x: s * 8.2, y: 0.52, z: pz + 7.4 + v, snow: 0.7 });
    for (const u of [-1.2, 1.2]) b.box(0.12, 0.52, 0.8, C.ink, { x: s * 8.2 + u, z: pz + 7.4, ...IRON });
  }
  // uplights behind the shoulder of the tower catch the foot of the crown and the owl
  for (const [u, v] of [[0, 9.6], [9.6, 0], [7.6, 7.6], [-7.6, 7.6], [7.6, -7.6]]) light(b, u, 33, v, 3.4, C.candle, 0.16);
  b.pop();
  ctx.add(b);

  ctx.solid(X, Z, 23, 23, 5.8);
  ctx.solid(X, Z, 20, 20, 33);
  ctx.solid(X, Z, 13, 13, 48);
  ctx.solid(X, Z, 4, 4, 55);

  /* the corner facing the camera is awake: it blinks now and then, and approves of presents */
  const e = new Builder();
  owlEyes(e);
  const eyes = e.build({ actor: true });
  eyes.position.set(X + Math.SQRT1_2 * 8.5, OWL_Y, Z + Math.SQRT1_2 * 8.5);
  eyes.rotation.y = Math.PI / 4;
  ctx.add(eyes);
  let happy = -99, now = 0;
  bus.on('delivered', (d) => { if (d.id === 'frost') happy = now; });
  ctx.onFrame((f) => {
    now = f.t;
    if (Math.hypot(f.sleigh.x - X, f.sleigh.z - Z) > 140) return;
    const since = f.t - happy, beat = since < 2.4 ? (since * 2.5) % 1 : (f.t % 5.3) * 2;
    eyes.scale.y = beat < 0.3 ? Math.max(0.08, Math.abs(beat / 0.15 - 1)) : 1;
  });
}
