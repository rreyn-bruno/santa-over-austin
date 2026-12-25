import * as THREE from 'three';
import { Builder, type Color, type P } from '../kit/Builder';
import { actorMaterial } from '../kit/materials';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../kit/shaders';
import { BULBS, C, WARM_BULBS } from '../core/palette';
import { clamp, damp, lerp, makeRng, smooth } from '../core/rng';

export interface SleighPose {
  t: number; dt: number;
  /** 0..1 of cruise speed, up to ~1.8 while boosting. */
  speed: number;
  /** Heading rate, radians/s; + = turning left (counter-clockwise seen from above). */
  turn: number;
  /** Vertical speed, units/s. */
  climb: number;
  boost: boolean;
}

type V3 = [number, number, number];
/** One ring of a tube: centre x,y,z then half-width and half-height. */
type Ring = [number, number, number, number, number];

const TAU = Math.PI * 2;
const COAT = 0xc07a48, COAT_DARK = 0x8f5638, CREAM = 0xffe6c2, ANTLER = 0xf2cf98, SKIN = 0xf3b48f, FUR = 0xfff6e6, HAIR = 0xf7ead4;
const GOLD = 0xf9bf45, SUIT = 0xe02f39, SUIT_DARK = 0xb5202f, SACK = 0x2b8a5c;

/* ------------------------------------------------------------------ modelling helpers */

/** Builder with toy defaults: nothing collects snow, everything glows a touch so it reads on dark ground and on snow. */
class Toy extends Builder {
  override mesh(g: THREE.BufferGeometry, color: Color, p: P = {}): this {
    return super.mesh(g, color, { ...p, snow: 0, glow: p.glow ?? 0.08 });
  }
  /** Low-cost ellipsoid. */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: Color, p: P & { w?: number; h?: number } = {}): this {
    return this.mesh(ballGeo(p.w ?? 8, p.h ?? 6), color, { smooth: true, ...p, x, y, z, sx: rx, sy: ry, sz: rz });
  }
  tube(t: Tube, color: Color, p: P = {}): this {
    return this.mesh(grid(t.rings.map((_, i) => ringPoints(t, i, 0, 0, TAU, t.sides)), true), color, { smooth: true, ...p });
  }
  /** A strip of cloth or leather lying on a tube's surface: ring range a..b, angle range from..to (0 = top, + = right). */
  wrap(t: Tube, a: number, b: number, from: number, to: number, off: number, color: Color, p: P = {}): this {
    const nt = Math.max(1, Math.ceil(b - a)), full = to - from > TAU - 0.01;
    const na = Math.max(2, Math.ceil(((to - from) / TAU) * t.sides * 1.5)), rows: THREE.Vector3[][] = [];
    for (let i = 0; i <= nt; i++) rows.push(ringPoints(t, lerp(a, b, i / nt), off, from, to, na));
    return this.mesh(grid(rows, full), color, { smooth: true, ...p });
  }
  /** Round wire through points. */
  wire(pts: V3[], r: number, segs: number, color: Color, p: P & { closed?: boolean; sides?: number } = {}): this {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), !!p.closed);
    return this.mesh(new THREE.TubeGeometry(curve, segs, r, p.sides ?? 5, !!p.closed), color, { smooth: true, ...p });
  }
  gift(x: number, y: number, z: number, w: number, h: number, d: number, paper: number, ribbon: number, rx = 0, ry = 0, rz = 0): this {
    this.pushR(x, y, z, rx, ry, rz);
    this.box(w, h, d, paper, { glow: 0.12 });
    this.box(w * 0.2, h + 0.03, d + 0.03, ribbon, { glow: 0.16 }).box(w + 0.03, h + 0.03, d * 0.2, ribbon, { glow: 0.16 });
    for (const s of [-1, 1]) this.mesh(ballGeo(5, 3), ribbon, { x: s * w * 0.17, y: h + 0.06, sx: w * 0.2, sy: 0.08, sz: 0.09, rz: s * 0.5, glow: 0.16 });
    return this.pop();
  }
  /** Build without shadows. Actors never cast (the game draws a blob) and never fall into a tower's shade. */
  finish(): THREE.Group {
    const g = this.build({ actor: true, castShadow: false });
    g.children.forEach((o) => { o.receiveShadow = false; o.frustumCulled = false; });
    return g;
  }
}

const balls = new Map<number, THREE.BufferGeometry>();
function ballGeo(w: number, h: number) {
  let g = balls.get(w * 100 + h);
  if (!g) balls.set(w * 100 + h, (g = new THREE.SphereGeometry(1, w, h)));
  return g;
}

/** Stitch rows of points into a skin. */
function grid(rows: THREE.Vector3[][], closed: boolean): THREE.BufferGeometry {
  const n = rows[0].length, idx: number[] = [], cols = closed ? n : n - 1;
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < cols; j++) {
    const a = i * n + j, b = i * n + ((j + 1) % n), c = b + n, d = a + n;
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry().setFromPoints(rows.flat());
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Organic form described by rings along a spine. `up` is the direction of angle 0. */
interface Tube { rings: Ring[]; sides: number; up: THREE.Vector3 }
/** Small end rings are pinched shut so forms are watertight. */
const tube = (rings: Ring[], sides = 8, up: V3 = [0, 1, 0]): Tube => {
  for (const e of [rings[0], rings[rings.length - 1]]) if (e[3] < 0.125) e[3] = e[4] = 0.001;
  return { rings, sides, up: new THREE.Vector3(...up) };
};
/** Points around a tube at fractional ring index `at`, pushed outward by `off`. */
function ringPoints(t: Tube, at: number, off: number, from: number, to: number, n: number): THREE.Vector3[] {
  const r = t.rings, i = clamp(Math.floor(at), 0, r.length - 2), f = at - i;
  const c = r[i].map((v, k) => lerp(v, r[i + 1][k], f)), k0 = Math.max(0, Math.round(at) - 1), k1 = Math.min(r.length - 1, Math.round(at) + 1);
  const T = new THREE.Vector3(r[k1][0] - r[k0][0], r[k1][1] - r[k0][1], r[k1][2] - r[k0][2]).normalize();
  const R = new THREE.Vector3().crossVectors(T, t.up).normalize(), U = new THREE.Vector3().crossVectors(R, T);
  const full = to - from > TAU - 0.01, out: THREE.Vector3[] = [];
  for (let j = 0; j < (full ? n : n + 1); j++) {
    const a = from + ((to - from) * j) / n;
    out.push(new THREE.Vector3(c[0], c[1], c[2]).addScaledVector(R, Math.sin(a) * (c[3] + off)).addScaledVector(U, Math.cos(a) * (c[4] + off)));
  }
  return out;
}

const star = (r: number, inner = 0.45): [number, number][] =>
  Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU + Math.PI / 2, q = i % 2 ? r * inner : r; return [Math.cos(a) * q, Math.sin(a) * q]; });

/**
 * Coloured glow with no white-hot core, so a red nose stays red. Partly covers what is behind it
 * (instead of only adding light) which keeps the colour true over pale snow.
 */
