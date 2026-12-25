import { Builder } from '../../kit/Builder';
import { makeRng } from '../../core/rng';
import { C, WARM_BULBS } from '../../core/palette';
import { EGGS, FACE_CAMERA } from '../layout';
import { bulbFrame, candyCane, pricklyPear, stetson } from '../props/street';
import { cedar } from '../props/trees';
import type { WorldCtx } from '../types';
import { flood, gooseneck } from './soco';

type G = CanvasRenderingContext2D;
/** Weathered plank ground with hand-painted lettering on top. */
function planks(g: G, w: number, h: number, base: string, rows: number) {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let r = 0; r < rows; r++) {
    const y = (r / rows) * h;
    g.fillStyle = r % 2 ? 'rgba(40,16,40,.12)' : 'rgba(255,220,170,.07)'; g.fillRect(0, y, w, h / rows);
    g.strokeStyle = 'rgba(60,28,40,.28)'; g.lineWidth = Math.max(1, h * 0.006);
    for (let i = 0; i < 7; i++) { const yy = y + ((i + 0.6) / 7.5) * (h / rows); g.beginPath(); g.moveTo(((i * 37 + r * 91) % 100) * 0.004 * w, yy); g.bezierCurveTo(w * 0.3, yy + h * 0.012, w * 0.6, yy - h * 0.014, w * (0.72 + ((i * 53 + r * 17) % 28) / 100), yy); g.stroke(); }
    g.fillStyle = 'rgba(35,14,36,.75)'; g.fillRect(0, y - h * 0.006, w, h * 0.014);
  }
}
/** Condensed capitals stretched tall, like old highway lettering. Returns the drawn width. */
function tall(g: G, t: string, x: number, y: number, px: number, stretch: number, color: string) {
  g.save(); g.font = `700 ${px}px "Barlow Condensed"`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const m = g.measureText(t).width;
  g.translate(x, y); g.scale(1, stretch); g.fillStyle = 'rgba(45,14,36,.55)'; g.fillText(t, px * 0.035, px * 0.03); g.fillStyle = color; g.fillText(t, 0, 0); g.restore();
  return m;
}

