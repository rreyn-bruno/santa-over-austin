import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { FONT_SIGN } from '../../kit/signs';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng, smooth } from '../../core/rng';
import { BRIDGE_DECK_Y, CAMERA_YAW, CONGRESS_BRIDGE, lakeAt } from '../layout';
import { garland, wreath } from '../props/street';
import type { WorldCtx } from '../types';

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

export interface Glow { x: number; y: number; z: number; color: number; size: number }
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

/** Lights bright enough to leave a trail on the water. */
export function bridgeGlows(): Glow[] {
  const out: Glow[] = [], cb = BRIDGES.congress;
  for (const z of PIERS) out.push({ x: cb.w / 2 + 0.6, y: deckY(cb, z) + 4.4, z, color: C.amber, size: 1.4 });
  for (const s of SPANS) out.push({ x: cb.w / 2, y: 1.6, z: s.z, color: 0xff9a4a, size: 3.4 });
  for (const br of [BRIDGES.s1st, BRIDGES.lamar, BRIDGES.i35]) for (let z = br.z0 + 14; z < br.z1 - 8; z += 11) out.push({ x: br.x + br.w / 2, y: deckY(br, z) + 4, z, color: C.amber, size: 1.1 });
  for (let z = 116, i = 0; z < 164; z += 3.2, i++) out.push({ x: pfX(z) + 2, y: pfY(z) + 1, z, color: BULBS[i % BULBS.length], size: 1.2 });
  return out;
}

/** Soft round glow hanging in the air, square-on to the game camera and without the hard bulb centre of halo(). */
export function glowCard(b: Builder, x: number, y: number, z: number, r: number, color: number, strength: number) {
  b.pushR(x, y, z, 1.03, CAMERA_YAW, 0).pool(0, 0, r, color, strength, 0).pop();
}

/** A slab with a square cross-section that follows a height profile along z. */
function deck(b: Builder, xc: (z: number) => number, x0: number, x1: number, z0: number, z1: number, top: (z: number) => number, thick: number, color: number, o: { snow?: number; glow?: number; step?: number } = {}) {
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
  b.mesh(g, color, { snow: o.snow, glow: o.glow }); g.dispose();
}