const glowMaterial = new THREE.ShaderMaterial({
  uniforms: worldUniforms(),
  vertexShader: /* glsl */ `
    ${BEND_PARS}
    // aGlow = colour, size; aSoft = cover, distance to sit behind
    uniform float uPixel; attribute vec4 aGlow; attribute vec2 aSoft; varying vec3 vCol; varying float vCover; varying float vFogD;
    void main(){
      vec4 mv = viewMatrix * bendWorld(modelMatrix * vec4(position, 1.0));
      mv.xyz *= 1.0 + aSoft.y / max(1.0, length(mv.xyz));
      vCol = aGlow.rgb; vCover = aSoft.x; vFogD = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(aGlow.a * uPixel / -mv.z, 2.0, 420.0);
    }`,
  fragmentShader: /* glsl */ `
    ${FOG_PARS}
    uniform float uTime; uniform float uGlow; varying vec3 vCol; varying float vCover;
    void main(){
      float r = length(gl_PointCoord - 0.5) * 2.0;
      if (r > 1.0) discard;
      float a = pow(1.0 - r, 2.7) * (0.9 + 0.1 * sin(uTime * 3.1)) * (1.0 - cityFog());
      gl_FragColor = vec4(vCol * a * uGlow, a * vCover);
    }`,
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
});
/** One or more soft glows sharing a look. `behind` pushes them away from the camera, to backlight rather than veil. */
function softGlow(at: V3[], color: number, size: number, strength: number, cover = 0.8, behind = 0): THREE.Points {
  const c = new THREE.Color(color).multiplyScalar(strength), g = new THREE.BufferGeometry().setFromPoints(at.map((q) => new THREE.Vector3(...q)));
  g.setAttribute('aGlow', new THREE.Float32BufferAttribute(at.flatMap(() => [c.r, c.g, c.b, size]), 4));
  g.setAttribute('aSoft', new THREE.Float32BufferAttribute(at.flatMap(() => [cover, behind]), 2));
  const p = new THREE.Points(g, glowMaterial);
  p.frustumCulled = false; p.renderOrder = 3;
  return p;
}

/* ------------------------------------------------------------------ the sleigh */

const pw = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
/** Height of the rim: tall sweeping back, low door, rising dash. k = -1 front .. 1 back. */
const rim = (k: number) => (k > 0 ? lerp(0.42, 1.5, smooth(0.05, 1, k)) : lerp(0.42, 1.22, smooth(0.3, 1, -k)));
/** Lacquered shell as a surface: u goes round the plan (0 = back, .25 = right, .5 = front), v goes up. */
function hull(u: number, v: number, inset = 0): THREE.Vector3 {
  const a = u * TAU, x0 = pw(Math.sin(a), 0.62), k = pw(Math.cos(a), 0.62);
  const belly = 0.7 + 0.36 * Math.sin(Math.min(1, v * 1.35) * Math.PI * 0.5) + 0.07 * v * v;
  const rake = k > 0 ? 0.55 : 0.75;
  return new THREE.Vector3(x0 * (1.24 * belly - inset), lerp(-0.62, rim(k), v), k * (1.62 * (0.86 + 0.14 * belly) - inset + rake * v * v * Math.abs(k)));
}

function buildSleigh(): THREE.Group {
  const b = new Toy(), N = 28;
  const row = (v: number, inset = 0) => Array.from({ length: N }, (_, i) => hull(i / N, v, inset));
  const loop = (v: number, out: number) => row(v, -out).map((p) => p.toArray() as V3);
  // outside: deep berry keel, bright lacquer above with a painted highlight along the shoulder
  b.mesh(grid([row(0), row(0.24)], true), C.berry, { smooth: true });
  b.mesh(grid([row(0.24), row(0.5), row(0.72), row(0.86), row(1)], true), (_, y, z) => (y > 0.18 + Math.abs(z) * 0.2 ? 0xf5474c : 0xd42431), { smooth: true, glow: 0.12 });
  // inside
  const floor = Array.from({ length: N }, () => new THREE.Vector3(0, -0.2, 0));
  b.mesh(grid([row(1, 0.07), row(0.3, 0.1), floor], true), 0x7c1b31, { smooth: true });
  b.wire(loop(1, 0), 0.095, 34, CREAM, { closed: true, glow: 0.2, sides: 4 });
  b.wire(loop(0.25, 0.02), 0.05, 28, GOLD, { closed: true, glow: 0.18, sides: 3 });
  // rolled scrolls that finish the dash and the back rest
  for (const [u, r, w] of [[0.5, 0.21, 1.5], [0, 0.16, 1.62]] as const) {
    const p = hull(u, 1), dir = u ? -1 : 1;
    b.mesh(new THREE.CylinderGeometry(r, r, w, 8), 0xe93640, { x: 0, y: p.y + 0.03, z: p.z + dir * 0.17, rz: Math.PI / 2, smooth: false, glow: 0.12 });
    for (const s of [-1, 1]) {
      b.torus(r * 0.95, 0.06, GOLD, { x: (s * w) / 2, y: p.y + 0.03, z: p.z + dir * 0.17, ry: Math.PI / 2, segs: 10, sides: 4, glow: 0.2 });
      b.ball((s * w) / 2, p.y + 0.03, p.z + dir * 0.17, 0.09, 0.09, 0.09, GOLD, { w: 6, h: 4, glow: 0.2 });
    }
  }
  // golden runners: a long ski that sweeps up into a big curl
  for (const s of [-1, 1]) {
    const x = s * 1.12;
    b.wire([[x, -0.62, 2.72], [x, -0.92, 2.62], [x, -1.2, 2.1], [x, -1.27, 0], [x, -1.25, -1.6], [x, -1.0, -2.55], [x, -0.42, -3.02], [x, 0.22, -2.98],
      [x, 0.52, -2.6], [x, 0.3, -2.28], [x, 0.0, -2.42], [x, 0.08, -2.62]], 0.1, 30, GOLD, { glow: 0.2, sides: 4 });
    b.ball(x, -0.6, 2.72, 0.14, 0.14, 0.14, GOLD, { w: 6, h: 4, glow: 0.24 }).ball(x, 0.08, -2.62, 0.13, 0.13, 0.13, GOLD, { w: 6, h: 4, glow: 0.24 });
    for (const z of [-1.25, 0.1, 1.4]) {
      b.rod([s * 0.8, -0.5, z], [x, -1.24, z], 0.07, GOLD, { glow: 0.16, sides: 4 });
      b.ball(s * 0.96, -0.86, z, 0.12, 0.12, 0.12, GOLD, { w: 6, h: 4, glow: 0.2 });
    }
    // lone star and scrollwork on the door
    b.extrude(star(0.27), 0.07, GOLD, { x: s * 1.33, y: 0.03, z: -0.12, ry: Math.PI / 2, glow: 0.24 });
    for (const d of [-1, 1]) {
      const c = (z: number, y: number): V3 => [s * 1.31, y, -0.12 + d * z];
      b.wire([c(0.36, 0.0), c(0.62, 0.17), c(0.92, 0.14), c(0.98, -0.06), c(0.82, -0.12), c(0.76, 0)], 0.04, 10, GOLD, { glow: 0.24, sides: 3 });
    }
  }
  // wreath with a gold star on the back panel: the view players see most
  b.pushR(0, 0.42, hull(0, 0.62).z + 0.07, 0.24, 0, 0);
  b.torus(0.46, 0.15, (x, y) => ((Math.round(Math.atan2(y, x) * 5) & 1) ? 0x2f9a62 : 0x1f7a4c), { segs: 14, sides: 5, glow: 0.12 });
  b.extrude(star(0.33), 0.1, GOLD, { z: 0.08, glow: 0.4 });
  for (const s of [-1, 1]) {
    b.ball(s * 0.17, -0.42, 0.17, 0.18, 0.12, 0.08, CREAM, { rz: s * 0.45, w: 6, h: 4, glow: 0.2 });
    b.box(0.1, 0.32, 0.04, CREAM, { x: s * 0.12, y: -0.76, z: 0.15, rz: s * 0.3, glow: 0.2 });
  }
  b.pop();
  // shepherd's crook for the lantern
  b.wire([[-0.98, 0.6, 1.62], [-1.12, 1.6, 1.78], [-1.16, 2.35, 1.84], [-1.3, 2.66, 1.96], [-1.52, 2.6, 2.1], [-1.56, 2.44, 2.13]], 0.05, 12, GOLD, { glow: 0.18, sides: 4 });
  // string lights tucked under the piping
  for (let i = 0; i < N; i++) {
    const p = hull((i + 0.5) / N, 0.93, -0.1);
    b.bulb(p.x, p.y, p.z, BULBS[i % BULBS.length], 0.62, 0.55, (i * 0.381) % 1);
  }
  return b.finish();
}

