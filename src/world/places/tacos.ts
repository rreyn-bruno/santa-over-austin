import { Builder, type P } from '../../kit/Builder';
import { makeRng, type Rng } from '../../core/rng';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { DELIVERIES, EGGS, FACE_CAMERA, SITES } from '../layout';
import { awning, board, bulbFrame, folk, gift, picnicTable, pricklyPear, skin, strand, traceOutline, wisps } from '../props/street';
import { oak, xmasTree } from '../props/trees';
import type { WorldCtx } from '../types';
import { aged, corrugated, flood, gooseneck, lampStar, parapet, rooflight } from './soco';

type V2 = [number, number];
const TURQ = 0x4f9a92, CHILI = 0xc03a2c, MARI = 0xc98f38, PINK = 0xa8506a, CREAM = 0xd8ccb0, DARK = 0x24262a, STEEL = 0x9aa0a4;
const WARMWHITE = 0xffd9a0;
/** Truck paint: a little shine left, a lot of road on it. */
const LIT: P = { snow: 0, mat: 'gloss' };
/** Cut-paper bunting between two points. */
function papel(b: Builder, a: [number, number, number], c: [number, number, number], n: number, sag = 0.5) {
  const cols = [CHILI, CREAM, 0x3f6b4c, MARI, CREAM, TURQ], ry = -Math.atan2(c[2] - a[2], c[0] - a[0]), w = (Math.hypot(c[0] - a[0], c[2] - a[2]) / n) * 0.86;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    b.extrude([[-w / 2, 0], [-w / 2, -0.8], [-w / 4, -1], [0, -0.8], [w / 4, -1], [w / 2, -0.8], [w / 2, 0]], 0.04, cols[i % 6], { x: a[0] + (c[0] - a[0]) * t, y: a[1] + (c[1] - a[1]) * t - sag * 4 * t * (1 - t), z: a[2] + (c[2] - a[2]) * t, ry, snow: 0, mat: 'cloth', glow: 0.19 });
  }
}

/** The star of the park: a hand-built fibreglass taco in a Santa hat, ~6 wide, facing +z. */
function giantTaco(b: Builder) {
  const half = (r: number): V2[] => { const p: V2[] = []; for (let i = 0; i <= 22; i++) { const a = (i / 22) * Math.PI; p.push([Math.cos(a) * r, Math.sin(a) * r * 0.86]); } p.push([-r * 0.95, -0.28], [-r * 0.8, -0.5], [-r * 0.55, -0.6], [r * 0.55, -0.6], [r * 0.8, -0.5], [r * 0.95, -0.28]); return p; };
  b.pushR(0, 0.6, -0.62, -0.1, 0, 0).extrude(half(3.05), 0.3, 0x6e441f, { snow: 0.8 }).pop();
  // filling: crimped lettuce, tomato, cheese
  for (let i = 0; i < 17; i++) { const a = 0.12 + (i / 16) * 2.9; b.sphere(0.5, i % 2 ? 0x55793c : 0x7a9a4c, { x: Math.cos(a) * 2.95, y: 0.6 + Math.sin(a) * 2.6, z: -0.2 + (i % 3) * 0.12, sz: 0.8, ry: i, snow: 0.5, mat: 'foliage' }); }
  for (let i = 0; i < 8; i++) { const a = 0.4 + (i / 7) * 2.35; b.sphere(0.33, CHILI, { x: Math.cos(a) * 2.95, y: 0.62 + Math.sin(a) * 2.75, z: 0.22, snow: 0.2, detail: 0, smooth: true, mat: 'gloss' }); }
  for (let i = 0; i < 9; i++) { const a = 0.3 + (i / 8) * 2.5; b.box(0.13, 0.75, 0.13, 0xd9a848, { x: Math.cos(a) * 2.8, y: 0.45 + Math.sin(a) * 2.55, z: 0.36, rz: a - 1.57 + (i % 2 ? 0.7 : -0.6), snow: 0 }); }
  // front shell with its painted face
  b.pushR(0, 0.6, 0.5, 0.1, 0, 0).extrude(half(2.8), 0.34, 0x8f5a2a, { snow: 0.4 });
  for (const [x, y, r] of [[-2, 0.5, 0.2], [-1.2, 1.75, 0.17], [0.3, 2, 0.22], [1.5, 1.4, 0.16], [2.1, 0.45, 0.2], [0.9, -0.3, 0.15], [-0.8, -0.3, 0.17], [-0.3, 1.6, 0.12], [1.9, 0.9, 0.11]]) b.cyl(r, r, 0.03, 9, 0x583216, { x, y, z: 0.165, rx: Math.PI / 2, sx: 1.3, rz: x, snow: 0 });
  for (const s of [-1, 1]) b.cyl(0.19, 0.19, 0.04, 14, 0x23130e, { x: s * 0.8, y: 1.02, z: 0.17, rx: Math.PI / 2, sz: 1.3, snow: 0 }).cyl(0.055, 0.055, 0.03, 8, 0xe8dcc4, { x: s * 0.8 + 0.06, y: 1.12, z: 0.2, rx: Math.PI / 2, snow: 0 });
  b.torus(0.42, 0.055, 0x23130e, { y: 0.78, z: 0.19, rz: Math.PI, arc: Math.PI, segs: 12, sides: 4, snow: 0 });
  half(2.86).forEach(([x, y], i) => b.bulb(x, y, 0.26, WARM_BULBS[i % 3], 0.6, 0.3, (i % 3) / 3));
  b.pop();
  // two sign lamps at its feet do the lighting
  for (const s of [-1, 1]) flood(b, s * 1.4, 0.9, 2.9, 2.6, WARMWHITE, 0.8);
  // Santa hat, tipped over one side
  const felt: P = { snow: 0.5, smooth: true, mat: 'cloth' };
  b.pushR(-1.3, 2.95, 0.15, 0, 0, 0.42);
  skin(b, [{ y: 0, a: 1.12, b: 0.85 }, { y: 0.75, a: 0.88, b: 0.68 }, { x: -0.25, y: 1.5, a: 0.52, b: 0.42, tilt: 0.4 }, { x: -0.85, y: 1.85, a: 0.28, b: 0.24, tilt: 1 }, { x: -1.35, y: 1.65, a: 0.12, b: 0.12, tilt: 1.7 }], 14, C.red, felt);
  skin(b, [{ y: -0.28, a: 1.14, b: 0.92 }, { y: -0.12, a: 1.27, b: 1.03 }, { y: 0.12, a: 1.27, b: 1.03 }, { y: 0.28, a: 1.12, b: 0.9 }], 14, 0xe4ddd0, { ...felt, mat: 'fur' });
  b.sphere(0.34, 0xe4ddd0, { ...felt, x: -1.5, y: 1.5, mat: 'fur' }).pop();
}

