import * as THREE from 'three';
import { bus } from '../../core/bus';
import { C, WARM_BULBS } from '../../core/palette';
import { makeRng } from '../../core/rng';
import { Builder, type P } from '../../kit/Builder';
import { FONT_SIGN, fitText } from '../../kit/signs';
import { DELIVERIES, SITES } from '../layout';
import { lamp, wreath } from '../props/street';
import { xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';
import { facade, mix, streetGlow, wash } from './skyline';

type V3 = [number, number, number];
const ICE_WHITE = 0xdcf1ff, SILVER = 0xa9bfe8, STEEL = 0x5d7cc0;
const FROST_WINDOWS = [0xbfe2ff, 0x9fd0ff, 0xd9ecff, 0x8fc4ff, 0xffd59a] as const;
const OWL_Y = 34.4;

/** Square floor plan with chamfered corners, counter-clockwise from above. */
const octagon = (r: number, c: number): [number, number][] =>
  [[-r + c, r], [r - c, r], [r, r - c], [r, -r + c], [r - c, -r], [-r + c, -r], [-r, -r + c], [-r, r - c]];

/** One flat glass pane (convex, counter-clockwise from outside), visible from behind as well. */
function pane(b: Builder, pts: V3[], color: number, glow: number) {
  const t: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) t.push(...pts[0], ...pts[i], ...pts[i + 1], ...pts[0], ...pts[i + 1], ...pts[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3));
  g.computeVertexNormals();
  b.mesh(g, color, { glow, snow: 0 });
  g.dispose();
}

interface Petal { base: number; hw: number; z: number; shoulder: number; shw: number; sz: number; apex: number; az: number; fold: number }
/** A folded gable of glass leaning in toward the spire: the piece the whole crown is made of. */
function petal(b: Builder, ry: number, o: Petal, lit: number, shade: number, glow: number) {
  const L: V3 = [-o.hw, o.base, o.z], R: V3 = [o.hw, o.base, o.z], F: V3 = [0, o.base, o.z + o.fold];
  const l: V3 = [-o.shw, o.shoulder, o.sz], r: V3 = [o.shw, o.shoulder, o.sz], f: V3 = [0, o.shoulder, o.sz + o.fold], a: V3 = [0, o.apex, o.az];
  b.at(0, 0, 0, ry, () => {
    pane(b, [L, F, f, l], shade, glow * 0.8);
    pane(b, [F, R, r, f], lit, glow);
    pane(b, [l, f, a], mix(shade, ICE_WHITE, 0.12), glow);
    pane(b, [f, r, a], mix(lit, ICE_WHITE, 0.3), glow * 1.2);
    const edge: P & { sides: number } = { glow: 0.42, sides: 4 };
    for (const [p, q] of [[L, l], [l, a], [R, r], [r, a], [f, a]] as [V3, V3][]) b.rod(p, q, 0.1, 0xcfeaff, edge);
  });
}

/** Snowflake of light in the local x/y plane, centred on the origin. */
export function snowflake(b: Builder, r: number, color: number = C.ice, tube = 0.1) {
  for (let i = 0; i < 6; i++) {
    b.pushR(0, 0, 0, 0, 0, (i * Math.PI) / 3).rod([0, 0, 0], [0, r, 0], tube, color, { glow: 0.48, sides: 4 });
    for (const [at, len] of [[0.42, 0.26], [0.68, 0.24]]) for (const s of [-1, 1]) {
      b.rod([0, r * at, 0], [s * r * len, r * (at + len * 0.8), 0], tube * 0.85, color, { glow: 0.42, sides: 4 });
    }
    b.bulb(0, r, 0.1, C.ice, r * 0.2, 0.5, i / 6).pop();
  }
  b.sphere(r * 0.13, ICE_WHITE, { glow: 0.5, detail: 0 });
}

/** Icicle lights hanging off a ledge that runs along local x. */
function icicles(b: Builder, w: number, y: number, z: number, seed: number) {
  const rng = makeRng(seed);
  for (let x = -w / 2 + 0.3; x < w / 2; x += 0.62) {
    const len = rng.range(0.45, 1.5);
    b.cyl(0.13, 0, len, 4, mix(C.ice, ICE_WHITE, rng()), { x, y: y - len, z, glow: 0.42 });
    if (rng.chance(0.3)) b.bulb(x, y - len, z, ICE_WHITE, 0.45, 0.9, rng());
  }
}

