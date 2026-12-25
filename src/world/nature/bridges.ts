import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { FONT_SIGN } from '../../kit/signs';
import { C, WARM_BULBS } from '../../core/palette';
import { makeRng, smooth } from '../../core/rng';
import { BRIDGE_DECK_Y, CAMERA_YAW, CONGRESS_BRIDGE, lakeAt } from '../layout';
import { garland, wreath } from '../props/street';
import type { Surf } from '../../kit/shaders';
import type { WorldCtx } from '../types';

const IRON = 0x20262a, ASPHALT = 0x2c2d31;

export interface Bridge { id: string; x: number; w: number; z0: number; z1: number; top: number; ramp: number }
/** Road bridges over the lake. The deck starts at ground level at z0, rises smoothly over `ramp` units, and mirrors that to z1. */
export const BRIDGES = {
  congress: { id: 'congress', x: CONGRESS_BRIDGE.x, w: CONGRESS_BRIDGE.w, z0: 101.5, z1: 178.5, top: BRIDGE_DECK_Y, ramp: 26 },
  s1st: { id: 's1st', x: -66, w: 12, z0: 103.5, z1: 163, top: 4.6, ramp: 22 },
  lamar: { id: 'lamar', x: -218, w: 12, z0: 109.5, z1: 170, top: 5.2, ramp: 24 },
  i35: { id: 'i35', x: 152, w: 26, z0: 141, z1: 213, top: 5, ramp: 26 },
} satisfies Record<string, Bridge>;
/** Height of a bridge's road surface at z (0 off the bridge). */
export const deckY = (br: Bridge, z: number) => br.top * smooth(0, br.ramp, Math.min(z - br.z0, br.z1 - z));

const PF = { x: -190, w: 4.4, z0: 111, z1: 168, top: 5.4, ramp: 20 };
const pfX = (z: number) => PF.x + Math.sin(((z - PF.z0) / (PF.z1 - PF.z0)) * Math.PI * 2) * 4.5;
const pfY = (z: number) => 0.1 + deckY({ id: 'pf', ...PF }, z);

/** The five Congress spans: centre z and half width, sized to the tapering deck. */
const SPANS = (() => {
  const half = [4.3, 5.1, 5.9, 5.1, 4.3], pier = 1.5, out: { z: number; r: number }[] = [];
  let z = 140 - (half.reduce((a, b) => a + b * 2, 0) + pier * 4) / 2;
  for (const r of half) { out.push({ z: z + r, r }); z += r * 2 + pier; }
  return out;
})();
const PIERS = [SPANS[0].z - SPANS[0].r - 0.75, ...SPANS.map((s) => s.z + s.r + 0.75)];

/** Soft round glow hanging in the air, square-on to the game camera and without the hard bulb centre of halo(). */
export function glowCard(b: Builder, x: number, y: number, z: number, r: number, color: number, strength: number) {
  b.pushR(x, y, z, 1.03, CAMERA_YAW, 0).pool(0, 0, r, color, strength, 0).pop();
}

/** A slab with a square cross-section that follows a height profile along z. */
function deck(b: Builder, xc: (z: number) => number, x0: number, x1: number, z0: number, z1: number, top: (z: number) => number, thick: number, color: number, o: { snow?: number; glow?: number; step?: number; mat?: Surf } = {}) {
  const n = Math.max(1, Math.round((z1 - z0) / (o.step ?? 2.5))), m = Math.max(1, Math.ceil((x1 - x0) / 7)), t: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = z0 + ((z1 - z0) * i) / n, c = z0 + ((z1 - z0) * (i + 1)) / n, ya = top(a), yc = top(c), xa = xc(a), xb = xc(c);
    for (let k = 0; k < m; k++) {
      const u = x0 + ((x1 - x0) * k) / m, v = x0 + ((x1 - x0) * (k + 1)) / m;
      t.push(xb + u, yc, c, xb + v, yc, c, xa + v, ya, a, xb + u, yc, c, xa + v, ya, a, xa + u, ya, a);
    }
    t.push(xb + x1, yc - thick, c, xa + x1, ya - thick, a, xa + x1, ya, a, xb + x1, yc - thick, c, xa + x1, ya, a, xb + x1, yc, c);
    t.push(xa + x0, ya - thick, a, xb + x0, yc - thick, c, xb + x0, yc, c, xa + x0, ya - thick, a, xb + x0, yc, c, xa + x0, ya, a);
  }
  for (const [z, s] of [[z0, -1], [z1, 1]] as const) {
    const y = top(z), x = xc(z), p = [x + x0, y - thick, z], q = [x + x1, y - thick, z], r = [x + x1, y, z], w = [x + x0, y, z];
    if (s > 0) t.push(...p, ...q, ...r, ...p, ...r, ...w); else t.push(...q, ...p, ...w, ...q, ...w, ...r);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals();
  b.mesh(g, color, { snow: o.snow, glow: o.glow, mat: o.mat }); g.dispose();
}

