import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../../kit/shaders';
import { FONT_DISPLAY, FONT_SIGN, fitText } from '../../kit/signs';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng, type Rng } from '../../core/rng';
import { DELIVERIES, FACE_CAMERA, SITES, isFree } from '../layout';
import type { WorldCtx } from '../types';
import { agave, cedar, oak, xmasTree } from '../props/trees';
import { flood } from './soco';

type V3 = [number, number, number];

/* ------------ the swirl: one shader family shared by bulbs, light veil and glowing ground ------------ */
const SWIRL = [0xf01c1c, 0xffa21c, 0x18a83c, 0x2a5cf0, 0xff6a18]; // the five colours of glass C9 lamps
/** aBand picks a colour from the rotating palette, so whole ribbons of colour travel without touching the CPU. */
const SWIRL_PARS = /* glsl */ `
  uniform vec3 uPal[5];
  vec3 swirl(float band){
    float b = mod(band, 5.0), i = floor(b), f = smoothstep(0.93, 1.0, b - i); // lamps change one by one, never blend
    vec3 a = uPal[0], c = uPal[1];
    if (i > 3.5) { a = uPal[4]; c = uPal[0]; } else if (i > 2.5) { a = uPal[3]; c = uPal[4]; }
    else if (i > 1.5) { a = uPal[2]; c = uPal[3]; } else if (i > 0.5) { a = uPal[1]; c = uPal[2]; }
    return mix(a, c, f);
  }`;