/** Feliz Navi-Taco: service side faces +z, cab at +x. Origin on the ground under the middle of the box. */
function tacoTruck(b: Builder, rng: Rng) {
  const L = 12, D = 5, y0 = 1.05, H = 4.3;
  // chassis, wheels
  b.box(L + 4, 0.5, D - 1, DARK, { x: 1.6, y: 0.75, snow: 0 });
  for (const x of [-3.4, 6.6]) for (const s of [-1, 1]) for (const [r, c, d] of [[0.92, 0x15161a, 0.6], [0.52, 0x9aa0a4, 0.64], [0.2, 0x4a4d50, 0.7]]) b.cyl(r, r, d, 16, c, { x, y: 0.92, z: s * (D / 2 - 0.25) - d / 2, rx: Math.PI / 2, snow: 0, mat: r > 0.9 ? 'plain' : 'metal' });
  // box in stacked colour bands
  b.box(L, 1.35, D, CHILI, { y: y0, ...LIT }).box(L + 0.05, 0.1, D + 0.05, STEEL, { y: y0 + 1.38, ...LIT }).box(L, H - 1.55, D, TURQ, { y: y0 + 1.55, ...LIT });
  b.box(L + 0.12, 0.2, D + 0.12, STEEL, { y: y0 + H, snow: 1, mat: 'metal' });
  // rivet seams, a rusty skirt, a propane locker and the generator box that every truck has
  for (let i = 0; i < 6; i++) { const x = -5.94 + i * 2.376; if (x < -4.6 || x > 2.8) b.box(0.07, H - 0.1, 0.05, shade(TURQ, 0.75), { x, y: y0 + 0.05, z: D / 2 + 0.02, ...LIT }); }
  b.box(L + 0.06, 0.2, D + 0.06, 0x5a3a2a, { y: y0 - 0.02, ...LIT }).box(1.5, 1.1, 0.9, STEEL, { x: -6.7, y: y0 + 0.1, z: 0.6, snow: 1, mat: 'metal' }); for (const z of [-0.8, -1.5]) b.cyl(0.3, 0.3, 0.9, 10, CREAM, { x: -6.5, y: y0 + 0.1, z, smooth: true, mat: 'metal' });
  // woven zigzag along the skirt
  for (let i = 0; i < 20; i++) { if (Math.abs(-5.7 + i * 0.6 + 3.4) < 1.15) continue; b.extrude([[-0.3, 0], [0.3, 0], [0, 0.62]], 0.06, [MARI, CREAM, 0x4f8078][i % 3], { x: -5.7 + i * 0.6, y: y0 + 0.35, z: D / 2 + 0.01, ...LIT }); }
  // hatch with a warm kitchen behind it
  const hx = -0.9, hw = 7, hy = y0 + 1.62;
  b.box(hw + 0.3, 2.3, 0.14, STEEL, { x: hx, y: hy - 0.1, z: D / 2 + 0.02, ...LIT });
  b.sign('taco-kitchen', hw, 2.05, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#f3c078'); l.addColorStop(0.55, '#c9803c'); l.addColorStop(1, '#6e3c22'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a2c22'; g.fillRect(0, h * 0.27, w, h * 0.035); g.fillStyle = 'rgba(40,26,20,.55)'; g.fillRect(w * 0.02, h * 0.55, w * 0.22, h * 0.45); g.fillRect(w * 0.68, h * 0.5, w * 0.28, h * 0.5); g.fillStyle = 'rgba(200,196,186,.55)'; g.fillRect(w * 0.7, h * 0.52, w * 0.24, h * 0.05);
    for (let i = 0; i < 15; i++) { g.fillStyle = ['#8f2a28', '#35615a', '#d8ccb0', '#5d7a44'][(i * 3) % 4]; g.fillRect(w * (0.02 + i * 0.066), h * 0.09, w * 0.034, h * 0.18); }
    g.strokeStyle = '#4a2c22'; g.lineWidth = h * 0.02; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(w * (0.3 + i * 0.05), h * 0.31); g.lineTo(w * (0.3 + i * 0.05), h * 0.43); g.stroke(); g.fillStyle = '#8f2a28'; g.beginPath(); g.ellipse(w * (0.3 + i * 0.05), h * 0.5, h * 0.035, h * 0.09, 0, 0, 7); g.fill(); }
  }, { x: hx, y: hy, z: D / 2 + 0.05, glow: 0.36, ppu: 44 });
  // armadillo cook and an elf at the pass
  b.push(hx - 1.7, hy + 0.05, D / 2 + 0.3); const hide: P = { snow: 0, smooth: true }; b.sphere(0.55, 0x9a7466, { y: 0.35, sz: 0.5, ...hide }).sphere(0.42, 0xb08a78, { y: 0.98, z: 0.1, sz: 0.7, ...hide }).cone(0.24, 0.6, 9, 0xb08a78, { y: 0.9, z: 0.28, rx: 1.75, ...hide });
  for (const s of [-1, 1]) b.cone(0.12, 0.42, 6, 0xb08a78, { x: s * 0.28, y: 1.2, rz: -s * 0.5, ...hide }).sphere(0.05, C.ink, { x: s * 0.17, y: 1.1, z: 0.38, snow: 0, detail: 0 });
  b.cyl(0.36, 0.28, 0.34, 10, 0xd8d4ca, { y: 1.32, ...hide }).pop();
  b.push(hx + 1.9, hy - 0.85, D / 2 + 0.3); folk(b, 0, 0, 0, rng, { hat: 'santa', s: 1 }); b.pop();
  b.box(hw + 0.6, 0.1, 1, STEEL, { x: hx, y: hy - 0.14, z: D / 2 + 0.52, snow: 0.2, mat: 'metal' });
  for (const [x, c] of [[-2.6, CHILI], [-2.2, 0x4f7a4c], [1.7, MARI]] as V2[]) b.cyl(0.1, 0.13, 0.45, 8, c, { x: hx + x, y: hy - 0.02, z: D / 2 + 0.7, ...LIT });
  for (const x of [0, 0.6]) b.extrude([[-0.3, 0], [0.3, 0], [0.22, 0.22], [0, 0.32], [-0.22, 0.22]], 0.2, 0xd9a04a, { x: hx + x, y: hy, z: D / 2 + 0.7, snow: 0 });
  // striped flap propped open
  awning(b, hx, y0 + H + 0.05, D / 2 + 0.08, hw + 0.8, 1.35, CHILI, CREAM, 0.2);
  for (const s of [-1, 1]) b.rod([hx + s * 3.6, hy + 0.3, D / 2 + 0.1], [hx + s * 3.7, y0 + H - 0.2, D / 2 + 1.3], 0.05, STEEL, { snow: 0, mat: 'metal' });
  b.lights([hx - 3.9, y0 + H - 0.5, D / 2 + 1.5], [hx + 3.9, y0 + H - 0.5, D / 2 + 1.5], WARM_BULBS, { gap: 0.75, size: 0.55, twinkle: 0.2 }); flood(b, hx, 3.6, D / 2 + 2.6, 4, WARMWHITE, 0.8);
  // chalk menu
  board(b, 'taco-menu', 2.3, 2.6, 0x24303a, [{ t: 'MENU', px: 0.24, y: 0.24, color: 0xd8b060 }, { t: 'AL PASTOR', px: 0.15, y: 0.44, font: 'sign' }, { t: 'BRISKET', px: 0.15, y: 0.6, font: 'sign' }, { t: 'MIGAS', px: 0.15, y: 0.76, font: 'sign' }, { t: 'QUESO ★', px: 0.16, y: 0.93, color: 0xd98a7a, font: 'sign' }], { x: 4.4, y: y0 + 1.45, z: D / 2 + 0.16, glow: 0.26, ppu: 48, back: C.wood });
  // cab with windscreen, red nose and antlers
  b.push(L / 2, 0, 0);
  b.box(0.4, 3.2, D - 0.5, TURQ, { x: 0.1, y: y0, ...LIT });
  b.extrude([[0, y0], [3.1, y0], [3.25, y0 + 0.5], [3.1, y0 + 1.6], [1.9, y0 + 1.85], [1.3, y0 + 3.3], [0, y0 + 3.4]], D - 0.7, TURQ, { snow: 1, mat: 'gloss' }).extrude([[0, y0 + 0.62], [3.24, y0 + 0.62], [3.2, y0 + 0.95], [0, y0 + 0.95]], D - 0.62, CREAM, { ...LIT });
  b.push(1.62, y0 + 2.58, 0).pushR(0.03, 0, 0, 0, 0, 0.39).box(0.08, 1.15, D - 1.3, 0x202630, { y: -0.56, snow: 0, mat: 'gloss' }).box(0.12, 1.2, 0.1, TURQ, { y: -0.58, snow: 0 }).pop().pop();
  for (const s of [-1, 1]) {
    b.box(1, 0.95, 0.08, 0x202630, { x: 0.65, y: y0 + 2, z: s * (D / 2 - 0.34), snow: 0, mat: 'gloss' });
    b.cyl(0.34, 0.34, 0.14, 10, CREAM, { x: 3.14, y: y0 + 0.85, z: s * 1.45, rz: -Math.PI / 2, snow: 0, glow: 0.45 }).halo(3.4, y0 + 0.85, s * 1.45, C.candle, 2.2, 0.32);
    // antlers, spread across the view so they read as a pair from the south
    const h = 0x8a6644, o: P = { snow: 0.8, smooth: true, sides: 7, mat: 'wood' } as P, k = -s;
    b.push(0.75 - k * 0.15, y0 + 3.2, s * 1.75);
    b.rod([0, 0, 0], [-k * 1.1, 1.5, 0], 0.24, h, { ...o, r2: 0.2 }).rod([-k * 1.1, 1.45, 0], [-k * 1.35, 3.3, 0], 0.2, h, { ...o, r2: 0.07 }).rod([-k * 0.6, 0.85, 0], [-k * 0.1, 2, 0], 0.17, h, { ...o, r2: 0.06 }).rod([-k * 1.12, 1.55, 0], [-k * 2.2, 2.5, 0], 0.18, h, { ...o, r2: 0.06 }).rod([-k * 1.2, 2.2, 0], [-k * 0.6, 3.1, 0], 0.14, h, { ...o, r2: 0.05 });
    for (const [i, [x, y]] of [[-0.1, 2.05], [-0.6, 3.15], [-1.35, 3.4], [-2.25, 2.55], [-1.1, 1.5]].entries()) b.bulb(k * x, y, 0.1, BULBS[i], 0.62, 0.3);
    b.pop();
  }
  b.sphere(0.5, 0xe03028, { x: 3.4, y: y0 + 1.35, glow: 0.26, snow: 0, smooth: true }).halo(3.95, y0 + 1.35, 0.1, 0xff4030, 2.4, 0.26).box(0.3, 0.36, D - 0.4, STEEL, { x: 3.3, y: y0 - 0.2, mat: 'metal' }).pop();
  // roof: name board, vents, taco
  b.box(1.2, 0.7, 1.2, STEEL, { x: 4.6, y: y0 + H + 0.2, z: -1.2, mat: 'metal' }).cyl(0.32, 0.32, 0.9, 12, STEEL, { x: 4.6, y: y0 + H + 0.9, z: -1.2, snow: 0, mat: 'metal', smooth: true }).cone(0.62, 0.36, 12, STEEL, { x: 4.6, y: y0 + H + 1.9, z: -1.2, mat: 'metal' }).box(1.6, 0.6, 1.3, 0x7c8288, { x: -4.6, y: y0 + H + 0.2, z: -1.2, mat: 'metal' });
  board(b, 'feliz-navitaco', 12.4, 2.3, 0x7a1f26, [{ t: 'Feliz Navi-Taco', px: 0.76, y: 0.74, color: 0xe8b858 }], { x: 0, y: y0 + H + 0.42, z: D / 2 - 0.05, border: 0xb88a44, glow: 0.38, ppu: 36, back: DARK });
  b.push(0, y0 + H + 0.3, D / 2 + 0.2); bulbFrame(b, 12.8, 2.55, 0, WARM_BULBS, 0.95, 0.5); b.pop();
  b.push(-1.6, y0 + H + 3.0, -0.6, FACE_CAMERA * 0.7); giantTaco(b); b.pop();
  for (const x of [-4, 0.8]) b.rod([x, y0 + H + 0.3, -0.7], [x, y0 + H + 3.2, -0.7], 0.1, DARK, { snow: 0, mat: 'metal' });
}
/** Multiply a colour. */
const shade = (c: number, k: number) => (Math.min(255, ((c >> 16) & 255) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k);

/** Polished aluminium trailer along x, door side facing +z. */
function airstream(b: Builder) {
  const R = 2.1, n = 16, sec: number[] = [-5.6, -5.3, -4.5, -3.2, 3.2, 4.5, 5.3, 5.6], k = [0.42, 0.72, 0.93, 1, 1, 0.93, 0.72, 0.42];
  // squarish-oval ribs lofted end to end
  const ring = (i: number, g = 0): [number, number, number][] => Array.from({ length: n }, (_, j) => { const a = (j / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), q = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.72); return [sec[i], 2.85 + q(s) * (R + g) * k[i], q(c) * (R + g) * 0.98 * k[i]]; });
  for (let i = 0; i < sec.length - 1; i++) b.loft(ring(i), ring(i + 1), 0xa8aeb4, { snow: 0.8, mat: 'metal', cap: i === sec.length - 2 });
  for (const x of [-3.2, -1.1, 1.1, 3.2]) b.box(0.06, 0.05, 2.6, 0x6d7378, { x, y: 4.93, snow: 0 });
  b.box(8.6, 0.16, 0.1, C.teal, { y: 2, z: 2.05, ...LIT }).box(0.1, 0.16, 1.8, C.teal, { x: 5.4, y: 2, ...LIT });
  // hatch, door, end window
  b.box(4.4, 1.8, 0.1, 0x6d7378, { x: -1.5, y: 2.4, z: 2.03, ...LIT }).box(4.1, 1.55, 0.1, 0xffb65c, { x: -1.5, y: 2.52, z: 2.07, snow: 0, glow: 0.3 }).box(3.8, 0.07, 0.1, 0x4a2c22, { x: -1.5, y: 3.5, z: 2.12, snow: 0 }).box(4.6, 0.09, 0.8, STEEL, { x: -1.5, y: 2.36, z: 2.45, snow: 0.2, mat: 'metal' });
  for (let i = 0; i < 9; i++) b.cyl(0.08, 0.09, 0.3 + (i % 3) * 0.07, 6, [CHILI, CREAM, 0x4f7a4c][i % 3], { x: -3.1 + i * 0.4, y: 3.57, z: 2.12, snow: 0 });
  b.box(1.35, 2.7, 0.12, 0x868d93, { x: 2.7, y: 1.25, z: 2.05, ...LIT }).pane(0.8, 0.9, 0xffc070, { x: 2.7, y: 2.75, z: 2.13, glow: 0.36 }).box(1.3, 0.3, 0.8, C.wood, { x: 2.7, y: 0.45, z: 2.6 });
  b.pane(1.6, 1, 0xffc070, { x: 5.5, y: 2.9, ry: Math.PI / 2, glow: 0.32 });
  awning(b, -1.5, 4.7, 1.95, 5.6, 2, TURQ, CREAM, 0.75);
  for (const s of [-1, 1]) b.rod([-1.5 + s * 2.6, 0, 3.8], [-1.5 + s * 2.6, 3.95, 3.9], 0.05, STEEL, { snow: 0, mat: 'metal' });
  for (const x of [-0.9, 0.9]) b.cyl(0.68, 0.68, 0.4, 16, 0x15161a, { x, y: 0.68, z: 1.7, rx: Math.PI / 2, snow: 0, mat: 'plain' }).cyl(0.36, 0.36, 0.46, 12, 0x868d93, { x, y: 0.68, z: 1.7, rx: Math.PI / 2, snow: 0 });
  b.rod([-5.4, 0.9, 0], [-7.2, 0.8, 0], 0.13, DARK, { snow: 0.5 }).rod([-7, 0.8, 0], [-7, 0, 0], 0.09, DARK, { snow: 0 });
  for (const z of [-0.35, 0.35]) b.cyl(0.32, 0.32, 0.9, 10, CREAM, { x: -6.3, y: 0.9, z, mat: 'metal', smooth: true }).sphere(0.32, CREAM, { x: -6.3, y: 1.8, z, sy: 0.5, smooth: true, detail: 0 });
  b.lights([-4.6, 4.35, 2.1], [4.6, 4.35, 2.1], WARM_BULBS, { gap: 0.8, size: 0.5, twinkle: 0.2 }).pool(-1, 4.4, 4.6, C.amber, 0.34, 0.14, 3); flood(b, -1, 2.6, 3.4, 4, C.candle, 0.4);
  b.push(0.4, 4.95, 0.4); board(b, 'tortilla-flakes', 8, 1.9, 0x284a48, [{ t: 'Tortilla Flakes', px: 0.68, y: 0.7, color: 0xe2d2ac }], { y: 0.45, border: 0xb3a27c, glow: 0.34, back: DARK }); for (const x of [-2.4, 0, 2.4]) gooseneck(b, x, 2.4, 0, 0.9); for (const s of [-1, 1]) b.rod([s * 3, -0.2, -0.1], [s * 3, 0.6, -0.1], 0.07, DARK, { snow: 0 }); b.pop();
}