/** Dark wheel tracks worn into a deck, two per lane, plus a skim of snow drifted against each kerb. */
function tracks(b: Builder, br: Bridge, lanes: number[], kerb: number) {
  const xc = () => br.x, y = (z: number) => Math.max(0.03, deckY(br, z));
  for (const c of lanes) for (const s of [-1, 1]) for (const w of [-0.95, 0.95]) deck(b, xc, s * c + w - 0.3, s * c + w + 0.3, br.z0, br.z1, (z) => y(z) + 0.02, 0.02, 0x222327, { snow: 0, mat: 'gloss' });
  for (const s of [-1, 1]) for (const [wide, lift, col] of [[0.75, 0.030, 0x5a5e68], [0.38, 0.034, 0x868c98], [0, 0.038, C.snow]] as const) { // slush, then dirty snow, then clean
    const pts: number[] = [], n = Math.round((br.z1 - br.z0) / 2.5), at = (i: number) => { const z = br.z0 + ((br.z1 - br.z0) * i) / n; return [z, y(z) + lift, kerb - 0.35 - wide - 0.7 * Math.abs(Math.sin(i * 0.9 + br.x + wide * 2) * Math.sin(i * 0.37 + wide))]; };
    for (let i = 0; i < n; i++) {
      const [za, ya, ka] = at(i), [zb, yb, kb] = at(i + 1), o = br.x + s * kerb, a = br.x + s * ka, c = br.x + s * kb;
      if (s > 0) pts.push(c, yb, zb, o, yb, zb, o, ya, za, c, yb, zb, o, ya, za, a, ya, za); else pts.push(o, yb, zb, c, yb, zb, a, ya, za, o, yb, zb, a, ya, za, o, ya, za);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals();
    b.mesh(g, col, { snow: wide ? 0.12 : 0.9 }); g.dispose();
  }
}

/** Post with a pair of warm globes, a wreath and a halo. Used along the parapets. */
function globeLamp(b: Builder, x: number, y: number, z: number, side: number, h = 3.3, green = true) {
  b.push(x, y, z);
  b.cyl(0.3, 0.42, 0.5, 8, IRON, { snow: 0.6, mat: 'metal' }).cyl(0.09, 0.16, h, 8, IRON, { y: 0.4, snow: 0, smooth: true, mat: 'metal' }).cyl(0.17, 0.1, 0.22, 8, IRON, { y: h * 0.42, snow: 0, mat: 'metal' });
  b.torus(0.7, 0.05, IRON, { y: h + 0.02, ry: Math.PI / 2, arc: Math.PI, rz: 0, rx: 0, segs: 8, sides: 4, snow: 0, sy: -0.55 });
  for (const s of [-0.7, 0.7]) b.sphere(0.27, C.candle, { y: h + 0.36, z: s, glow: 0.85, smooth: true, detail: 0 }).cyl(0.1, 0.16, 0.14, 6, IRON, { y: h + 0.02, z: s, snow: 0 }).cone(0.18, 0.14, 6, IRON, { y: h + 0.58, z: s });
  b.sphere(0.32, C.candle, { y: h + 0.86, glow: 0.85, smooth: true, detail: 0 }).cone(0.21, 0.24, 6, IRON, { y: h + 1.12, snow: 0.8 });
  glowCard(b, 0, h + 0.5, 0, 3.6, C.amber, 0.26);
  if (green) wreath(b, side * 0.26, h * 0.62, 0, 0.55, side * Math.PI / 2);
  b.pop();
}

/** Outline in the z-y plane: deck profile on top, arched openings underneath. */
function archOutline(br: Bridge, spans: { z: number; r: number; crown: number; spring: number }[], topDrop: number): [number, number][] {
  const pts: [number, number][] = [[br.z0, -3]];
  for (const s of spans) {
    pts.push([s.z - s.r, -3]);
    for (let i = 0; i <= 14; i++) { const a = Math.PI - (i / 14) * Math.PI; pts.push([s.z + Math.cos(a) * s.r, s.spring + Math.sin(a) * (s.crown - s.spring)]); }
    pts.push([s.z + s.r, -3]);
  }
  pts.push([br.z1, -3]);
  const n = 32;
  for (let i = 0; i <= n; i++) { const z = br.z1 - ((br.z1 - br.z0) * i) / n; pts.push([z, deckY(br, z) - topDrop]); }
  return pts;
}

function congress(ctx: WorldCtx) {
  const br = BRIDGES.congress, b = new Builder(), hw = br.w / 2, Y = (z: number) => deckY(br, z), zero = () => 0;
  const stone = 0xb9ae98, pale = 0xcdc3ad, shade = 0x8c8374;
  const spans = SPANS.map((s) => ({ ...s, crown: Y(s.z) - 1.5, spring: Math.min(-0.2, Y(s.z) - 4.2) }));

  // spandrels
  const damp = (_u: number, y: number) => (y < -0.9 ? 0x4c4a45 : y < 0.4 ? 0x7d766a : 0xa39a88); // a tide line where the lake has stained the concrete
  b.extrude(archOutline(br, spans, 0.45), br.w + 0.4, damp, { ry: -Math.PI / 2, snow: 0.3, mat: 'stone' });
  for (const s of spans) {
    const rise = s.crown - s.spring, pt = (a: number, k: number, x: number): [number, number, number] => [x, s.spring + Math.sin(a) * (rise + k), s.z + Math.cos(a) * (s.r + k)];
    // the vault, lit only by the lamps tucked under it
    const t: number[] = [], N = 14, liner = hw - 0.1;
    for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) {
      const a = (i / N) * Math.PI, c = ((i + 1) / N) * Math.PI, u = k ? 0 : -liner, v = k ? liner : 0;
      const p = pt(a, -0.06, u), q = pt(a, -0.06, v), r = pt(c, -0.06, v), w = pt(c, -0.06, u);
      t.push(...p, ...q, ...r, ...p, ...r, ...w);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals();
    b.mesh(g, 0x9c927f, { snow: 0 }); g.dispose();
    // carved arch ring and keystone, both faces
    for (const side of [-1, 1]) {
      for (let i = 0; i < 11; i++) {
        const a = (i / 11) * Math.PI, c = ((i + 1) / 11) * Math.PI, x = side * (hw + 0.36), xi = side * (hw + 0.1);
        const P = (ang: number, k: number, xx: number) => pt(ang, k, xx);
        const f = [P(a, 0, x), P(c, 0, x), P(c, 0.72, x), P(a, 0.72, x)], e = [P(a, 0.72, xi), P(c, 0.72, xi)], d = [P(a, 0, xi), P(c, 0, xi)];
        const v = [...f[0], ...f[1], ...f[2], ...f[0], ...f[2], ...f[3], ...f[3], ...f[2], ...e[1], ...f[3], ...e[1], ...e[0], ...d[0], ...d[1], ...f[1], ...d[0], ...f[1], ...f[0]];
        if (side < 0) for (let j = 0; j < v.length; j += 9) for (let m = 0; m < 3; m++) { const h = v[j + 3 + m]; v[j + 3 + m] = v[j + 6 + m]; v[j + 6 + m] = h; }
        const rg = new THREE.BufferGeometry();
        rg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); rg.computeVertexNormals();
        b.mesh(rg, i % 2 ? pale : stone, { snow: 0.4 }); rg.dispose();
      }
      b.box(0.5, 1.15, 0.95, pale, { x: side * (hw + 0.3), y: s.crown - 0.1, z: s.z, snow: 0.6 });
      wreath(b, side * (hw + 0.72), s.crown - 0.05, s.z, 0.85, side * Math.PI / 2);
    }
    b.pool(hw - 3, s.z, s.r + 1.5, 0xffa85a, 0.20, -1.5, s.r * 0.8);
  }

  // piers: cutwaters, pilasters with a lone star, lamp plinths
  PIERS.forEach((z, i) => {
    const y = Y(z), end = i === 0 || i === PIERS.length - 1;
    for (const side of [-1, 1]) {
      b.push(side * (hw + 0.1), 0, z);
      if (!end) b.cyl(1.0, 1.15, 2.9, 8, 0x5b574f, { y: -3, sx: 1.25, snow: 0, mat: 'stone' }).cyl(0.7, 1.2, 0.55, 8, pale, { y: -0.1, sx: 1.25, snow: 0.8 });
      b.box(1.1, y + 0.4, 1.3, stone, { y: -0.2, mat: 'stone' }).box(1.4, 0.35, 1.7, pale, { y: y - 0.35 }).box(1.05, 1.35, 1.3, stone, { y, mat: 'stone' }).box(1.4, 0.3, 1.65, pale, { y: y + 1.3 });
      if (y > 2.4) star(b, side * 0.57, y - 1.4, 0, 0.44, side, 0x6b5a34, 0);
      b.pop();
      globeLamp(b, side * (hw + 0.1), y + 1.55, z, side);
    }
  });

  // deck, walks, cornice and balustrade
  deck(b, zero, -5.8, 5.8, br.z0, br.z1, (z) => Math.max(0.03, Y(z)), 0.3, ASPHALT, { snow: 0.05, mat: 'plain' });
  tracks(b, br, [3.9], 5.2);
  for (const side of [-1, 1]) {
    const c = side * (5.8 + (hw - 5.8) / 2), w = (hw - 5.8) / 2;
    deck(b, zero, c - w, c + w, br.z0 + 0.5, br.z1 - 0.5, (z) => Y(z) + 0.2, 0.3, 0x86837c, { snow: 0.85 });
    deck(b, zero, side * 5.45 - 0.28, side * 5.45 + 0.28, br.z0 + 0.5, br.z1 - 0.5, (z) => Y(z) + 0.1, 0.1, C.snow, { snow: 1 });
    const x = side * (hw + 0.1);
    deck(b, zero, x - 0.45, x + 0.45, br.z0 + 1, br.z1 - 1, (z) => Y(z) - 0.02, 0.45, pale, { snow: 0.2 });
    deck(b, zero, x - 0.24, x + 0.24, br.z0 + 1, br.z1 - 1, (z) => Y(z) + 1.35, 0.26, pale);
    deck(b, zero, x - 0.24, x + 0.24, br.z0 + 1, br.z1 - 1, (z) => Y(z) + 0.38, 0.22, stone, { snow: 0.4 });
    for (let z = br.z0 + 1.6; z < br.z1 - 1; z += 0.95) if (PIERS.every((p) => Math.abs(p - z) > 0.7)) b.cyl(0.1, 0.17, 0.75, 5, pale, { x, y: Y(z) + 0.36, z, snow: 0, smooth: true });
    for (let i = 0; i < PIERS.length - 1; i++) {
      const p = PIERS[i], q = PIERS[i + 1];
      garland(b, [side * (hw + 0.45), Y(p) + 1.3, p + 0.9], [side * (hw + 0.45), Y(q) + 1.3, q - 0.9], 0.42 + (Math.abs(Y(p) - Y(q)) > 1 ? 0 : 0.12), WARM_BULBS);
    }
    // end pylons
    for (const z of [br.z0 + 1.2, br.z1 - 1.2]) {
      const y = Math.max(0, Y(z));
      b.push(side * (hw + 0.3), y, z);
      b.box(2, 0.7, 2, shade).box(1.6, 4.2, 1.6, stone, { y: 0.7, mat: 'stone' }).box(2, 0.4, 2, pale, { y: 4.9 }).box(1.3, 0.5, 1.3, stone, { y: 5.3 });
      b.cyl(0.26, 0.3, 0.75, 8, C.candle, { y: 5.85, glow: 0.85, smooth: true }).hip(1.3, 0.8, 1.3, 0, IRON, { y: 6.9 }).box(1.05, 0.1, 1.05, IRON, { y: 5.75 });
      for (const dx of [-0.43, 0.43]) for (const dz of [-0.43, 0.43]) b.box(0.12, 1.1, 0.12, IRON, { x: dx, y: 5.8, z: dz, snow: 0 });
      b.pool(0, 0, 6.5, C.amber, 0.30, 0.1 - y);
      wreath(b, 0, 3.1, 0.92, 0.75, 0); wreath(b, 0.92 * side, 3.1, 0, 0.75, side * Math.PI / 2);
      glowCard(b, 0, 6.3, 0, 3.8, C.amber, 0.28);
      b.pop();
    }
  }

  // evergreen welcome arches with small warm lights and red bows over the roadway at each end
  for (const [z, k] of [[br.z0 + 1.2, 0], [br.z1 - 1.2, 1]] as const) {
    const y0 = Math.max(0, Y(z)) + 5.6, R = hw - 0.4;
    let prev: [number, number, number] | null = null;
    for (let i = 0; i <= 26; i++) {
      const a = Math.PI - (i / 26) * Math.PI, q: [number, number, number] = [Math.cos(a) * R, y0 + Math.sin(a) * 4.4, z];
      if (prev) b.rod(prev, q, 0.30, (i + k) % 2 ? C.pine : C.pineDark, { snow: 0.85, sides: 6, r2: 0.2 });
      b.bulb(q[0], q[1] - 0.1, q[2] + 0.3, WARM_BULBS[i % 3], 0.6, 0.3).bulb(q[0] * 0.965, y0 + Math.sin(a) * 4.15, z + 0.22, WARM_BULBS[(i + 1) % 3], 0.45, 0.3);
      if (i % 6 === 1 && i > 1 && i < 25) b.sphere(0.2, C.red, { x: q[0], y: q[1] - 0.2, z: z + 0.3, detail: 0, snow: 0.3, smooth: true, mat: 'metal' });
      prev = q;
    }
    star(b, 0, y0 + 5.0, z + 0.1, 1.0, 0, 0xffd08a, 0.42);
    glowCard(b, 0, y0 + 5.0, z, 2.6, C.amber, 0.26);
  }

  // road paint and the lone-star landing spot
  for (let z = br.z0 + 3; z < br.z1 - 3; z += 2.6) if (Math.abs(z - 140) > 6) for (const x of [-0.2, 0.2]) {
    const s = Math.atan2(Y(z - 1.3) - Y(z + 1.3), 2.6);
    b.box(0.15, 0.02, 2.62, 0x9a7836, { x, y: Math.max(0.03, Y(z)) + 0.03, z, rx: s, snow: 0 });
  }
  b.sign('congress-landing', 9.4, 9.4, (g, w) => {
    const c = w / 2; g.translate(c, c);
    g.fillStyle = '#3a3c42'; g.beginPath(); g.arc(0, 0, c - 2, 0, 7); g.fill();
    g.strokeStyle = '#c9bfa8'; g.lineWidth = w * 0.016; g.beginPath(); g.arc(0, 0, c * 0.95, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, c * 0.7, 0, 7); g.stroke();
    g.fillStyle = '#a8823f'; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = c * (i % 2 ? 0.25 : 0.63); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    g.fill();
    g.fillStyle = '#d5cbb4'; g.font = `700 ${w * 0.085}px "${FONT_SIGN}"`; g.textAlign = 'center'; g.textBaseline = 'middle';
    // both lines read the right way up from the south
    const arc = (txt: string, step: number, dir: 1 | -1) => { for (let i = 0; i < txt.length; i++) { g.save(); g.rotate((i - (txt.length - 1) / 2) * step * dir); g.fillText(txt[i], 0, -dir * c * 0.825); g.restore(); } };
    arc('CONGRESS AVENUE BRIDGE', 0.128, 1); arc('MIND THE BATS', 0.135, -1);
    for (const s of [-1, 1]) { g.save(); g.rotate(s * 1.85); g.fillText('★', 0, -c * 0.825); g.restore(); }
  }, { x: 0, y: BRIDGE_DECK_Y - 0.03, z: 140 + 4.7, rx: -Math.PI / 2, glow: 0.05 });
  ctx.add(b);

  for (let z = br.z0 + 2; z < br.z1; z += 4) ctx.solid(0, z, br.w + 1, 4, Math.max(0.2, Y(z)));
}