function buildLantern(): THREE.Group {
  const b = new Toy();
  b.cyl(0.13, 0.19, 0.1, 6, GOLD, { y: -0.2, glow: 0.2 }).cyl(0.03, 0.05, 0.12, 5, GOLD, { y: -0.1 });
  b.cyl(0.15, 0.13, 0.3, 6, 0xffc766, { y: -0.5, glow: 0.8 }).cyl(0.19, 0.17, 0.08, 6, GOLD, { y: -0.58, glow: 0.2 });
  const g = b.finish();
  g.add(softGlow([[0, -0.35, 0]], C.amber, 3.4, 0.75));
  return g;
}

/** Origin at the mouth's base so it can jiggle. */
function buildSack(): THREE.Group {
  const b = new Toy();
  const bag = tube([[0, -0.4, -0.12, 0.55, 0.4], [0, -0.05, -0.1, 0.8, 0.58], [0, 0.45, -0.05, 0.95, 0.72], [0, 0.85, 0, 0.88, 0.7], [0, 1.02, 0, 0.8, 0.62], [0, 1.2, 0, 0.93, 0.76], [0, 1.16, 0, 0.74, 0.58], [0, 0.95, 0, 0.1, 0.1]], 11, [0, 0, 1]);
  b.tube(bag, (x, y, z) => (y > 1.1 ? 0x43ad78 : Math.sin(Math.atan2(z, x) * 6) > 0 ? SACK : 0x237650), { glow: 0.12 });
  b.wrap(bag, 3.75, 4.2, 0, TAU, 0.05, GOLD, { glow: 0.24 });
  b.gift(-0.42, 1.0, 0.18, 0.62, 0.56, 0.56, 0xf0525a, CREAM, 0.12, 0.35, 0.2);
  b.gift(0.4, 1.0, 0.2, 0.56, 0.7, 0.54, 0x5aa9ee, 0xfff1d6, 0.05, -0.3, -0.22);
  b.gift(0.02, 1.12, -0.24, 0.64, 0.62, 0.5, 0xffd05c, 0xd8323c, -0.12, 0.1, 0.04);
  b.gift(0.0, 1.05, 0.46, 0.44, 0.42, 0.38, 0xf59ac0, 0x2f9c95, 0.3, 0.1, -0.06);
  b.gift(-0.02, 1.62, 0.04, 0.42, 0.34, 0.42, 0xb58cf0, GOLD, 0.05, 0.7, 0.1);
  // candy cane
  b.wire([[0.62, 1.0, -0.3], [0.74, 1.62, -0.34], [0.8, 1.98, -0.36], [0.95, 2.12, -0.36], [1.08, 2.0, -0.34], [1.06, 1.86, -0.33]], 0.07, 11,
    (_, y) => (Math.floor(y * 6.5) & 1 ? 0xff4a50 : 0xfff6ea), { glow: 0.2, sides: 4 });
  // a teddy peeking out
  const T = 0xd59a58;
  b.push(-0.72, 1.42, -0.24, 0.5);
  b.ball(0, 0.1, 0, 0.26, 0.25, 0.24, T, { glow: 0.12 });
  for (const s of [-1, 1]) {
    b.ball(s * 0.2, 0.31, 0, 0.1, 0.1, 0.06, T, { w: 6, h: 4 });
    b.ball(s * 0.1, 0.16, -0.22, 0.035, 0.04, 0.03, 0x241a28, { w: 5, h: 3, glow: 0 });
  }
  b.ball(0, 0.04, -0.21, 0.12, 0.09, 0.09, CREAM, { w: 6, h: 4 });
  b.pop();
  return b.finish();
}

/* ------------------------------------------------------------------ Santa */

function buildSantaBody(): THREE.Group {
  const b = new Toy();
  const coat = tube([[0, -0.35, 0, 0.8, 0.72], [0, 0.05, -0.04, 0.98, 0.94], [0, 0.4, -0.08, 0.99, 0.98], [0, 0.75, -0.03, 0.86, 0.82], [0, 1.08, 0, 0.66, 0.56], [0, 1.28, 0, 0.36, 0.34], [0, 1.32, 0, 0.05, 0.05]], 12, [0, 0, -1]);
  b.tube(coat, (_, y) => (y < 0 ? SUIT_DARK : SUIT), { glow: 0.13 });
  b.wrap(coat, 1.45, 1.95, 0, TAU, 0.03, 0x231c2b, { glow: 0.04 });
  b.wrap(coat, 1.95, 4.4, -0.2, 0.2, 0.06, FUR, { glow: 0.2 });
  b.wrap(coat, 0, 1.45, -0.2, 0.2, 0.06, FUR, { glow: 0.2 });
  b.box(0.42, 0.34, 0.08, GOLD, { y: 0.1, z: -1.08, glow: 0.3 }).box(0.22, 0.16, 0.1, 0x231c2b, { y: 0.19, z: -1.09 });
  // big fluffy collar
  b.torus(0.5, 0.17, FUR, { y: 1.05, rx: Math.PI / 2, segs: 11, sides: 5, smooth: true, glow: 0.2 });
  return b.finish();
}