function firePit(b: Builder, x: number, z: number, rng: Rng) {
  b.push(x, 0, z);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283; b.box(0.75, 0.6, 0.5, i % 2 ? C.limestone : 0x8f7d66, { x: Math.cos(a) * 1.35, z: Math.sin(a) * 1.35, ry: Math.PI / 2 - a, mat: 'stone' }); }
  for (const a of [0.2, 1.3, 2.4]) b.rod([Math.cos(a) * 0.9, 0.3, Math.sin(a) * 0.9], [-Math.cos(a) * 0.9, 0.55, -Math.sin(a) * 0.9], 0.15, 0x35241c, { snow: 0, mat: 'bark', smooth: true, sides: 7 });
  for (const [fx, fz, h, c] of [[0, 0, 1.9, 0xff8a2c], [0.4, 0.2, 1.3, 0xffb43c], [-0.35, 0.25, 1.4, 0xff6a2c], [0.05, 0.4, 0.95, 0xffe08a]]) b.cone(0.26, h, 9, c, { x: fx, y: 0.62, z: fz, glow: 0.45, snow: 0, flicker: 0.4 + fx * 0.3, smooth: true, rz: -fx * 0.4 }).sphere(0.26, c, { x: fx, y: 0.62, z: fz, glow: 0.45, flicker: 0.4 + fx * 0.3, smooth: true, detail: 0 });
  b.halo(0, 1.3, 0, 0xffa04c, 4.4, 0.24).pool(0, 0, 6.5, 0xffc078, 0.5);
  for (const a of [0.5, 1.9, 3.3, 4.6]) { b.push(Math.cos(a) * 3.1, 0, Math.sin(a) * 3.1, -Math.PI / 2 - a); b.box(1.1, 0.12, 0.9, [CHILI, TURQ, MARI, PINK][Math.floor(a) % 4], { y: 0.7, snow: 0.3, mat: 'wood' }); for (const k of [-0.36, 0, 0.36]) b.box(0.32, 1, 0.09, [CHILI, TURQ, MARI, PINK][Math.floor(a) % 4], { x: k, y: 0.75, z: -0.45, rx: -0.2, snow: 0.9, mat: 'wood' }); for (const s of [-1, 1]) b.box(0.1, 0.7, 0.8, C.wood, { x: s * 0.5, snow: 0 }); folk(b, 0, 0, 0, rng, { y: 0.82, sit: true }); b.pop(); }
  b.pop();
}

