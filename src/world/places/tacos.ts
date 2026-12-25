import { Builder, type P } from '../../kit/Builder';
import { makeRng, type Rng } from '../../core/rng';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { DELIVERIES, EGGS, FACE_CAMERA, SITES } from '../layout';
import { awning, board, bulbFrame, folk, gift, haze, neon, OUTLINES, picnicTable, pricklyPear, skin, strand, traceOutline, wisps } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';

type V2 = [number, number];
const TURQ = 0x2fb3ab, CHILI = 0xdc3f2e, MARI = 0xf5ae28, PINK = 0xe8509a, CREAM = 0xfff0d2, DARK = 0x23264f;
const LIT: P = { snow: 0, glow: 0.18 };
/** Cut-paper bunting between two points. */
function papel(b: Builder, a: [number, number, number], c: [number, number, number], n: number, sag = 0.5) {
  const cols = [PINK, MARI, TURQ, CHILI, 0x8a5ad0, 0x5ec04f], ry = -Math.atan2(c[2] - a[2], c[0] - a[0]), w = (Math.hypot(c[0] - a[0], c[2] - a[2]) / n) * 0.86;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    b.extrude([[-w / 2, 0], [-w / 2, -0.8], [-w / 4, -1], [0, -0.8], [w / 4, -1], [w / 2, -0.8], [w / 2, 0]], 0.04, cols[i % 6], { x: a[0] + (c[0] - a[0]) * t, y: a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), z: a[2] + (c[2] - a[2]) * t, ry, snow: 0, glow: 0.3 });
  }
}

/** The star of the park: a cheerful light-up taco in a Santa hat, ~6 wide, facing +z. */
function giantTaco(b: Builder) {
  const half = (r: number): V2[] => { const p: V2[] = []; for (let i = 0; i <= 18; i++) { const a = (i / 18) * Math.PI; p.push([Math.cos(a) * r, Math.sin(a) * r * 0.86]); } p.push([-r * 0.9, -0.42], [-r * 0.6, -0.6], [r * 0.6, -0.6], [r * 0.9, -0.42]); return p; };
  b.pushR(0, 0.6, -0.62, -0.1, 0, 0).extrude(half(3.05), 0.3, 0xe89a2c, { glow: 0.28, snow: 0.4 }).pop();
  // filling: lettuce frills, tomato, cheese
  for (let i = 0; i < 15; i++) { const a = 0.12 + (i / 14) * 2.9; b.sphere(0.52, i % 2 ? 0x59b84a : 0x86d455, { x: Math.cos(a) * 2.95, y: 0.6 + Math.sin(a) * 2.6, z: -0.2 + (i % 3) * 0.12, sz: 0.8, ry: i, glow: 0.24, snow: 0.25 }); }
  for (let i = 0; i < 8; i++) { const a = 0.4 + (i / 7) * 2.35; b.sphere(0.36, CHILI, { x: Math.cos(a) * 2.95, y: 0.62 + Math.sin(a) * 2.75, z: 0.22, glow: 0.32, snow: 0, detail: 0 }); }
  for (let i = 0; i < 9; i++) { const a = 0.3 + (i / 8) * 2.5; b.box(0.14, 0.75, 0.14, 0xffd23d, { x: Math.cos(a) * 2.8, y: 0.45 + Math.sin(a) * 2.55, z: 0.36, rz: a - 1.57 + (i % 2 ? 0.7 : -0.6), glow: 0.4, snow: 0 }); }
  // front shell with a face
  b.pushR(0, 0.6, 0.5, 0.1, 0, 0).extrude(half(2.8), 0.34, 0xffc040, { glow: 0.36, snow: 0.2 });
  for (const [x, y, r] of [[-2, 0.5, 0.16], [-1.2, 1.75, 0.14], [0.3, 2, 0.17], [1.5, 1.4, 0.13], [2.1, 0.45, 0.16], [0.9, -0.3, 0.12], [-0.8, -0.3, 0.13]]) b.cyl(r, r, 0.05, 7, 0xd98a24, { x, y, z: 0.16, rx: Math.PI / 2, snow: 0, glow: 0.2 });
  for (const s of [-1, 1]) {
    b.sphere(0.25, 0x3a1626, { x: s * 0.8, y: 1.02, z: 0.2, sz: 0.4, sy: 1.25, smooth: true, snow: 0 }).sphere(0.09, 0xffffff, { x: s * 0.8 + 0.08, y: 1.15, z: 0.3, snow: 0, glow: 0.6, detail: 0 });
    b.sphere(0.27, 0xff7a6a, { x: s * 1.35, y: 0.62, z: 0.18, sz: 0.25, sy: 0.7, snow: 0, glow: 0.35 });
  }
  b.torus(0.42, 0.075, 0x3a1626, { y: 0.78, z: 0.2, rz: Math.PI, arc: Math.PI, segs: 9, sides: 4, snow: 0 });
  half(2.86).forEach(([x, y], i) => b.bulb(x, y, 0.26, [MARI, C.candle, CHILI][i % 3], 0.95, 0.85, (i % 3) / 3));
  b.pop();
  // Santa hat, tipped over one side
  b.pushR(-1.3, 2.95, 0.15, 0, 0, 0.42);
  skin(b, [{ y: 0, a: 1.12, b: 0.85 }, { y: 0.75, a: 0.88, b: 0.68 }, { x: -0.25, y: 1.5, a: 0.52, b: 0.42, tilt: 0.4 }, { x: -0.85, y: 1.85, a: 0.28, b: 0.24, tilt: 1 }, { x: -1.35, y: 1.65, a: 0.12, b: 0.12, tilt: 1.7 }], 10, C.red, { snow: 0.3, glow: 0.24 });
  skin(b, [{ y: -0.28, a: 1.18, b: 0.95 }, { y: 0.02, a: 1.3, b: 1.05 }, { y: 0.28, a: 1.16, b: 0.93 }], 12, 0xfff6ea, { snow: 1, glow: 0.24 });
  b.sphere(0.36, 0xfff6ea, { x: -1.5, y: 1.5, glow: 0.26 }).pop();
}

