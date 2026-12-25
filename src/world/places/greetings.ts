import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { makeRng } from '../../core/rng';
import { C, WARM_BULBS } from '../../core/palette';
import { FACE_CAMERA, SITES } from '../layout';
import { car, folk, gift, lamp, snowman, strand, traceOutline } from '../props/street';
import { agave, xmasTree } from '../props/trees';
import type { SignDraw } from '../../kit/signs';
import type { WorldCtx } from '../types';
import { aged, flood, gooseneck, parapet, roofKit } from './soco';

type V2 = [number, number];
type G = CanvasRenderingContext2D;
/* Block capitals in unit space: 1 wide, 1.5 tall. Holes only where a letter needs one. */
const LETTERS: Record<'A' | 'U' | 'S' | 'T' | 'I' | 'N', { w: number; o: V2[]; hole?: V2[] }> = {
  A: { w: 1.12, o: [[0, 0], [0.34, 0], [0.4, 0.3], [0.72, 0.3], [0.78, 0], [1.12, 0], [0.78, 1.5], [0.34, 1.5]], hole: [[0.455, 0.58], [0.56, 1.12], [0.665, 0.58]] },
  U: { w: 1.04, o: [[0.24, 0], [0.8, 0], [1.04, 0.24], [1.04, 1.5], [0.69, 1.5], [0.69, 0.4], [0.62, 0.33], [0.42, 0.33], [0.35, 0.4], [0.35, 1.5], [0, 1.5], [0, 0.24]] },
  S: { w: 1, o: [[0.2, 0], [0.78, 0], [1, 0.22], [1, 0.7], [0.82, 0.88], [0.35, 0.98], [0.35, 1.14], [0.42, 1.2], [0.6, 1.2], [0.66, 1.06], [1, 1.06], [1, 1.3], [0.8, 1.5], [0.2, 1.5], [0, 1.3], [0, 0.86], [0.18, 0.68], [0.65, 0.57], [0.65, 0.38], [0.58, 0.31], [0.4, 0.31], [0.34, 0.46], [0, 0.46], [0, 0.2]] },
  T: { w: 1.02, o: [[0.33, 0], [0.69, 0], [0.69, 1.17], [1.02, 1.17], [1.02, 1.5], [0, 1.5], [0, 1.17], [0.33, 1.17]] },
  I: { w: 0.62, o: [[0, 0], [0.62, 0], [0.62, 0.28], [0.5, 0.28], [0.5, 1.22], [0.62, 1.22], [0.62, 1.5], [0, 1.5], [0, 1.22], [0.12, 1.22], [0.12, 0.28], [0, 0.28]] },
  N: { w: 1.08, o: [[0, 0], [0.33, 0], [0.33, 0.82], [0.72, 0], [1.08, 0], [1.08, 1.5], [0.75, 1.5], [0.75, 0.72], [0.37, 1.5], [0, 1.5]] },
};
const sky = (g: G, w: number, h: number, a: string, b: string, c: string) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, a); l.addColorStop(0.6, b); l.addColorStop(1, c); g.fillStyle = l; g.fillRect(0, 0, w, h); };
const dots = (g: G, pts: V2[], r: number) => pts.forEach(([x, y], i) => { g.fillStyle = ['#d8402c', '#4f9a58', '#5a84c0', '#e8b84a', '#e8dcc0'][i % 5]; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
const stars = (g: G, w: number, h: number, n: number) => { g.fillStyle = '#fff6da'; for (let i = 0; i < n; i++) { g.beginPath(); g.arc(((i * 0.618 + 0.13) % 1) * w, ((i * 0.377 + 0.05) % 0.6) * h, w * (i % 3 ? 0.012 : 0.02), 0, 7); g.fill(); } };
const snowLine = (g: G, w: number, h: number, y: number, k = 0.05) => { g.fillStyle = '#d2d6da'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * y); for (let i = 0; i <= 10; i++) g.lineTo((i / 10) * w, h * (y + Math.sin(i * 1.3) * k * 0.5)); g.lineTo(w, h); g.fill(); };
function bat(g: G, x: number, y: number, s: number, scarf: string, tilt = 0) {
  g.save(); g.translate(x, y); g.rotate(tilt); g.scale(s, s); g.fillStyle = '#3a2350';
  g.beginPath(); g.moveTo(0, -0.12); g.bezierCurveTo(0.3, -0.5, 0.7, -0.5, 1, -0.22); g.quadraticCurveTo(0.8, -0.18, 0.74, 0.1); g.quadraticCurveTo(0.56, -0.04, 0.42, 0.16); g.quadraticCurveTo(0.28, 0.02, 0.14, 0.24); g.lineTo(0, 0.4);
  g.lineTo(-0.14, 0.24); g.quadraticCurveTo(-0.28, 0.02, -0.42, 0.16); g.quadraticCurveTo(-0.56, -0.04, -0.74, 0.1); g.quadraticCurveTo(-0.8, -0.18, -1, -0.22); g.bezierCurveTo(-0.7, -0.5, -0.3, -0.5, 0, -0.12); g.fill();
  g.beginPath(); g.arc(0, -0.2, 0.2, 0, 7); g.fill(); g.beginPath(); g.moveTo(-0.19, -0.26); g.lineTo(-0.2, -0.56); g.lineTo(-0.02, -0.36); g.lineTo(0.02, -0.36); g.lineTo(0.2, -0.56); g.lineTo(0.19, -0.26); g.fill();
  g.fillStyle = '#ffe9b8'; for (const k of [-0.08, 0.08]) { g.beginPath(); g.arc(k, -0.22, 0.045, 0, 7); g.fill(); }
  g.strokeStyle = scarf; g.lineWidth = 0.12; g.lineCap = 'round'; g.beginPath(); g.moveTo(-0.15, -0.02); g.lineTo(0.15, -0.02); g.lineTo(0.3, 0.32); g.stroke(); g.restore();
}
/** Six little scenes, one per letter; the canvas is the letter's bounding box. */
const SCENES: SignDraw[] = [
  // A: bats in scarves
  (g, w, h) => { sky(g, w, h, '#c98a54', '#a85a58', '#4a3a5e'); g.fillStyle = '#ffe9b0'; g.beginPath(); g.arc(w * 0.5, h * 0.2, w * 0.2, 0, 7); g.fill(); bat(g, w * 0.5, h * 0.27, w * 0.24, '#b8322e'); bat(g, w * 0.25, h * 0.62, w * 0.2, '#4f9a88', -0.2); bat(g, w * 0.72, h * 0.66, w * 0.21, '#d8a848', 0.25); bat(g, w * 0.18, h * 0.87, w * 0.17, '#c0605c', 0.1); bat(g, w * 0.84, h * 0.9, w * 0.16, '#fff1d6', -0.1); },
  // U: a taco big enough to share
  (g, w, h) => {
    sky(g, w, h, '#3f7f76', '#2c6668', '#234e5c'); stars(g, w, h, 12);
    for (const [x, y, s, r] of [[0.17, 0.2, 0.26, -0.2], [0.84, 0.36, 0.26, 0.2], [0.5, 0.86, 0.44, 0]]) {
      g.save(); g.translate(w * x, h * y); g.rotate(r); g.scale(w * s, w * s);
      g.fillStyle = '#6a9048'; for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(-0.75 + i * 0.25, -0.36 - Math.sin((i / 6) * 3.14) * 0.42, 0.2, 0, 7); g.fill(); }
      g.fillStyle = '#b0342c'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(-0.5 + i * 0.33, -0.55 - Math.sin(((i + 0.5) / 4) * 3.14) * 0.25, 0.13, 0, 7); g.fill(); }
      g.fillStyle = '#dca24a'; g.beginPath(); g.arc(0, 0.12, 0.95, Math.PI, 0); g.quadraticCurveTo(0.9, 0.3, 0.7, 0.3); g.lineTo(-0.7, 0.3); g.quadraticCurveTo(-0.9, 0.3, -0.95, 0.12); g.fill();
      g.fillStyle = '#a8702e'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-0.5 + i * 0.26, -0.1 - (i % 2) * 0.24, 0.05, 0, 7); g.fill(); } g.restore();
    }
  },
  // S: guitar and snow
  (g, w, h) => { sky(g, w, h, '#6e2026', '#a0342e', '#c07040'); g.fillStyle = 'rgba(255,241,214,.8)'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(((i * 0.618) % 1) * w, ((i * 0.283) % 1) * h, w * 0.018, 0, 7); g.fill(); } g.save(); g.translate(w * 0.5, h * 0.52); g.rotate(0.42); g.fillStyle = '#6b2f1c'; traceOutline(g, 'guitar', 0, h * 0.52, h * 1.04); g.fill(); g.fillStyle = '#d8a052'; g.save(); g.scale(0.84, 0.97); traceOutline(g, 'guitar', 0, h * 0.52, h * 1.04); g.fill(); g.restore(); g.fillStyle = '#4a1f2a'; g.fillRect(-w * 0.035, -h * 0.4, w * 0.07, h * 0.6); g.beginPath(); g.arc(0, h * 0.2, w * 0.1, 0, 7); g.fill(); g.restore(); },
  // T: live oak in lights
  (g, w, h) => {
    sky(g, w, h, '#1c2848', '#38405e', '#8a6460'); stars(g, w, h * 0.5, 10); snowLine(g, w, h, 0.9);
    g.strokeStyle = '#5a3a3a'; g.lineCap = 'round'; g.lineWidth = w * 0.17; g.beginPath(); g.moveTo(w * 0.5, h * 0.95); g.lineTo(w * 0.5, h * 0.32); g.stroke(); g.lineWidth = w * 0.08; g.beginPath(); g.moveTo(w * 0.2, h * 0.15); g.lineTo(w * 0.5, h * 0.4); g.lineTo(w * 0.8, h * 0.15); g.stroke();
    g.fillStyle = '#477a50'; for (const [x, y, r] of [[0.15, 0.13, 0.19], [0.4, 0.09, 0.21], [0.65, 0.1, 0.2], [0.88, 0.14, 0.18], [0.5, 0.2, 0.17]]) { g.beginPath(); g.arc(w * x, h * y, w * r, 0, 7); g.fill(); }
    dots(g, Array.from({ length: 16 }, (_, i): V2 => [w * (0.06 + i * 0.06), h * (0.13 + Math.sin(i * 1.5) * 0.06)]), w * 0.028); dots(g, Array.from({ length: 9 }, (_, i): V2 => [w * (0.5 + (i % 2 ? 0.06 : -0.06)), h * (0.36 + i * 0.06)]), w * 0.03);
  },
  // I: moon tower
  (g, w, h) => {
    sky(g, w, h, '#141d38', '#2b4266', '#6a94a8'); stars(g, w, h, 12); g.strokeStyle = '#fff1d6'; g.lineWidth = w * 0.035;
    for (const k of [-1, 1]) { g.beginPath(); g.moveTo(w * (0.5 + k * 0.2), h * 0.97); g.lineTo(w * (0.5 + k * 0.07), h * 0.2); g.stroke(); }
    for (let i = 0; i < 9; i++) { const a = 0.2 - i * 0.0144, b = a - 0.0144, y = h * (0.97 - i * 0.085); g.beginPath(); g.moveTo(w * (0.5 - a), y); g.lineTo(w * (0.5 + b), y - h * 0.085); g.moveTo(w * (0.5 + a), y); g.lineTo(w * (0.5 - b), y - h * 0.085); g.stroke(); }
    const gl = g.createRadialGradient(w / 2, h * 0.14, 1, w / 2, h * 0.14, w * 0.6); gl.addColorStop(0, 'rgba(255,240,180,.95)'); gl.addColorStop(1, 'rgba(255,220,140,0)'); g.fillStyle = gl; g.fillRect(0, 0, w, h * 0.4);
    g.fillStyle = '#fffbe6'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(w * (0.2 + i * 0.15), h * (0.17 - Math.sin((i / 4) * 3.14) * 0.05), w * 0.07, 0, 7); g.fill(); }
  },
  // N: capitol dome silhouette under a star
  (g, w, h) => {
    sky(g, w, h, '#2c2844', '#8a4c50', '#d09a58'); stars(g, w, h * 0.6, 9); g.fillStyle = '#3a2030'; const c = w * 0.5;
    g.fillRect(0, h * 0.76, w, h * 0.24); g.fillRect(c - w * 0.27, h * 0.6, w * 0.54, h * 0.2); g.fillRect(c - w * 0.23, h * 0.47, w * 0.46, h * 0.15); g.beginPath(); g.ellipse(c, h * 0.47, w * 0.23, h * 0.17, 0, Math.PI, 0); g.fill(); g.fillRect(c - w * 0.06, h * 0.23, w * 0.12, h * 0.1); g.fillRect(c - w * 0.015, h * 0.15, w * 0.03, h * 0.1);
    g.fillStyle = '#ffe08a'; traceOutline(g, 'star', c, h * 0.2, h * 0.13); g.fill(); for (let i = 0; i < 6; i++) g.fillRect(c - w * 0.2 + i * w * 0.072, h * 0.5, w * 0.03, h * 0.07); for (let i = 0; i < 9; i++) g.fillRect(w * (0.05 + i * 0.105), h * 0.83, w * 0.045, h * 0.07);
    snowLine(g, w, h, 0.95, 0.02);
  },
];