/** 'KEEP AUSTIN MERRY' on the side of a little tyre shop. */
function merryMural(ctx: WorldCtx, rng: Rng) {
  const e = EGGS.find((g) => g.id === 'keepMerry')!, b = new Builder(), W = 18, H = 7.6, D = 8;
  b.push(e.x, 0, e.z - 2);
  b.box(W, H, D, 0xb09a7c, { mat: 'brick' }).box(W - 0.6, 0.05, D - 0.6, 0x55585c, { y: H, snow: 0.92 }).box(W + 0.16, 0.6, D + 0.16, 0x5e564c, { mat: 'stone', snow: 0.8 });
  parapet(b, W, D, H, 0xb09a7c, 'brick', 0x6d7378, 0.8);
  b.sign('keep-austin-merry', W - 0.8, H - 1.1, (g, w, h) => {
    const l = g.createLinearGradient(0, 0, w * 0.3, h); l.addColorStop(0, '#17484c'); l.addColorStop(1, '#2a6660'); g.fillStyle = l; g.fillRect(0, 0, w, h);
    // sunburst, then a cactus and an armadillo in party dress
    g.fillStyle = 'rgba(170,206,180,.13)'; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; g.beginPath(); g.moveTo(w * 0.5, h * 0.62); g.lineTo(w * 0.5 + Math.cos(a) * w, h * 0.62 + Math.sin(a) * w); g.lineTo(w * 0.5 + Math.cos(a + 0.2) * w, h * 0.62 + Math.sin(a + 0.2) * w); g.fill(); }
    g.fillStyle = '#d4d6d2'; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 20; i++) g.lineTo((i / 20) * w, h * (0.92 + Math.sin(i * 0.9) * 0.02)); g.lineTo(w, h); g.fill();
    g.fillStyle = '#5d9a66'; traceOutline(g, 'cactus', w * 0.1, h * 0.95, h * 0.56); g.fill(); g.fillStyle = '#d8323c'; g.beginPath(); g.moveTo(w * 0.066, h * 0.44); g.lineTo(w * 0.134, h * 0.44); g.lineTo(w * 0.12, h * 0.22); g.fill(); g.fillStyle = '#fff1d6'; g.beginPath(); g.roundRect(w * 0.058, h * 0.41, w * 0.084, h * 0.06, h * 0.03); g.fill(); g.beginPath(); g.arc(w * 0.121, h * 0.21, h * 0.035, 0, 7); g.fill();
    BULBS.concat(BULBS).forEach((c, i) => { g.fillStyle = `#${c.toString(16).padStart(6, '0')}`; g.beginPath(); g.arc(w * (0.082 + (i % 2) * 0.034), h * (0.5 + i * 0.043), h * 0.018, 0, 7); g.fill(); });
    g.save(); g.translate(w * 0.89, h * 0.8); g.scale(h * 0.2, h * 0.2);
    g.fillStyle = '#e9b7a0'; for (const x of [-0.5, 0.35]) g.fillRect(x, 0.3, 0.2, 0.42); g.beginPath(); g.ellipse(-0.05, 0.35, 0.85, 0.85, 0, Math.PI, 0); g.fill(); g.strokeStyle = '#a2614f'; g.lineWidth = 0.07; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-0.05, 0.35, 0.16 + i * 0.2, 0.85, 0, Math.PI, 0); g.stroke(); }
    g.fillStyle = '#e9b7a0'; g.beginPath(); g.ellipse(-0.98, 0.12, 0.38, 0.2, -0.35, 0, 7); g.fill(); g.beginPath(); g.moveTo(0.75, 0.3); g.lineTo(1.35, 0.5); g.lineTo(0.7, 0.42); g.fill(); g.fillStyle = '#1a1838'; g.beginPath(); g.arc(-1.02, 0.07, 0.05, 0, 7); g.fill();
    g.fillStyle = '#d8323c'; g.beginPath(); g.moveTo(-1.08, -0.08); g.lineTo(-0.66, -0.16); g.lineTo(-0.7, -0.62); g.fill(); g.fillStyle = '#fff1d6'; g.beginPath(); g.arc(-0.7, -0.64, 0.1, 0, 7); g.fill(); g.lineWidth = 0.13; g.strokeStyle = '#fff1d6'; g.beginPath(); g.moveTo(-1.12, -0.06); g.lineTo(-0.62, -0.16); g.stroke(); g.restore();
    // lettering with a painted drop shade
    g.textAlign = 'center'; const say = (t: string, x: number, y: number, px: number, c: string, mw: number) => { g.font = `${px}px Shrikhand`; const k = Math.min(1, mw / g.measureText(t).width); g.font = `${px * k}px Shrikhand`; g.fillStyle = '#6b1a34'; for (let i = 5; i > 0; i--) g.fillText(t, x + i * h * 0.007, y + i * h * 0.007); g.fillStyle = c; g.fillText(t, x, y); };
    say('KEEP AUSTIN', w * 0.5, h * 0.36, h * 0.32, '#f0e2c4', w * 0.66); say('MERRY', w * 0.5, h * 0.84, h * 0.58, '#f0b440', w * 0.6);
    aged(g, w, h, { dark: 0.12, grey: 0.28, courses: 22 });
  }, { y: 0.75, z: D / 2, glow: 0.12, ppu: 38 });
  // four gooseneck lamps wash it from the parapet
  for (let i = 0; i < 4; i++) { const x = -6.6 + i * 4.4; gooseneck(b, x, H + 0.5, D / 2, 1.6, 0x5c181c, 1.1); flood(b, x, 4.6, D / 2 + 2.2, 3, WARMWHITE, 0.85); }
  b.lights([-W / 2, H + 0.98, D / 2 + 0.2], [W / 2, H + 0.98, D / 2 + 0.2], WARM_BULBS, { gap: 1, size: 0.52, twinkle: 0.2 }).lights([W / 2 + 0.2, H + 0.98, D / 2], [W / 2 + 0.2, H + 0.98, -D / 2], WARM_BULBS, { gap: 1, size: 0.52, twinkle: 0.2 });
  b.pool(0, D / 2 + 2.4, 8, C.amber, 0.24, 0.14, 3);
  // roof plant, east wall with its roller door half up, tyres stacked outside
  b.box(2.6, 1.2, 2.2, 0x7c8288, { x: -4, y: H + 0.1, z: -0.5, mat: 'metal' }).cyl(0.6, 0.6, 0.12, 14, 0x24262a, { x: -4, y: H + 1.3, z: -0.5, snow: 0 }).cyl(0.14, 0.14, 1.3, 7, 0x7c8288, { x: 6.6, y: H, z: -2, snow: 0, mat: 'metal' }).box(1, 0.5, 3, 0x7c8288, { x: -1.6, y: H, z: -0.5, mat: 'metal' }); rooflight(b, 2.6, H, 0);
  b.box(0.1, 4.7, 4.4, 0x4a4d50, { x: W / 2, y: 0.4, snow: 0 }).box(0.06, 2.2, 3.9, 0xffa850, { x: W / 2 + 0.06, y: 0.5, snow: 0, glow: 0.3 }); b.at(W / 2 + 0.08, 0, 0, Math.PI / 2, () => corrugated(b, 3.9, 2.2, 0x7c8288, { y: 2.7 }));
  b.windows({ x: W / 2, y: 5.4, z: 0, ry: Math.PI / 2, w: 5, h: 1.2, cols: 3, rows: 1, lit: 0.6, glow: 0.3, rng });
  for (const [x, y] of [[0, 0], [1.05, 0], [0.5, 0.42], [2.2, 0], [2.2, 0.36], [2.2, 0.72]]) b.torus(0.42, 0.18, 0x1a1b1f, { x: 6 + x * 1.1, y: 0.2 + y, z: D / 2 + 1.4, rx: Math.PI / 2, segs: 12, smooth: true, mat: 'plain' });
  folk(b, -4.6, D / 2 + 3, Math.PI, rng); folk(b, -3.6, D / 2 + 3.3, Math.PI - 0.4, rng, { s: 0.65, hat: 'santa' }); pricklyPear(b, -7.6, D / 2 + 1.3, 0.8, rng);
  b.pop(); ctx.solid(e.x, e.z - 2, W, D, H + 1); ctx.add(b);
}