/** Feliz Navi-Taco: service side faces +z, cab at +x. Origin on the ground under the middle of the box. */
function tacoTruck(b: Builder, rng: Rng) {
  const L = 12, D = 5, y0 = 1.05, H = 4.3;
  // chassis, wheels
  b.box(L + 4, 0.5, D - 1, DARK, { x: 1.6, y: 0.75, snow: 0 });
  for (const x of [-3.4, 6.6]) for (const s of [-1, 1]) for (const [r, c, d] of [[0.92, 0x17172e, 0.6], [0.55, CREAM, 0.66], [0.25, CHILI, 0.72]]) b.cyl(r, r, d, 12, c, { x, y: 0.92, z: s * (D / 2 - 0.25) - d / 2, rx: Math.PI / 2, snow: 0, glow: c === CREAM ? 0.12 : 0.02 });
  // box in stacked colour bands
  b.box(L, 1.35, D, CHILI, { y: y0, ...LIT }).box(L + 0.05, 0.2, D + 0.05, MARI, { y: y0 + 1.35, snow: 0, glow: 0.3 }).box(L, H - 1.55, D, TURQ, { y: y0 + 1.55, ...LIT });
  b.box(L + 0.3, 0.32, D + 0.3, CREAM, { y: y0 + H, snow: 1, glow: 0.14 });
  // woven zigzag along the skirt
  for (let i = 0; i < 20; i++) { if (Math.abs(-5.7 + i * 0.6 + 3.4) < 1.15) continue; b.extrude([[-0.3, 0], [0.3, 0], [0, 0.62]], 0.06, [MARI, CREAM, PINK][i % 3], { x: -5.7 + i * 0.6, y: y0 + 0.35, z: D / 2 + 0.03, snow: 0, glow: 0.26 }); }
  // hatch with a warm kitchen behind it
  const hx = -0.9, hw = 7, hy = y0 + 1.62;
  b.box(hw + 0.4, 2.3, 0.14, CREAM, { x: hx, y: hy - 0.1, z: D / 2 + 0.02, snow: 0, glow: 0.2 });
  b.sign('taco-kitchen', hw, 2.05, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#ffd27a'); l.addColorStop(1, '#f08a3c'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7a2f3a'; g.fillRect(0, h * 0.27, w, h * 0.04);
    for (let i = 0; i < 15; i++) { g.fillStyle = ['#d8323c', '#2f9c95', '#fff1d6', '#5ec04f'][(i * 3) % 4]; g.fillRect(w * (0.02 + i * 0.066), h * 0.09, w * 0.034, h * 0.18); }
    g.strokeStyle = '#7a2f3a'; g.lineWidth = h * 0.02; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(w * (0.3 + i * 0.05), h * 0.31); g.lineTo(w * (0.3 + i * 0.05), h * 0.43); g.stroke(); g.fillStyle = '#d8323c'; g.beginPath(); g.ellipse(w * (0.3 + i * 0.05), h * 0.5, h * 0.035, h * 0.09, 0, 0, 7); g.fill(); }
  }, { x: hx, y: hy, z: D / 2 + 0.05, glow: 0.44, ppu: 44 });
  // armadillo cook and an elf at the pass
  b.push(hx - 1.7, hy + 0.05, D / 2 + 0.3); b.sphere(0.55, 0xc79a8e, { y: 0.35, sz: 0.5, ...LIT }).sphere(0.42, 0xd9b0a2, { y: 0.98, z: 0.1, sz: 0.7, ...LIT }).cone(0.24, 0.6, 6, 0xd9b0a2, { y: 0.9, z: 0.28, rx: 1.75, ...LIT });
  for (const s of [-1, 1]) b.cone(0.12, 0.42, 4, 0xe8b7ac, { x: s * 0.28, y: 1.2, rz: -s * 0.5, ...LIT }).sphere(0.05, C.ink, { x: s * 0.17, y: 1.1, z: 0.38, snow: 0, detail: 0 });
  b.cyl(0.36, 0.28, 0.34, 8, 0xffffff, { y: 1.32, ...LIT }).pop();
  b.push(hx + 1.9, hy - 0.85, D / 2 + 0.3); folk(b, 0, 0, 0, rng, { hat: 'santa', s: 1 }); b.pop();
  b.box(hw + 0.6, 0.14, 1.1, 0xc3cbe8, { x: hx, y: hy - 0.16, z: D / 2 + 0.55, snow: 0, glow: 0.18 });
  for (const [x, c] of [[-2.6, CHILI], [-2.2, 0x5ec04f], [1.7, MARI]] as V2[]) b.cyl(0.1, 0.13, 0.45, 6, c, { x: hx + x, y: hy - 0.02, z: D / 2 + 0.7, ...LIT });
  for (const x of [0, 0.6]) b.extrude([[-0.3, 0], [0.3, 0], [0.22, 0.22], [0, 0.32], [-0.22, 0.22]], 0.2, 0xffc040, { x: hx + x, y: hy, z: D / 2 + 0.7, snow: 0, glow: 0.35 });
  // striped flap propped open
  awning(b, hx, y0 + H + 0.05, D / 2 + 0.08, hw + 0.8, 1.35, CHILI, CREAM, 0.2);
  for (const s of [-1, 1]) b.rod([hx + s * 3.6, hy + 0.3, D / 2 + 0.1], [hx + s * 3.7, y0 + H - 0.2, D / 2 + 1.3], 0.05, 0xc3cbe8, { snow: 0 });
  b.lights([hx - 3.9, y0 + H - 0.5, D / 2 + 1.5], [hx + 3.9, y0 + H - 0.5, D / 2 + 1.5], BULBS, { gap: 0.55, size: 0.7 });
  // chalk menu
  board(b, 'taco-menu', 2.3, 2.6, 0x24303a, [{ t: 'MENU', px: 0.24, y: 0.24, color: MARI }, { t: 'AL PASTOR', px: 0.15, y: 0.44, font: 'sign' }, { t: 'BRISKET', px: 0.15, y: 0.6, font: 'sign' }, { t: 'MIGAS', px: 0.15, y: 0.76, font: 'sign' }, { t: 'QUESO ★', px: 0.16, y: 0.93, color: PINK, font: 'sign' }], { x: 4.4, y: y0 + 1.45, z: D / 2 + 0.16, glow: 0.42, ppu: 48, back: C.wood });
  // cab with windscreen, red nose and antlers
  b.push(L / 2, 0, 0);
  b.box(0.4, 3.2, D - 0.5, TURQ, { x: 0.1, y: y0, ...LIT });
  b.extrude([[0, y0], [3.1, y0], [3.25, y0 + 0.5], [3.1, y0 + 1.6], [1.9, y0 + 1.85], [1.3, y0 + 3.3], [0, y0 + 3.4]], D - 0.7, TURQ, { snow: 1, glow: 0.18 }).extrude([[0, y0 + 0.62], [3.24, y0 + 0.62], [3.2, y0 + 0.95], [0, y0 + 0.95]], D - 0.62, CREAM, { snow: 0, glow: 0.24 });
  b.push(1.62, y0 + 2.58, 0).pushR(0.03, 0, 0, 0, 0, 0.39).box(0.08, 1.15, D - 1.3, 0xffcf80, { y: -0.56, snow: 0, glow: 0.24 }).box(0.12, 1.2, 0.1, TURQ, { y: -0.58, snow: 0 }).pop().pop();
  for (const s of [-1, 1]) {
    b.box(1, 0.95, 0.08, 0xffcf80, { x: 0.65, y: y0 + 2, z: s * (D / 2 - 0.34), snow: 0, glow: 0.24 });
    b.cyl(0.34, 0.34, 0.14, 10, CREAM, { x: 3.14, y: y0 + 0.85, z: s * 1.45, rz: -Math.PI / 2, snow: 0, glow: 0.7 }).halo(3.4, y0 + 0.85, s * 1.45, C.candle, 2.4, 0.45);
    // antlers, spread across the view so they read as a pair from the south
    const h = 0xc9935c, o: P = { snow: 0.4, glow: 0.2 }, k = -s;
    b.push(0.75 - k * 0.15, y0 + 3.2, s * 1.75);
    b.rod([0, 0, 0], [-k * 1.1, 1.5, 0], 0.24, h, { ...o, r2: 0.2 }).rod([-k * 1.1, 1.45, 0], [-k * 1.35, 3.3, 0], 0.2, h, { ...o, r2: 0.07 }).rod([-k * 0.6, 0.85, 0], [-k * 0.1, 2, 0], 0.17, h, { ...o, r2: 0.06 }).rod([-k * 1.12, 1.55, 0], [-k * 2.2, 2.5, 0], 0.18, h, { ...o, r2: 0.06 }).rod([-k * 1.2, 2.2, 0], [-k * 0.6, 3.1, 0], 0.14, h, { ...o, r2: 0.05 });
    for (const [i, [x, y]] of [[-0.1, 2.05], [-0.6, 3.15], [-1.35, 3.4], [-2.25, 2.55], [-1.1, 1.5]].entries()) b.bulb(k * x, y, 0.1, BULBS[i], 0.95);
    b.pop();
  }
  b.sphere(0.52, 0xff3b3b, { x: 3.4, y: y0 + 1.35, glow: 0.6, snow: 0, smooth: true }).halo(3.95, y0 + 1.35, 0.1, 0xff4040, 2.6, 0.4).box(0.3, 0.36, D - 0.4, 0xc3cbe8, { x: 3.3, y: y0 - 0.2, snow: 0.6 }).pop();
  // roof: name board, vents, taco
  b.box(1.2, 0.7, 1.2, 0xc3cbe8, { x: 4.6, y: y0 + H + 0.3, z: -1.2 }).cyl(0.32, 0.32, 0.8, 8, 0xc3cbe8, { x: 4.6, y: y0 + H + 1, z: -1.2, snow: 0 }).cone(0.62, 0.4, 8, 0xc3cbe8, { x: 4.6, y: y0 + H + 1.9, z: -1.2 });
  board(b, 'feliz-navitaco', 12.4, 2.3, 0x8e2050, [{ t: 'Feliz Navi-Taco', px: 0.76, y: 0.74, color: 0xffd257 }], { x: 0, y: y0 + H + 0.42, z: D / 2 - 0.05, border: TURQ, glow: 0.5, ppu: 36 });
  b.push(0, y0 + H + 0.3, D / 2 + 0.2); bulbFrame(b, 12.8, 2.55, 0, WARM_BULBS, 0.7, 0.7); b.pop();
  b.push(-1.6, y0 + H + 3.0, -0.6, FACE_CAMERA * 0.7); giantTaco(b); b.pop();
  for (const x of [-4, 0.8]) b.rod([x, y0 + H + 0.3, -0.7], [x, y0 + H + 3.2, -0.7], 0.12, DARK, { snow: 0 });
}