const swirlUniforms = () => ({ ...worldUniforms(), uPal: { value: SWIRL.map((c) => new THREE.Color(c)) } });
const SPEED = '0.45';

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
      vCol = swirl(aInfo.x - uTime * ${SPEED}) * (0.72 + 0.26 * sin(uTime * 1.7 + aInfo.z * 40.0) + 0.45 * step(0.9, fract(aInfo.z * 7.3)));
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp(aInfo.y * uPixel / -mv.z, 1.5, 60.0);
    }`,
  fragmentShader: /* glsl */ `
    ${FOG_PARS}
    uniform float uGlow; varying vec3 vCol;
    void main(){
      float r = length(gl_PointCoord - 0.5) * 2.0;
      if (r > 1.0) discard;
      float core = smoothstep(0.40, 0.16, r);
      vec3 c = vCol * (pow(1.0 - r, 3.0) * 0.34 + core * 1.0) + vec3(0.16, 0.13, 0.10) * core;
      gl_FragColor = vec4(c * uGlow * (1.0 - cityFog() * 0.6), 1.0);
    }`,
});
/**
 * The cables the lamps hang from, and the faint colour they leave on the snow. uv.x = band, uv.y = strength,
 * aRib = position across the streamers (whole numbers are cables). A negative strength marks open ground.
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
      float far = 1.0 - cityFog(), band = vUv.x - uTime * ${SPEED};
      if (vUv.y < 0.0) { // on the snow: five colours washed together, warm on the whole
        vec3 c = mix(swirl(band), vec3(0.95, 0.74, 0.40), 0.66);
        gl_FragColor = vec4(c * -vUv.y * uGlow * far, 0.0);
      } else {
        float d = abs(fract(vRib + 0.5) - 0.5), px = fwidth(vRib), wire = (1.0 - smoothstep(0.012, 0.02 + px, d)) * min(1.0, 0.03 / px);
        float air = pow(max(0.0, 1.0 - d * 2.0), 3.0) * vUv.y;
        gl_FragColor = vec4((swirl(band) * (air + wire * 0.10) + vec3(0.010, 0.012, 0.016) * wire) * uGlow * far, wire * 0.75 * far);
      }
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
  const iron = 0x565c60, lampY = 24.6;
  b.push(x, 0, z, 0.3);
  b.cyl(0.9, 1.15, 0.5, 6, C.graniteDark).cyl(0.22, 0.42, 3, 10, iron, { y: 0.4, snow: 0, mat: 'metal', smooth: true }).cyl(0.62, 0.2, 0.7, 3, iron, { y: 3, ry: 1.07, snow: 0 });
  lattice(b, 3.6, 24, 0.62, 0.5, 11, iron);
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.283 + 0.5; b.rod([Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3], [Math.cos(a) * 0.6, 15, Math.sin(a) * 0.6], 0.035, iron, { snow: 0, sides: 3 }); }
  // lamp ring, service platform and finial
  b.cyl(1.05, 0.8, 0.25, 6, iron, { y: 23.7, snow: 0.6 }).torus(1.75, 0.09, iron, { y: lampY + 0.35, rx: Math.PI / 2, segs: 12, sides: 4, snow: 0.5 });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * 6.283, px = Math.cos(a) * 1.75, pz = Math.sin(a) * 1.75;
    b.rod([0, lampY + 0.35, 0], [px, lampY + 0.35, pz], 0.05, iron, { snow: 0, sides: 3 });
    b.cone(0.42, 0.34, 6, iron, { x: px, y: lampY + 0.05, z: pz }).sphere(0.3, 0xe4ecf4, { x: px, y: lampY - 0.1, z: pz, detail: 0, glow: 0.6 });
    b.bulb(px, lampY - 0.15, pz, 0xcfdcea, 1.7, 0.08);
  }
  b.rod([0, 24, 0], [0, 26.4, 0], 0.1, iron, { r2: 0.02, snow: 0, sides: 4 });
  b.halo(0, lampY, 0, 0xa9bfd8, 11, 0.2).pool(0, 0, 10, 0xa9c0da, 0.2);
  b.pop();
}

/* ------------ the tree ------------ */
const TOP = 37, HEM = 3.5, RAD = 14.6, STREAMERS = 39, ROWS = 62, WRAPS = 11;

function holidayTree(ctx: WorldCtx, b: Builder, sw: Swirl, x: number, z: number, rng: Rng) {
  // the historic moonlight tower inside
  b.push(x, 0, z);
  b.cyl(1.5, 1.8, 0.6, 10, C.graniteDark);
  lattice(b, 0.5, TOP + 0.6, 0.85, 0.5, 15, 0x5a6064, 0.09);
  // nineteen perimeter poles joined by a cable of warm bulbs
  const POLES = 19;
  const post = (i: number): V3 => { const a = ((i + 0.5) / POLES) * Math.PI * 2 + Math.PI / 2; return [Math.cos(a) * (RAD + 0.15), HEM + 0.1, Math.sin(a) * (RAD + 0.15)]; };
  for (let i = 0; i < POLES; i++) {
    const p = post(i);
    b.cyl(0.09, 0.14, HEM + 0.3, 6, 0x4b4038, { x: p[0], z: p[2], snow: 0, mat: 'wood', smooth: true }).cyl(0.4, 0.5, 0.16, 8, C.snow, { x: p[0], z: p[2] }).bulb(p[0], HEM + 0.5, p[2], C.candle, 0.95, 0.15);
    b.lights(p, post(i + 1), WARM_BULBS, { sag: 0.35, gap: 0.8, size: 0.42, twinkle: 0.25 });
  }
  b.pop();

  for (let s = 0; s < STREAMERS; s++) {
    const a = (s / STREAMERS) * Math.PI * 2;
    for (let r = 0; r <= ROWS; r++) {
      const t = r / ROWS, sag = Math.sin(t * Math.PI) * 0.5, R = 0.4 + (RAD - 0.4) * t - sag * 0.5;
      sw.bulb(x + Math.cos(a) * R, TOP + (HEM - TOP) * t - sag, z + Math.sin(a) * R, (a / 6.28318) * 5 + t * WRAPS, 0.42 + t * 0.26, rng());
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
  sheet(Array.from({ length: 11 }, (_, j) => { const t = j / 10, sag = Math.sin(t * Math.PI) * 0.5; return [0.4 + (RAD - 0.4) * t - sag * 0.5, TOP + (HEM - TOP) * t - sag, t, 0.055 - t * 0.02]; }));
  sheet([[1, 0.2, 0.9, -0.06], [8, 0.2, 0.95, -0.08], [RAD, 0.2, 1, -0.10], [18, 0.2, 1.03, -0.045], [22, 0.2, 1.07, -0.02], [27, 0.2, 1.1, -0.0001]]);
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
    star.push(0, 0, 0, ry).extrude(pts(2.6, 1.05), 0.3, 0xe0a848, { glow: 0.3 });
    rim.forEach((p, i) => { const q = rim[(i + 1) % 10]; for (let k = 0; k < 4; k++) star.bulb(p[0] + (q[0] - p[0]) * (k / 4), p[1] + (q[1] - p[1]) * (k / 4), 0, 0xffe6b8, 0.6, 0.3, (i * 4 + k) / 40); });
    star.pop();
  }
  // a soft upright glow behind it, turned to the viewer
  b.pushR(x, TOP + 3, z, Math.PI / 2, FACE_CAMERA, 0).pool(0, 0, 8, C.candle, 0.36, -0.5).pop();
  flood(b, x, 3, z, 13, 0xffd2a0, 0.24); // what all those lamps leave on the snow underneath
  const spin = star.build({ actor: true });
  spin.position.set(x, TOP + 3, z);
  ctx.add(spin);
  ctx.onFrame((f) => { if (Math.hypot(f.camera.position.x - x, f.camera.position.z - z) < 260) spin.rotation.y = f.t * 0.5; });

  // stepped solids approximate the cone for flight height and landing presents
  for (const [w, h] of [[26, 9], [18, 19], [11, 28], [4, 42]]) ctx.solid(x, z, w, w, h);
}

/* ------------ park details ------------ */
const flat = (r0: number, r1: number, segs: number, rings: number) => new THREE.RingGeometry(r0, r1, segs, rings).rotateX(-Math.PI / 2);

/** Paper-bag lantern: sand-weighted kraft paper, brighter low down where the candle is. */
function luminaria(b: Builder, x: number, z: number, ry: number) {
  b.box(0.46, 0.7, 0.36, (_x, y) => (y > 0.5 ? 0x8a5a2c : 0xffb560), { x, z, ry, glow: 0.34, snow: 0 }).bulb(x, 0.4, z, C.amber, 0.9, 0.25);
}

/** Tunnel of lights: hoops of dark pipe wound with warm white, with a red or green lamp here and there. */
function lightTunnel(b: Builder, ctx: WorldCtx, pts: [number, number][]) {
  const n = 16, R = 3.1, pipe = 0x3d4246;
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  for (let i = 0; i < n; i++) {
    const p = curve.getPointAt(i / (n - 1)), d = curve.getTangentAt(i / (n - 1)), ry = Math.atan2(-d.x, -d.z);
    b.push(p.x, 0, p.z, ry).torus(R, 0.06, pipe, { y: 1.5, arc: Math.PI, segs: 15, sides: 4, snow: 1, mat: 'metal', smooth: true });
    for (const sx of [-R, R]) b.cyl(0.06, 0.1, 1.6, 6, pipe, { x: sx, snow: 0, mat: 'metal' });
    const m = 27, L = Math.PI * R + 2.4;
    for (let j = 0; j < m; j++) {
      const u = (j / (m - 1)) * L - 1.2, k = i * m + j, accent = k % 9 === 4;
      const [lx, ly] = u < 0 ? [R, 1.5 + u] : u > Math.PI * R ? [-R, 1.5 - (u - Math.PI * R)] : [Math.cos(u / R) * R, 1.5 + Math.sin(u / R) * R];
      b.bulb(lx * 1.02, ly + 0.05, j % 2 ? 0.07 : -0.07, accent ? BULBS[k % 18 === 4 ? 0 : 1] : WARM_BULBS[k % 3], accent ? 0.5 : 0.56, 0.22, (k * 0.381) % 1);
    }
    if (i % 3 === 1) b.pool(0, 0, 3, C.candle, 0.16);
    b.pop();
  }
  const a = curve.getPointAt(0), t = curve.getTangentAt(0), ry = Math.atan2(-t.x, -t.z);
  b.push(a.x, 0, a.z, ry);
  b.box(8.1, 1.95, 0.2, 0x5a4030, { y: 4.64, z: 0.08, mat: 'wood' });
  b.sign('zilker-trail', 7.6, 1.7, (g, w, h) => {
    g.fillStyle = '#1c4632'; g.beginPath(); g.roundRect(3, 3, w - 6, h - 6, 18); g.fill();
    g.strokeStyle = '#c99a4c'; g.lineWidth = 4; g.stroke();
    g.fillStyle = '#ead9b4'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'Trail of Lights', w / 2, h * 0.54, w * 0.86, 52, FONT_DISPLAY);
  }, { y: 4.75, z: 0.2, glow: 0.3 });
  for (const s of [-1, 1]) b.cyl(0.14, 0.17, 6.7, 8, C.wood, { x: s * 4.15, z: 0.05, snow: 0, smooth: true }).cone(0.24, 0.24, 8, C.wood, { x: s * 4.15, y: 6.7, z: 0.05 });
  for (const s of [-2, 2]) b.rod([s, 6.6, 0.15], [s, 7, 0.9], 0.04, C.ink, { snow: 0, sides: 4 }).cone(0.36, 0.32, 9, 0x1f3a30, { x: s, y: 6.7, z: 1, mat: 'metal' }).bulb(s, 6.7, 1, C.candle, 0.9, 0);
  flood(b, 0, 5, 2, 3.4, C.candle, 0.6);
  b.pop();
  const mid = curve.getPointAt(0.5), e = curve.getPointAt(1);
  ctx.solid(mid.x, mid.z, 7, a.distanceTo(e), 5, ry);
}

function cocoaStand(b: Builder, x: number, z: number, ry: number) {
  const board = 0x86302c, post = 0x7a6248, cream = 0xcabd9f;
  b.push(x, 0, z, ry);
  // plank deck, clapboard counter, open front with a warm back wall and shelves
  b.box(6, 0.4, 4.4, C.wood).box(5.4, 1.7, 3.6, board, { y: 0.4, mat: 'siding' }).box(5.8, 0.16, 1.2, 0x9a7048, { y: 2.1, z: 1.7, snow: 0.2, mat: 'wood' });
  b.box(5.4, 2.1, 0.25, 0xffb868, { y: 2.1, z: -1.65, glow: 0.27 });
  for (const y of [2.75, 3.4]) { b.box(4.8, 0.08, 0.4, 0x5a4030, { y, z: -1.35, snow: 0 }); for (let i = 0; i < 8; i++) b.cyl(0.13, 0.12, 0.28, 7, [cream, board, 0x3d5a50, 0xa88a50][(i * 3 + (y > 3 ? 1 : 0)) % 4], { x: -2 + i * 0.57, y: y + 0.08, z: -1.35, snow: 0 }); }
  for (const sx of [-2.55, 2.55]) b.box(0.24, 2.2, 0.24, post, { x: sx, y: 2.1, z: 1.6, snow: 0, mat: 'wood' }).box(0.2, 2.1, 3.4, board, { x: sx * 1.02, y: 2.1, snow: 0, mat: 'siding' });
  b.box(6.2, 0.22, 4.4, 0x5a4030, { y: 4.25, mat: 'wood' }).box(6.4, 0.1, 4.6, 0x6d7378, { y: 4.47, mat: 'metal' });
  // canvas awning
  for (let i = 0; i < 8; i++) b.box(0.775, 0.06, 1.7, i % 4 === 1 ? cream : board, { x: -2.71 + i * 0.775, y: 3.78, z: 2.65, rx: 0.42, snow: 0.6, mat: 'cloth' });
  // mugs and a kettle on the counter
  for (const [mx, col] of [[-1.9, cream], [-1.2, board], [1.7, 0x3d5a50]] as const) b.cyl(0.2, 0.17, 0.36, 10, col, { x: mx, y: 2.26, z: 1.95, snow: 0, smooth: true });
  b.sphere(0.4, 0x8d9398, { x: 0.5, y: 2.64, z: 1.6, snow: 0, smooth: true, mat: 'metal' }).cyl(0.06, 0.06, 0.3, 6, C.ink, { x: 0.5, y: 2.98, z: 1.6, snow: 0 });
  // the giant enamel mug on the roof, floodlit from the deck rail
  b.push(0, 4.57, 0, -0.5);
  b.cyl(1.35, 1.12, 2, 24, 0xb8302e, { snow: 0, smooth: true, mat: 'gloss' }).cyl(1.39, 1.37, 0.16, 24, 0xe2d8c2, { y: 0.9, snow: 0, smooth: true }).torus(1.33, 0.06, 0xe2d8c2, { y: 2, rx: Math.PI / 2, segs: 26, snow: 0.6, smooth: true }).cyl(1.24, 1.24, 0.05, 20, 0x3b2218, { y: 1.93, snow: 0.15 });
  b.torus(0.62, 0.16, 0xb8302e, { x: 1.5, y: 1.05, segs: 16, sides: 8, snow: 0.6, smooth: true, mat: 'gloss' });
  for (const [mx, mz, r] of [[-0.35, 0.25, 0.4], [0.4, -0.1, 0.45], [0.05, 0.55, 0.32]]) b.cyl(r * 0.8, r * 0.85, r * 1.1, 10, 0xe6dfd0, { x: mx, y: 1.95, z: mz, rz: mx * 0.4, smooth: true });
  b.rod([-0.6, 1.6, -0.4], [-1.05, 3.5, -0.7], 0.1, 0xd8cdb4, { snow: 0, sides: 7, smooth: true }); flood(b, 1, 2, 3, 3, C.candle, 2); b.pop();
  b.sign('zilker-cocoa', 4.4, 1.15, (g, w, h) => {
    g.fillStyle = '#d9c9a4'; g.beginPath(); g.roundRect(2, 2, w - 4, h - 4, 12); g.fill();
    g.fillStyle = '#7a1c22'; g.textAlign = 'center'; g.textBaseline = 'middle'; fitText(g, 'HOT COCOA', w / 2, h * 0.55, w * 0.88, 40, FONT_SIGN, '800');
  }, { y: 0.65, z: 1.82, glow: 0.3 });
  b.lights([-3.1, 4.2, 2.25], [3.1, 4.2, 2.25], WARM_BULBS, { gap: 0.7, size: 0.5, twinkle: 0.25 });
  b.halo(0, 3, 1.4, C.amber, 6, 0.16).pool(0, 3.6, 5, C.amber, 0.4).pop();
}

/** Checked blanket on the snow with a hamper, thermos and two mugs: someone is off spinning under the tree. */
function picnic(b: Builder, x: number, z: number, ry: number) {
  b.push(x, 0, z, ry);
  b.box(3.8, 0.1, 3, 0xb9ab8e, { snow: 0.3, y: 0.04, mat: 'cloth' });
  for (let i = 0; i < 4; i++) b.box(0.42, 0.02, 3.02, 0x7a2424, { x: -1.4 + i * 0.94, y: 0.14, snow: 0.3, mat: 'cloth' });
  for (let i = 0; i < 3; i++) b.box(3.82, 0.02, 0.42, 0x5c1a20, { z: -1 + i, y: 0.165, snow: 0.3, mat: 'cloth' });
  b.box(1.1, 0.62, 0.8, 0x9a7048, { x: -0.95, y: 0.18, z: -0.6, ry: 0.3, snow: 0.5, mat: 'wood' }).torus(0.42, 0.05, 0x8a5a3c, { x: -0.95, y: 0.8, z: -0.6, ry: 0.3, arc: Math.PI, segs: 8, sides: 4, snow: 0 });
  b.cyl(0.18, 0.2, 0.75, 8, C.teal, { x: 0.2, y: 0.18, z: -0.7, snow: 0 }).cyl(0.13, 0.15, 0.2, 8, C.cream, { x: 0.2, y: 0.93, z: -0.7, snow: 0 });
  for (const [mx, mz] of [[0.7, 0.3], [1.15, -0.15]]) b.cyl(0.15, 0.13, 0.26, 7, C.gold, { x: mx, y: 0.18, z: mz, snow: 0 });
  b.sphere(0.3, C.berry, { x: -0.6, y: 0.3, z: 0.75, sy: 0.6, smooth: true, detail: 0, mat: 'cloth' }).cyl(0.17, 0.2, 0.42, 8, 0xffb868, { x: 1.35, y: 0.18, z: 0.95, glow: 0.45, snow: 0 }).cone(0.24, 0.16, 8, C.ink, { x: 1.35, y: 0.6, z: 0.95 });
  b.halo(1.35, 0.6, 0.95, C.amber, 2.6, 0.24).pool(1, 0.6, 3.2, C.amber, 0.34).pop();
}

/** Wire-frame armadillo in a Santa hat, drawn entirely in light. */
function armadilloLights(b: Builder, x: number, z: number, ry: number, s: number) {
  b.push(x, 0, z, ry, s);
  const wire = 0x33383c;
  const trace = (pts: [number, number][], cols: readonly number[], size = 0.7) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const p: V3 = [pts[i][0], pts[i][1], 0], q: V3 = [pts[i + 1][0], pts[i + 1][1], 0];
      b.rod(p, q, 0.06, wire, { snow: 0, sides: 3 }).lights(p, q, cols, { gap: 0.42, size: size * 0.72, twinkle: 0.2 });
    }
  };
  const arc = (cx: number, cy: number, rx: number, ry2: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry2]; });
  const gold = [0xffc870], pink = [0xffe0b0], white = [0xfff2dc], red = [0xf03428];
  trace(arc(0, 1.5, 3, 2.5, Math.PI, 0, 11), gold);
  trace([[-3, 1.5], [-1.9, 1.05], [1.9, 1.05], [3, 1.5]], gold);
  for (const px of [-1.5, -0.5, 0.5, 1.5]) trace([[px, 1.1], [px * 1.12, 2.4], [px * 1.02, 1.5 + 2.5 * Math.sqrt(1 - (px / 3) ** 2)]], gold, 0.55);
  trace([[3, 1.7], [3.5, 2.6], [4.3, 2.5], [5.5, 1.35], [5.3, 1.05], [3, 1.3]], pink);
  trace([[-3, 1.6], [-4.2, 1.1], [-5.6, 0.9]], pink, 0.6);
  for (const px of [-1.9, 1.5]) trace([[px, 1.05], [px - 0.15, 0.15], [px + 0.65, 0.15], [px + 0.6, 1.05]], pink, 0.6);
  trace([[3.35, 2.75], [4.55, 2.5]], white, 0.95);
  trace([[3.4, 2.9], [3.35, 4.1], [2.5, 4.3]], red); trace([[3.35, 4.1], [4.45, 2.75]], red);
  b.bulb(2.4, 4.3, 0, 0xfff2dc, 1.3, 0.1).bulb(4.4, 2, 0.05, 0xfff2dc, 0.8, 0).bulb(5.5, 1.25, 0.05, 0xf03428, 1, 0.2);
  b.pool(0.5, 1.2, 4.6, C.amber, 0.22).pop();
}

/** The Yule log that started it all in 1965. */
function yuleFire(b: Builder, x: number, z: number) {
  b.push(x, 0, z);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283; b.sphere(0.5, 0x7d756a, { x: Math.cos(a) * 1.7, y: 0.18, z: Math.sin(a) * 1.7, detail: 0, sy: 0.7, sx: 0.8 + (i % 3) * 0.15, ry: a, mat: 'stone' }); }
  b.rod([-1.1, 0.4, 0.3], [1.1, 0.4, -0.2], 0.36, 0x3b2720, { sides: 9, snow: 0, mat: 'bark', smooth: true }).rod([-0.7, 0.75, -0.6], [0.6, 0.85, 0.6], 0.28, 0x4a2e22, { sides: 8, snow: 0, mat: 'bark', smooth: true });
  for (const [fx, fz, r, fh, c, rz] of [[0, 0, 0.34, 1.7, 0xff8428, 0.05], [0.34, 0.3, 0.22, 1.15, 0xffb648, -0.16], [-0.4, 0.2, 0.24, 1.3, 0xff7420, 0.14], [0.1, 0.42, 0.16, 0.8, 0xffdc90, 0.06], [-0.12, -0.32, 0.26, 1.45, 0xff9a34, -0.08]])
    b.cone(r, fh, 9, c, { x: fx, y: 0.75, z: fz, rz, glow: 0.42, flicker: 0.3 + Math.abs(rz) * 3, smooth: true }).sphere(r, c, { x: fx, y: 0.75, z: fz, sy: 0.9, glow: 0.42, flicker: 0.3 + Math.abs(rz) * 3, smooth: true, detail: 0 });
  b.halo(0, 1.4, 0.4, 0xffa04c, 5.5, 0.16).pool(0, 0, 7, 0xffc078, 0.45);
  for (const [a, col] of [[2.5, C.wood], [0.55, C.wood], [4.2, C.wood]] as const) {
    b.push(Math.cos(a) * 3.6, 0, Math.sin(a) * 3.6, -a + Math.PI / 2).box(2.6, 0.24, 0.8, col, { y: 0.62 });
    for (const sx of [-0.95, 0.95]) b.box(0.3, 0.62, 0.7, C.bark, { x: sx, snow: 0 }).box(0.34, 0.1, 0.74, C.bark, { x: sx, y: 0.54 });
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
  const gravel = 0x6e655c;
  b.mesh(flat(0.1, RAD + 1.2, 38, 4), 0x77706a, { x: tx, y: 0.06, z: tz, snow: 0.72 });
  b.mesh(flat(0.1, 5.4, 28, 2), gravel, { x: drop.x, y: 0.08, z: drop.z, snow: 0.56, mat: 'stone' }).mesh(flat(5, 5.5, 28, 1), C.limestone, { x: drop.x, y: 0.1, z: drop.z, snow: 0.5 });
  b.pool(drop.x, drop.z, 6, C.amber, 0.2);
  const path = (pts: [number, number][], w = 2.6) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    b.strip(c.getPoints(pts.length * 5).map((p): [number, number] => [p.x, p.z]), w, gravel, { y: 0.07, snow: 0.6 });
  };
  path([[-295.5, 257], [-289, 259.5], [-282, 258.5]]);
  path([[-304.8, 256.5], [-312, 260], [-321, 262.5]]);
  path([[-300, 259], [-301, 268], [-306, 277], [-309, 286]]);
  path([[-300, 219], [-300, 211.5]]);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283 + 0.2; if (Math.sin(a) > -0.8) luminaria(b, drop.x + Math.cos(a) * 6.3, drop.z + Math.sin(a) * 6.3, -a); }

  const tunnel: [number, number][] = [[-262, 283], [-266, 273], [-273, 264], [-283, 258.5]];
  path(tunnel, 4.6);
  lightTunnel(b, ctx, tunnel);

  cocoaStand(b, -330, 258, 0.5); ctx.solid(-330, 258, 6.4, 5, 7, 0.5);
  yuleFire(b, -320, 268);
  picnic(b, -284, 249.5, 0.25);
  armadilloLights(b, -342, 240, FACE_CAMERA, 1.15);

  // the Trail's row of themed trees: mostly warm white, one candy-cane red, one with the old five-colour lamps
  const themes = [[0xf23a2c, 0xfff0d8], WARM_BULBS, BULBS, WARM_BULBS, [0xffd9a0, 0x35a050, 0xffd9a0]];
  themes.forEach((c, i) => xmasTree(b, -269 + i * 6.4, 0, 250 + i * i * 0.55, 6 + (i % 2) * 1.1, { bulbs: c, size: 0.5 }));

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