export default function northPole(ctx: WorldCtx) {
  const e = EGGS.find((g) => g.id === 'northPole')!, b = new Builder(), rng = makeRng(3800);
  b.push(e.x, 0, e.z, FACE_CAMERA);
  // little limestone overlook under a cap of snow
  b.cyl(11.2, 12.6, 0.5, 18, C.snow, { sz: 0.82 }).cyl(9.4, 10.6, 0.6, 16, C.snow, { y: 0.45, sz: 0.78 });
  for (let i = 0; i < 26; i++) { const a = -0.25 + (i / 25) * 3.65; if (a > 1.2 && a < 1.95) continue; b.box(rng.range(1, 1.6), rng.range(0.55, 0.95), 0.75, i % 3 ? C.limestone : 0x8f7d66, { mat: 'stone', x: Math.cos(a) * 9.7, y: 0.75, z: Math.sin(a) * 7.4, ry: Math.PI / 2 - a }); }

  // posts: two telegraph poles and a stay
  for (const s of [-1, 1]) {
    b.cyl(0.36, 0.5, 14.2, 11, 0x6d4e3a, { x: s * 9.6, y: 0.6, z: -1, snow: 0, mat: 'bark', smooth: true }).cone(0.5, 0.4, 11, 0x5a5f63, { x: s * 9.6, y: 14.8, z: -1, mat: 'metal' });
    // evergreen roping wound up the pole with a red ribbon in it
    for (let i = 0, n = 26; i < n; i++) { const q = (t: number): [number, number, number] => [s * 9.6 + Math.cos(t * 1.15) * 0.56, 1.2 + t * 0.21, -1 + Math.sin(t * 1.15) * 0.56]; b.rod(q(i), q(i + 1), 0.15, C.pine, { sides: 5, snow: 0.7, mat: 'needles' }); if (i % 3 === 1) { const p = q(i); b.bulb(p[0] * 1.004, p[1] + 0.05, p[2] + 0.12, WARM_BULBS[i % 3], 0.45, 0.2, i / 26); } }
    b.box(0.5, 0.36, 0.14, C.red, { x: s * 9.6, y: 6.75, z: -0.4, snow: 0.3, mat: 'cloth' }).box(0.16, 0.8, 0.08, C.red, { x: s * 9.6 - 0.12, y: 6, z: -0.38, rz: -0.12, snow: 0, mat: 'cloth' }).box(0.16, 0.7, 0.08, C.red, { x: s * 9.6 + 0.14, y: 6.08, z: -0.38, rz: 0.14, snow: 0, mat: 'cloth' });
    b.rod([s * 9.6, 6, -1], [s * 8.4, 0.8, -5], 0.2, 0x6d4e3a, { snow: 0.5, mat: 'wood' });
  }
  // the sign: three planks, bolts, a cap of snow, hung a touch crooked
  const W = 25, H = 4.4;
  b.pushR(0, 9.1, -0.2, 0, 0, 0.018);
  for (let i = 0; i < 3; i++) b.box(W + [0.5, -0.1, 0.35][i], H / 3 - 0.05, 0.45, [0x7d5a42, 0x745240, 0x856048][i], { mat: 'wood', x: [0.1, 0, -0.12][i], y: (i * H) / 3, z: -0.1 });
  b.sign('north-pole', W, H, (g, w, h) => {
    planks(g, w, h, '#74302a', 3);
    g.strokeStyle = 'rgba(230,216,184,.7)'; g.lineWidth = h * 0.028; g.beginPath(); g.roundRect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.84, h * 0.1); g.stroke();
    // NORTH POLE -> 3,800 MILES on one line, arrow drawn as a shape
    let px = h * 0.76; g.font = `700 ${px}px "Barlow Condensed"`;
    const arrow = 1.75, gap = 0.32, fit = (w * 0.945) / (g.measureText('NORTH POLE').width + g.measureText('3,800 MILES').width + px * (arrow + gap * 2)); px *= Math.min(1, fit);
    const st = Math.min(1.7, (h * 0.6) / (px * 0.7)), y = h / 2 + (px * 0.7 * st) / 2; let x = w * 0.0275;
    x += tall(g, 'NORTH POLE', x, y, px, st, '#e6d8b8') + px * gap;
    const cy = h / 2, L = px * arrow, t = h * 0.085, hd = h * 0.27;
    for (const [d, c] of [[h * 0.018, 'rgba(45,14,36,.55)'], [0, '#d8a03c']] as [number, string][]) { g.fillStyle = c; g.beginPath(); g.moveTo(x + d, cy - t + d); g.lineTo(x + L * 0.56 + d, cy - t + d); g.lineTo(x + L * 0.56 + d, cy - hd + d); g.lineTo(x + L + d, cy + d); g.lineTo(x + L * 0.56 + d, cy + hd + d); g.lineTo(x + L * 0.56 + d, cy + t + d); g.lineTo(x + d, cy + t + d); g.closePath(); g.fill(); }
    tall(g, '3,800 MILES', x + L + px * gap, y, px, st, '#e6d8b8');
  }, { z: 0.12, ppu: 44, glow: 0.2 });
  for (const s of [-1, 1]) for (const y of [0.7, 3.7]) b.cyl(0.2, 0.2, 0.12, 6, 0x5a5f63, { x: s * 9.6, y, z: 0.12, rx: Math.PI / 2, snow: 0, mat: 'metal' });
  b.push(0, -0.15, 0); bulbFrame(b, W + 0.7, H + 0.35, 0.3, WARM_BULBS, 1.05, 0.58); b.pop();
  // gooseneck lamps wash it from above
  for (const x of [-9, -3, 3, 9]) { gooseneck(b, x, H + 0.1, -0.1, 1.7, 0x1f3a30, 1.1); flood(b, x, H * 0.6, 2.4, 4, C.candle, 0.95); }
  b.pop();

  // arrow boards nailed below, all pointing somewhere far away
  const small = (key: string, a: string, mi: string, x: number, y: number, w: number, dir: 1 | -1, rz: number, bg: string, ink: string, num = '#d8a03c') => {
    const h = 1.75, k = w / 2, o: [number, number][] = dir > 0 ? [[-k, 0], [k - 0.9, 0], [k, h / 2], [k - 0.9, h], [-k, h]] : [[-k + 0.9, 0], [k, 0], [k, h], [-k + 0.9, h], [-k, h / 2]];
    b.pushR(x, y, 0.1, 0, 0, rz).extrude(o, 0.32, 0x6d4e3a, { z: -0.05, mat: 'wood' });
    b.sign(`np-${key}`, w, h, (g, pw, ph) => {
      g.beginPath(); o.forEach(([ox, oy], i) => g[i ? 'lineTo' : 'moveTo'](((ox + k) / w) * pw, ph - (oy / h) * ph)); g.closePath(); g.clip(); planks(g, pw, ph, bg, 2);
      g.font = `700 ${ph * 0.86}px "Barlow Condensed"`; const s = Math.min(1, (pw * 0.78) / (g.measureText(a).width + g.measureText(mi).width + ph * 0.3)), px = ph * 0.86 * s, x0 = pw * (dir > 0 ? 0.05 : 0.17);
      const m = tall(g, a, x0, ph * 0.5 + px * 0.36, px, 1, ink); tall(g, mi, x0 + m + ph * 0.3, ph * 0.5 + px * 0.36, px, 1, num);
    }, { z: 0.07, ppu: 44, glow: 0.24 });
    b.pop();
  };
  b.cyl(0.3, 0.4, 8.2, 9, 0x6d4e3a, { x: -2.6, y: 0.8, z: -0.35, snow: 0, mat: 'bark', smooth: true });
  small('marfa', 'MARFA', '430', -5.2, 6.7, 7.4, -1, 0.05, '#2c5a5e', '#e6d8b8');
  small('luck', 'LUCKENBACH', '78', -0.4, 4.7, 9.4, 1, -0.035, '#b08a48', '#3a1c1c', '#7a1c22');
  small('cotton', 'COTTON ST', '1/2', -4.6, 2.75, 7.8, -1, -0.04, '#335c42', '#e6d8b8');

  // the elf, his suitcase and his optimism
  b.push(5.4, 1.05, 2.6, -0.12);
  b.box(3.4, 2, 1.15, 0x8a5430, { snow: 0.6, mat: 'cloth' }).box(3.5, 0.2, 1.2, 0x4a2a20, { y: 0.9, snow: 0 });
  for (const s of [-1, 1]) { b.box(0.32, 2.06, 1.22, 0x4a2a20, { x: s * 1.2, snow: 0 }).box(0.3, 0.3, 0.08, C.gold, { x: s * 1.2, y: 0.85, z: 0.62, snow: 0 }); for (const y of [0, 1.7]) b.box(0.4, 0.34, 1.2, C.gold, { x: s * 1.56, y, snow: 0.4 }); }
  b.sign('np-suitcase', 1.5, 0.75, (g, w, h) => { g.fillStyle = '#e6d8b8'; g.fillRect(0, 0, w, h); g.fillStyle = '#9e1b32'; g.textAlign = 'center'; g.font = `700 ${h * 0.8}px "Barlow Condensed"`; g.fillText('ELF #38', w / 2, h * 0.78, w * 0.9); }, { x: 0.42, y: 0.98, z: 0.62, rz: -0.08, glow: 0.2, ppu: 60 });
  for (let i = 0; i < 4; i++) b.box(0.5, 0.26, 0.16, i % 2 ? C.red : C.cream, { x: 0.75, y: 0.0 + i * 0.22, z: 0.64, rz: 0.1, snow: 0, mat: 'cloth' }); // a sock that didn't fit
  // elf sitting on top, thumb out
  b.push(-1, 2, 0.1, 0.2, 1.12); const G2 = 0x3f7a52, o = { snow: 0, smooth: true, mat: 'cloth' } as const;
  for (const s of [-1, 1]) b.rod([s * 0.2, 0.2, 0.1], [s * 0.26, 0.12, 0.8], 0.16, G2, o).rod([s * 0.26, 0.12, 0.8], [s * 0.28, -0.7, 0.86], 0.13, C.red, o).cone(0.17, 0.55, 5, 0x8a4a2c, { ...o, x: s * 0.28, y: -0.78, z: 0.9, rx: 1.35 }).bulb(s * 0.28, -0.6, 1.46, C.gold, 0.45);
  b.cyl(0.28, 0.46, 1, 8, G2, o).cyl(0.48, 0.5, 0.16, 8, C.red, { ...o, y: 0.02 }).cyl(0.42, 0.36, 0.18, 8, C.red, { ...o, y: 0.92 }).sphere(0.4, 0xd0a082, { ...o, y: 1.38, smooth: true });
  for (const s of [-1, 1]) b.cone(0.13, 0.5, 4, 0xd0a082, { ...o, x: s * 0.4, y: 1.4, rz: -s * 1.2 }).sphere(0.06, C.ink, { x: s * 0.15, y: 1.42, z: 0.37, snow: 0, detail: 0 });
  b.sphere(0.08, 0xb8685a, { ...o, y: 1.32, z: 0.4, detail: 0 }).cyl(0.45, 0.45, 0.17, 9, C.red, { ...o, y: 1.58 }).cone(0.42, 1.15, 8, G2, { ...o, y: 1.7, rz: 0.28 }).sphere(0.13, C.gold, { ...o, x: -0.32, y: 2.8, detail: 0 });
  b.rod([0.3, 0.8, 0], [1.05, 0.95, 0.35], 0.13, G2, o).sphere(0.16, 0xd0a082, { ...o, x: 1.12, y: 0.98, z: 0.38 }).rod([1.12, 1, 0.38], [1.14, 1.36, 0.38], 0.06, 0xd0a082, o).rod([-0.3, 0.8, 0], [-0.35, 0.3, 0.5], 0.13, G2, o);
  b.pop().pop();
  // tiny footprints wandering in from the road
  for (let i = 0; i < 15; i++) { const t = i / 14; b.box(0.2, 0.015, 0.38, 0x8a94a6, { x: 6.5 - Math.sin(t * 4) * 1.8 + (i % 2 ? 0.25 : -0.25), y: 1.05 - Math.max(0, t - 0.62) * 1.7, z: 4.3 + t * 6.4, ry: Math.cos(t * 4) * 0.5, snow: 0 }); }

  // prickly pears in their Sunday lights, a Stetson someone left on a post
  pricklyPear(b, -7.6, 3.6, 1.35, rng, 0.95); pricklyPear(b, 1.1, 4.6, 0.85, rng, 1); pricklyPear(b, 9, 0.9, 1.1, rng, 0.9);
  b.cyl(0.2, 0.26, 1.7, 8, 0x6d4e3a, { x: -10, y: 0.7, z: 1.4, snow: 0 }); stetson(b, -10, 2.4, 1.4, 0.62, 0xa88258, C.berry, { snow: 0.7, mat: 'cloth' });
  candyCane(b, -4.6, 6.6, 2.6, 0.2); candyCane(b, 4.2, 7, 2.6, Math.PI - 0.2);
  for (const [x, z, s] of [[-11.4, -4.6, 1.1], [11.6, -4.4, 1.25], [-8.4, -6.6, 0.8]]) cedar(b, x, z, s, rng);
  b.lights([-11, 0.9, 6], [-4.6, 0.75, 8.6], WARM_BULBS, { gap: 0.9, size: 0.5, twinkle: 0.25 }).lights([4.4, 0.75, 8.6], [11, 0.9, 5.6], WARM_BULBS, { gap: 0.9, size: 0.5, twinkle: 0.25 });
  b.pool(0, 3.2, 10, C.amber, 0.26, 1.14, 5);
  for (const x of [-7, 0, 7]) flood(b, x, 1.6, 10.4 - Math.abs(x) * 0.25, 4, C.candle, 0.55);
  flood(b, 6.4, 3, 5.4, 3, C.candle, 0.8); // on the elf
  b.pop();
  ctx.solid(e.x, e.z, W + 0.5, 2, 15, FACE_CAMERA);
  ctx.add(b);
}
