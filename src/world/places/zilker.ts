import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../../kit/shaders';
import { FONT_DISPLAY, FONT_SIGN, fitText } from '../../kit/signs';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';
import { DELIVERIES, FACE_CAMERA, SITES, isFree } from '../layout';
import type { WorldCtx } from '../types';
import { agave, cedar, oak, xmasTree } from '../props/trees';

type V3 = [number, number, number];

/* ------------ the swirl: one shader family shared by bulbs, light veil and glowing ground ------------ */
const SWIRL = [0xff1626, 0xffa800, 0x0fd24a, 0x1a5cff, 0xff4f0a];
/** aBand picks a colour from the rotating palette, so whole ribbons of colour travel without touching the CPU. */
const SWIRL_PARS = /* glsl */ `
  uniform vec3 uPal[5];
  vec3 swirl(float band){
    float b = mod(band, 5.0), i = floor(b), f = smoothstep(0.72, 1.0, b - i);
    vec3 a = uPal[0], c = uPal[1];
    if (i > 3.5) { a = uPal[4]; c = uPal[0]; } else if (i > 2.5) { a = uPal[3]; c = uPal[4]; }
    else if (i > 1.5) { a = uPal[2]; c = uPal[3]; } else if (i > 0.5) { a = uPal[1]; c = uPal[2]; }
    return mix(a, c, f);
  }`;
const swirlUniforms = () => ({ ...worldUniforms(), uPal: { value: SWIRL.map((c) => new THREE.Color(c)) } });
const SPEED = '0.8';