/** Dark wheel tracks worn into a deck, two per lane, plus a skim of snow drifted against each kerb. */
function tracks(b: Builder, br: Bridge, lanes: number[], kerb: number) {
  const xc = () => br.x, y = (z: number) => Math.max(0.03, deckY(br, z));
  for (const c of lanes) for (const s of [-1, 1]) for (const w of [-0.95, 0.95]) deck(b, xc, s * c + w - 0.3, s * c + w + 0.3, br.z0, br.z1, (z) => y(z) + 0.02, 0.02, 0x4b466e, { snow: 0 });
  for (const s of [-1, 1]) {
    const pts: number[] = [], n = Math.round((br.z1 - br.z0) / 2.5), at = (i: number) => { const z = br.z0 + ((br.z1 - br.z0) * i) / n; return [z, y(z) + 0.035, kerb - 0.35 - 0.55 * Math.abs(Math.sin(i * 1.7 + br.x) * Math.sin(i * 0.63))]; };
    for (let i = 0; i < n; i++) {
      const [za, ya, ka] = at(i), [zb, yb, kb] = at(i + 1), o = br.x + s * kerb, a = br.x + s * ka, c = br.x + s * kb;
      if (s > 0) pts.push(c, yb, zb, o, yb, zb, o, ya, za, c, yb, zb, o, ya, za, a, ya, za); else pts.push(o, yb, zb, c, yb, zb, a, ya, za, o, yb, zb, a, ya, za, o, ya, za);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.computeVertexNormals();
    b.mesh(g, C.snow, { snow: 0.9 }); g.dispose();
  }
}

/** Post with a pair of warm globes, a wreath and a halo. Used along the parapets. */
function globeLamp(b: Builder, x: number, y: number, z: number, side: number, h = 3.3) {
  const iron = 0x2c2a55;
  b.push(x, y, z);
  b.cyl(0.3, 0.42, 0.5, 8, iron, { snow: 0.6 }).cyl(0.1, 0.17, h, 6, iron, { y: 0.4, snow: 0 }).box(0.12, 0.12, 1.5, iron, { y: h, snow: 0.7 });
  for (const s of [-0.7, 0.7]) b.sphere(0.34, C.candle, { y: h + 0.42, z: s, glow: 0.95 }).cyl(0.12, 0.2, 0.16, 6, iron, { y: h + 0.02, z: s, snow: 0 });
  b.sphere(0.4, C.cream, { y: h + 0.95, glow: 0.9 }).cone(0.2, 0.35, 6, iron, { y: h + 1.3, snow: 0.6 });
  b.halo(0, h + 0.6, 0, C.amber, 2.6, 0.3);
  glowCard(b, 0, h + 0.5, 0, 4.2, C.amber, 0.34);
  wreath(b, side * 0.26, h * 0.62, 0, 0.55, side * Math.PI / 2);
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
  const stone = 0xe3cfae, pale = 0xf3e4c8, shade = 0xc6a88c;
  const spans = SPANS.map((s) => ({ ...s, crown: Y(s.z) - 1.5, spring: Math.min(-0.2, Y(s.z) - 4.2) }));

  // spandrels, floodlit from below
  const wash = (_u: number, y: number) => (y < -0.4 ? 0x8a5a58 : y < 1.4 ? 0xffb27a : y < 3.4 ? 0xe8ab88 : 0xc99a92);
  b.extrude(archOutline(br, spans, 0.45), br.w + 0.4, wash, { ry: -Math.PI / 2, glow: 0.13 });
  for (const s of spans) {
    const rise = s.crown - s.spring, pt = (a: number, k: number, x: number): [number, number, number] => [x, s.spring + Math.sin(a) * (rise + k), s.z + Math.cos(a) * (s.r + k)];
    // glowing vault: uplit from the piers, warmest near the water
    const t: number[] = [], N = 14, liner = hw - 0.1;
    for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) {
      const a = (i / N) * Math.PI, c = ((i + 1) / N) * Math.PI, u = k ? 0 : -liner, v = k ? liner : 0;
      const p = pt(a, -0.06, u), q = pt(a, -0.06, v), r = pt(c, -0.06, v), w = pt(c, -0.06, u);
      t.push(...p, ...q, ...r, ...p, ...r, ...w);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals();
    b.mesh(g, (_x, y) => (y < s.spring + rise * 0.45 ? 0xffa050 : y < s.spring + rise * 0.8 ? 0xe07f45 : 0xa85a48), { glow: 0.34, snow: 0 }); g.dispose();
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
        b.mesh(rg, i % 2 ? pale : stone, { snow: 0.25, glow: 0.1 }); rg.dispose();
      }
      b.box(0.5, 1.15, 0.95, pale, { x: side * (hw + 0.3), y: s.crown - 0.1, z: s.z, snow: 0.4, glow: 0.12 });
      wreath(b, side * (hw + 0.72), s.crown - 0.05, s.z, 0.85, side * Math.PI / 2);
    }
    b.pool(hw - 1, s.z, s.r + 4.5, 0xff8a3a, 0.5, -1.5, s.r * 1.25);
  }

  // piers: cutwaters, pilasters with a lone star, lamp plinths
  PIERS.forEach((z, i) => {
    const y = Y(z), end = i === 0 || i === PIERS.length - 1;
    for (const side of [-1, 1]) {
      b.push(side * (hw + 0.1), 0, z);
      if (!end) b.cyl(1.0, 1.15, 2.9, 6, shade, { y: -3, sx: 1.25, snow: 0 }).cyl(0.7, 1.2, 0.55, 6, pale, { y: -0.1, sx: 1.25, snow: 0.5, glow: 0.06 });
      b.box(1.1, y + 0.4, 1.3, (_x, h) => (h < 0.3 ? 0xffb880 : stone), { y: -0.2, glow: 0.12 }).box(1.4, 0.35, 1.7, pale, { y: y - 0.35 }).box(1.05, 1.35, 1.3, stone, { y }).box(1.4, 0.3, 1.65, pale, { y: y + 1.3 });
      if (y > 2.4) star(b, side * 0.57, y - 1.4, 0, 0.44, side);
      b.pop();
      globeLamp(b, side * (hw + 0.1), y + 1.55, z, side);
    }
  });

  // deck, walks, cornice and balustrade
  deck(b, zero, -5.8, 5.8, br.z0, br.z1, (z) => Math.max(0.03, Y(z)), 0.3, 0x5a5478, { snow: 0.1 });
  tracks(b, br, [3.9], 5.2);
  for (const side of [-1, 1]) {
    const c = side * (5.8 + (hw - 5.8) / 2), w = (hw - 5.8) / 2;
    deck(b, zero, c - w, c + w, br.z0 + 0.5, br.z1 - 0.5, (z) => Y(z) + 0.2, 0.3, 0xb7a9b8, { snow: 0.55 });
    deck(b, zero, side * 5.45 - 0.28, side * 5.45 + 0.28, br.z0 + 0.5, br.z1 - 0.5, (z) => Y(z) + 0.1, 0.1, C.snow, { snow: 1 });
    const x = side * (hw + 0.1);
    deck(b, zero, x - 0.45, x + 0.45, br.z0 + 1, br.z1 - 1, (z) => Y(z) - 0.02, 0.45, pale, { snow: 0.2 });
    deck(b, zero, x - 0.24, x + 0.24, br.z0 + 1, br.z1 - 1, (z) => Y(z) + 1.35, 0.26, pale);
    deck(b, zero, x - 0.24, x + 0.24, br.z0 + 1, br.z1 - 1, (z) => Y(z) + 0.38, 0.22, stone, { snow: 0.4 });
    for (let z = br.z0 + 1.6; z < br.z1 - 1; z += 0.95) if (PIERS.every((p) => Math.abs(p - z) > 0.7)) b.cyl(0.1, 0.17, 0.75, 5, pale, { x, y: Y(z) + 0.36, z, snow: 0 });
    for (let i = 0; i < PIERS.length - 1; i++) {
      const p = PIERS[i], q = PIERS[i + 1];
      garland(b, [side * (hw + 0.45), Y(p) + 1.3, p + 0.9], [side * (hw + 0.45), Y(q) + 1.3, q - 0.9], 0.42 + (Math.abs(Y(p) - Y(q)) > 1 ? 0 : 0.12), WARM_BULBS);
    }
    // end pylons
    for (const z of [br.z0 + 1.2, br.z1 - 1.2]) {
      const y = Math.max(0, Y(z));
      b.push(side * (hw + 0.3), y, z);
      b.box(2, 0.7, 2, shade).box(1.6, 4.2, 1.6, stone, { y: 0.7 }).box(2, 0.4, 2, pale, { y: 4.9 }).box(1.3, 0.5, 1.3, stone, { y: 5.3 });
      b.box(0.8, 1.1, 0.8, C.candle, { y: 5.8, glow: 0.85 }).hip(1.3, 0.8, 1.3, 0, 0x2c2a55, { y: 6.9 });
      for (const dx of [-0.43, 0.43]) for (const dz of [-0.43, 0.43]) b.box(0.12, 1.1, 0.12, 0x2c2a55, { x: dx, y: 5.8, z: dz, snow: 0 });
      b.halo(0, 6.4, 0, C.amber, 3, 0.3).pool(0, 0, 8, C.amber, 0.4, 0.1 - y);
      wreath(b, 0, 3.1, 0.92, 0.75, 0); wreath(b, 0.92 * side, 3.1, 0, 0.75, side * Math.PI / 2);
      glowCard(b, 0, 6.3, 0, 5, C.amber, 0.4);
      b.pop();
    }
  }

  // welcome arches of light over the roadway at each end
  for (const [z, k] of [[br.z0 + 1.2, 0], [br.z1 - 1.2, 1]] as const) {
    const y0 = Math.max(0, Y(z)) + 5.6, R = hw - 0.4;
    let prev: [number, number, number] | null = null;
    for (let i = 0; i <= 26; i++) {
      const a = Math.PI - (i / 26) * Math.PI, q: [number, number, number] = [Math.cos(a) * R, y0 + Math.sin(a) * 4.4, z];
      if (prev) b.rod(prev, q, 0.13, C.pine, { snow: 0.8 });
      b.bulb(q[0], q[1], q[2] + 0.2, BULBS[(i + k) % 5], 0.95).bulb(q[0] * 0.95, y0 + Math.sin(a) * 3.9, z + 0.1, WARM_BULBS[i % 3], 0.6);
      prev = q;
    }
    star(b, 0, y0 + 4.9, z + 0.1, 1.15, 0, C.gold, 0.9);
    glowCard(b, 0, y0 + 4.9, z, 4, C.gold, 0.5);
  }

  // road paint and the lone-star landing spot
  for (let z = br.z0 + 3; z < br.z1 - 3; z += 2.6) if (Math.abs(z - 140) > 6) for (const x of [-0.2, 0.2]) {
    const s = Math.atan2(Y(z - 1.3) - Y(z + 1.3), 2.6);
    b.box(0.15, 0.02, 2.62, 0xd9b45a, { x, y: Math.max(0.03, Y(z)) + 0.03, z, rx: s, snow: 0 });
  }
  b.sign('congress-landing', 9.4, 9.4, (g, w) => {
    const c = w / 2; g.translate(c, c);
    g.fillStyle = 'rgba(92,80,140,1)'; g.beginPath(); g.arc(0, 0, c - 2, 0, 7); g.fill();
    g.strokeStyle = '#f3e4c8'; g.lineWidth = w * 0.02; g.beginPath(); g.arc(0, 0, c * 0.95, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, c * 0.7, 0, 7); g.stroke();
    g.fillStyle = '#f6c453'; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = c * (i % 2 ? 0.25 : 0.63); g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    g.fill();
    g.fillStyle = '#f3e4c8'; g.font = `700 ${w * 0.085}px "${FONT_SIGN}"`; g.textAlign = 'center'; g.textBaseline = 'middle';
    // both lines read the right way up from the south
    const arc = (txt: string, step: number, dir: 1 | -1) => { for (let i = 0; i < txt.length; i++) { g.save(); g.rotate((i - (txt.length - 1) / 2) * step * dir); g.fillText(txt[i], 0, -dir * c * 0.825); g.restore(); } };
    arc('CONGRESS AVENUE BRIDGE', 0.128, 1); arc('MIND THE BATS', 0.135, -1);
    for (const s of [-1, 1]) { g.save(); g.rotate(s * 1.85); g.fillText('★', 0, -c * 0.825); g.restore(); }
  }, { x: 0, y: BRIDGE_DECK_Y - 0.03, z: 140 + 4.7, rx: -Math.PI / 2, glow: 0.14 });
  b.pool(0, 140, 7.5, C.candle, 0.34, BRIDGE_DECK_Y + 0.09);
  ctx.add(b);

  for (let z = br.z0 + 2; z < br.z1; z += 4) ctx.solid(0, z, br.w + 1, 4, Math.max(0.2, Y(z)));
}

