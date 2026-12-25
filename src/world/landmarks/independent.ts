import * as THREE from 'three';
import { C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';
import { Builder } from '../../kit/Builder';
import { FONT_SIGN, fitText } from '../../kit/signs';
import { DELIVERIES, SITES } from '../layout';
import { gift, lamp, wreath } from '../props/street';
import { xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';
import { mix, streetGlow, wash } from './skyline';

const PALE = 0xe9e4f2, PALE_SHADE = 0xb9b8dc, FLOOR = 2.15;

/** Ribbon bow about 9 wide, knot at the origin, facing +z. */
export function bow(b: Builder, s = 1, color: number = C.red, trim: number = C.gold) {
  const loop = (k: number) => [[0, 0], [1.2, 1.2], [2.9, 2], [4.3, 1.6], [4.7, 0.2], [4, -1.1], [2.5, -1.3], [1, -0.7]].map(([x, y]) => new THREE.Vector2(0.9 + (x - 0.9) * k, 0.1 + (y - 0.1) * k));
  const ring = new THREE.Shape(loop(1)); ring.holes.push(new THREE.Path(loop(0.66)));
  const g = new THREE.ExtrudeGeometry(ring, { depth: 2, bevelEnabled: false }).translate(0, 0, -1);
  b.push(0, 0, 0, 0, s);
  for (const k of [-1, 1]) {
    b.extrude([[0, 0.4], [k * 1.5, -0.2], [k * 3.5, -5], [k * 2.3, -4.5], [k * 1.6, -5.7]], 0.4, mix(color, 0x000000, 0.18), { z: -0.35, snow: 0.1, glow: 0.2 });
    b.mesh(g, color, { sx: k, ry: -k * 0.28, rz: k * 0.12, z: 0.7, snow: 0.1, glow: 0.26 });
    b.mesh(new THREE.ShapeGeometry(new THREE.Shape(loop(0.67))), mix(color, C.ink, 0.45), { sx: k, ry: -k * 0.28, rz: k * 0.12, z: 0.35, snow: 0 });
  }
  b.sphere(1.05, trim, { z: 1.1, sx: 0.85, detail: 1, snow: 0.3, glow: 0.25 });
  b.pop();
  g.dispose();
}

/** One giant "Jenga" block: a glass core wrapped in a pale grid of slabs, piers and staggered balconies. */
function block(b: Builder, rng: Rng, x: number, z: number, y: number, w: number, d: number, floors: number) {
  const h = floors * FLOOR, cols = 6;
  b.push(x, y, z);
  b.box(w - 1.2, h, d - 1.2, (_x, v) => mix(0x2c3f86, 0x5878c0, v / h), { snow: 0 });
  for (let f = 0; f <= floors; f++) {
    const lip = f === 0 || f === floors;
    b.box(w + (lip ? 0.5 : 0), lip ? 0.75 : 0.26, d + (lip ? 0.5 : 0), lip ? PALE : 0xd9d5ec, { y: f * FLOOR - (lip ? 0.35 : 0.13), snow: lip ? 1 : 0.5 });
  }
  for (const [ry, span, off] of [[0, w, d / 2], [Math.PI / 2, d, w / 2]] as const) b.at(0, 0, 0, ry, () => {
    const cw = span / cols;
    b.windows({ y: 0.25, z: off - 0.6, w: span - 2.4, h: h - 0.2, cols, rows: floors, rng, lit: 0.52, glow: 0.46, fillX: 0.8, fillY: 0.66, dark: 0x25336f });
    for (let c = 0; c <= cols; c++) {
      const end = c === 0 || c === cols;
      b.box(end ? 1 : 0.3, h, end ? 1 : 0.7, end ? PALE : PALE_SHADE, { x: -span / 2 + c * cw + (c === 0 ? 0.4 : end ? -0.4 : 0), z: off - (end ? 0.4 : 0.3), snow: 0 });
    }
    for (let f = 0; f < floors; f++) for (let c = 0; c < cols; c++) {
      if ((f + c * 2) % 3 === 0) continue;
      b.box(cw * 0.94, 0.72, 0.16, (f + c) % 2 ? 0xc7cdee : PALE, { x: -span / 2 + (c + 0.5) * cw, y: f * FLOOR + 0.12, z: off - 0.02, snow: 0.7 });
      if (rng.chance(0.09)) b.lights([-span / 2 + (c + 0.1) * cw, f * FLOOR + 0.9, off + 0.12], [-span / 2 + (c + 0.9) * cw, f * FLOOR + 0.9, off + 0.12], rng.pick([WARM_BULBS, [C.red, 0x35d36b]]), { gap: 0.6, size: 0.55 });
    }
  });
  b.pop();
  return y + h;
}
/** Shadowy recessed floor between two blocks, lit from within, that makes them look stacked by hand. */
function gap(b: Builder, x: number, z: number, y: number, w: number, d: number, h: number) {
  b.box(w, h, d, 0x2a2a5c, { x, y, z, snow: 0 });
  for (const [ry, span, off] of [[0, w, d / 2], [Math.PI / 2, d, w / 2]] as const) b.at(x, 0, z, ry, () => b.box(span - 1, h * 0.5, 0.1, C.amber, { y: y + h * 0.25, z: off + 0.02, glow: 0.4 }));
}

export default function independent(ctx: WorldCtx) {
  const { x: X, z: Z } = SITES.independent, drop = DELIVERIES.find((d) => d.id === 'independent')!;
  const b = new Builder(), rng = makeRng(1717);
  b.push(X, 0, Z);

  /* podium: lobby and screened parking */
  b.box(29, 0.4, 29, C.sidewalk);
  b.box(25, 4.2, 24, 0x55609c, { y: 0.4 }).box(26.4, 0.8, 25.4, PALE, { y: 4.4 });
  b.box(24, 4.6, 23, 0x737cb6, { y: 5.2 }).box(25, 0.6, 24, PALE, { y: 9.6 });
  for (const [ry, span, off] of [[0, 25, 12], [Math.PI / 2, 24, 12.5]] as const) b.at(0, 0, 0, ry, () => {
    b.windows({ y: 0.6, z: off, w: span - 1.5, h: 3.6, cols: 8, rows: 1, rng, lit: 0.95, glow: 0.45, fillX: 0.84, fillY: 0.92 });
    for (let i = 0; i < 24; i++) b.box(0.3, 4.3, 0.5, i % 3 ? PALE_SHADE : PALE, { x: -span / 2 + 1 + (i * (span - 2)) / 23, y: 5.2, z: off - 0.45, snow: 0 });
    b.box(6.5, 0.35, 2.6, PALE, { y: 3.5, z: off + 1.2 });
    wreath(b, -7.2, 2.7, off + 0.2, 0.9); wreath(b, 7.2, 2.7, off + 0.2, 0.9);
    b.lights([-span / 2, 4.5, off + 0.85], [span / 2, 4.5, off + 0.85], WARM_BULBS, { gap: 0.75, size: 0.65 });
    b.pool(0, off + 3, 9, C.amber, 0.45);
  });
  b.sign('independent-name', 6, 0.95, (g, w, h) => {
    g.fillStyle = '#fff1d6'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fitText(g, 'THE INDEPENDENT', w / 2, h * 0.55, w * 0.96, h * 0.95, FONT_SIGN, '600');
  }, { y: 3.9, z: 13.45, glow: 0.75, ppu: 60 });

  /* the stack: every block nudged somewhere different, like a game nobody dares to finish */
  let y = 10.2;
  const g = 1.35, stack = [
    { x: 0.8, z: -0.6, w: 19, d: 18, n: 6 }, { x: -3, z: 2.2, w: 18.4, d: 18, n: 6 },
    { x: 3, z: -1, w: 17.6, d: 17, n: 6 }, { x: -1.6, z: 1.4, w: 16, d: 15.6, n: 4 },
  ];
  stack.forEach((s, i) => {
    gap(b, s.x * 0.5, s.z * 0.5, y, 13.5, 13, g);
    y += g;
    const y0 = y;
    y = block(b, rng, s.x, s.z, y, s.w, s.d, s.n) + 0.35;
    if (i !== 1) return;
    /* gift-wrapped */
    const h = y - y0;
    b.push(s.x, y0 - 0.4, s.z);
    b.box(3.5, h + 0.7, s.d + 1, C.gold, { snow: 0.12, glow: 0.22 }).box(s.w + 1, h + 0.7, 3.5, C.gold, { snow: 0.12, glow: 0.22 }).box(s.w + 1, 3.3, s.d + 1, C.gold, { y: h * 0.5 - 1.65, snow: 0.12, glow: 0.22 });
    b.box(2.7, h + 0.8, s.d + 1.3, C.red, { snow: 0.12, glow: 0.22 }).box(s.w + 1.3, h + 0.8, 2.7, C.red, { snow: 0.12, glow: 0.22 }).box(s.w + 1.4, 2.5, s.d + 1.4, C.red, { y: h * 0.5 - 1.25, snow: 0.12, glow: 0.24 });
    b.push(0, h * 0.5, s.d / 2 + 1); bow(b, 1.3); b.pop();
    b.push(s.w / 2 + 1, h * 0.5, 0, Math.PI / 2); bow(b, 0.95); b.pop();
    b.pop();
  });

  /* crown: a chunky open frame around the glowing top floor */
  const t = stack[3], cw = t.w - 0.6, cd = t.d - 0.6, H = 6.2;
  b.push(t.x, y, t.z);
  b.box(cw - 5, 3.4, cd - 5, 0x46549a).box(cw - 5.6, 2, cd - 4.9, C.candle, { y: 0.8, glow: 0.42 }).box(cw - 4.9, 2, cd - 5.6, C.candle, { y: 0.8, glow: 0.42 });
  for (const [ry, span, off] of [[0, cw - 5.6, (cd - 4.9) / 2], [Math.PI / 2, cd - 5.6, (cw - 4.9) / 2]] as const) b.at(0, 0, 0, ry, () => {
    for (let i = 0; i <= 6; i++) b.box(0.22, 2.4, 0.2, 0x46549a, { x: -span / 2 + (i * span) / 6, y: 0.6, z: off, snow: 0 });
  });
  for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) b.at(0, 0, 0, ry, () => {
    const odd = Math.abs(ry) === Math.PI / 2, span = odd ? cd : cw, off = (odd ? cw : cd) / 2;
    b.box(span, 1.25, 1.25, PALE, { y: H - 1.25, z: off - 0.62 }).box(1.25, H, 1.25, PALE, { x: span / 2 - 0.62, z: off - 0.62 });
    b.box(1, H, 1, PALE_SHADE, { x: -span / 6, z: off - 0.6 }).box(span / 3, 0.9, 0.9, PALE_SHADE, { x: span / 3 - 0.4, y: H * 0.45, z: off - 0.6 });
    b.box(span - 0.6, 0.2, 0.2, C.candle, { y: H - 1.45, z: off - 0.3, glow: 0.75 });
    b.box(0.2, H - 1.6, 0.2, C.candle, { x: span / 2 - 1.35, y: 0.1, z: off - 0.3, glow: 0.6 });
  });
  xmasTree(b, 0, 3.4, 0, 6.6, { size: 0.8 });
  wash(b, 0, 3, cd / 2 + 0.3, 12, C.candle, 0.24);
  b.pop();
  const top = y + H;

  /* forecourt: a ring of little gifts waiting for the big one */
  const pz = drop.z - Z;
  b.strip([[0, 13.5], [0, pz + 6]], 22, 0x959dcf, { y: 0.03, snow: 0.35 });
  b.cyl(6.2, 6.2, 0.02, 24, 0x6a6fae, { y: 0.04, z: pz, snow: 0.1 }).cyl(4.6, 4.6, 0.02, 24, 0xa9b0dd, { y: 0.055, z: pz, snow: 0.1 });
  b.pool(0, pz, 8.5, C.candle, 0.34);
  for (const s of [-1, 1]) {
    lamp(b, s * 9.4, pz - 3.5);
    b.cyl(1.2, 1, 0.8, 8, PALE_SHADE, { x: s * 8.7, z: pz + 3.6 });
    xmasTree(b, s * 8.7, 0.6, pz + 3.6, 5, { size: 0.6 });
  }
  gift(b, -7.2, 0, pz + 0.6, 1.5, C.pine, C.gold, 0.4);
  gift(b, -6.7, 0, pz - 1.4, 1.1, C.cream, C.red, -0.3);
  gift(b, 7.1, 0, pz - 0.4, 1.6, C.teal, C.cream, 0.7);
  b.pop();
  streetGlow(ctx.add(b));

  ctx.solid(X, Z, 26, 25, 10);
  ctx.solid(X - 0.6, Z + 0.4, 23, 21, 52);
  ctx.solid(X + t.x, Z + t.z, t.w, t.d, top);
}