/** One fat letter: red block sides, cream keyline, painted face, snow on its shoulders. */
function letter(b: Builder, ch: keyof typeof LETTERS, scene: SignDraw, key: string, x: number, y: number, z: number, s: number, rz: number) {
  const L = LETTERS[ch], shape = (grow: number) => {
    const cx = L.w / 2, cy = 0.75, f = ([px, py]: V2) => new THREE.Vector2((px - cx) * (1 + grow / L.w), (py - cy) * (1 + grow / 1.5) + cy);
    const sh = new THREE.Shape(L.o.map(f)); if (L.hole) sh.holes.push(new THREE.Path(L.hole.map(f))); return sh;
  };
  b.pushR(x, y, z, 0, 0, rz, s);
  const g1 = new THREE.ExtrudeGeometry(shape(0.13), { depth: 0.34, bevelEnabled: false });
  b.mesh(g1, 0x9a2a28, { z: -0.36, mat: 'gloss' }); g1.dispose();
  const g2 = new THREE.ExtrudeGeometry(shape(0.12), { depth: 0.06, bevelEnabled: false });
  b.mesh(g2, 0xd0c4a8, { z: -0.04 }); g2.dispose();
  b.sign(key, L.w, 1.5, (g, w, h) => {
    g.beginPath(); for (const ring of [L.o, L.hole ?? []]) { ring.forEach(([px, py], i) => g[i ? 'lineTo' : 'moveTo']((px / L.w) * w, h - (py / 1.5) * h)); g.closePath(); }
    g.clip('evenodd'); scene(g, w, h); aged(g, w, h, { dark: 0.14, grey: 0.22, courses: 16 });
  }, { z: -0.025, ppu: 210, glow: 0.15 });
  // heaped snow along the top edges, with a drip or two
  const tops = L.o.flatMap((p, i): [V2, V2][] => { const q = L.o[(i + 1) % L.o.length]; return p[1] > 1.4 && q[1] > 1.4 && Math.abs(p[0] - q[0]) > 0.1 ? [[p, q]] : []; });
  for (const [p, q] of tops) {
    const a = Math.min(p[0], q[0]) - L.w / 2 - 0.05, e = Math.max(p[0], q[0]) - L.w / 2 + 0.05, len = e - a, m = (a + e) / 2;
    // one settled drift, a little heavier toward the lee side
    b.capsule(0.13, Math.max(0.02, len - 0.2), 0xdfe4ea, { x: m + len / 2 - 0.1, y: 1.54, z: -0.16, rz: Math.PI / 2, sx: 0.62, sz: 1.5 });
    b.sphere(0.13, 0xdfe4ea, { x: a + len * 0.68, y: 1.57, z: -0.16, sx: Math.min(2.4, len * 3), sy: 0.8, sz: 1.35, smooth: true, detail: 0 });
  }
  b.pop();
}