/** Lone star relief. side 0 faces +z, otherwise faces +-x. */
function star(b: Builder, x: number, y: number, z: number, r: number, side: number, color: number = C.gold, glow = 0.35) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, k = i % 2 ? r * 0.4 : r; pts.push([Math.cos(a) * k, Math.sin(a) * k]); }
  b.extrude(pts, 0.14, color, { x, y, z, ry: (side * Math.PI) / 2, glow });
}

/** Plainer road bridges: arched concrete (Lamar) or slim piers (S 1st, I-35). */
function roadBridge(ctx: WorldCtx, br: Bridge, o: { arches?: number; girder: number; bulbs: readonly number[]; lanes: number[]; seed: number }) {
  const b = new Builder(), rng = makeRng(o.seed), hw = br.w / 2, Y = (z: number) => deckY(br, z), xc = () => br.x;
  const l = lakeAt(br.x), z0 = l.z - l.r, z1 = l.z + l.r, pale = 0xcfc4cf;
  if (o.arches) {
    const w = (z1 - z0 - 1) / o.arches, spans = Array.from({ length: o.arches }, (_, i) => { const z = z0 + 0.5 + w * (i + 0.5); return { z, r: w / 2 - 0.65, crown: Y(z) - 1.1, spring: -1.2 }; });
    b.extrude(archOutline(br, spans, 0.4), br.w - 0.8, o.girder, { x: br.x, ry: -Math.PI / 2, snow: 0 });
    for (const s of spans) b.pool(br.x + hw - 1, s.z, s.r + 4, 0x6fa4ff, 0.5, -1.5, s.r * 1.2);
  } else {
    deck(b, xc, -hw + 0.8, hw - 0.8, br.z0 + 3, br.z1 - 3, (z) => Y(z) - 0.35, 1.0, o.girder, { snow: 0 });
    for (const [a, c] of [[br.z0, z0 + 1], [z1 - 1, br.z1]]) deck(b, xc, -hw + 0.5, hw - 0.5, a, c, (z) => Y(z) - 0.3, 3, 0xb9a792, { snow: 0 });
    const rows = 4;
    for (let i = 0; i < rows; i++) {
      const z = z0 + ((z1 - z0) * (i + 0.5)) / rows, y = Y(z);
      b.box(br.w - 2, 0.7, 1.5, o.girder, { x: br.x, y: y - 1.9, z, snow: 0 });
      for (let k = 0; k < Math.round(br.w / 6); k++) { const n = Math.round(br.w / 6), x = br.x - hw + 2 + ((br.w - 4) * k) / Math.max(1, n - 1); b.cyl(0.6, 0.75, y + 1.2, 8, 0xb9a792, { x, y: -3, z, snow: 0 }).cyl(1.2, 1.3, 1, 8, 0x9d8f98, { x, y: -2.2, z }); }
    }
  }
  deck(b, xc, -hw, hw, br.z0, br.z1, (z) => Math.max(0.03, Y(z)), 0.4, 0x56507a, { snow: 0.12 });
  tracks(b, br, br.w > 20 ? [4.6, 8.7] : [2.5], hw - 0.85);
  for (const s of [-1, 1]) {
    const x = s * (hw - 0.15);
    deck(b, xc, x - 0.7, x + 0.35, br.z0 + 0.5, br.z1 - 0.5, (z) => Y(z) + 0.24, 0.6, pale, { snow: 0.9 });
    deck(b, xc, x - 0.02, x + 0.3, br.z0 + 0.5, br.z1 - 0.5, (z) => Y(z) + 1.25, 0.2, pale);
    for (let z = br.z0 + 1; z < br.z1; z += 2.2) b.box(0.18, 1, 0.24, pale, { x: br.x + x + 0.14, y: Y(z) + 0.15, z, snow: 0 });
    for (let z = br.z0 + 1, i = 0; z < br.z1 - 1; z += 0.95, i++) b.bulb(br.x + x + s * 0.4, Y(z) + 1.18 - 0.35 * Math.abs(Math.sin(i * 0.52)), z, o.bulbs[i % o.bulbs.length], 0.62);
    for (let z = br.z0 + 14; z < br.z1 - 8; z += 11) globeLamp(b, br.x + x, Y(z) + 0.4, z, s, 3);
  }
  for (const off of o.lanes) for (let z = br.z0 + 3; z < br.z1 - 3; z += off ? 5 : 2.6) b.box(0.2, 0.02, off ? 2 : 2.62, off ? 0xc9cdf0 : 0xd9b45a, { x: br.x + off, y: Math.max(0.03, Y(z)) + 0.03, z, rx: Math.atan2(Y(z - 1) - Y(z + 1), 2), snow: 0 });
  if (br.w > 20) for (let z = br.z0 + 3; z < br.z1 - 3; z += 3) b.box(1, 0.9, 3.05, 0x8f93c4, { x: br.x, y: Math.max(0, Y(z)), z, rx: Math.atan2(Y(z - 1.5) - Y(z + 1.5), 3), snow: rng.range(0.9, 1) });
  ctx.add(b);
  for (let z = br.z0 + 3; z < br.z1; z += 6) ctx.solid(br.x, z, br.w, 6, Math.max(0.2, Y(z)));
}