/** Polished aluminium trailer along x, door side facing +z. */
function airstream(b: Builder) {
  const R = 2.1, n = 14, sec: number[] = [-5.6, -5.3, -4.5, -3.2, 3.2, 4.5, 5.3, 5.6], k = [0.42, 0.72, 0.93, 1, 1, 0.93, 0.72, 0.42];
  // squarish-oval ribs lofted end to end
  const ring = (i: number, g = 0): [number, number, number][] => Array.from({ length: n }, (_, j) => { const a = (j / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.72); return [sec[i], 2.85 + q(s) * (R + g) * k[i], q(c) * (R + g) * 0.98 * k[i]]; });
  for (let i = 0; i < sec.length - 1; i++) b.loft(ring(i), ring(i + 1), (_x, y) => (y > 3.4 ? 0xdfe5fa : y > 1.7 ? 0xb7c0e2 : 0x8f9ac8), { snow: 0.75, glow: 0.12, smooth: false, cap: i === sec.length - 2 });
  for (const x of [-3.2, -1.1, 1.1, 3.2]) b.box(0.07, 0.07, 2.6, 0x8f9ac8, { x, y: 4.93, snow: 0 });
  b.box(8.6, 0.16, 0.1, C.teal, { y: 2, z: 2.05, snow: 0, glow: 0.3 }).box(0.1, 0.16, 1.8, C.teal, { x: 5.4, y: 2, snow: 0, glow: 0.3 });
  // hatch, door, end window
  b.box(4.2, 1.6, 0.12, 0xffb65c, { x: -1.5, y: 2.5, z: 2.06, snow: 0, glow: 0.46 }).box(4.6, 0.12, 0.8, 0xc3cbe8, { x: -1.5, y: 2.36, z: 2.45, snow: 0, glow: 0.16 });
  b.box(1.35, 2.7, 0.12, 0x9aa5d2, { x: 2.7, y: 1.25, z: 2.05, snow: 0, glow: 0.14 }).box(0.8, 0.9, 0.08, 0xffcf80, { x: 2.7, y: 2.75, z: 2.13, snow: 0, glow: 0.44 }).box(1.3, 0.3, 0.8, C.wood, { x: 2.7, y: 0.45, z: 2.6 });
  b.box(0.12, 1, 1.7, 0xffcf80, { x: 5.45, y: 2.9, snow: 0, glow: 0.42 }).box(0.16, 1.1, 0.1, 0x8f9ac8, { x: 5.47, y: 2.85, snow: 0 });
  awning(b, -1.5, 4.7, 1.95, 5.6, 2, TURQ, CREAM, 0.75);
  for (const s of [-1, 1]) b.rod([-1.5 + s * 2.6, 0, 3.8], [-1.5 + s * 2.6, 3.95, 3.9], 0.05, 0xc3cbe8, { snow: 0 });
  for (const x of [-0.9, 0.9]) b.cyl(0.68, 0.68, 0.4, 11, 0x17172e, { x, y: 0.68, z: 1.7, rx: Math.PI / 2, snow: 0 }).cyl(0.36, 0.36, 0.46, 8, 0xc3cbe8, { x, y: 0.68, z: 1.7, rx: Math.PI / 2, snow: 0 });
  b.rod([-5.4, 0.9, 0], [-7.2, 0.8, 0], 0.13, DARK, { snow: 0.5 }).rod([-7, 0.8, 0], [-7, 0, 0], 0.09, DARK, { snow: 0 });
  for (const z of [-0.35, 0.35]) b.cyl(0.32, 0.32, 0.9, 8, CREAM, { x: -6.3, y: 0.9, z, glow: 0.08 }).sphere(0.32, CREAM, { x: -6.3, y: 1.8, z, sy: 0.5 });
  b.lights([-4.6, 4.35, 2.1], [4.6, 4.35, 2.1], BULBS, { gap: 0.6, size: 0.65 }).pool(-1, 4.4, 6, C.amber, 0.5, 0.14, 3.4);
  b.push(0.4, 4.95, 0.4); board(b, 'tortilla-flakes', 8, 1.9, TURQ - 0x101a18, [{ t: 'Tortilla Flakes', px: 0.68, y: 0.7, color: CREAM }], { y: 0.45, border: CREAM, glow: 0.46 }); for (const s of [-1, 1]) b.rod([s * 3, -0.2, -0.1], [s * 3, 0.6, -0.1], 0.07, DARK, { snow: 0 }); b.pop();
}