/** Lone star relief. side 0 faces +z, otherwise faces +-x. */
function star(b: Builder, x: number, y: number, z: number, r: number, side: number, color: number, glow: number) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r * 0.4 : r; pts.push([Math.cos(a) * k, Math.sin(a) * k]); }
  b.extrude(pts, 0.14, color, { x, y, z, ry: (side * Math.PI) / 2, glow, mat: 'metal' });
}

/** Plainer road bridges: arched concrete (Lamar) or slim piers (S 1st, I-35). */
function roadBridge(ctx: WorldCtx, br: Bridge, o: { arches?: number; girder: number; bulbs: readonly number[]; lanes: number[]; seed: number }) {
  const b = new Builder(), rng = makeRng(o.seed), hw = br.w / 2, Y = (z: number) => deckY(br, z), xc = () => br.x;
  const l = lakeAt(br.x), z0 = l.z - l.r, z1 = l.z + l.r, pale = 0xa09d96;
  if (o.arches) {
    const w = (z1 - z0 - 1) / o.arches, spans = Array.from({ length: o.arches }, (_, i) => { const z = z0 + 0.5 + w * (i + 0.5); return { z, r: w / 2 - 0.65, crown: Y(z) - 1.1, spring: -1.2 }; });
    b.extrude(archOutline(br, spans, 0.4), br.w - 0.8, o.girder, { x: br.x, ry: -Math.PI / 2, snow: 0, mat: 'stone' });
    for (const s of spans) if (s !== spans[1]) b.pool(br.x + hw - 2, s.z, s.r, 0xffc27a, 0.22, -1.5, s.r * 0.9);
  } else {
    deck(b, xc, -hw + 0.8, hw - 0.8, br.z0 + 3, br.z1 - 3, (z) => Y(z) - 0.35, 1.0, o.girder, { snow: 0 });
    for (const [a, c] of [[br.z0, z0 + 1], [z1 - 1, br.z1]]) deck(b, xc, -hw + 0.5, hw - 0.5, a, c, (z) => Y(z) - 0.3, 3, 0x807a70, { snow: 0, mat: 'stone' });
    const rows = 4;
    for (let i = 0; i < rows; i++) {
      const z = z0 + ((z1 - z0) * (i + 0.5)) / rows, y = Y(z);
      b.box(br.w - 2, 0.7, 1.5, o.girder, { x: br.x, y: y - 1.9, z, snow: 0 });
      for (let k = 0; k < Math.round(br.w / 6); k++) { const n = Math.round(br.w / 6), x = br.x - hw + 2 + ((br.w - 4) * k) / Math.max(1, n - 1); b.cyl(0.6, 0.75, y + 1.2, 8, 0x8b867b, { x, y: -3, z, snow: 0 }).cyl(1.2, 1.3, 1, 8, 0x6d6a64, { x, y: -2.2, z }); }
    }
  }
  deck(b, xc, -hw, hw, br.z0, br.z1, (z) => Math.max(0.03, Y(z)), 0.4, ASPHALT, { snow: 0.05, mat: 'plain' });
  tracks(b, br, br.w > 20 ? [4.6, 8.7] : [2.5], hw - 0.85);
  for (const s of [-1, 1]) {
    const x = s * (hw - 0.15);
    deck(b, xc, x - 0.7, x + 0.35, br.z0 + 0.5, br.z1 - 0.5, (z) => Y(z) + 0.24, 0.6, pale, { snow: 0.9 });
    deck(b, xc, x - 0.02, x + 0.3, br.z0 + 0.5, br.z1 - 0.5, (z) => Y(z) + 1.25, 0.2, pale);
    for (let z = br.z0 + 1; z < br.z1; z += 2.2) b.box(0.18, 1, 0.24, pale, { x: br.x + x + 0.14, y: Y(z) + 0.15, z, snow: 0 });
    for (let z = br.z0 + 1, i = 0; z < br.z1 - 1; z += 0.95, i++) b.bulb(br.x + x + s * 0.4, Y(z) + 1.18 - 0.35 * Math.abs(Math.sin(i * 0.52)), z, o.bulbs[i % o.bulbs.length], 0.42, 0.3);
    for (let z = br.z0 + 14; z < br.z1 - 8; z += 11) globeLamp(b, br.x + x, Y(z) + 0.4, z, s, 3, Math.round((z - br.z0 - 14) / 11) % 2 === 0);
  }
  for (const off of o.lanes) for (let z = br.z0 + 3; z < br.z1 - 3; z += off ? 5 : 2.6) b.box(0.2, 0.02, off ? 2 : 2.62, off ? 0x9fa1a3 : 0x9a7836, { x: br.x + off, y: Math.max(0.03, Y(z)) + 0.03, z, rx: Math.atan2(Y(z - 1) - Y(z + 1), 2), snow: 0 });
  if (br.w > 20) for (let z = br.z0 + 3; z < br.z1 - 3; z += 3) b.box(1, 0.9, 3.05, 0x8a8a88, { x: br.x, y: Math.max(0, Y(z)), z, rx: Math.atan2(Y(z - 1.5) - Y(z + 1.5), 3), snow: rng.range(0.9, 1) });
  ctx.add(b);
  for (let z = br.z0 + 3; z < br.z1; z += 6) ctx.solid(br.x, z, br.w, 6, Math.max(0.2, Y(z)));
}