export default function tacos(ctx: WorldCtx) {
  const rng = makeRng(1262), b = new Builder(), s = SITES.tacos, t = EGGS.find((g) => g.id === 'tacoTruck')!, drop = DELIVERIES.find((d) => d.id === 'tacos')!;
  // caliche yard, swept
  const edge: V2[] = [], ex = s.w / 2 - 1, ez = s.d / 2 - 1.4;
  for (let i = 0; i < 64; i++) { const a = (i / 64) * 6.283, c = Math.cos(a), q = Math.sin(a), f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.28), n = 1 - rng() * 0.035; edge.push([f(c) * ex * n, f(q) * ez * n]); }
  b.push(s.x, 0, s.z + 1).prism(edge, 0.06, 0x7d6c5c, { snow: 0.62, mat: 'stone' }).pop();
  b.push(t.x - 1, 0, t.z - 0.5); tacoTruck(b, rng); b.pool(-0.5, 5.6, 7, C.amber, 0.36, 0.14, 4).pop();
  b.push(234.5, 0, 13.4, 0.12); airstream(b); b.pop();
  ctx.solid(t.x + 0.4, t.z - 0.5, 16, 6, 8); ctx.solid(t.x - 2.6, t.z - 1, 6.5, 3, 13); ctx.solid(234.5, 13.4, 12, 5, 6);

  // TACOS arrow, pointing at the landing spot
  b.push(247.2, 0, 9.2, FACE_CAMERA * 0.6);
  b.extrude([[-2.1, 14.6], [-2.1, 4.8], [-3.6, 4.8], [0, 1.6], [3.6, 4.8], [2.1, 4.8], [2.1, 14.6]], 0.7, 0xb8302a, { mat: 'plaster' }).box(0.4, 6, 0.4, DARK, { z: -0.5, snow: 0, mat: 'metal' });
  const arrow: V2[] = [[-1.85, 14.35], [-1.85, 4.55], [-2.95, 4.55], [0, 1.95], [2.95, 4.55], [1.85, 4.55], [1.85, 14.35]];
  arrow.forEach((p, i) => { const q = arrow[(i + 1) % arrow.length]; b.lights([p[0], p[1], 0.45], [q[0], q[1], 0.45], WARM_BULBS, { gap: 0.72, size: 0.62, twinkle: 0.4 }); });
  b.sign('tacos-arrow', 2.9, 9.4, (g, w, h) => { g.textAlign = 'center'; [...'TACOS'].forEach((ch, i) => { g.font = `${h * 0.21}px Shrikhand`; g.fillStyle = '#3a1014'; g.fillText(ch, w * 0.53, h * (0.185 + i * 0.195)); g.fillStyle = '#eddfc0'; g.fillText(ch, w * 0.49, h * (0.178 + i * 0.195)); }); }, { y: 4.9, z: 0.34, glow: 0.36, ppu: 36 });
  for (const y of [5, 9, 13]) flood(b, 0, y, 3.4, 3.6, WARMWHITE, 0.8); b.pop(); ctx.solid(247.2, 9.2, 5, 2, 15);

  // paper-bag luminarias ring the landing spot
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, x = drop.x + Math.cos(a) * 6.1, z = drop.z + Math.sin(a) * 5.6; b.cyl(0.33, 0.27, 0.72, 4, (_x, y) => (y > 0.5 ? 0x8a5a2c : 0xffb560), { x, y: 0.05, z, ry: a, snow: 0, glow: 0.34, flicker: (i * 0.37) % 1 }).bulb(x, 0.42, z, C.amber, 0.9, 0.25); }
  b.pool(drop.x, drop.z, 6, C.candle, 0.18);

  // tables, people, tree, fire
  for (const [x, z, ry, c] of [[238.6, 22.4, 0.1, C.wood], [236.8, 32, -0.12, 0x4f6b62], [262, 24.6, 0.05, C.wood], [261.4, 34, -0.1, 0x7a5a40]]) {
    picnicTable(b, x, z, ry, c, 4); b.cyl(0.1, 0.12, 0.4, 7, C.red, { x: x - 0.6, y: 1.37, z, snow: 0, mat: 'gloss' }).cyl(0.42, 0.42, 0.05, 10, CREAM, { x: x + 0.5, y: 1.37, z: z + 0.1, snow: 0 }).cyl(0.13, 0.11, 0.24, 7, 0xffb868, { x, y: 1.37, z, glow: 0.4, snow: 0 }).bulb(x, 1.55, z, C.candle, 0.8, 0.2); flood(b, x, 2.6, z, 2.4, C.candle, 0.22);
    folk(b, x - 0.9, z + 1.3, Math.PI, rng, { y: 0.84, sit: true }); if (rng.chance(0.8)) folk(b, x + 0.8, z + 1.3, Math.PI, rng, { y: 0.84, sit: true }); folk(b, x + 0.2, z - 1.3, 0, rng, { y: 0.84, sit: true }); if (rng.chance(0.5)) folk(b, x - 1.1, z - 1.3, 0, rng, { y: 0.84, sit: true });
  }
  for (const [x, z, ry] of [[258.2, 19.4, 3.1], [259.5, 20, 3.3], [260.8, 19.2, 2.9], [232.6, 19, 3.1], [231.4, 19.6, 3.3], [244.6, 25, 0.8]]) folk(b, x, z, ry, rng);
  folk(b, 243.6, 25.6, 1, rng, { s: 0.65, hat: 'santa' });
  oak(b, 230, 28.6, 1.2, rng, { wrapped: true }); ctx.solid(230, 28.6, 8, 8, 8.4);
  // star piñata on a rope from the oak
  b.push(234.4, 5.4, 33, 0.5); b.rod([0, 1.4, 0], [-1.2, 1.9, -1], 0.04, C.wood, { snow: 0 }); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + 0.2, c = [CHILI, MARI, TURQ, PINK, CREAM, 0x4f7a4c, MARI][i]; b.rod([Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0], [Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0], 0.34, c, { r2: 0.03, sides: 8, snow: 0.2, mat: 'cloth', smooth: true }).cone(0.09, 0.4, 5, CREAM, { x: Math.cos(a) * 1.6, y: Math.sin(a) * 1.6 - 0.35, rx: Math.PI, snow: 0 }); } b.sphere(0.72, 0x3f6b74, { snow: 0.2, mat: 'cloth', smooth: true }).pop();
  firePit(b, 271.6, 29.8, rng);

  for (const [x, z] of [[233, 24], [250, 20], [266, 28]]) flood(b, x, 5.6, z, 7, C.candle, 0.32); // the sum of all those festoons
  // strands over the yard, papel picado at the gate
  const P: Record<string, [number, number, number]> = { a: [223.4, 7.4, 9], b: [223.4, 7.4, 36.6], c: [243.4, 7.4, 37.4], d: [257.4, 7.4, 37.4], e: [277, 7.4, 36.6], f: [277, 7.4, 10], g: [242.6, 7.4, 10], h: [252.4, 7.4, 10] };
  for (const [x, , z] of Object.values(P)) { b.cyl(0.11, 0.16, 7.5, 6, C.wood, { x, z, snow: 0 }).cyl(0.62, 0.55, 0.9, 12, 0x6a4a34, { x, z, mat: 'wood' }).torus(0.61, 0.03, 0x5a5f63, { x, y: 0.6, z, rx: Math.PI / 2, segs: 12, sides: 3, snow: 0 }).cone(0.18, 0.2, 6, C.wood, { x, y: 7.5, z }); }
  for (const [p, q, k] of [['a', 'c', 0], ['b', 'g', 0], ['g', 'c', 1], ['b', 'c', 1], ['h', 'd', 1], ['h', 'e', 0], ['f', 'd', 0], ['f', 'e', 1], ['e', 'd', 1], ['a', 'b', 1]] as [string, string, number][]) strand(b, P[p], P[q], WARM_BULBS, { sag: 1.3 + (k ? 0 : 0.3), gap: 1.2, size: 0.66, twinkle: 0.15 });
  papel(b, [243.4, 5.6, 37.4], [257.4, 5.6, 37.4], 14, 0.55);

  // cedar pickets behind, low rail in front, planters
  for (let i = 0; i < 34; i++) { const x = 223 + i * 1.62; if (Math.abs(x - 247.2) > 1.6) b.box(1.45, 2 + ((i * 7) % 3) * 0.14, 0.14, [0x7a604a, 0x6a5240, 0x84684e][i % 3], { x, z: 6.9, mat: 'wood', rz: ((i * 7) % 5 - 2) * 0.006 }); }
  for (const [x0, x1] of [[222.6, 242.4], [258.4, 277.6]]) { for (let x = x0; x <= x1; x += 3.3) b.box(0.24, 1.3, 0.24, C.wood, { x, z: 38 }); for (const y of [0.55, 1.05]) b.box(x1 - x0, 0.14, 0.12, C.wood, { x: (x0 + x1) / 2, y, z: 38 }); b.lights([x0, 1.3, 38.1], [x1, 1.3, 38.1], x0 < 240 ? BULBS : WARM_BULBS, { gap: 1.1, size: 0.45, twinkle: 0.3 }); }
  for (const [x, z] of [[241, 37.2], [259.6, 37.2], [275.6, 21.4]]) { b.cyl(1.15, 1.15, 0.9, 18, 0x868d93, { x, z, snow: 0, mat: 'metal', smooth: true }).torus(1.15, 0.05, 0x868d93, { x, y: 0.9, z, rx: Math.PI / 2, segs: 18, sides: 4, mat: 'metal' }).cyl(1.05, 1.05, 0.08, 12, 0x4a3a30, { x, y: 0.88, z, snow: 0.6 }); pricklyPear(b, x, z, 0.85, rng, 0.9); }
  xmasTree(b, 273.8, 0, 12.6, 5.6, { size: 0.46 }); gift(b, 272, 0, 15, 1, C.red, C.gold, 0.3); gift(b, 274.6, 0, 16, 0.85, C.pine, CREAM, -0.3);
  b.push(242.6, 7.7, 10, FACE_CAMERA); lampStar(b, 1.6, 0, 0.5); b.pop();
  ctx.add(b);
  ctx.add(wisps([{ x: t.x + 3.6, y: 8.2, z: t.z - 1.7, n: 12, r: 0.35 }, { x: t.x - 2.6, y: 5.2, z: t.z + 3.4, n: 6, r: 0.5 }], { rise: 6, size: 2.2, alpha: 0.24, speed: 0.17 }));
  ctx.add(wisps([{ x: 271.6, y: 1.4, z: 29.8, n: 16, r: 0.7 }], { color: 0xff9a3c, rise: 5, size: 0.3, alpha: 0.8, speed: 0.4, add: true }));
  merryMural(ctx, rng);
}