function firePit(b: Builder, x: number, z: number, rng: Rng) {
  b.push(x, 0, z);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283; b.box(0.75, 0.6, 0.5, i % 2 ? C.limestone : 0xc4a98a, { x: Math.cos(a) * 1.35, z: Math.sin(a) * 1.35, ry: Math.PI / 2 - a, glow: 0.12 }); }
  for (const a of [0.2, 1.3, 2.4]) b.rod([Math.cos(a) * 0.9, 0.3, Math.sin(a) * 0.9], [-Math.cos(a) * 0.9, 0.55, -Math.sin(a) * 0.9], 0.15, 0x4a2a30, { snow: 0 });
  for (const [fx, fz, h, c] of [[0, 0, 1.9, 0xff8a2c], [0.4, 0.2, 1.3, 0xffb43c], [-0.35, 0.25, 1.4, 0xff6a2c], [0.05, 0.4, 0.95, 0xffe08a]]) b.cone(0.38, h, 5, c, { x: fx, y: 0.4, z: fz, glow: 0.8, snow: 0, flicker: 0.4 + fx * 0.3 });
  b.halo(0, 1.3, 0, 0xff8a3c, 5, 0.4).pool(0, 0, 8, 0xff8a3c, 0.75);
  for (const a of [0.5, 1.9, 3.3, 4.6]) { b.push(Math.cos(a) * 3.1, 0, Math.sin(a) * 3.1, -Math.PI / 2 - a); b.box(1.1, 0.12, 0.9, [CHILI, TURQ, MARI, PINK][Math.floor(a) % 4], { y: 0.7, snow: 0, glow: 0.12 }).box(1.1, 1, 0.12, [CHILI, TURQ, MARI, PINK][Math.floor(a) % 4], { y: 0.75, z: -0.45, rx: -0.2, snow: 0.4, glow: 0.12 }); for (const s of [-1, 1]) b.box(0.1, 0.7, 0.8, C.wood, { x: s * 0.5, snow: 0 }); folk(b, 0, 0, 0, rng, { y: 0.82, sit: true }); b.pop(); }
  b.pop();
}