/** The Pfluger footbridge: a curving timber deck with candy-coloured hoops of light. */
function pfluger(ctx: WorldCtx) {
  const b = new Builder(), hw = PF.w / 2, rust = 0x9c5a4c;
  deck(b, pfX, -hw, hw, PF.z0, PF.z1, pfY, 0.35, 0xa27a62, { snow: 0.5, step: 1.5 });
  deck(b, pfX, -0.5, 0.5, PF.z0 + 4, PF.z1 - 4, (z) => pfY(z) - 0.3, 0.7, rust, { snow: 0, step: 1.5 });
  for (const s of [-1, 1]) {
    deck(b, pfX, s * hw - 0.09, s * hw + 0.09, PF.z0, PF.z1, (z) => pfY(z) + 1.1, 0.14, 0x33305e, { snow: 0.8, step: 1.5 });
    for (let z = PF.z0; z <= PF.z1; z += 1.5) b.box(0.1, 1.1, 0.1, 0x33305e, { x: pfX(z) + s * hw, y: pfY(z), z, snow: 0 });
    for (let z = PF.z0, i = 0; z <= PF.z1; z += 0.6, i++) b.bulb(pfX(z) + s * hw, pfY(z) + 0.55, z, BULBS[Math.floor(i / 5) % 5], 0.62, 0.35);
  }
  for (let z = PF.z0 + 1.5, i = 0; z < PF.z1; z += 6.1, i++) {
    const col = BULBS[i % 5], x = pfX(z), y = pfY(z);
    let prev: [number, number, number] | null = null;
    for (let k = 0; k <= 14; k++) {
      const a = (k / 14) * Math.PI, q: [number, number, number] = [x + Math.cos(a) * (hw + 0.2), y + Math.sin(a) * 4.1, z];
      if (prev) b.rod(prev, q, 0.08, 0x33305e, { snow: 0.6, sides: 4 });
      b.bulb(q[0], q[1], q[2] + 0.1, col, 0.8, 0.4); prev = q;
    }
    glowCard(b, x, y + 1.8, z, 3.6, col, 0.26);
  }
  const l = lakeAt(PF.x);
  for (let i = 0; i < 4; i++) {
    const z = l.z - l.r + ((i + 0.5) * l.r) / 2, x = pfX(z), y = pfY(z);
    b.cyl(0.45, 0.6, y - 1.5 + 3, 7, 0xb9a792, { x, y: -3, z, snow: 0 });
    for (const s of [-1, 1]) b.rod([x, y - 2.6, z], [x + s * hw * 0.85, y - 0.4, z], 0.16, rust, { snow: 0 });
  }
  ctx.add(b);
  for (let z = PF.z0 + 3; z < PF.z1; z += 6) ctx.solid(pfX(z), z, PF.w + 1, 6, pfY(z));
}

export default function bridges(ctx: WorldCtx) {
  congress(ctx);
  roadBridge(ctx, BRIDGES.s1st, { girder: 0xbcaeb4, bulbs: [C.red, 0x35d36b], lanes: [0], seed: 5 });
  roadBridge(ctx, BRIDGES.lamar, { arches: 4, girder: 0xd8c7b0, bulbs: [0x7fc4ff, 0xe8f4ff], lanes: [0], seed: 6 });
  roadBridge(ctx, BRIDGES.i35, { girder: 0xa9a2b8, bulbs: WARM_BULBS, lanes: [-6.65, 6.65], seed: 7 });
  pfluger(ctx);
}