/** Bent arm; origin at the shoulder, mitten reaching forward. side: -1 left, 1 right. */
const HAND: V3 = [-0.1, -0.36, -0.98];
function buildArm(side: number): THREE.Group {
  const b = new Toy(), s = side;
  b.tube(tube([[-0.12 * s, 0.12, 0, 0.1, 0.1], [0, 0.02, 0, 0.3, 0.3], [0.2 * s, -0.24, 0.02, 0.31, 0.3], [0.26 * s, -0.42, -0.14, 0.29, 0.29], [0.13 * s, -0.42, -0.5, 0.26, 0.26], [0.03 * s, -0.4, -0.68, 0.25, 0.25]], 8, [0, 0.3, 1]), SUIT, { glow: 0.13 });
  b.pushR(0.0, -0.39, -0.72, 0, s * 0.45, 0).torus(0.21, 0.11, FUR, { segs: 9, sides: 5, smooth: true, glow: 0.2 }).pop();
  b.ball(HAND[0] * s, HAND[1], HAND[2], 0.21, 0.2, 0.25, 0x2a2333, { glow: 0.06 });
  b.ball(HAND[0] * s - 0.16 * s, HAND[1] + 0.1, HAND[2] + 0.02, 0.09, 0.09, 0.13, 0x2a2333, { w: 6, h: 4, glow: 0.06 });
  return b.finish();
}

/** Origin at the neck. */
function buildSantaHead(): THREE.Group {
  const b = new Toy();
  b.ball(0, 0.46, 0, 0.5, 0.5, 0.48, SKIN, { w: 10, h: 6, glow: 0.3 });
  b.ball(0, 0.4, 0.12, 0.53, 0.44, 0.42, HAIR, { w: 9, h: 6, glow: 0.14 }); // hair, curling out under the hat
  for (const a of [-1.15, -0.4, 0.4, 1.15]) b.ball(Math.sin(a) * 0.43, 0.2, 0.12 + Math.cos(a) * 0.36, 0.2, 0.19, 0.16, HAIR, { w: 6, h: 4, glow: 0.14 });
  // beard: one generous mass with curls along the edge
  b.ball(0, 0.1, -0.3, 0.5, 0.42, 0.34, FUR, { w: 9, h: 6, glow: 0.22 });
  b.ball(0, -0.2, -0.42, 0.3, 0.36, 0.24, FUR, { glow: 0.18 });
  for (const s of [-1, 1]) {
    b.ball(s * 0.27, -0.1, -0.36, 0.22, 0.26, 0.22, FUR, { w: 7, h: 5, glow: 0.18 });
    b.ball(s * 0.47, 0.22, -0.12, 0.14, 0.26, 0.2, FUR, { w: 6, h: 5, glow: 0.18 });
    b.ball(s * 0.17, 0.29, -0.56, 0.21, 0.1, 0.12, 0xffffff, { w: 7, h: 5, rz: s * -0.28, glow: 0.24 }); // moustache
    b.ball(s * 0.29, 0.42, -0.4, 0.13, 0.1, 0.08, 0xf07f78, { w: 6, h: 4, glow: 0.32 }); // cheeks
    b.ball(s * 0.17, 0.56, -0.45, 0.05, 0.065, 0.04, 0x231a2a, { w: 6, h: 4, glow: 0 });
    b.ball(s * 0.18, 0.68, -0.45, 0.12, 0.045, 0.06, 0xffffff, { w: 6, h: 4, rz: s * 0.2, glow: 0.2 }); // brows
  }
  b.ball(0, 0.42, -0.58, 0.13, 0.12, 0.13, 0xf2645c, { w: 7, h: 5, glow: 0.4 });
  b.torus(0.5, 0.16, FUR, { y: 0.71, z: 0.05, rx: Math.PI / 2 + 0.26, segs: 12, sides: 5, smooth: true, glow: 0.22 });
  b.tube(tube([[0, 0.68, 0.06, 0.53, 0.53], [0, 0.98, 0.1, 0.49, 0.49], [0, 1.24, 0.14, 0.36, 0.36], [0, 1.34, 0.16, 0.1, 0.1]], 10, [0, 0, 1]), SUIT, { glow: 0.13 });
  return b.finish();
}
function buildHat(tip: boolean): THREE.Group {
  const b = new Toy();
  if (tip) {
    b.tube(tube([[0, -0.1, 0, 0.12, 0.12], [0, 0, 0, 0.23, 0.23], [0, 0.42, 0, 0.12, 0.12]], 8, [0, 0, 1]), SUIT, { glow: 0.13 });
    b.mesh(new THREE.IcosahedronGeometry(0.25, 1), 0xffffff, { y: 0.55, smooth: true, glow: 0.3 });
  } else b.tube(tube([[0, -0.16, 0, 0.2, 0.2], [0, 0, 0, 0.35, 0.35], [0, 0.44, 0, 0.23, 0.23], [0, 0.54, 0, 0.1, 0.1]], 9, [0, 0, 1]), SUIT, { glow: 0.13 });
  return b.finish();
}

/* ------------------------------------------------------------------ reindeer */

interface DeerSpec { coat: number; cloth: number; trim: number; row: number; side: number; phase: number; antler: number; rudolph?: boolean }
const TEAM: DeerSpec[] = [
  { coat: COAT, cloth: 0x2f9e6a, trim: CREAM, row: 0, side: -1, phase: 0, antler: 1 },
  { coat: 0xa9663f, cloth: 0x4a90e8, trim: CREAM, row: 0, side: 1, phase: 1.7, antler: 1.08 },
  { coat: 0xcb8a55, cloth: 0xffb733, trim: 0xd8323c, row: 1, side: -1, phase: 3.1, antler: 0.94 },
  { coat: 0xb67044, cloth: 0xf0709f, trim: CREAM, row: 1, side: 1, phase: 4.7, antler: 1 },
  { coat: 0xcc8048, cloth: 0xe0303a, trim: GOLD, row: 2, side: 0, phase: 2.2, antler: 0.92, rudolph: true },
];
const DEER_SCALE = 1.14;
const BODY = tube([[0, 0.14, 1.06, 0.06, 0.06], [0, 0.12, 0.98, 0.3, 0.3], [0, 0.07, 0.68, 0.46, 0.46], [0, 0.0, 0.2, 0.44, 0.45], [0, 0.0, -0.3, 0.47, 0.51], [0, 0.08, -0.72, 0.41, 0.48], [0, 0.2, -0.98, 0.24, 0.3], [0, 0.24, -1.05, 0.05, 0.05]], 9);

function buildDeerBody(d: DeerSpec): THREE.Group {
  const b = new Toy();
  b.tube(BODY, (_, y, z) => (y < -0.22 || z > 0.97 ? CREAM : y > 0.4 ? COAT_DARK : d.coat), { glow: 0.2 });
  // white flag of a tail
  b.ball(0, 0.4, 1.12, 0.15, 0.26, 0.13, 0xfff4e0, { w: 6, h: 4, rx: 0.5, glow: 0.2 });
  // festive saddle cloth, trimmed, then the harness over it
  b.wrap(BODY, 2.15, 3.85, -1.75, 1.75, 0.045, d.trim, { glow: 0.2 });
  b.wrap(BODY, 2.3, 3.7, -1.62, 1.62, 0.065, d.cloth, { glow: 0.24 });
  b.wrap(BODY, 4.05, 4.3, 0, TAU, 0.05, 0xc4242f, { glow: 0.24 });
  b.wrap(BODY, 5.05, 5.3, 0, TAU, 0.07, 0xc4242f, { glow: 0.24 });
  for (let i = -2; i <= 2; i++) {
    const p = ringPoints(BODY, 4.2, 0.1, i * 0.62, i * 0.62 + 0.1, 1)[0];
    b.mesh(new THREE.IcosahedronGeometry(0.095, 0), 0xffd25e, { x: p.x, y: p.y, z: p.z, glow: 0.42 });
  }
  return b.finish();
}