const swirlBulbs = () => new THREE.ShaderMaterial({
  uniforms: swirlUniforms(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    ${BEND_PARS} ${SWIRL_PARS}
    uniform float uTime; uniform float uPixel;
    attribute vec3 aInfo; // band, size, twinkle phase
    varying vec3 vCol; varying float vFogD;
    void main(){
      vec4 mv = viewMatrix * bendWorld(modelMatrix * vec4(position, 1.0));
      vFogD = length(mv.xyz);
      vCol = swirl(aInfo.x - uTime * ${SPEED}) * (0.86 + 0.3 * sin(uTime * 3.1 + aInfo.z * 40.0));
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(aInfo.y * uPixel / -mv.z, 2.2, 90.0);
    }`,
  fragmentShader: /* glsl */ `
    ${FOG_PARS}
    uniform float uGlow; varying vec3 vCol;
    void main(){
      float r = length(gl_PointCoord - 0.5) * 2.0;
      if (r > 1.0) discard;
      float core = smoothstep(0.46, 0.14, r);
      vec3 c = vCol * (pow(1.0 - r, 2.4) * 0.5 + core * 1.05) + vec3(0.07) * core;
      gl_FragColor = vec4(c * uGlow * (1.0 - cityFog() * 0.6), 1.0);
    }`,
});
/**
 * Coloured air: uv.x = band, uv.y = strength, aRib = position across the streamers. Blending also darkens what
 * lies behind, so the ribbons stay saturated against moonlit snow.
 */
const swirlVeil = () => new THREE.ShaderMaterial({
  uniforms: swirlUniforms(), transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  vertexShader: /* glsl */ `
    ${BEND_PARS}
    attribute float aRib;
    varying vec2 vUv; varying float vRib; varying float vFogD;
    void main(){
      vec4 mv = viewMatrix * bendWorld(modelMatrix * vec4(position, 1.0));
      vFogD = length(mv.xyz); vUv = uv; vRib = aRib;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    ${FOG_PARS} ${SWIRL_PARS}
    uniform float uGlow; uniform float uTime; varying vec2 vUv; varying float vRib;
    void main(){
      float rib = 0.7 + 0.6 * pow(0.5 + 0.5 * cos(vRib * 6.28318), 4.0), k = vUv.y * (1.0 - cityFog() * 0.6);
      gl_FragColor = vec4(swirl(vUv.x - uTime * ${SPEED}) * k * rib * uGlow, min(0.85, k * 1.5));
    }`,
});

class Swirl {
  private pos: number[] = []; private info: number[] = [];
  bulb(x: number, y: number, z: number, band: number, size: number, phase: number) { this.pos.push(x, y, z); this.info.push(band, size, phase); }
  build(): THREE.Points {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 3));
    g.computeBoundingSphere(); g.boundingSphere!.radius += 30;
    const p = new THREE.Points(g, swirlBulbs()); p.renderOrder = 4;
    return p;
  }
}

/* ------------ lattice masts ------------ */
/** Slim triangular iron lattice from y0 to y1. */
function lattice(b: Builder, y0: number, y1: number, r0: number, r1: number, levels: number, color: number, leg = 0.09) {
  const at = (i: number, k: number): V3 => {
    const t = i / levels, r = r0 + (r1 - r0) * t, a = (k / 3) * Math.PI * 2 + 0.5;
    return [Math.cos(a) * r, y0 + (y1 - y0) * t, Math.sin(a) * r];
  };
  const o = { snow: 0, sides: 3 };
  for (let i = 0; i < levels; i++) for (let k = 0; k < 3; k++) {
    b.rod(at(i, k), at(i + 1, k), leg, color, o);
    b.rod(at(i, k), at(i, k + 1), leg * 0.6, color, o);
    b.rod(at(i, k), at(i + 1, k + (i % 2 ? 1 : 2)), leg * 0.6, color, o);
  }
}
/**
 * One of Austin's 1890s moonlight towers: a pencil-thin iron lattice carrying a ring of six cool white lamps.
 * About 26 tall; keep a radius of ~2.5 clear around (x, z).
 */
export function moonlightTower(b: Builder, x: number, z: number) {
  const iron = 0x6a6fa8, lampY = 24.6;
  b.push(x, 0, z, 0.3);
  b.cyl(0.9, 1.15, 0.5, 6, C.graniteDark).cyl(0.22, 0.42, 3, 6, iron, { y: 0.4, snow: 0 }).cyl(0.62, 0.2, 0.7, 3, iron, { y: 3, ry: 1.07, snow: 0 });
  lattice(b, 3.6, 24, 0.62, 0.5, 11, iron);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283 + 0.5; b.rod([Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3], [Math.cos(a) * 0.6, 15, Math.sin(a) * 0.6], 0.035, iron, { snow: 0, sides: 3 }); }
  // lamp ring, service platform and finial
  b.cyl(1.05, 0.8, 0.25, 6, iron, { y: 23.7, snow: 0.6 }).torus(1.75, 0.09, iron, { y: lampY + 0.35, rx: Math.PI / 2, segs: 12, sides: 4, snow: 0.5 });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * 6.283, px = Math.cos(a) * 1.75, pz = Math.sin(a) * 1.75;
    b.rod([0, lampY + 0.35, 0], [px, lampY + 0.35, pz], 0.05, iron, { snow: 0, sides: 3 });
    b.cone(0.42, 0.34, 6, iron, { x: px, y: lampY + 0.05, z: pz }).sphere(0.3, 0xdcecff, { x: px, y: lampY - 0.1, z: pz, detail: 0, glow: 0.95 });
    b.bulb(px, lampY - 0.15, pz, 0xbfdcff, 2.2, 0.12);
  }
  b.rod([0, 24, 0], [0, 26.4, 0], 0.1, iron, { r2: 0.02, snow: 0, sides: 4 });
  b.halo(0, lampY, 0, 0xa8ccff, 13, 0.36).pool(0, 0, 12, 0x8fb4ff, 0.34);
  b.pop();
}

/* ------------ the tree ------------ */
const TOP = 37, HEM = 3.5, RAD = 14.6, STREAMERS = 39, ROWS = 62, WRAPS = 11;

function holidayTree(ctx: WorldCtx, b: Builder, sw: Swirl, x: number, z: number, rng: Rng) {
  // the historic moonlight tower inside
  b.push(x, 0, z);
  b.cyl(1.5, 1.8, 0.6, 6, C.graniteDark);
  lattice(b, 0.5, TOP + 0.6, 0.85, 0.5, 15, 0x8d86b8, 0.1);
  // nineteen perimeter poles joined by a cable of warm bulbs
  const POLES = 19;
  const post = (i: number): V3 => { const a = ((i + 0.5) / POLES) * Math.PI * 2 + Math.PI / 2; return [Math.cos(a) * (RAD + 0.15), HEM + 0.1, Math.sin(a) * (RAD + 0.15)]; };
  for (let i = 0; i < POLES; i++) {
    const p = post(i);
    b.cyl(0.1, 0.16, HEM + 0.3, 5, 0x6f6aa5, { x: p[0], z: p[2], snow: 0 }).bulb(p[0], HEM + 0.5, p[2], C.candle, 1.3, 0.2);
    b.lights(p, post(i + 1), WARM_BULBS, { sag: 0.35, gap: 0.62, size: 0.55, twinkle: 0.4 });
  }
  b.pop();

  for (let s = 0; s < STREAMERS; s++) {
    const a = (s / STREAMERS) * Math.PI * 2;
    for (let r = 0; r <= ROWS; r++) {
      const t = r / ROWS, sag = Math.sin(t * Math.PI) * 0.5, R = 0.4 + (RAD - 0.4) * t - sag * 0.5;
      sw.bulb(x + Math.cos(a) * R, TOP + (HEM - TOP) * t - sag, z + Math.sin(a) * R, (a / 6.28318) * 5 + t * WRAPS, 0.5 + t * 0.5, rng());
    }
  }

  // veil of coloured air on the cone, spilling out over the snow
  const pos: number[] = [], uv: number[] = [], rib: number[] = [], idx: number[] = [];
  const SEG = 78;
  const ring = (R: number, y: number, t: number, k: number) => {
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG, a = u * Math.PI * 2;
      pos.push(x + Math.cos(a) * R, y, z + Math.sin(a) * R); uv.push(u * 5 + t * WRAPS, k); rib.push(u * STREAMERS);
    }
  };
  const sheet = (rings: [number, number, number, number][]) => {
    const base = pos.length / 3;
    for (const q of rings) ring(...q);
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < SEG; i++) {
      const p = base + j * (SEG + 1) + i, q = p + SEG + 1;
      idx.push(p, q, p + 1, p + 1, q, q + 1);
    }
  };
  sheet(Array.from({ length: 11 }, (_, j) => { const t = j / 10, sag = Math.sin(t * Math.PI) * 0.5; return [0.4 + (RAD - 0.4) * t - sag * 0.5, TOP + (HEM - TOP) * t - sag, t, 0.27 - t * 0.09]; }));
  sheet([[2, 0.2, 0.55, 0.08], [8, 0.2, 0.75, 0.2], [RAD, 0.2, 1, 0.3], [18, 0.2, 1.12, 0.13], [22, 0.2, 1.25, 0.04], [26, 0.2, 1.38, 0]]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aRib', new THREE.Float32BufferAttribute(rib, 1));
  g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere!.radius += 30;
  const veil = new THREE.Mesh(g, swirlVeil()); veil.renderOrder = 3;
  ctx.add(veil);

  // double star, turning slowly
  const star = new Builder(), pts = (R: number, r: number): [number, number][] => Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; });
  const rim = pts(2.9, 1.25);
  for (const ry of [0, Math.PI / 2]) {
    star.push(0, 0, 0, ry).extrude(pts(2.6, 1.05), 0.35, 0xffc23a, { glow: 0.5 });
    rim.forEach((p, i) => { const q = rim[(i + 1) % 10]; for (let k = 0; k < 4; k++) star.bulb(p[0] + (q[0] - p[0]) * (k / 4), p[1] + (q[1] - p[1]) * (k / 4), 0, 0xffe6a8, 0.75, 0.5, (i * 4 + k) / 40); });
    star.pop();
  }
  // a soft upright glow behind it, turned to the viewer
  b.pushR(x, TOP + 3, z, Math.PI / 2, FACE_CAMERA, 0).pool(0, 0, 10, C.candle, 0.6, -0.5).pop();
  const spin = star.build({ actor: true });
  spin.position.set(x, TOP + 3, z);
  ctx.add(spin);
  ctx.onFrame((f) => { if (Math.hypot(f.camera.position.x - x, f.camera.position.z - z) < 260) spin.rotation.y = f.t * 0.5; });

  // stepped solids approximate the cone for flight height and landing presents
  for (const [w, h] of [[26, 9], [18, 19], [11, 28], [4, 42]]) ctx.solid(x, z, w, w, h);
}

/* ------------ park details ------------ */
const flat = (r0: number, r1: number, segs: number, rings: number) => new THREE.RingGeometry(r0, r1, segs, rings).rotateX(-Math.PI / 2);

/** Paper-bag lantern. */
function luminaria(b: Builder, x: number, z: number, ry: number) {
  b.box(0.5, 0.75, 0.4, (_x, y) => (y > 0.5 ? 0xd9954e : 0xffcf86), { x, z, ry, glow: 0.6, snow: 0 }).bulb(x, 0.55, z, C.amber, 1.5, 0.3);
}

function lightTunnel(b: Builder, sw: Swirl, ctx: WorldCtx, pts: [number, number][], rng: Rng) {
  const n = 16, R = 3.1;
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / (n - 1)), d = curve.getTangentAt(i / (n - 1)), ry = Math.atan2(-d.x, -d.z), c = Math.cos(ry), s = Math.sin(ry);
    b.push(p.x, 0, p.z, ry).torus(R, 0.07, 0x9a92c8, { y: 1.5, arc: Math.PI, segs: 14, sides: 4, snow: 0.8 });
    for (const sx of [-R, R]) b.cyl(0.07, 0.12, 1.6, 4, 0x9a92c8, { x: sx, snow: 0 });
    b.pop();
    const m = 31;
    for (let j = 0; j < m; j++) {
      const u = (j / (m - 1)) * (Math.PI * R + 2.6) - 1.3;
      let lx: number, ly: number;
      if (u < 0) { lx = R; ly = 1.5 + u; } else if (u > Math.PI * R) { lx = -R; ly = 1.5 - (u - Math.PI * R); } else { lx = Math.cos(u / R) * R; ly = 1.5 + Math.sin(u / R) * R; }
      lx *= 1.02;
      sw.bulb(p.x + lx * c, ly + 0.05, p.z - lx * s, i * 0.45, 1.05, rng());
    }
    if (i % 2) b.pool(p.x, p.z, 4.2, SWIRL[i % 5], 0.3);
  }
  const a = curve.getPointAt(0), t = curve.getTangentAt(0), ry = Math.atan2(-t.x, -t.z);
  b.push(a.x, 0, a.z, ry);
  b.sign('zilker-trail', 7.6, 1.7, (g, w, h) => {
    g.fillStyle = '#1f6b4a'; g.beginPath(); g.roundRect(3, 3, w - 6, h - 6, 18); g.fill();
    g.strokeStyle = '#f6c453'; g.lineWidth = 5; g.stroke();
    g.fillStyle = '#fff1d6'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'Trail of Lights', w / 2, h * 0.54, w * 0.86, 52, FONT_DISPLAY);
  }, { y: 4.75, z: 0.25, glow: 0.42 });
  b.box(7.8, 0.14, 0.4, C.wood, { y: 4.62 }).box(7.8, 0.14, 0.4, C.wood, { y: 6.45 });
  b.pop();
  const mid = curve.getPointAt(0.5), e = curve.getPointAt(1);
  ctx.solid(mid.x, mid.z, 7, a.distanceTo(e), 5, ry);
}

function cocoaStand(b: Builder, x: number, z: number, ry: number) {
  b.push(x, 0, z, ry);
  b.box(6, 0.4, 4.4, C.wood).box(5.4, 1.7, 3.6, 0xc22d3d, { y: 0.4, glow: 0.12 }).box(5.8, 0.22, 1.2, 0xc98d5a, { y: 2.1, z: 1.7, snow: 0 });
  b.box(5.4, 2.1, 0.25, 0xffc983, { y: 2.1, z: -1.65, glow: 0.55 });
  for (const sx of [-2.55, 2.55]) b.box(0.28, 2.2, 0.28, C.cream, { x: sx, y: 2.1, z: 1.6, snow: 0 }).box(0.24, 2.1, 3.4, C.berry, { x: sx * 1.02, y: 2.1, snow: 0 });
  b.box(6.2, 0.3, 4.4, C.cream, { y: 4.25 });
  // striped scalloped awning
  for (let i = 0; i < 8; i++) b.box(0.775, 0.12, 1.9, i % 2 ? C.cream : C.red, { x: -2.71 + i * 0.775, y: 3.72, z: 2.75, rx: 0.42, snow: 0.2, glow: 0.1 });
  // mugs, a kettle and a jar of candy canes on the counter
  for (const [mx, col] of [[-1.9, C.mint], [-1.2, C.red], [1.7, C.gold]] as const) b.cyl(0.2, 0.17, 0.36, 7, col, { x: mx, y: 2.32, z: 1.95, snow: 0 });
  b.sphere(0.42, 0x9aa6d8, { x: 0.5, y: 2.72, z: 1.6, snow: 0 }).cyl(0.06, 0.06, 0.3, 5, C.ink, { x: 0.5, y: 3.05, z: 1.6, snow: 0 });
  // the giant mug on the roof
  b.push(0, 4.5, 0, -0.5);
  b.cyl(1.35, 1.1, 2, 12, C.red, { snow: 0.2 }).cyl(1.39, 1.36, 0.28, 12, C.cream, { y: 0.85, snow: 0 }).cyl(1.16, 1.16, 0.12, 12, 0x6b3b2a, { y: 1.93, glow: 0.05, snow: 0 });
  b.torus(0.62, 0.17, C.red, { x: 1.5, y: 1.05, segs: 10, sides: 6, snow: 0.3 });
  for (const [mx, mz, r] of [[-0.35, 0.25, 0.4], [0.4, -0.1, 0.45], [0.05, 0.55, 0.32]]) b.box(r * 1.5, r * 1.1, r * 1.5, 0xfff6ea, { x: mx, y: 1.95, z: mz, ry: mx * 4, glow: 0.12 });
  b.rod([-0.6, 1.6, -0.4], [-1.05, 3.5, -0.7], 0.12, C.cream, { snow: 0 }).pop();
  b.sign('zilker-cocoa', 4.4, 1.15, (g, w, h) => {
    g.fillStyle = '#fff1d6'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 12); g.fill();
    g.fillStyle = '#9e1b32'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'HOT COCOA', w / 2, h * 0.55, w * 0.88, 40, FONT_SIGN, '800');
  }, { y: 0.65, z: 1.82, glow: 0.4 });
  b.lights([-3.1, 4.2, 2.25], [3.1, 4.2, 2.25], BULBS, { gap: 0.55, size: 0.75 });
  b.halo(0, 3, 2.3, C.amber, 9, 0.28).pool(0, 3.6, 6.5, C.amber, 0.6).pop();
}

/** Checked blanket on the snow with a hamper, thermos and two mugs: someone is off spinning under the tree. */
function picnic(b: Builder, x: number, z: number, ry: number) {
  b.push(x, 0, z, ry);
  b.box(3.8, 0.1, 3, C.cream, { snow: 0, y: 0.04 });
  for (let i = 0; i < 4; i++) b.box(0.42, 0.02, 3.02, C.red, { x: -1.4 + i * 0.94, y: 0.14, snow: 0 });
  for (let i = 0; i < 3; i++) b.box(3.82, 0.02, 0.42, C.berry, { z: -1 + i, y: 0.165, snow: 0 });
  b.box(1.1, 0.62, 0.8, 0xb9824e, { x: -0.95, y: 0.18, z: -0.6, ry: 0.3, snow: 0.2 }).torus(0.42, 0.05, 0x8a5a3c, { x: -0.95, y: 0.8, z: -0.6, ry: 0.3, arc: Math.PI, segs: 8, sides: 4, snow: 0 });
  b.cyl(0.18, 0.2, 0.75, 8, C.teal, { x: 0.2, y: 0.18, z: -0.7, snow: 0 }).cyl(0.13, 0.15, 0.2, 8, C.cream, { x: 0.2, y: 0.93, z: -0.7, snow: 0 });
  for (const [mx, mz] of [[0.7, 0.3], [1.15, -0.15]]) b.cyl(0.15, 0.13, 0.26, 7, C.gold, { x: mx, y: 0.18, z: mz, snow: 0 });
  b.sphere(0.3, C.berry, { x: -0.6, y: 0.3, z: 0.75, sy: 0.6, snow: 0 }).cyl(0.2, 0.24, 0.42, 6, 0xffcf86, { x: 1.35, y: 0.18, z: 0.95, glow: 0.8, snow: 0 });
  b.halo(1.35, 0.6, 0.95, C.amber, 3.2, 0.3).pool(1, 0.6, 3.6, C.amber, 0.45).pop();
}

/** Wire-frame armadillo in a Santa hat, drawn entirely in light. */
function armadilloLights(b: Builder, x: number, z: number, ry: number, s: number) {
  b.push(x, 0, z, ry, s);
  const wire = 0x4c4a80;
  const trace = (pts: [number, number][], cols: readonly number[], size = 0.7) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const p: V3 = [pts[i][0], pts[i][1], 0], q: V3 = [pts[i + 1][0], pts[i + 1][1], 0];
      b.rod(p, q, 0.06, wire, { snow: 0, sides: 3 }).lights(p, q, cols, { gap: 0.42, size, twinkle: 0.35 });
    }
  };
  const arc = (cx: number, cy: number, rx: number, ry2: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry2]; });
  const gold = [0xffc13d], pink = [0xff8fb4], white = [0xf4f0ff], red = [0xff3140];
  trace(arc(0, 1.5, 3, 2.5, Math.PI, 0, 11), gold);
  trace([[-3, 1.5], [-1.9, 1.05], [1.9, 1.05], [3, 1.5]], gold);
  for (const px of [-1.5, -0.5, 0.5, 1.5]) trace([[px, 1.1], [px * 1.12, 2.4], [px * 1.02, 1.5 + 2.5 * Math.sqrt(1 - (px / 3) ** 2)]], gold, 0.55);
  trace([[3, 1.7], [3.5, 2.6], [4.3, 2.5], [5.5, 1.35], [5.3, 1.05], [3, 1.3]], pink);
  trace([[-3, 1.6], [-4.2, 1.1], [-5.6, 0.9]], pink, 0.6);
  for (const px of [-1.9, 1.5]) trace([[px, 1.05], [px - 0.15, 0.15], [px + 0.65, 0.15], [px + 0.6, 1.05]], pink, 0.6);
  trace([[3.35, 2.75], [4.55, 2.5]], white, 0.95);
  trace([[3.4, 2.9], [3.35, 4.1], [2.5, 4.3]], red); trace([[3.35, 4.1], [4.45, 2.75]], red);
  b.bulb(2.4, 4.3, 0, 0xffffff, 2, 0.2).bulb(4.4, 2, 0.05, 0xffffff, 1.1, 0).bulb(5.5, 1.25, 0.05, 0xff3140, 1.6, 0.3);
  b.pool(0.5, 1.2, 5.5, C.amber, 0.34).pop();
}

/** The Yule log that started it all in 1965. */
function yuleFire(b: Builder, x: number, z: number) {
  b.push(x, 0, z);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; b.sphere(0.5, 0x8f87b5, { x: Math.cos(a) * 1.7, y: 0.18, z: Math.sin(a) * 1.7, detail: 0, sy: 0.75, ry: a }); }
  b.rod([-1.1, 0.4, 0.3], [1.1, 0.4, -0.2], 0.36, 0x6b3a2c, { sides: 7, snow: 0 }).rod([-0.7, 0.75, -0.6], [0.6, 0.85, 0.6], 0.28, 0x7b452f, { sides: 6, snow: 0 });
  b.cone(0.75, 1.9, 6, 0xff6a1f, { y: 0.5, glow: 0.5, flicker: 0.8 }).cone(0.42, 1.3, 5, 0xffd05a, { x: 0.3, y: 0.55, z: 0.45, glow: 0.55, flicker: 0.45, rz: -0.12 });
  b.halo(0, 1.5, 0.4, 0xff8a3c, 8, 0.2).pool(0, 0, 8, 0xff8a3c, 0.6);
  for (const [a, col] of [[2.5, C.wood], [0.55, C.wood], [4.2, C.wood]] as const) {
    b.push(Math.cos(a) * 3.6, 0, Math.sin(a) * 3.6, -a + Math.PI / 2).box(2.6, 0.24, 0.8, col, { y: 0.62 });
    for (const sx of [-0.95, 0.95]) b.box(0.3, 0.62, 0.7, C.bark, { x: sx, snow: 0 });
    b.pop();
  }
  b.pop();
}

export default function zilker(ctx: WorldCtx) {
  const b = new Builder(), sw = new Swirl(), rng = makeRng(1967);
  const site = SITES.zilker, drop = DELIVERIES.find((d) => d.id === 'zilker')!;
  const tx = site.x, tz = site.z - 3;

  holidayTree(ctx, b, sw, tx, tz, rng);

  // trodden ground under the tree, the landing plaza and gravel paths
  const gravel = 0xf0dfd6;
  b.mesh(flat(0.1, RAD + 1.2, 38, 4), 0xc9c2e6, { x: tx, y: 0.06, z: tz, snow: 0.35 });
  b.mesh(flat(0.1, 5.4, 28, 2), gravel, { x: drop.x, y: 0.08, z: drop.z, snow: 0.12 }).mesh(flat(5, 5.5, 28, 1), C.cream, { x: drop.x, y: 0.1, z: drop.z, snow: 0.2 });
  b.pool(drop.x, drop.z, 7.5, C.amber, 0.34);
  const path = (pts: [number, number][], w = 2.6) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    b.strip(c.getPoints(pts.length * 5).map((p): [number, number] => [p.x, p.z]), w, gravel, { y: 0.07, snow: 0.12 });
  };
  path([[-295.5, 257], [-289, 259.5], [-282, 258.5]]);
  path([[-304.8, 256.5], [-312, 260], [-321, 262.5]]);
  path([[-300, 259], [-301, 268], [-306, 277], [-309, 286]]);
  path([[-300, 219], [-300, 211.5]]);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + 0.2; if (Math.sin(a) > -0.8) luminaria(b, drop.x + Math.cos(a) * 6.3, drop.z + Math.sin(a) * 6.3, -a); }

  const tunnel: [number, number][] = [[-262, 283], [-266, 273], [-273, 264], [-283, 258.5]];
  path(tunnel, 4.6);
  lightTunnel(b, sw, ctx, tunnel, rng);

  cocoaStand(b, -330, 258, 0.5); ctx.solid(-330, 258, 6.4, 5, 7, 0.5);
  yuleFire(b, -320, 268);
  picnic(b, -284, 249.5, 0.25);
  armadilloLights(b, -342, 240, FACE_CAMERA, 1.15);

  // a rainbow row of small trees, one colour each, like the Trail's themed forest
  BULBS.forEach((c, i) => { const x = -269 + i * 6.4, z = 250 + i * i * 0.55; xmasTree(b, x, 0, z, 6 + (i % 2) * 1.1, { bulbs: [c], size: 0.85 }); b.pool(x, z, 4, c, 0.32); });

  for (const [x, z, s, wrapped] of [
    [-326, 231, 1.25, true], [-272, 238, 1.15, true], [-272, 219, 1.2, false], [-330, 217, 1.1, false], [-350, 256, 1.3, true], [-341, 275, 1.15, false],
    [-289, 278, 1.05, true], [-352, 222, 1.2, false], [-247, 218, 1.0, false], [-325, 282, 0.9, false],
  ] as const) { oak(b, x, z, s, rng, { wrapped }); ctx.solid(x, z, 6 * s, 6 * s, 7 * s); }
  for (const [x, z, s] of [[-357, 240, 1], [-355, 268, 1.2], [-243, 276, 1.1], [-352, 281, 0.9], [-272, 282, 0.9]]) cedar(b, x, z, s, rng);
  for (const [x, z] of [[-309, 266], [-291, 266], [-336, 263]]) agave(b, x, z, 0.8, rng);
  ctx.add(b);
  ctx.add(sw.build());

  // moonlight towers still standing on corners around the city
  for (const [x, z] of [[-74, -116.5], [185.5, -216], [379.5, -8.5], [-74, 198]]) {
    if (!isFree(x, z, 2)) continue;
    const m = new Builder(); moonlightTower(m, x, z); ctx.add(m); ctx.solid(x, z, 3, 3, 27);
  }
}