export default function greetings(ctx: WorldCtx) {
  const { x, z } = SITES.greetings, b = new Builder(), rng = makeRng(512);
  const W = 31, H = 13.4;
  b.push(x, 0, z - 4, FACE_CAMERA);
  // the building behind the wall: a one-storey print shop with a tall false front
  b.box(W - 2, 6.4, 8, 0xa08c74, { z: -5, mat: 'brick' }); b.at(0, 0, -5, 0, () => { parapet(b, W - 2, 8, 6.4, 0xa08c74, 'brick', 0x6d7378, 0.6); roofKit(b, W - 2, 8, 6.4); }); b.box(1, 2.4, 1, C.brick, { x: 9, y: 6.4, z: -6.6 });
  b.push((W - 2) / 2, 0, -5, Math.PI / 2).windows({ y: 1.6, w: 5.6, h: 2.8, cols: 3, rows: 1, rng, lit: 0.7, glow: 0.36 }).box(6, 0.14, 0.4, 0x8d8474, { y: 1.95, z: 0.1, mat: 'stone' }).pop();
  b.box(W, H, 1.1, 0xb8a88c, { z: -0.6, mat: 'brick' }).box(W + 0.5, 0.3, 1.6, 0x9a8f7c, { y: H, z: -0.6, mat: 'stone' }).box(W + 0.3, 0.9, 0.4, 0x5e564c, { z: 0.05, mat: 'stone' });
  // painted postcard ground
  b.sign('greetings-card', W - 1.6, H - 2.2, (g, w, h) => {
    sky(g, w, h, '#16293e', '#2c5a64', '#a87458'); g.fillStyle = '#fff6da'; for (let i = 0; i < 70; i++) { g.beginPath(); g.arc(((i * 0.618) % 1) * w, ((i * 0.377) % 0.6) * h, h * (i % 4 ? 0.005 : 0.01), 0, 7); g.fill(); }
    // hills, a ribbon of moonlit lake and evergreens
    for (const [c, y, a, f] of [['#2c4660', 0.6, 0.09, 1.1], ['#26394f', 0.7, 0.07, 1.9], ['#264a42', 0.82, 0.05, 2.6]] as [string, number, number, number][]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let i = 0; i <= 40; i++) g.lineTo((i / 40) * w, h * (y - Math.sin(i * 0.2 * f + f) * a)); g.lineTo(w, h); g.fill(); }
    for (let i = 0; i < 34; i++) { const tx = ((i * 0.618) % 1) * w, s = h * (0.08 + ((i * 0.37) % 1) * 0.07); g.fillStyle = i % 2 ? '#1c3e30' : '#2a5440'; g.beginPath(); g.moveTo(tx, h * 0.96 - s); g.lineTo(tx - s * 0.36, h * 0.97); g.lineTo(tx + s * 0.36, h * 0.97); g.fill(); }
    snowLine(g, w, h, 0.93, 0.03);
    // scalloped postcard edge
    g.strokeStyle = '#ddcfb0'; g.lineWidth = h * 0.045; g.strokeRect(h * 0.022, h * 0.022, w - h * 0.044, h * 0.956); g.strokeStyle = '#a83230'; g.lineWidth = h * 0.012; g.strokeRect(h * 0.062, h * 0.062, w - h * 0.124, h * 0.876);
    // armadillo stamp and postmark, top right
    g.save(); g.translate(w * 0.905, h * 0.185); g.rotate(0.07); const s = h * 0.115;
    g.fillStyle = '#fff1d6'; g.fillRect(-s * 0.95, -s, s * 1.9, s * 2); g.fillStyle = '#a83230'; g.fillRect(-s * 0.8, -s * 0.85, s * 1.6, s * 1.7);
    g.fillStyle = '#f3c9a8'; g.beginPath(); g.ellipse(-s * 0.05, s * 0.2, s * 0.55, s * 0.4, 0, Math.PI, 0); g.fill(); g.fillRect(-s * 0.45, s * 0.18, s * 0.14, s * 0.22); g.fillRect(s * 0.2, s * 0.18, s * 0.14, s * 0.22); g.beginPath(); g.ellipse(s * 0.55, s * 0.08, s * 0.24, s * 0.13, 0.4, 0, 7); g.fill();
    g.strokeStyle = '#a2614f'; g.lineWidth = s * 0.05; for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(-s * 0.05, s * 0.2, s * (0.12 + i * 0.13), s * 0.4, 0, Math.PI, 0); g.stroke(); }
    g.fillStyle = '#fff1d6'; g.font = `700 ${s * 0.36}px "Barlow Condensed"`; g.textAlign = 'center'; g.fillText('HO HO HOWDY', 0, s * 0.72, s * 1.5); g.restore();
    g.strokeStyle = 'rgba(255,241,214,.75)'; g.lineWidth = h * 0.009; g.beginPath(); g.arc(w * 0.775, h * 0.18, h * 0.095, 0, 7); g.stroke(); g.beginPath(); g.arc(w * 0.775, h * 0.18, h * 0.065, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,241,214,.9)'; g.font = `700 ${h * 0.062}px "Barlow Condensed"`; g.textAlign = 'center'; g.fillText('DEC 24', w * 0.775, h * 0.204);
    aged(g, w, h, { dark: 0.12, grey: 0.24, courses: 34 });
  }, { y: 1.5, z: 0, ppu: 30, glow: 0.12 });
  // ribbon banner
  b.extrude([[-8.2, 0], [8.2, 0], [7.4, 1.25], [8.2, 2.5], [-8.2, 2.5], [-7.4, 1.25]], 0.34, 0x9a2a28, { x: -4.2, y: 10.1, z: 0.32, rz: 0.035, mat: 'gloss' });
  b.sign('greetings-ribbon', 14.4, 2.3, (g, w, h) => { g.textAlign = 'center'; g.fillStyle = '#eddfc0'; const t = 'Greetings from'; g.font = `${h * 0.86}px Shrikhand`; const k = Math.min(1, (w * 0.97) / g.measureText(t).width); g.font = `${h * 0.86 * k}px Shrikhand`; g.fillText(t, w / 2, h * 0.72); }, { x: -4.2, y: 10.15, z: 0.52, rz: 0.035, glow: 0.3, ppu: 40 });
  // AUSTIN, riding a gentle wave
  const S = 5, word: (keyof typeof LETTERS)[] = ['A', 'U', 'S', 'T', 'I', 'N'], gap = 0.115 * S;
  let cx = -(word.reduce((s, c) => s + LETTERS[c].w * S, 0) + gap * 5) / 2;
  word.forEach((c, i) => { const w = LETTERS[c].w * S; letter(b, c, SCENES[i], `greetings-${i}`, cx + w / 2, 1.75 + Math.sin(i * 1.15 + 0.4) * 0.34, 2.1, S, Math.cos(i * 1.15 + 0.4) * 0.035); cx += w + gap; });
  // gooseneck lamps above, floodlight cans below
  for (let i = 0; i < 6; i++) { const lx = -12.5 + i * 5; gooseneck(b, lx, H + 0.3, 0, 1.9, 0x1f3a30, 1.1); flood(b, lx, 8, 4.4, 3.8, C.candle, 0.8); }
  for (let i = 0; i < 5; i++) { const lx = -11.5 + i * 5.7; b.box(0.8, 0.42, 0.5, C.ink, { x: lx, y: 0.1, z: 4.4, rx: -0.5 }).box(0.65, 0.3, 0.06, C.candle, { x: lx, y: 0.24, z: 4.1, rx: -0.5, glow: 0.42 }); flood(b, lx, 2.6, 4, 3, C.candle, 0.7); }
  b.lights([-W / 2, H + 0.4, 0.3], [W / 2, H + 0.4, 0.3], WARM_BULBS, { gap: 1.05, size: 0.55, twinkle: 0.2 });
  // planter of agave along the foot
  for (const ax of [-14.6, -13.4, 14.2, 15.2]) agave(b, ax, 3.6 + rng() * 0.8, 1.15, rng);
  b.pool(0, 6.5, 14, C.amber, 0.2, 0.14, 5);
  // car park
  b.box(24, 0.1, 9, 0x3f4146, { x: 0.5, z: 11, snow: 0.6 });
  for (let i = 0; i < 6; i++) b.box(0.16, 0.03, 4.4, 0xb3ab98, { x: -9.5 + i * 4, y: 0.1, z: 9.2, snow: 0 });
  for (let i = 0; i < 4; i++) b.box(1.9, 0.24, 0.35, C.sidewalk, { x: -7.5 + i * 4, y: 0.1, z: 7.3 });
  vintage(b, 1.8, 11.6, -0.12);
  car(b, 8.6, 9.8, Math.PI / 2, 0x4f6478, { rng });
  snowman(b, 11.7, 5.6, 1.15, { hat: 'cowboy', ry: 0.2 });
  // a family posing for the holiday card
  folk(b, -5.8, 5.6, 0, rng, { hat: 'santa' }); folk(b, -4.6, 5.8, 0.1, rng, { hat: 'cowboy' }); folk(b, -5.2, 6.6, 0, rng, { s: 0.62, hat: 'santa' }); folk(b, -4.9, 10.8, Math.PI, rng, { hat: 'beanie' });
  b.box(0.3, 0.24, 0.24, C.ink, { x: -4.95, y: 1.65, z: 10.4, snow: 0 }).halo(-4.95, 1.8, 10.1, 0xfff0d8, 1.4, 0.5);
  xmasTree(b, -11.8, 0, 6.4, 5.4, { size: 0.46 }); gift(b, -10, 0, 7.6, 1, C.teal, C.cream, 0.4); gift(b, -13.2, 0, 8.4, 0.9, C.red, C.gold, -0.3); gift(b, -11.4, 0, 8.8, 0.7, 0xb09a70, C.red, 0.8);
  lamp(b, 14.6, 8.4); lamp(b, -13.8, 12.4);
  strand(b, [-13.8, 5.3, 12.4], [14.6, 5.3, 8.4], WARM_BULBS, { sag: 1.6, gap: 1.25, size: 0.6, twinkle: 0.15 });
  b.pop();
  ctx.solid(x + Math.sin(FACE_CAMERA) * -4.5, z - 4 - Math.cos(FACE_CAMERA) * 4.5, W, 9, 7, FACE_CAMERA);
  ctx.solid(x, z - 4, W, 3, H + 1, FACE_CAMERA);
  ctx.add(b);
}