/** Both round amber owl eyes, centred between them. */
function owlEyes(b: Builder) {
  for (const s of [-1, 1]) {
    b.cyl(1.02, 1.02, 0.16, 12, C.amber, { x: s * 1.16, z: 0, rx: Math.PI / 2, glow: 0.55 });
    b.cyl(0.48, 0.48, 0.12, 10, C.ink, { x: s * 1.16, z: 0.14, rx: Math.PI / 2, snow: 0 });
    b.sphere(0.15, C.cream, { x: s * 1.16 + 0.17, y: 0.2, z: 0.26, detail: 0, glow: 0.8 });
  }
}

export default function frost(ctx: WorldCtx) {
  const { x: X, z: Z } = SITES.frost, drop = DELIVERIES.find((d) => d.id === 'frost')!;
  const b = new Builder(), rng = makeRng(515);
  b.push(X, 0, Z);

  /* granite podium with a glowing lobby */
  b.box(25.5, 0.5, 25.5, C.sidewalk);
  b.box(23, 5, 23, 0x8f9ccb, { y: 0.5 }).box(24, 0.7, 24, SILVER, { y: 5.4 });
  for (const ry of [0, Math.PI / 2]) b.at(0, 0, 0, ry, () => {
    b.box(9, 4, 0.2, 0xffc97c, { y: 0.6, z: 11.5, glow: 0.36 });
    for (let i = -3; i <= 3; i++) b.box(0.22, 4.1, 0.3, 0x39477f, { x: i * 1.5, y: 0.5, z: 11.62, snow: 0 });
    b.box(9.4, 0.22, 0.34, 0x39477f, { y: 3.1, z: 11.62, snow: 0 });
    b.box(10.4, 0.35, 2.6, SILVER, { y: 4.55, z: 12.4 });
    for (const x of [-8.4, 8.4]) {
      b.windows({ x, y: 1.2, z: 11.5, w: 4.4, h: 3.4, cols: 3, rows: 1, rng, lit: 0.9, fillX: 0.7, fillY: 0.9 });
      wreath(b, x, 4.35, 11.7, 0.55);
    }
    icicles(b, 24, 5.45, 12.05, 40 + Math.round(ry * 10));
    b.pool(0, 14.5, 9, C.candle, 0.4);
  });

  /* shaft: chamfered glass, with a taller silver bay on each face */
  const glass = (h: number) => (_x: number, y: number) => mix(0x3b5aa8, 0x8fb4ee, y / h);
  b.prism(octagon(9, 2.3), 24.6, glass(24.6), { y: 5.8, snow: 0.9 });
  b.prism(octagon(9.35, 2.3), 0.5, SILVER, { y: 30.2 });
  b.prism(octagon(7.7, 3.4), 7, glass(7), { y: 30.4 });
  for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) b.at(0, 0, 0, ry, () => {
    const seen = ry === 0 || ry === Math.PI / 2;
    b.box(9.6, 27, 1.4, glass(27), { y: 5.8, z: 9.1 });
    b.box(10, 0.5, 1.9, SILVER, { y: 32.6, z: 9.05 });
    if (!seen) return;
    for (let i = 0; i <= 6; i++) b.box(i % 6 ? 0.16 : 0.36, 26.8, 0.3, i % 6 ? STEEL : SILVER, { x: -4.8 + i * 1.6, y: 5.9, z: 9.88, snow: 0 });
    for (const x of [-5.75, 5.75]) b.windows({ x, y: 7, z: 9, w: 1.5, h: 22.4, cols: 1, rows: 13, rng, lit: 0.45, colors: FROST_WINDOWS, dark: 0x3c5aa6, glow: 0.36, fillX: 0.8 });
    for (const y of [11.6, 17.4, 23.2, 29]) b.box(9.7, 0.2, 0.36, SILVER, { y, z: 9.88, snow: 0.5 });
    icicles(b, 9.4, 32.6, 9.95, 60 + Math.round(ry * 10));
  });
  facade(b, rng, 9.6, 9.6, 6.1, 26.1, 6, 6, 18, { off: 9.8, colors: FROST_WINDOWS, dark: 0x3c5aa6, glow: 0.38, fillX: 0.76, fillY: 0.6, moods: [0.12, 0.3, 0.55, 0.85] });

  /* corners: a column of windows, and just under the crown the famous owl */
  for (const ry of [Math.PI / 4, -Math.PI / 4, (3 * Math.PI) / 4]) b.at(0, 0, 0, ry, () => {
    b.windows({ y: 7, z: 11.1, w: 2.9, h: 22.4, cols: 2, rows: 13, rng, lit: 0.4, colors: FROST_WINDOWS, dark: 0x3c5aa6, glow: 0.34, fillX: 0.76 });
    const o = 8.5;
    b.push(0, OWL_Y, o);
    for (const s of [-1, 1]) b.torus(1.16, 0.17, SILVER, { x: s * 1.16, z: 0.12, segs: 12, sides: 4, snow: 0.4 });
    if (ry !== Math.PI / 4) owlEyes(b);
    b.cyl(0.42, 0, 1.15, 4, C.gold, { y: -1.75, z: 0.3, rx: 0.12, ry: Math.PI / 4, snow: 0, glow: 0.2 });
    b.pop();
  });

  /* the crown: interlocking rings of folded glass, their tips standing free of a lit core */
  b.push(0, 1.6, 0);
  b.loft([[-6, 33.4, 6], [6, 33.4, 6], [6, 33.4, -6], [-6, 33.4, -6]], [[-0.8, 50, 0.8], [0.8, 50, 0.8], [0.8, 50, -0.8], [-0.8, 50, -0.8]], (_x, y) => mix(0xc4e8ff, 0x7fb8f5, (y - 33) / 12), { glow: 0.42 });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, c = a + Math.PI / 4;
    petal(b, a, { base: 32.6, hw: 4.5, z: 7.75, shoulder: 38.6, shw: 4.7, sz: 7.5, apex: 46.4, az: 4.3, fold: 1 }, 0xc0e3ff, 0x6fa8f0, 0.25);
    petal(b, c, { base: 35.7, hw: 1.5, z: 8, shoulder: 39.4, shw: 2.3, sz: 8.2, apex: 45.6, az: 5.7, fold: 0.7 }, 0xc6e6ff, 0x6da2ea, 0.24);
    petal(b, c, { base: 40, hw: 2.7, z: 5.5, shoulder: 44, shw: 2.6, sz: 4.9, apex: 50.6, az: 2.5, fold: 0.9 }, 0xc8e8ff, 0x74aef2, 0.28);
    petal(b, a, { base: 43.4, hw: 2, z: 3.3, shoulder: 47, shw: 1.7, sz: 2.7, apex: 53, az: 0.7, fold: 0.6 }, 0xd0ebff, 0x7db0f0, 0.28);
  }
  b.sphere(0.5, ICE_WHITE, { y: 53.2, detail: 0, glow: 0.8 }).bulb(0, 53.2, 0.4, ICE_WHITE, 3, 0.4);
  b.pop();

  /* a snowflake of light on each visible face */
  for (const ry of [0, Math.PI / 2]) b.at(0, 0, 0, ry, () => { b.push(0, 22, 10.35); snowflake(b, 4.1, 0xbfe6ff, 0.15); b.pop(); wash(b, 0, 22, 10.6, 8.5, C.ice, 0.3); });
  b.sign('frost-name', 7, 1.1, (g, w, h) => {
    g.fillStyle = '#e4f4ff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, 'FROST BANK TOWER', w / 2, h * 0.55, w * 0.96, h * 0.95, FONT_SIGN, '600');
  }, { y: 6.35, z: 12.02, glow: 0.7, ppu: 60 });

  /* plaza: pale paving with an inlaid snowflake exactly where the present lands */
  const pz = drop.z - Z;
  b.strip([[0, 13], [0, pz + 9]], 26, 0x8f98cc, { y: 0.03, snow: 0.35 });
  b.cyl(6.6, 6.6, 0.02, 24, 0x5a6fb4, { y: 0.04, z: pz, snow: 0.1 });
  for (let i = 0; i < 6; i++) {
    b.pushR(0, 0.075, pz, -Math.PI / 2, 0, (i * Math.PI) / 3);
    b.box(0.5, 5.7, 0.02, 0xd4e6ff, { snow: 0 });
    for (const [y, l] of [[2.2, 1.7], [3.7, 1.5]]) for (const s of [-1, 1]) b.box(0.36, l, 0.02, 0xd4e6ff, { y, rz: -s * 0.9, snow: 0 });
    b.pop();
  }
  b.pool(0, pz, 9, C.ice, 0.3);
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; b.bulb(Math.cos(a) * 6.6, 0.25, pz + Math.sin(a) * 6.6, i % 2 ? C.ice : ICE_WHITE, 0.6, 0.6, i / 20); }
  for (const s of [-1, 1]) {
    b.cyl(1.7, 1.4, 0.9, 8, STEEL, { x: s * 9.6, z: pz - 4 });
    xmasTree(b, s * 9.6, 0.7, pz - 4, 7.5, { bulbs: [C.ice, ICE_WHITE, 0x7fb4ff], size: 0.7 });
    lamp(b, s * 10.6, pz + 5.5, { color: WARM_BULBS[0] });
    b.box(3, 0.22, 0.9, C.wood, { x: s * 8.2, y: 0.5, z: pz + 7.4 }).box(2.4, 0.5, 0.5, 0x4d5a94, { x: s * 8.2, z: pz + 7.4, snow: 0 });
  }
  b.pop();
  streetGlow(ctx.add(b));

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