/** Neck, head and antlers. Origin at the base of the neck. */
function buildDeerHead(d: DeerSpec): THREE.Group {
  const b = new Toy(), R = !!d.rudolph;
  b.tube(tube([[0, -0.22, 0.16, 0.3, 0.3], [0, 0.08, -0.02, 0.29, 0.31], [0, 0.45, -0.24, 0.23, 0.25], [0, 0.72, -0.36, 0.2, 0.2]], 8, [0, 0.4, 1]), (_, y, z) => (z < -0.2 - y * 0.35 ? CREAM : d.coat), { glow: 0.2 });
  // chunky knitted scarf
  b.torus(0.31, 0.13, d.cloth, { y: 0.17, z: -0.07, rx: Math.PI / 2 + 0.5, segs: 9, sides: 4, smooth: true, glow: 0.18 });
  b.push(0, 0.86, -0.42);
  b.tube(tube([[0, 0.04, 0.38, 0.08, 0.08], [0, 0.04, 0.28, 0.27, 0.27], [0, 0.05, 0.02, 0.36, 0.35], [0, -0.02, -0.28, 0.28, 0.26], [0, -0.09, -0.52, 0.24, 0.2], [0, -0.09, -0.7, 0.18, 0.15], [0, -0.09, -0.76, 0.05, 0.05]], 9), (_, y, z) => (z < -0.45 || y < -0.17 ? CREAM : y > 0.34 ? COAT_DARK : d.coat), { glow: 0.2 });
  if (R) b.ball(0, 0.03, -0.82, 0.2, 0.19, 0.19, 0xff2a22, { w: 9, h: 7, glow: 0.95 });
  else b.ball(0, 0.0, -0.76, 0.12, 0.09, 0.08, 0x2a1c26, { w: 6, h: 4, glow: 0.02 });
  for (const s of [-1, 1]) {
    b.ball(s * 0.27, 0.1, -0.24, 0.07, 0.1, 0.08, 0x1d1420, { w: 6, h: 5, glow: 0 });
    b.ball(s * 0.32, 0.15, -0.28, 0.028, 0.03, 0.028, 0xffffff, { w: 4, h: 3, glow: 0.6 });
    // ears
    b.pushR(s * 0.27, 0.22, 0.16, 0, s * -0.35, s * -1.05);
    b.ball(0, 0.2, 0, 0.11, 0.26, 0.06, d.coat, { w: 6, h: 4 }).ball(0, 0.2, -0.035, 0.07, 0.19, 0.045, 0xf6b9a0, { w: 5, h: 3 });
    b.pop();
    // antlers: one strong beam, three tines
    const a = d.antler, q = (x: number, y: number, z: number): V3 => [s * (0.13 + x * a), 0.3 + y * a, 0.06 + z * a];
    const o = { sides: 4, glow: 0.3 };
    b.rod(q(0, -0.05, 0), q(0.24, 0.36, 0.2), 0.08, ANTLER, { ...o, r2: 0.066 }).rod(q(0.23, 0.34, 0.2), q(0.44, 0.74, 0.12), 0.068, ANTLER, { ...o, r2: 0.052 });
    b.rod(q(0.43, 0.72, 0.12), q(0.4, 1.08, -0.1), 0.054, ANTLER, { ...o, r2: 0.025 });
    b.rod(q(0.12, 0.16, 0.1), q(0.18, 0.42, -0.2), 0.055, ANTLER, { ...o, r2: 0.025 }).rod(q(0.24, 0.36, 0.2), q(0.58, 0.46, 0.24), 0.055, ANTLER, { ...o, r2: 0.025 });
    b.rod(q(0.43, 0.7, 0.12), q(0.72, 0.92, 0.2), 0.05, ANTLER, { ...o, r2: 0.022 });
    if (R) for (const [i, k] of ([[0.24, 0.4, 0.2], [0.58, 0.5, 0.24], [0.44, 0.76, 0.12], [0.72, 0.95, 0.2], [0.4, 1.1, -0.1]] as V3[]).entries()) {
      const p = q(...k); b.bulb(p[0], p[1], p[2], WARM_BULBS[i % 3], 0.42, 0.5, (i * 0.31 + s) % 1);
    }
  }
  b.pop();
  const g = b.finish();
  if (R) g.add(softGlow([[0, 0.89, -0.85]], 0xff1c0a, 4.8, 1.1));
  return g;
}

/** Leg segments hang down -y from their joint. */
function legGeo(front: boolean, lower: boolean): THREE.BufferGeometry {
  const b = new Toy();
  if (lower) {
    b.tube(tube([[0, 0.07, 0, 0.03, 0.03], [0, 0, 0, 0.105, 0.115], [0, -0.32, 0, 0.075, 0.08], [0, -0.5, 0, 0.085, 0.09]], 5, [0, 0, 1]), (_, y) => (y < -0.25 ? CREAM : COAT_DARK), { glow: 0.2 });
    b.cyl(0.09, 0.125, 0.17, 5, 0x35232c, { y: -0.66, glow: 0.05 });
  } else {
    const w = front ? 0.16 : 0.21;
    b.tube(tube([[0, 0.2, 0, 0.05, 0.05], [0, 0.06, 0, w, w * 1.15], [0, -0.25, 0, w * 0.8, w * 0.9], [0, -0.54, 0, 0.1, 0.11], [0, -0.6, 0, 0.03, 0.03]], 5, [0, 0, 1]), COAT, { glow: 0.2 });
  }
  return (b.finish().children[0] as THREE.Mesh).geometry;
}
const KNEE = -0.54;

/* ------------------------------------------------------------------ motion helpers */

/** Damped spring for follow-through. */
class Spring {
  x = 0; v = 0;
  constructor(private k: number, private c: number) {}
  step(target: number, dt: number) { this.v += ((target - this.x) * this.k - this.v * this.c) * dt; return (this.x += this.v * dt); }
}

const GAP = [4.95, 3.05, 3.0]; // sleigh -> pair -> pair -> Rudolph
const PAIR_X = 1.2;
const SANTA = 1.2;
const REIN_SEGS = 5, TRACE_SEGS = 3;
/** 2 reins x 3 spans, 1 centre trace x 3 spans, 2 swingletrees x 2 halves. */
const ROPE_COUNT = 6 * REIN_SEGS + 3 * TRACE_SEGS + 4;
const BELLS_PER_SPAN = 4;

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), inv = new THREE.Matrix4();

/** out = parent * translate(x,y,z) * rotateX(a) */
function joint(out: THREE.Matrix4, parent: THREE.Matrix4, x: number, y: number, z: number, a: number) {
  m2.makeRotationX(a).setPosition(x, y, z);
  return out.multiplyMatrices(parent, m2);
}