/** Rounded 1950s wagon with fins, whitewalls and the family tree on the roof rack. Faces +x. */
function vintage(b: Builder, x: number, z: number, ry: number) {
  const body = 0x5a9f96, w = 2.3, chrome = 0xa9aeb2, trim = 0xcfc2a4;
  b.push(x, 0.1, z, ry, 1.22);
  b.extrude([[-2.75, 0.5], [2.6, 0.5], [2.78, 0.75], [2.72, 1.15], [2.4, 1.32], [1.1, 1.42], [-1.9, 1.42], [-2.72, 1.6], [-2.85, 1.35]], w, body, { snow: 0.8, mat: 'gloss' });
  b.extrude([[-2.7, 0.82], [2.72, 0.82], [2.72, 0.98], [-2.76, 1.08]], w + 0.08, trim, { snow: 0, mat: 'gloss' });
  b.extrude([[-2.2, 1.4], [1.05, 1.4], [0.55, 2.12], [-2, 2.12]], w - 0.3, 0x202630, { snow: 0, mat: 'gloss' }).box(2.75, 0.16, w - 0.2, trim, { x: -0.75, y: 2.1 });
  for (const px of [-1.15, -0.1]) b.box(0.12, 0.74, w - 0.24, body, { x: px, y: 1.4, snow: 0, mat: 'gloss' });
  for (const sx of [-1.65, 1.6]) for (const s of [-1, 1]) for (const [r, c, d] of [[0.52, 0x15161a, 0.3], [0.38, 0xc4bca8, 0.33], [0.24, chrome, 0.36]]) b.cyl(r, r, d, 16, c, { x: sx, y: 0.5, z: s * (w / 2 - 0.02) - d / 2, rx: Math.PI / 2, snow: 0, mat: c === chrome ? 'metal' : 'plain' });
  for (const s of [-1, 1]) {
    b.cyl(0.24, 0.24, 0.12, 9, C.candle, { x: 2.7, y: 1.05, z: s * 0.82, rz: -Math.PI / 2, glow: 0.45 }).halo(2.95, 1.05, s * 0.82, C.candle, 2.2, 0.3);
    b.cone(0.14, 0.34, 6, C.red, { x: -2.84, y: 1.4, z: s * 0.98, rz: Math.PI / 2, glow: 0.4 });
    b.box(0.3, 0.3, 0.3, chrome, { mat: 'metal', x: 2.75, y: 0.5, z: s * 0.9, snow: 0 }).box(0.06, 0.32, 0.06, chrome, { mat: 'metal', x: 0.3, y: 2.2, z: s * 0.85, snow: 0 }).box(0.06, 0.32, 0.06, chrome, { mat: 'metal', x: -1.7, y: 2.2, z: s * 0.85, snow: 0 });
  }
  b.box(0.22, 0.2, w + 0.1, chrome, { mat: 'metal', x: 2.78, y: 0.5, snow: 0.6 }).box(0.08, 0.26, 1.2, chrome, { mat: 'metal', x: 2.76, y: 0.85, snow: 0 }).pool(5, 0, 2.6, C.candle, 0.3, 0.1);
  for (const s of [-1, 1]) b.rod([-2, 2.5, s * 0.85], [0.6, 2.5, s * 0.85], 0.04, chrome, { mat: 'metal', snow: 0 });
  // the tree
  b.push(-0.6, 3.05, 0); b.rod([2.2, 0, 0], [2.9, 0, 0], 0.17, C.bark, { snow: 0 });
  for (let i = 0; i < 4; i++) b.rod([2.4 - i * 1.05, 0, 0], [0.5 - i * 1.05, 0, 0], 0.98 - i * 0.18, C.pine, { r2: 0.1, sides: 9, snow: 0.8, mat: 'needles' });
  for (const rx of [1.4, -0.3]) b.torus(0.86 - (rx < 0 ? 0.22 : 0), 0.06, C.red, { x: rx, ry: Math.PI / 2, segs: 12, sides: 3, snow: 0 });
  b.box(0.08, 0.7, 0.5, C.red, { x: 2.9, y: -0.6, snow: 0, mat: 'cloth' }).pop().pop();
}