/** 'KEEP AUSTIN MERRY' on the side of a little tyre shop. */
function merryMural(ctx: WorldCtx, rng: Rng) {
  const e = EGGS.find((g) => g.id === 'keepMerry')!, b = new Builder(), W = 18, H = 7.6, D = 8;
  b.push(e.x, 0, e.z - 2);
  b.box(W, H, D, 0xe9b98a, { glow: 0.12, snow: 1 }).box(W + 0.2, 0.7, D + 0.2, 0x7a2c3a, { snow: 0.6 });
  for (const [w, d, x, z] of [[W + 0.6, 0.6, 0, D / 2], [W + 0.6, 0.6, 0, -D / 2], [0.6, D, W / 2, 0], [0.6, D, -W / 2, 0]]) b.box(w, 0.8, d, 0xf0d9b4, { x, y: H, z, glow: 0.14, snow: 1 });
  b.sign('keep-austin-merry', W - 0.8, H - 1.1, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, w * 0.3, h); l.addColorStop(0, '#0f5a63'); l.addColorStop(1, '#157a72'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    // sunburst, then a cactus and an armadillo in party dress
    g.fillStyle = 'rgba(127,214,176,.2)'; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; g.beginPath(); g.moveTo(w * 0.5, h * 0.62); g.lineTo(w * 0.5 + Math.cos(a) * w, h * 0.62 + Math.sin(a) * w); g.lineTo(w * 0.5 + Math.cos(a + 0.2) * w, h * 0.62 + Math.sin(a + 0.2) * w); g.fill(); }
    g.fillStyle = '#eef1ff'; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 20; i++) g.lineTo((i / 20) * w, h * (0.92 + Math.sin(i * 0.9) * 0.02)); g.lineTo(w, h); g.fill();
    g.fillStyle = '#5ec07a'; traceOutline(g, 'cactus', w * 0.1, h * 0.95, h * 0.56); g.fill(); g.fillStyle = '#d8323c'; g.beginPath(); g.moveTo(w * 0.066, h * 0.44); g.lineTo(w * 0.134, h * 0.44); g.lineTo(w * 0.12, h * 0.22); g.fill(); g.fillStyle = '#fff1d6'; g.beginPath(); g.roundRect(w * 0.058, h * 0.41, w * 0.084, h * 0.06, h * 0.03); g.fill(); g.beginPath(); g.arc(w * 0.121, h * 0.21, h * 0.035, 0, 7); g.fill();
    BULBS.concat(BULBS).forEach((c, i) => { g.fillStyle = `#${c.toString(16)}`; g.beginPath(); g.arc(w * (0.082 + (i % 2) * 0.034), h * (0.5 + i * 0.043), h * 0.018, 0, 7); g.fill(); });
    g.save(); g.translate(w * 0.89, h * 0.8); g.scale(h * 0.2, h * 0.2);
    g.fillStyle = '#e9b7a0'; for (const x of [-0.5, 0.35]) g.fillRect(x, 0.3, 0.2, 0.42); g.beginPath(); g.ellipse(-0.05, 0.35, 0.85, 0.85, 0, Math.PI, 0); g.fill(); g.strokeStyle = '#a2614f'; g.lineWidth = 0.07; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-0.05, 0.35, 0.16 + i * 0.2, 0.85, 0, Math.PI, 0); g.stroke(); }
    g.fillStyle = '#e9b7a0'; g.beginPath(); g.ellipse(-0.98, 0.12, 0.38, 0.2, -0.35, 0, 7); g.fill(); g.beginPath(); g.moveTo(0.75, 0.3); g.lineTo(1.35, 0.5); g.lineTo(0.7, 0.42); g.fill(); g.fillStyle = '#1a1838'; g.beginPath(); g.arc(-1.02, 0.07, 0.05, 0, 7); g.fill();
    g.fillStyle = '#d8323c'; g.beginPath(); g.moveTo(-1.08, -0.08); g.lineTo(-0.66, -0.16); g.lineTo(-0.7, -0.62); g.fill(); g.fillStyle = '#fff1d6'; g.beginPath(); g.arc(-0.7, -0.64, 0.1, 0, 7); g.fill(); g.lineWidth = 0.13; g.strokeStyle = '#fff1d6'; g.beginPath(); g.moveTo(-1.12, -0.06); g.lineTo(-0.62, -0.16); g.stroke(); g.restore();
    // lettering with a painted drop shade
    g.textAlign = 'center'; const say = (t: string, x: number, y: number, px: number, c: string, mw: number) => { g.font = `${px}px Shrikhand`; const k = Math.min(1, mw / g.measureText(t).width); g.font = `${px * k}px Shrikhand`; g.fillStyle = '#6b1a34'; for (let i = 5; i > 0; i--) g.fillText(t, x + i * h * 0.007, y + i * h * 0.007); g.fillStyle = c; g.fillText(t, x, y); };
    say('KEEP AUSTIN', w * 0.5, h * 0.36, h * 0.32, '#fff1d6', w * 0.66); say('MERRY', w * 0.5, h * 0.84, h * 0.58, '#ffc83d', w * 0.6);
  }, { y: 0.75, z: D / 2, glow: 0.4, ppu: 38 });
  for (let i = 0; i < 4; i++) { const x = -6.6 + i * 4.4; b.rod([x, H + 0.6, D / 2], [x, H + 1.15, D / 2 + 1.4], 0.07, C.ink, { snow: 0 }).cone(0.48, 0.5, 8, 0x7a2c3a, { x, y: H + 0.85, z: D / 2 + 1.5, rx: -0.35 }).halo(x, H + 0.75, D / 2 + 1.6, C.candle, 1.6, 0.6); haze(b, x, H - 2.4, D / 2 + 0.2, 3, C.candle, 0.17, 0, 3.6); }
  b.lights([-W / 2, H + 0.85, D / 2 + 0.45], [W / 2, H + 0.85, D / 2 + 0.45], BULBS, { gap: 0.75, size: 0.85 }).lights([W / 2 + 0.4, H + 0.85, D / 2], [W / 2 + 0.4, H + 0.85, -D / 2], BULBS, { gap: 0.75, size: 0.85 });
  b.pool(0, D / 2 + 2.6, 11, C.amber, 0.5, 0.14, 4);
  // roof bits, east wall with roller door, tyres in a wreath
  b.box(2.6, 1.3, 2.2, 0x7d83b4, { x: -4, y: H, z: -0.5 }).box(2.4, 0.45, 3, 0x6a6f9f, { x: 2.6, y: H, snow: 0 }).box(2.1, 0.12, 2.7, C.candle, { x: 2.6, y: H + 0.45, glow: 0.34 });
  b.box(0.12, 4.4, 4, 0xffb65c, { x: W / 2, y: 0.7, snow: 0, glow: 0.4 }); for (let i = 0; i < 5; i++) b.box(0.18, 0.1, 4, 0x7a2c3a, { x: W / 2 + 0.02, y: 1.4 + i * 0.85, snow: 0 }); b.box(0.2, 4.4, 0.12, 0x7a2c3a, { x: W / 2 + 0.02, y: 0.7, snow: 0 });
  for (const [x, y] of [[0, 0], [1.05, 0], [0.5, 0.42]]) b.torus(0.42, 0.18, 0x22203c, { x: 6 + x * 1.1, y: 0.2 + y, z: D / 2 + 1.4, rx: Math.PI / 2, segs: 10 });
  folk(b, -4.6, D / 2 + 3, Math.PI, rng); folk(b, -3.6, D / 2 + 3.3, Math.PI - 0.4, rng, { s: 0.65, hat: 'santa' }); pricklyPear(b, -7.6, D / 2 + 1.3, 0.8, rng);
  b.pop(); ctx.solid(e.x, e.z - 2, W, D, H + 1); ctx.add(b);
}