/**
 * Santa, the sleigh and the reindeer team. Local space: faces -z, origin at the sleigh's centre of mass,
 * team strung out ahead. The game sets group.position and group.rotation.y (heading); this class owns every other motion.
 */
export class Sleigh {
  readonly group = new THREE.Group();
  /** World-space point the magic trail streams from (behind the runners). Updated in update(). */
  readonly tail = new THREE.Vector3();

  private ride = new THREE.Group(); // everything that banks with the sleigh
  private lantern = buildLantern(); private sack = buildSack();
  private santa = new THREE.Group(); private head = buildSantaHead();
  private hat1 = buildHat(false); private hat2 = buildHat(true);
  private armL = buildArm(-1); private armR = buildArm(1);
  private present: THREE.Group;
  private deer: { spec: DeerSpec; root: THREE.Group; head: THREE.Group }[] = [];
  private legs: THREE.InstancedMesh[]; // front upper, front lower, hind upper, hind lower
  private scarves: THREE.InstancedMesh; private ropes: THREE.InstancedMesh; private bells: THREE.Points;
  /** Faint golden backlight that lifts the team off busy streets. */
  private aura = softGlow([[0, 0.7, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], 0xffa64a, 11, 0.37, 0.7, 2.2);

  private bend = [0, 0, 0]; private slope = [0, 0, 0];
  private rowX = [0, 0, 0]; private rowY = [0, 0, 0]; private rowZ = [0, 0, 0]; private rowA = [0, 0, 0]; private rowP = [0, 0, 0];
  private roll = new Spring(46, 8.5); private pitch = new Spring(52, 9); private yaw = new Spring(34, 7); private heave = new Spring(60, 8);
  private flopX = new Spring(48, 5); private flopZ = new Spring(48, 5); private swing = new Spring(40, 3);
  private gait = 0; private glide = 0; private waving = 0; private waveOn = false; private waveSide = 1; private waveArm = 1; private look = 0; private tossT = 9;
  private lastClimb = 0; private ropeI = 0; private bellI = 0;
  private handL = new THREE.Vector3(); private handR = new THREE.Vector3();
  private eye = new THREE.Vector3(); // last camera position, so Santa can wave at the player

  constructor() {
    const { ride, santa, group } = this;
    const body = buildSleigh();
    body.children[0].onBeforeRender = (_r, _s, cam) => { this.eye.setFromMatrixPosition(cam.matrixWorld); };
    ride.add(body, this.lantern, this.sack, santa);
    this.lantern.position.set(-1.56, 2.44, 2.13);
    this.sack.position.set(0, 0.32, 1.12);
    santa.position.set(0, 0.55, -0.42); santa.scale.setScalar(SANTA);
    santa.add(buildSantaBody(), this.head, this.armL, this.armR);
    this.head.position.set(0, 1.2, -0.04);
    this.head.add(this.hat1); this.hat1.position.set(0, 1.16, 0.1);
    this.hat1.add(this.hat2); this.hat2.position.set(0, 0.42, 0);
    this.armL.position.set(-0.68, 0.92, -0.04); this.armR.position.set(0.68, 0.92, -0.04);
    this.head.rotation.order = 'YXZ'; this.armL.rotation.order = this.armR.rotation.order = 'ZYX';

    const g = new Toy();
    g.gift(0, -0.3, 0, 0.62, 0.6, 0.62, 0xffd05c, 0xd8323c);
    this.present = g.finish(); this.present.visible = false;
    (this.aura.geometry.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    group.add(ride, this.present, this.aura);

    for (const spec of TEAM) {
      const root = new THREE.Group(), head = buildDeerHead(spec);
      root.rotation.order = 'YXZ'; root.scale.setScalar(DEER_SCALE);
      head.position.set(0, 0.3, -0.72);
      root.add(buildDeerBody(spec), head); group.add(root);
      this.deer.push({ spec, root, head });
    }

    const inst = (geo: THREE.BufferGeometry, n: number) => {
      const m = new THREE.InstancedMesh(geo, actorMaterial, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false;
      group.add(m);
      return m;
    };
    const n = TEAM.length * 2;
    this.legs = [inst(legGeo(true, false), n), inst(legGeo(true, true), n), inst(legGeo(false, false), n), inst(legGeo(false, true), n)];
    const cloth = new Toy().box(0.24, 0.07, 0.42, 0xffffff, { y: -0.03, z: 0.2, glow: 0.18 });
    this.scarves = inst((cloth.finish().children[0] as THREE.Mesh).geometry, n);
    const cord = new Toy().mesh(new THREE.CylinderGeometry(1, 1, 1, 3, 1, true).translate(0, 0.5, 0), 0xffffff, { smooth: true, glow: 0.12 });
    this.ropes = inst((cord.finish().children[0] as THREE.Mesh).geometry, ROPE_COUNT);
    const col = new THREE.Color();
    TEAM.forEach((d, i) => { this.scarves.setColorAt(i * 2, col.setHex(d.cloth)); this.scarves.setColorAt(i * 2 + 1, col.setHex(d.cloth).multiplyScalar(1.15)); });
    for (let i = 0; i < ROPE_COUNT; i++) this.ropes.setColorAt(i, col.setHex(i < 6 * REIN_SEGS ? 0x9c4a34 : GOLD));

    // little warm lights strung along the reins, so the team reads as one line from far away
    const bb = new Builder(), rng = makeRng(12);
    for (let i = 0; i < 6 * BELLS_PER_SPAN; i++) bb.bulb(0, 0, 0, WARM_BULBS[i % 3], 0.42, 0.6, rng());
    this.bells = bb.build({ actor: true }).children[0] as THREE.Points;
    this.bells.frustumCulled = false; (this.bells.geometry.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    group.add(this.bells);
    this.update({ t: 0, dt: 0, speed: 0, turn: 0, climb: 0, boost: false });
  }

  update(p: SleighPose) {
    const dt = Math.min(p.dt, 0.05), t = p.t, { ride } = this;
    this.glide = damp(this.glide, p.boost ? 1 : 0, p.boost ? 7 : 4, dt);
    this.waving = damp(this.waving, this.waveOn ? 1 : 0, 6, dt);
    this.gait += dt * (5 + 5.5 * Math.min(p.speed, 1.5));

    /* sleigh: banks into turns, noses up in a climb, slews its tail out a little, always bobbing */
    const turn = clamp(p.turn, -2.6, 2.6);
    const roll = this.roll.step(clamp(turn * 0.26, -0.5, 0.5), dt), slope = clamp(p.climb * 0.032, -0.36, 0.36);
    const pitch = this.pitch.step(slope + this.glide * 0.1, dt), yaw = this.yaw.step(turn * 0.09, dt);
    const accel = dt > 0 ? clamp((p.climb - this.lastClimb) / dt, -60, 60) : 0; this.lastClimb = p.climb;
    const heave = this.heave.step(-accel * 0.006, dt);
    ride.position.set(Math.sin(t * 0.9) * 0.06, Math.sin(t * 1.7) * 0.13 + heave, Math.sin(t * 1.1) * 0.05);
    ride.rotation.set(pitch + Math.sin(t * 1.7 + 1.1) * 0.025, yaw, roll + Math.sin(t * 1.23) * 0.03, 'YXZ');
    this.sack.scale.set(1 - heave * 0.25, 1 + heave * 0.4 + Math.sin(t * 5.1) * 0.008, 1 - heave * 0.25);
    this.sack.rotation.z = -this.roll.v * 0.035;
    this.lantern.rotation.set(-pitch + Math.sin(t * 2.3) * 0.08 + p.speed * 0.12, 0, this.swing.step(-roll - this.roll.v * 0.12, dt));

    /* Santa */
    this.poseSanta(p, dt, turn, roll);

    /* team: the leader turns first and the bend travels back to the sleigh, like a train on a track */
    const k = clamp(turn * 0.046, -0.085, 0.085);
    let x = 0, y = 0, z = 0, a = 0;
    for (let i = 0; i < 3; i++) {
      this.bend[i] = damp(this.bend[i], k, 4.5 + i * 2.5, dt);
      this.slope[i] = damp(this.slope[i], slope, 4.5 + i * 2.5, dt);
      const da = this.bend[i] * GAP[i], mid = a + da * 0.5;
      x -= Math.sin(mid) * GAP[i]; z -= Math.cos(mid) * GAP[i]; y += this.slope[i] * GAP[i]; a += da;
      this.rowX[i] = x; this.rowY[i] = y; this.rowZ[i] = z; this.rowA[i] = a; this.rowP[i] = this.slope[i];
    }
    const ap = this.aura.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 3; i++) ap.setXYZ(i + 1, this.rowX[i], this.rowY[i] + 0.7, this.rowZ[i]);
    ap.needsUpdate = true;
    this.poseTeam(p, dt, roll);

    this.group.updateWorldMatrix(true, true);
    this.tail.set(0, -0.85, 2.7).applyMatrix4(ride.matrixWorld);
    this.poseLegs(t);
    this.poseReins(t);
  }

  private poseSanta(p: SleighPose, dt: number, turn: number, roll: number) {
    const { santa, head, armL, armR } = this, t = p.t, w = this.waving;
    // when waving he hitches the reins and turns right round in his seat to find the camera
    let want = 0;
    if (w > 0.001) {
      this.ride.worldToLocal(v1.copy(this.eye));
      want = Math.atan2(-v1.x, -v1.z);
      // wave the far arm so his mitten never hides his face
      if (Math.abs(want) > 0.3 && this.waveOn) this.waveSide = Math.sign(want);
    }
    this.look = damp(this.look, this.waveOn ? clamp(want, -2.3, 2.3) : 0, 5, dt);
    const lookBody = this.look * 0.78, idle = Math.sin(t * 0.37) * Math.sin(t * 0.83) * 0.35 * (1 - w);
    const chuckle = Math.abs(Math.sin(t * 6)) * w * 0.05;
    santa.rotation.set(-this.glide * 0.16 + Math.sin(t * 1.7) * 0.03, lookBody, -roll * 0.45);
    santa.scale.set(SANTA + chuckle * 0.6, SANTA - chuckle, SANTA + chuckle * 0.6);
    head.rotation.set(0.04 + Math.sin(t * 1.7 + 0.6) * 0.04 + w * 0.12, this.look - lookBody + turn * 0.22 + idle, Math.sin(t * 1.3) * 0.04 + w * Math.sin(t * 4.5) * 0.08);

    // the hat streams back with speed and flops with every change of direction
    const air = 0.5 + Math.min(p.speed, 1.8) * 0.36;
    const fx = this.flopX.step(air - this.pitch.v * 0.22 + this.heave.v * 0.06 + Math.sin(t * 7.3) * 0.05 * p.speed, dt);
    const fz = this.flopZ.step(-turn * 0.3 - this.roll.v * 0.12 + 0.28, dt);
    this.hat1.rotation.set(fx * 0.8, 0, -fz * 0.7);
    this.hat2.rotation.set(fx * 0.95 + Math.sin(t * 8.1) * 0.05, 0, -fz * 1.1);

    // reins hand-shake, then the wave and toss blend on top of the right arm
    const pump = Math.sin(this.gait) * 0.07;
    this.waveArm = damp(this.waveArm, this.waveSide, 6, dt);
    const up = 1.95, out = -0.82 + Math.sin(t * 8.5) * 0.34, wl = w * smooth(0, 1, -this.waveArm), wr = w * smooth(0, 1, this.waveArm);
    armL.rotation.set(lerp(-0.02 + pump, up, wl), 0, lerp(0, -out, wl));
    let rx = lerp(-0.02 - pump, up, wr), rz = lerp(0, out, wr), ry = 0;
    this.tossT += dt;
    const q = this.tossT, tossing = q < 1;
    if (tossing) {
      const wind = smooth(0, 0.2, q) * (1 - smooth(0.24, 0.42, q)), fling = smooth(0.24, 0.42, q) * (1 - smooth(0.62, 1, q));
      rx += wind * 2.5 + fling * 0.95; rz -= fling * 0.5; ry = -fling * 1.25;
      santa.rotation.y += wind * -0.3 - fling * 0.35;
      this.heave.v += wind * dt * 2;
    }
    armR.rotation.set(rx, ry, rz);
    this.hitched = smooth(0.7, 1.4, Math.abs(lookBody));
    this.freeL = wl;
    this.freeR = Math.max(wr, tossing ? smooth(0, 0.12, q) * (1 - smooth(0.8, 1, q)) : 0);
  }
  /** 0..1 how far each hand has let go of its rein (the other hand takes both). */
  private freeL = 0; private freeR = 0;
  /** 0..1 reins looped over the dash instead of held. */
  private hitched = 0;

  private poseTeam(p: SleighPose, dt: number, roll: number) {
    const t = p.t, gl = this.glide, run = 1 - gl;
    for (let i = 0; i < this.deer.length; i++) {
      const { spec, root, head } = this.deer[i], r = spec.row, a = this.rowA[r], ph = this.gait + spec.phase, off = spec.side * PAIR_X, lift = 0.12 + r * 0.14;
      const hop = Math.sin(ph) * 0.15 * run, drift = Math.sin(t * 1.4 + spec.phase) * 0.07;
      root.position.set(this.rowX[r] + Math.cos(a) * off, this.rowY[r] + lift + hop + drift - roll * off * 0.35, this.rowZ[r] - Math.sin(a) * off + Math.sin(t * 0.8 + spec.phase * 2) * 0.08);
      root.rotation.set(this.rowP[r] + Math.cos(ph) * 0.1 * run + gl * 0.04, a, roll * 0.7);
      const nod = Math.sin(ph + 0.9) * 0.1 * run - gl * 0.24 - this.rowP[r] * 0.4;
      head.rotation.set(damp(head.rotation.x, nod, 14, dt), clamp(this.bend[r] * 4.5, -0.4, 0.4) + Math.sin(t * 0.6 + spec.phase * 3) * 0.12 * run, 0);
    }
  }

  private poseLegs(t: number) {
    const L = this.legs, fu = L[0], fl = L[1], hu = L[2], hl = L[3], g = this.glide;
    for (let i = 0; i < this.deer.length; i++) {
      const { spec, root, head } = this.deer[i], ph = this.gait + spec.phase;
      for (let s = 0; s < 2; s++) {
        const x = s ? 0.25 : -0.25, n = i * 2 + s, fp = ph + s * 0.7, hp = ph + 2.5 + s * 0.6;
        joint(m1, root.matrix, x, -0.18, -0.6, lerp(0.35 + Math.sin(fp) * 0.88, 1.05 + s * 0.1, g));
        fu.setMatrixAt(n, m1);
        fl.setMatrixAt(n, joint(m1, m1, 0, KNEE, 0, lerp(-0.2 - Math.max(0, Math.cos(fp)) * 1.25, -1.95, g)));
        joint(m1, root.matrix, x * 1.08, -0.1, 0.66, lerp(-0.15 + Math.sin(hp) * 0.8, -1.12 - s * 0.08, g));
        hu.setMatrixAt(n, m1);
        hl.setMatrixAt(n, joint(m1, m1, 0, KNEE, 0, lerp(-0.25 - Math.max(0, Math.cos(hp)) * 0.95, -0.22, g)));
      }
      // scarf tails ripple behind the neck
      m2.multiplyMatrices(root.matrix, head.matrix);
      m1.makeRotationY(0.35 + Math.sin(t * 6 + i) * 0.2).setPosition(0.12, 0.3, 0.2);
      m1.premultiply(m2);
      joint(m1, m1, 0, 0, 0, 0.1 + Math.sin(t * 9 + i * 2) * 0.25);
      this.scarves.setMatrixAt(i * 2, m1);
      this.scarves.setMatrixAt(i * 2 + 1, joint(m1, m1, 0, 0, 0.38, 0.25 + Math.sin(t * 9 + i * 2 - 1.3) * 0.5));
    }
    fu.instanceMatrix.needsUpdate = fl.instanceMatrix.needsUpdate = hu.instanceMatrix.needsUpdate = hl.instanceMatrix.needsUpdate = true;
    this.scarves.instanceMatrix.needsUpdate = true;
  }

  private poseReins(t: number) {
    inv.copy(this.group.matrixWorld).invert();
    this.handL.set(-HAND[0], HAND[1], HAND[2]).applyMatrix4(this.armL.matrixWorld).applyMatrix4(inv);
    this.handR.set(HAND[0], HAND[1], HAND[2]).applyMatrix4(this.armR.matrixWorld).applyMatrix4(inv);
    this.posePresent();
    v1.copy(this.handL);
    this.handL.lerp(this.handR, this.freeL); this.handR.lerp(v1, this.freeR);
    this.handL.lerp(v1.set(-0.45, 1.36, -2.25).applyMatrix4(this.ride.matrix), this.hitched);
    this.handR.lerp(v1.set(0.45, 1.36, -2.25).applyMatrix4(this.ride.matrix), this.hitched);
    this.ropeI = 0; this.bellI = 0;
    // two reins: hand -> outer shoulder of each pair -> Rudolph
    for (let s = -1; s <= 1; s += 2) {
      v1.copy(s < 0 ? this.handL : this.handR);
      for (let r = 0; r < 3; r++) {
        const d = this.deer[r === 2 ? 4 : r * 2 + (s > 0 ? 1 : 0)];
        v2.set(s * 0.42, 0.42, -0.62).applyMatrix4(d.root.matrix);
        this.rope(v1, v2, REIN_SEGS, r ? 0.22 : 0.3, 0.036, t + r * 2 + s, true);
        v1.copy(v2);
      }
    }
    // golden centre trace with a swingletree behind each pair
    v1.set(0, -0.3, -1.5).applyMatrix4(this.ride.matrix);
    for (let r = 0; r < 3; r++) {
      if (r === 2) v2.set(0, -0.1, 1.0).applyMatrix4(this.deer[4].root.matrix);
      else v2.set(this.rowX[r], this.rowY[r] - 0.05 + r * 0.14, this.rowZ[r]);
      this.rope(v1, v2, TRACE_SEGS, 0.12, 0.045, t + r, false);
      v1.copy(v2);
    }
    for (let i = 0; i < 4; i++) {
      const d = this.deer[i], r = d.spec.row;
      v1.set(this.rowX[r], this.rowY[r] - 0.05 + r * 0.14, this.rowZ[r]);
      v2.set(-d.spec.side * 0.44, -0.05, 0).applyMatrix4(d.root.matrix);
      this.rope(v1, v2, 1, 0, 0.055, 0, false);
    }
    this.ropes.instanceMatrix.needsUpdate = true;
    this.bells.geometry.attributes.position.needsUpdate = true;
  }

  /** Lay a sagging cord from a to b as stretched instances, hanging lights on it if asked. */
  private rope(a: THREE.Vector3, b: THREE.Vector3, n: number, sag: number, r: number, t: number, lit: boolean) {
    const e = m1.elements, bp = this.bells.geometry.attributes.position as THREE.BufferAttribute;
    const drop = sag * (1 + Math.sin(t * 5) * 0.25);
    v3.copy(a);
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      v4.lerpVectors(a, b, u); v4.y -= drop * 4 * u * (1 - u);
      const dx = v4.x - v3.x, dy = v4.y - v3.y, dz = v4.z - v3.z, h = Math.hypot(dx, dz) || 1e-4, l = Math.hypot(h, dy);
      // columns: side, along, side x along
      const sx = dz / h, sz = -dx / h;
      e[0] = sx * r; e[1] = 0; e[2] = sz * r; e[3] = 0;
      e[4] = dx; e[5] = dy; e[6] = dz; e[7] = 0;
      e[8] = (-sz * dy * r) / l; e[9] = ((sz * dx - sx * dz) * r) / l; e[10] = (sx * dy * r) / l; e[11] = 0;
      e[12] = v3.x; e[13] = v3.y; e[14] = v3.z; e[15] = 1;
      this.ropes.setMatrixAt(this.ropeI++, m1);
      if (lit && i <= BELLS_PER_SPAN) bp.setXYZ(this.bellI++, v4.x, v4.y - 0.06, v4.z);
      v3.copy(v4);
    }
  }

  /** The gift he flings: rides in the mitten, then pops up and out, shrinking away as the real drop takes over. */
  private posePresent() {
    const q = this.tossT, o = this.present;
    o.visible = q > 0.08 && q < 0.95;
    if (!o.visible) return;
    if (q < 0.38) { o.position.copy(this.handR).addScaledVector(UP, 0.35); this.from.copy(o.position); }
    else { const k = q - 0.38; o.position.set(this.from.x + k * 7.5, this.from.y + k * 5.5 - k * k * 13, this.from.z + k * 1.5); }
    o.rotation.set(q * 5, q * 7, 0);
    o.scale.setScalar(smooth(0.06, 0.2, q) * (1 - smooth(0.7, 0.95, q)) + 0.001);
    o.updateMatrixWorld();
  }
  private from = new THREE.Vector3();

  /** Santa turns, waves and tosses a present. */
  toss() { this.tossT = 0; }
  /** Santa waves (title and ending). */
  wave(on: boolean) { this.waveOn = on; }
}
