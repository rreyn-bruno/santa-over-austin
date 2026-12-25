import { Builder } from '../../kit/Builder';
import { makeRng } from '../../core/rng';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { EGGS, FACE_CAMERA } from '../layout';
import { bulbFrame, candyCane, haze, pricklyPear, stetson } from '../props/street';
import { cedar } from '../props/trees';
import type { WorldCtx } from '../types';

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
  for (let i = 0; i < 26; i++) { const a = -0.25 + (i / 25) * 3.65; if (a > 1.2 && a < 1.95) continue; b.box(rng.range(1, 1.6), rng.range(0.55, 0.95), 0.75, i % 3 ? C.limestone : 0xc4a98a, { x: Math.cos(a) * 9.7, y: 0.75, z: Math.sin(a) * 7.4, ry: Math.PI / 2 - a, glow: 0.07, snow: 1 }); }

  // posts: two telegraph poles and a stay
  for (const s of [-1, 1]) {
    b.cyl(0.42, 0.55, 14.2, 8, 0x7d5240, { x: s * 9.6, y: 0.6, z: -1, snow: 0, glow: 0.1 }).cone(0.6, 0.6, 8, C.red, { x: s * 9.6, y: 14.8, z: -1, glow: 0.12 });
    for (let i = 0; i < 9; i++) b.torus(0.56, 0.1, i % 2 ? C.red : C.cream, { x: s * 9.6, y: 1.5 + i * 0.62, z: -1, rx: Math.PI / 2 + 0.16, segs: 8, sides: 3, snow: 0, glow: 0.2 });
    b.rod([s * 9.6, 6, -1], [s * 8.4, 0.8, -5], 0.22, 0x6d4532, { snow: 0.3 });
  }
  // the sign: three planks, bolts, a cap of snow, hung a touch crooked
  const W = 25, H = 4.4;
  b.pushR(0, 9.1, -0.2, 0, 0, 0.018);
  for (let i = 0; i < 3; i++) b.box(W + [0.5, -0.1, 0.35][i], H / 3 - 0.05, 0.45, [0x8f5a40, 0x855039, 0x935f45][i], { x: [0.1, 0, -0.12][i], y: (i * H) / 3, z: -0.1, snow: 1, glow: 0.12 });
  b.sign('north-pole', W, H, (g, w, h) => {
    planks(g, w, h, '#8a3a34', 3);
    g.strokeStyle = 'rgba(255,241,214,.85)'; g.lineWidth = h * 0.028; g.beginPath(); g.roundRect(h * 0.08, h * 0.08, w - h * 0.16, h * 0.84, h * 0.1); g.stroke();
    // NORTH POLE -> 3,800 MILES on one line, arrow drawn as a shape
    let px = h * 0.76; g.font = `700 ${px}px "Barlow Condensed"`;
    const arrow = 1.75, gap = 0.32, fit = (w * 0.945) / (g.measureText('NORTH POLE').width + g.measureText('3,800 MILES').width + px * (arrow + gap * 2)); px *= Math.min(1, fit);
    const st = Math.min(1.7, (h * 0.6) / (px * 0.7)), y = h / 2 + (px * 0.7 * st) / 2; let x = w * 0.0275;
    x += tall(g, 'NORTH POLE', x, y, px, st, '#fff1d6') + px * gap;
    const cy = h / 2, L = px * arrow, t = h * 0.085, hd = h * 0.27;
    for (const [d, c] of [[h * 0.018, 'rgba(45,14,36,.55)'], [0, '#ffc83d']] as [number, string][]) { g.fillStyle = c; g.beginPath(); g.moveTo(x + d, cy - t + d); g.lineTo(x + L * 0.56 + d, cy - t + d); g.lineTo(x + L * 0.56 + d, cy - hd + d); g.lineTo(x + L + d, cy + d); g.lineTo(x + L * 0.56 + d, cy + hd + d); g.lineTo(x + L * 0.56 + d, cy + t + d); g.lineTo(x + d, cy + t + d); g.closePath(); g.fill(); }
    tall(g, '3,800 MILES', x + L + px * gap, y, px, st, '#fff1d6');
  }, { z: 0.12, ppu: 44, glow: 0.46 });
  for (const s of [-1, 1]) for (const y of [0.7, 3.7]) b.sphere(0.2, C.snowShade, { x: s * 9.6, y, z: 0.25, detail: 0, snow: 0, glow: 0.2 });
  b.push(0, -0.15, 0); bulbFrame(b, W + 0.7, H + 0.35, 0.3, WARM_BULBS, 0.95, 0.85); b.pop();
  // gooseneck lamps wash it from above
  for (const x of [-9, -3, 3, 9]) { b.rod([x, H, -0.1], [x, H + 1.1, 0.4], 0.07, C.ink, { snow: 0 }).rod([x, H + 1.1, 0.4], [x, H + 1, 1.5], 0.07, C.ink, { snow: 0 }).cone(0.55, 0.55, 8, C.pine, { x, y: H + 0.62, z: 1.6, rx: -0.3, glow: 0.06 }).halo(x, H + 0.55, 1.7, C.candle, 1.8, 0.6); haze(b, x, H * 0.5, 0.5, 4, C.candle, 0.14, 0, 3); }
  b.pop();

  // arrow boards nailed below, all pointing somewhere far away
  const small = (key: string, a: string, mi: string, x: number, y: number, w: number, dir: 1 | -1, rz: number, bg: string, ink: string, num = '#ffc83d') => {
    const h = 1.75, k = w / 2, o: [number, number][] = dir > 0 ? [[-k, 0], [k - 0.9, 0], [k, h / 2], [k - 0.9, h], [-k, h]] : [[-k + 0.9, 0], [k, 0], [k, h], [-k + 0.9, h], [-k, h / 2]];
    b.pushR(x, y, 0.1, 0, 0, rz).extrude(o, 0.32, 0x7d4d3a, { z: -0.05, snow: 1, glow: 0.1 });
    b.sign(`np-${key}`, w, h, (g, pw, ph) => {
      g.beginPath(); o.forEach(([ox, oy], i) => g[i ? 'lineTo' : 'moveTo'](((ox + k) / w) * pw, ph - (oy / h) * ph)); g.closePath(); g.clip(); planks(g, pw, ph, bg, 2);
      g.font = `700 ${ph * 0.86}px "Barlow Condensed"`; const s = Math.min(1, (pw * 0.78) / (g.measureText(a).width + g.measureText(mi).width + ph * 0.3)), px = ph * 0.86 * s, x0 = pw * (dir > 0 ? 0.05 : 0.17);
      const m = tall(g, a, x0, ph * 0.5 + px * 0.36, px, 1, ink); tall(g, mi, x0 + m + ph * 0.3, ph * 0.5 + px * 0.36, px, 1, num);
    }, { z: 0.07, ppu: 44, glow: 0.42 });
    b.pop();
  };
  b.cyl(0.3, 0.4, 8.2, 7, 0x7d5240, { x: -2.6, y: 0.8, z: -0.35, snow: 0, glow: 0.08 });
  small('marfa', 'MARFA', '430', -5.2, 6.7, 7.4, -1, 0.05, '#2b7f86', '#fff1d6');
  small('luck', 'LUCKENBACH', '78', -0.4, 4.7, 9.4, 1, -0.035, '#d9a23c', '#4a1a30', '#8e1f33');
  small('cotton', 'COTTON ST', '1/2', -4.6, 2.75, 7.8, -1, -0.04, '#3f7f58', '#fff1d6');

  // the elf, his suitcase and his optimism
  b.push(5.4, 1.05, 2.6, -0.12);
  b.box(3.4, 2, 1.15, 0xa8623a, { snow: 0.35, glow: 0.14 }).box(3.5, 0.2, 1.2, 0x6d3a2c, { y: 0.9, snow: 0 });
  for (const s of [-1, 1]) { b.box(0.32, 2.06, 1.22, 0x6d3a2c, { x: s * 1.2, snow: 0 }).box(0.3, 0.3, 0.08, C.gold, { x: s * 1.2, y: 0.85, z: 0.62, snow: 0, glow: 0.35 }); for (const y of [0, 1.7]) b.box(0.4, 0.34, 1.2, C.gold, { x: s * 1.56, y, snow: 0, glow: 0.18 }); }
  b.sign('np-suitcase', 1.5, 0.75, (g, w, h) => { g.fillStyle = '#fff1d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#9e1b32'; g.textAlign = 'center'; g.font = `700 ${h * 0.8}px "Barlow Condensed"`; g.fillText('ELF #38', w / 2, h * 0.78, w * 0.9); }, { x: 0.42, y: 0.98, z: 0.62, rz: -0.08, glow: 0.4, ppu: 60 });
  for (let i = 0; i < 4; i++) b.box(0.5, 0.26, 0.16, i % 2 ? C.red : C.cream, { x: 0.75, y: 0.0 + i * 0.22, z: 0.64, rz: 0.1, snow: 0, glow: 0.18 }); // a sock that didn't fit
  // elf sitting on top, thumb out
  b.push(-1, 2, 0.1, 0.2, 1.12); const G2 = 0x3aa564, o = { snow: 0, glow: 0.18 };
  for (const s of [-1, 1]) b.rod([s * 0.2, 0.2, 0.1], [s * 0.26, 0.12, 0.8], 0.16, G2, o).rod([s * 0.26, 0.12, 0.8], [s * 0.28, -0.7, 0.86], 0.13, C.red, o).cone(0.17, 0.55, 5, 0x8a4a2c, { ...o, x: s * 0.28, y: -0.78, z: 0.9, rx: 1.35 }).bulb(s * 0.28, -0.6, 1.46, C.gold, 0.45);
  b.cyl(0.28, 0.46, 1, 8, G2, o).cyl(0.48, 0.5, 0.16, 8, C.red, { ...o, y: 0.02 }).cyl(0.42, 0.36, 0.18, 8, C.red, { ...o, y: 0.92 }).sphere(0.4, 0xf2b48c, { ...o, y: 1.38, smooth: true });
  for (const s of [-1, 1]) b.cone(0.13, 0.5, 4, 0xf2b48c, { ...o, x: s * 0.4, y: 1.4, rz: -s * 1.2 }).sphere(0.06, C.ink, { x: s * 0.15, y: 1.42, z: 0.37, snow: 0, detail: 0 });
  b.sphere(0.08, 0xf07a6e, { ...o, y: 1.32, z: 0.4, detail: 0 }).cyl(0.45, 0.45, 0.17, 9, C.red, { ...o, y: 1.58 }).cone(0.42, 1.15, 8, G2, { ...o, y: 1.7, rz: 0.28 }).sphere(0.13, C.gold, { ...o, x: -0.32, y: 2.8, glow: 0.6, detail: 0 });
  b.rod([0.3, 0.8, 0], [1.05, 0.95, 0.35], 0.13, G2, o).sphere(0.16, 0xf2b48c, { ...o, x: 1.12, y: 0.98, z: 0.38 }).rod([1.12, 1, 0.38], [1.14, 1.36, 0.38], 0.06, 0xf2b48c, o).rod([-0.3, 0.8, 0], [-0.35, 0.3, 0.5], 0.13, G2, o);
  b.pop().pop();
  // tiny footprints wandering in from the road
  for (let i = 0; i < 15; i++) { const t = i / 14; b.box(0.2, 0.015, 0.38, 0x8e93cc, { x: 6.5 - Math.sin(t * 4) * 1.8 + (i % 2 ? 0.25 : -0.25), y: 1.05 - Math.max(0, t - 0.62) * 1.7, z: 4.3 + t * 6.4, ry: Math.cos(t * 4) * 0.5, snow: 0 }); }

  // prickly pears in their Sunday lights, a Stetson someone left on a post
  pricklyPear(b, -7.6, 3.6, 1.35, rng, 0.95); pricklyPear(b, 1.1, 4.6, 0.85, rng, 1); pricklyPear(b, 9, 0.9, 1.1, rng, 0.9);
  b.cyl(0.2, 0.26, 1.7, 6, 0x7d5240, { x: -10, y: 0.7, z: 1.4, snow: 0 }); stetson(b, -10, 2.4, 1.4, 0.62, 0xc98f52, C.red, { snow: 0.5, glow: 0.12 });
  candyCane(b, -4.6, 6.6, 2.6, 0.2); candyCane(b, 4.2, 7, 2.6, Math.PI - 0.2);
  for (const [x, z, s] of [[-11.4, -4.6, 1.1], [11.6, -4.4, 1.25], [-8.4, -6.6, 0.8]]) cedar(b, x, z, s, rng);
  b.lights([-11, 0.9, 6], [-4.6, 0.75, 8.6], BULBS, { gap: 0.8, size: 0.7 }).lights([4.4, 0.75, 8.6], [11, 0.9, 5.6], BULBS, { gap: 0.8, size: 0.7 });
  b.pool(0, 3.4, 13, C.amber, 0.5, 1.14, 6.5).pool(0, 9, 12, C.amber, 0.3, 0.14, 4);
  b.pop();
  ctx.solid(e.x, e.z, W + 0.5, 2, 15, FACE_CAMERA);
  ctx.add(b);
}