export default function tacos(ctx: WorldCtx) {
  const rng = makeRng(1262), b = new Builder(), s = SITES.tacos, t = EGGS.find((g) => g.id === 'tacoTruck')!, drop = DELIVERIES.find((d) => d.id === 'tacos')!;
  // caliche yard, swept
  const edge: V2[] = [], ex = s.w / 2 - 1, ez = s.d / 2 - 1.4;
  for (let i = 0; i < 64; i++) { const a = (i / 64) * 6.283, c = Math.cos(a), q = Math.sin(a), f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.28), n = 1 - rng() * 0.035; edge.push([f(c) * ex * n, f(q) * ez * n]); }
  b.push(s.x, 0, s.z + 1).prism(edge, 0.06, 0xb79a80, { snow: 0.42, glow: 0.05 }).pop();
  b.push(t.x - 1, 0, t.z - 0.5); tacoTruck(b, rng); b.pool(-0.5, 6, 9, C.amber, 0.65, 0.14, 5).pop();
  b.push(234.5, 0, 13.4, 0.12); airstream(b); b.pop();
  ctx.solid(t.x + 0.4, t.z - 0.5, 16, 6, 8); ctx.solid(t.x - 2.6, t.z - 1, 6.5, 3, 13); ctx.solid(234.5, 13.4, 12, 5, 6);

  // TACOS arrow, pointing at the landing spot
  b.push(247.2, 0, 9.2, FACE_CAMERA * 0.6);
  b.extrude([[-2.1, 14.6], [-2.1, 4.8], [-3.6, 4.8], [0, 1.6], [3.6, 4.8], [2.1, 4.8], [2.1, 14.6]], 0.7, 0xc62f42, { glow: 0.2, snow: 1 }).box(0.5, 2.4, 0.5, DARK, { snow: 0 });
  const arrow: V2[] = [[-1.85, 14.35], [-1.85, 4.55], [-2.95, 4.55], [0, 1.95], [2.95, 4.55], [1.85, 4.55], [1.85, 14.35]];
  arrow.forEach((p, i) => { const q = arrow[(i + 1) % arrow.length]; b.lights([p[0], p[1], 0.45], [q[0], q[1], 0.45], WARM_BULBS, { gap: 0.62, size: 0.85, twinkle: 0.85 }); });
  b.sign('tacos-arrow', 2.9, 9.4, (g, w, h) => { g.textAlign = 'center'; [...'TACOS'].forEach((ch, i) => { g.font = `${h * 0.21}px Shrikhand`; g.fillStyle = '#6b1a34'; g.fillText(ch, w * 0.53, h * (0.185 + i * 0.195)); g.fillStyle = '#fff1d6'; g.fillText(ch, w * 0.49, h * (0.178 + i * 0.195)); }); }, { y: 4.9, z: 0.34, glow: 0.52, ppu: 36 });
  haze(b, 0, 8.6, 0.6, 5.4, C.amber, 0.22, 0, 7); b.pop(); ctx.solid(247.2, 9.2, 5, 2, 15);

  // paper-bag luminarias ring the landing spot
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, x = drop.x + Math.cos(a) * 6.1, z = drop.z + Math.sin(a) * 5.6; b.cyl(0.36, 0.27, 0.8, 4, 0xffb050, { x, y: 0.05, z, ry: a, snow: 0, glow: 0.55, flicker: (i * 0.37) % 1 }).pool(x, z, 1.5, C.amber, 0.45); }
  b.pool(drop.x, drop.z, 7, C.candle, 0.3);

  // tables, people, tree, fire
  for (const [x, z, ry, c] of [[238.6, 22.4, 0.1, CHILI], [236.8, 32, -0.12, TURQ], [262, 24.6, 0.05, TURQ], [261.4, 34, -0.1, MARI]]) {
    picnicTable(b, x, z, ry, c, 4); b.cyl(0.12, 0.12, 0.4, 6, C.red, { x: x - 0.6, y: 1.37, z, snow: 0, glow: 0.3 }).cyl(0.42, 0.42, 0.06, 8, CREAM, { x: x + 0.5, y: 1.37, z: z + 0.1, snow: 0, glow: 0.14 }).sphere(0.12, C.candle, { x, y: 1.5, z, glow: 0.8, detail: 0 });
    folk(b, x - 0.9, z + 1.3, Math.PI, rng, { y: 0.84, sit: true }); if (rng.chance(0.8)) folk(b, x + 0.8, z + 1.3, Math.PI, rng, { y: 0.84, sit: true }); folk(b, x + 0.2, z - 1.3, 0, rng, { y: 0.84, sit: true }); if (rng.chance(0.5)) folk(b, x - 1.1, z - 1.3, 0, rng, { y: 0.84, sit: true });
  }
  for (const [x, z, ry] of [[258.2, 19.4, 3.1], [259.5, 20, 3.3], [260.8, 19.2, 2.9], [232.6, 19, 3.1], [231.4, 19.6, 3.3], [244.6, 25, 0.8]]) folk(b, x, z, ry, rng);
  folk(b, 243.6, 25.6, 1, rng, { s: 0.65, hat: 'santa' });
  oak(b, 230, 28.6, 1.2, rng, { wrapped: true }); ctx.solid(230, 28.6, 8, 8, 8.4);
  // star piñata on a rope from the oak
  b.push(234.4, 5.4, 33, 0.5); b.rod([0, 1.4, 0], [-1.2, 1.9, -1], 0.04, C.wood, { snow: 0 }); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + 0.2, c = [PINK, MARI, TURQ, CHILI, 0x8a5ad0, 0x5ec04f, PINK][i]; b.rod([Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], [Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0], 0.34, c, { r2: 0.03, sides: 5, snow: 0, glow: 0.3 }).bulb(Math.cos(a) * 1.55, Math.sin(a) * 1.55, 0, c, 0.7); } b.sphere(0.72, MARI, { snow: 0, glow: 0.32 }).pop();
  firePit(b, 271.6, 29.8, rng);

  // strands over the yard, papel picado at the gate
  const P: Record<string, [number, number, number]> = { a: [223.4, 7.4, 9], b: [223.4, 7.4, 36.6], c: [243.4, 7.4, 37.4], d: [257.4, 7.4, 37.4], e: [277, 7.4, 36.6], f: [277, 7.4, 10], g: [242.6, 7.4, 10], h: [252.4, 7.4, 10] };
  for (const [x, , z] of Object.values(P)) { b.cyl(0.11, 0.16, 7.5, 6, C.wood, { x, z, snow: 0 }).cyl(0.62, 0.55, 0.95, 9, 0x9aa5d2, { x, z, glow: 0.06 }).sphere(0.2, C.gold, { x, y: 7.6, z, detail: 0, glow: 0.4 }); }
  for (const [p, q, k] of [['a', 'c', 0], ['b', 'g', 0], ['g', 'c', 1], ['b', 'c', 1], ['h', 'd', 1], ['h', 'e', 0], ['f', 'd', 0], ['f', 'e', 1], ['e', 'd', 1], ['a', 'b', 1]] as [string, string, number][]) strand(b, P[p], P[q], k ? BULBS : WARM_BULBS, { sag: 1.3, gap: 1.05, size: 0.95 });
  papel(b, [243.4, 5.6, 37.4], [257.4, 5.6, 37.4], 14, 0.55);

  // cedar pickets behind, low rail in front, planters
  for (let i = 0; i < 34; i++) { const x = 223 + i * 1.62; if (Math.abs(x - 247.2) > 1.6) b.box(1.45, 2 + ((i * 7) % 3) * 0.14, 0.14, i % 3 ? 0x9a6646 : 0x85553c, { x, z: 6.9, snow: 1, glow: 0.06 }); }
  for (const [x0, x1] of [[222.6, 242.4], [258.4, 277.6]]) { for (let x = x0; x <= x1; x += 3.3) b.box(0.24, 1.3, 0.24, C.wood, { x, z: 38, glow: 0.06 }); for (const y of [0.55, 1.05]) b.box(x1 - x0, 0.14, 0.12, C.wood, { x: (x0 + x1) / 2, y, z: 38, glow: 0.06 }); b.lights([x0, 1.3, 38.1], [x1, 1.3, 38.1], BULBS, { gap: 0.75, size: 0.65 }); }
  for (const [x, z] of [[241, 37.2], [259.6, 37.2], [275.6, 21.4]]) { b.cyl(1.15, 1.15, 0.9, 12, 0xaab4dc, { x, z, glow: 0.08, snow: 0 }).cyl(1.05, 1.05, 0.08, 12, 0x6a4a42, { x, y: 0.88, z, snow: 0.6 }); pricklyPear(b, x, z, 0.85, rng, 0.9); }
  xmasTree(b, 273.8, 0, 12.6, 5.6, { size: 0.55 }); gift(b, 272, 0, 15, 1, CHILI, MARI, 0.3); gift(b, 274.6, 0, 16, 0.85, PINK, CREAM, -0.3);
  neon(b, OUTLINES.star, MARI, { s: 1.4, x: 241.6, y: 7.7, z: 9.9, r: 0.07 });
  ctx.add(b);
  ctx.add(wisps([{ x: t.x + 3.6, y: 8.2, z: t.z - 1.7, n: 12, r: 0.35 }, { x: t.x - 2.6, y: 5.2, z: t.z + 3.4, n: 6, r: 0.5 }], { rise: 6, size: 2.2, alpha: 0.3, speed: 0.17 }));
  ctx.add(wisps([{ x: 271.6, y: 1.4, z: 29.8, n: 16, r: 0.7 }], { color: 0xff9a3c, rise: 5, size: 0.4, alpha: 0.9, speed: 0.4, add: true }));
  merryMural(ctx, rng);
}