/** The Pfluger footbridge: a curving timber deck with slim hoops of warm light. */
function pfluger(ctx: WorldCtx) {
  const b = new Builder(), hw = PF.w / 2, rust = 0x6e4433;
  deck(b, pfX, -hw, hw, PF.z0, PF.z1, pfY, 0.35, 0x75604d, { snow: 0.6, step: 1.5, mat: 'wood' });
  deck(b, pfX, -0.5, 0.5, PF.z0 + 4, PF.z1 - 4, (z) => pfY(z) - 0.3, 0.7, rust, { snow: 0, step: 1.5 });
  for (const s of [-1, 1]) {
    deck(b, pfX, s * hw - 0.09, s * hw + 0.09, PF.z0, PF.z1, (z) => pfY(z) + 1.1, 0.14, IRON, { snow: 0.8, step: 1.5 });
    for (let z = PF.z0; z <= PF.z1; z += 1.5) b.box(0.1, 1.1, 0.1, IRON, { x: pfX(z) + s * hw, y: pfY(z), z, snow: 0 });
    for (let z = PF.z0, i = 0; z <= PF.z1; z += 0.6, i++) b.bulb(pfX(z) + s * hw, pfY(z) + 0.55, z, WARM_BULBS[i % 3], 0.40, 0.3);
  }
  for (let z = PF.z0 + 1.5, i = 0; z < PF.z1; z += 6.1, i++) {
    const x = pfX(z), y = pfY(z);
    let prev: [number, number, number] | null = null;
    for (let k = 0; k <= 14; k++) {
      const a = (k / 14) * Math.PI, q: [number, number, number] = [x + Math.cos(a) * (hw + 0.2), y + Math.sin(a) * 4.1, z];
      if (prev) b.rod(prev, q, 0.08, IRON, { snow: 0.6, sides: 4 });
      b.bulb(q[0], q[1], q[2] + 0.1, WARM_BULBS[(i + k) % 3], 0.5, 0.3); prev = q;
    }
    glowCard(b, x, y + 1.8, z, 3.2, C.amber, 0.18);
  }
  const l = lakeAt(PF.x);
  for (let i = 0; i < 4; i++) {
    const z = l.z - l.r + ((i + 0.5) * l.r) / 2, x = pfX(z), y = pfY(z);
    b.cyl(0.45, 0.6, y - 1.5 + 3, 7, 0x8b867b, { x, y: -3, z, snow: 0 });
    for (const s of [-1, 1]) b.rod([x, y - 2.6, z], [x + s * hw * 0.85, y - 0.4, z], 0.16, rust, { snow: 0 });
  }
  ctx.add(b);
  for (let z = PF.z0 + 3; z < PF.z1; z += 6) ctx.solid(pfX(z), z, PF.w + 1, 6, pfY(z));
}

export default function bridges(ctx: WorldCtx) {
  congress(ctx);
  roadBridge(ctx, BRIDGES.s1st, { girder: 0x8f8b84, bulbs: WARM_BULBS, lanes: [0], seed: 5 });
  roadBridge(ctx, BRIDGES.lamar, { arches: 4, girder: 0x9c927f, bulbs: [0xffe2a6, 0xfff0d8], lanes: [0], seed: 6 });
  roadBridge(ctx, BRIDGES.i35, { girder: 0x86847f, bulbs: WARM_BULBS, lanes: [-6.65, 6.65], seed: 7 });
  pfluger(ctx);
}
