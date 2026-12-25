import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { bulbMaterial } from '../../kit/materials';
import { BEND_PARS, FOG_PARS, patchMaterial, worldUniforms } from '../../kit/shaders';
import { FONT_SIGN } from '../../kit/signs';
import { BULBS, C } from '../../core/palette';
import { clamp, makeRng, smooth } from '../../core/rng';
import { ROADS, type V2 } from '../layout';
import { BRIDGES, deckY, type Bridge } from './bridges';
import type { WorldCtx } from '../types';

/* ------------ models: face +x. Pure white parts take each car's own paint colour. ------------ */
const PAINT = 0xffffff, GLASS = 0x2a2c5c, TYRE = 0x17162c, HEAD = 0xffe9bd, TAIL = 0xff2f2a;
const wheels = (b: Builder, xs: number[], r = 0.46, hw = 0.98) => { for (const x of xs) for (const s of [-1, 1]) b.cyl(r, r, 0.28, 9, TYRE, { x, y: r, z: s * hw + (s > 0 ? -0.24 : -0.04), rx: Math.PI / 2, snow: 0 }).cyl(r * 0.5, r * 0.5, 0.06, 7, 0xb9bde0, { x, y: r, z: s * hw + (s > 0 ? 0.03 : -0.08), rx: Math.PI / 2, snow: 0 }); };
const lampsOn = (b: Builder, xf: number, xr: number, y: number, w: number) => { for (const s of [-1, 1]) b.box(0.12, 0.26, 0.42, HEAD, { x: xf, y, z: s * w, glow: 1 }).box(0.12, 0.26, 0.4, TAIL, { x: xr, y: y + 0.05, z: s * w, glow: 0.9 }); };
/** Tree netted and strapped on its side, tip trailing. */
const roofTree = (b: Builder, y: number, x: number) => {
  for (let i = 0; i < 3; i++) b.cone(0.82 - i * 0.16, 1.7, 8, i % 2 ? 0x3fae78 : 0x2c8a5e, { x: x + 0.9 - i * 1.05, y: y + 0.55, rz: Math.PI / 2, snow: 0.45, glow: 0.12 });
  b.cyl(0.13, 0.13, 0.7, 6, C.bark, { x: x + 1.5, y: y + 0.55, rz: Math.PI / 2, snow: 0 }).torus(0.68, 0.05, C.red, { x: x + 0.35, y: y + 0.52, ry: Math.PI / 2, segs: 10, sides: 4, snow: 0 }).torus(0.5, 0.05, C.red, { x: x - 0.75, y: y + 0.52, ry: Math.PI / 2, segs: 10, sides: 4, snow: 0 });
};
function sedan(b: Builder, tree: boolean) {
  b.box(4.4, 0.62, 2.0, PAINT, { y: 0.42, snow: 0.35, glow: 0.17 }).box(4.1, 0.28, 1.84, PAINT, { y: 1.02, snow: 0.5, glow: 0.17 });
  b.loft([[-1.75, 1.3, 0.88], [1.0, 1.3, 0.88], [1.0, 1.3, -0.88], [-1.75, 1.3, -0.88]], [[-1.25, 2.0, 0.72], [0.35, 2.0, 0.72], [0.35, 2.0, -0.72], [-1.25, 2.0, -0.72]], GLASS, { snow: 0, glow: 0.04 });
  b.box(1.75, 0.14, 1.5, PAINT, { x: -0.45, y: 1.98, snow: 1, glow: 0.17 }).box(0.16, 0.24, 2.04, 0x3c3a66, { x: 2.18, y: 0.4, snow: 0 }).box(0.16, 0.24, 2.04, 0x3c3a66, { x: -2.18, y: 0.4, snow: 0 });
  wheels(b, [-1.38, 1.38]); lampsOn(b, 2.19, -2.19, 0.78, 0.68);
  if (tree) roofTree(b, 2.15, -0.45);
  else { b.torus(0.32, 0.09, 0x2c8a5e, { x: 2.3, y: 0.85, ry: Math.PI / 2, segs: 10, sides: 4, snow: 0 }).sphere(0.1, C.red, { x: 2.36, y: 0.55, detail: 0, snow: 0 }); }
}
function pickup(b: Builder) {
  b.box(5.2, 0.6, 2.1, PAINT, { y: 0.55, snow: 0.2, glow: 0.17 }).box(1.5, 0.42, 1.95, PAINT, { x: 1.75, y: 1.12, snow: 0.8, glow: 0.17 }).box(1.7, 0.45, 2.04, PAINT, { x: 0.15, y: 1.12, snow: 0, glow: 0.17 });
  b.loft([[-0.7, 1.55, 0.95], [1.1, 1.55, 0.95], [1.1, 1.55, -0.95], [-0.7, 1.55, -0.95]], [[-0.6, 2.3, 0.8], [0.6, 2.3, 0.8], [0.6, 2.3, -0.8], [-0.6, 2.3, -0.8]], GLASS, { snow: 0, glow: 0.04 });
  b.box(1.4, 0.14, 1.75, PAINT, { y: 2.28, snow: 1, glow: 0.17 });
  for (const s of [-1, 1]) b.box(1.95, 0.5, 0.14, PAINT, { x: -1.65, y: 1.12, z: s * 0.98, snow: 0.9, glow: 0.17 });
  b.box(0.14, 0.5, 2.0, PAINT, { x: -2.56, y: 1.12, snow: 0.9, glow: 0.17 });
  wheels(b, [-1.65, 1.7], 0.52, 1.03); lampsOn(b, 2.6, -2.62, 0.98, 0.76);
  // bed full of tree and presents
  for (let i = 0; i < 3; i++) b.cone(0.85 - i * 0.17, 1.7, 8, i % 2 ? 0x3fae78 : 0x2c8a5e, { x: -0.7 - i * 0.95, y: 1.75 + i * 0.12, rz: Math.PI / 2 - 0.12, snow: 0.45, glow: 0.12 });
  b.box(0.6, 0.6, 0.6, C.red, { x: -1.1, y: 1.15, z: -0.62, snow: 0.2 }).box(0.62, 0.61, 0.14, C.gold, { x: -1.1, y: 1.15, z: -0.62, snow: 0 }).box(0.5, 0.75, 0.5, C.teal, { x: -1.9, y: 1.15, z: 0.6, snow: 0.2 });
}
function bus(b: Builder) {
  b.box(9, 2.5, 2.3, PAINT, { y: 0.55, snow: 0.5, glow: 0.17 }).box(8.4, 0.3, 1.9, 0xdcdcf2, { y: 3.05 }).box(9.04, 0.32, 2.34, C.gold, { y: 1.15, snow: 0 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.box(1.16, 0.95, 0.06, i % 3 === 1 ? 0xffcf8a : 0xffbe6a, { x: -3.55 + i * 1.36, y: 1.65, z: s * 1.16, glow: 0.42 });
  b.box(0.06, 1.2, 2.0, GLASS, { x: 4.51, y: 1.45, snow: 0, glow: 0.05 }).box(0.08, 0.34, 1.7, 0xffb648, { x: 4.52, y: 2.68, glow: 0.75 });
  wheels(b, [-2.9, 2.9], 0.55, 1.13); lampsOn(b, 4.52, -4.52, 0.8, 0.85);
  b.torus(0.4, 0.11, 0x2c8a5e, { x: 4.62, y: 1.15, ry: Math.PI / 2, segs: 10, sides: 4, snow: 0 });
  for (let i = 0; i < 14; i++) for (const s of [-1, 1]) b.sphere(0.09, BULBS[i % 5], { x: -4.2 + i * 0.645, y: 3.02, z: s * 1.18, detail: 0, glow: 1 });
}

/* ------------ routes ------------ */
interface Route { x: Float32Array; z: Float32Array; y: Float32Array; n: number; len: number; loop: boolean; cars: number; speed: number; bus?: number }
const STEP = 2;
const heightAt = (x: number, z: number) => { let y = 0.02; for (const b of Object.values(BRIDGES) as Bridge[]) if (Math.abs(x - b.x) < b.w / 2) y = Math.max(y, deckY(b, z) + 0.02); return y; };
function route(pts: V2[], loop: boolean, cars: number, speed: number, buses = 0): Route {
  const src = loop ? [...pts, pts[0]] : pts, xs: number[] = [], zs: number[] = [];
  for (let i = 0; i < src.length - 1; i++) {
    const [ax, az] = src[i], [bx, bz] = src[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / STEP));
    for (let k = 0; k < n; k++) { xs.push(ax + ((bx - ax) * k) / n); zs.push(az + ((bz - az) * k) / n); }
  }
  // relax the corners so nobody turns on the spot
  for (let pass = 0; pass < 5; pass++) for (let i = 1; i < xs.length - 1; i++) { xs[i] = (xs[i - 1] + 2 * xs[i] + xs[i + 1]) / 4; zs[i] = (zs[i - 1] + 2 * zs[i] + zs[i + 1]) / 4; }
  return { x: Float32Array.from(xs), z: Float32Array.from(zs), y: Float32Array.from(xs, (x, i) => heightAt(x, zs[i])), n: xs.length, len: xs.length * STEP, loop, cars, speed, bus: buses };
}
/** A road's centreline shifted to the right-hand lane. */
function lane(id: string, off: number, back: boolean): V2[] {
  const r = ROADS.find((q) => q.id === id)!, p = back ? [...r.pts].reverse() : r.pts;
  return p.map(([x, z], i): V2 => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [x - ((b[1] - a[1]) / l) * off, z + ((b[0] - a[0]) / l) * off];
  });
}
function routes(): Route[] {
  const out = [
    // Congress: up to the Capitol gates, round, and back over the bridge
    route([[5.5, 184], [3.9, 170], [3.9, 110], [5.55, 94], [5.55, -98], [3, -107], [-3, -107], [-5.55, -98], [-5.55, 94], [-3.9, 110], [-3.9, 170], [-5.5, 184], [-3, 191], [3, 191]], true, 11, 8.5, 1),
  ];
  for (const back of [false, true]) {
    out.push(route(lane('i35', 4.6, back), false, 6, 19), route(lane('i35', 8.7, back), false, 6, 15, 1));
    out.push(route(lane('cesar', 2.5, back), false, 7, 11, 1), route(lane('lamar', 2.5, back), false, 5, 11, back ? 1 : 0));
  }
  return out;
}

/** Changeable message sign over the highway. */
function gantry(ctx: WorldCtx) {
  const b = new Builder(), x = 152, z = 66;
  for (const s of [-1, 1]) b.cyl(0.3, 0.42, 10.5, 8, 0x6c6a9a, { x: x + s * 14.4, z, snow: 0 }).box(1.4, 0.5, 1.4, 0x8f8db4, { x: x + s * 14.4, z });
  for (const [y, dz] of [[9.2, -0.4], [9.2, 0.4], [10.3, 0]] as const) b.rod([x - 14.4, y, z + dz], [x, y, z + dz], 0.12, 0x6c6a9a).rod([x, y, z + dz], [x + 14.4, y, z + dz], 0.12, 0x6c6a9a);
  for (let i = -9; i < 9; i++) b.rod([x + i * 1.6, 9.2, z + 0.4], [x + (i + 1) * 1.6, 10.3, z], 0.06, 0x6c6a9a, { sides: 4, snow: 0 });
  b.box(12.6, 4.2, 0.6, 0x1c1a38, { x: x + 6.6, y: 7.6, z: z + 0.8 });
  b.sign('i35-dms', 12, 3.7, (g, w, h) => {
    g.fillStyle = '#0d0b20'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffb13d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.27}px "${FONT_SIGN}"`;
    ['NAUGHTY LIST AHEAD', 'USE YER BLINKER', 'NICE LIST KEEP RIGHT'].forEach((t, i) => g.fillText(t, w / 2, h * (0.2 + i * 0.305)));
    g.fillStyle = '#0d0b20'; // cut the letters into lamps
    for (let i = 0; i < w; i += 4) g.fillRect(i, 0, 1, h);
    for (let i = 0; i < h; i += 4) g.fillRect(0, i, w, 1);
  }, { x: x + 6.6, y: 7.85, z: z + 1.06, glow: 0.85 });
  b.box(6.4, 3.4, 0.4, 0x2a7a56, { x: x - 6.8, y: 7.9, z: z + 0.7 });
  b.sign('i35-guide', 6.1, 3.1, (g, w, h) => {
    g.fillStyle = '#1f6b4a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff1d6'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#fff1d6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.3}px "${FONT_SIGN}"`;
    g.fillText('North Pole', w / 2, h * 0.31); g.font = `600 ${h * 0.24}px "${FONT_SIGN}"`; g.fillText('3,800 MILES  ↑', w / 2, h * 0.68);
  }, { x: x - 6.8, y: 8.05, z: z + 0.92, glow: 0.4 });
  b.lights([x - 14.4, 10.5, z + 0.3], [x, 10.5, z + 0.3], BULBS, { gap: 0.9, sag: 0.25, size: 0.85 }).lights([x, 10.5, z + 0.3], [x + 14.4, 10.5, z + 0.3], BULBS, { gap: 0.9, sag: 0.25, size: 0.85 });
  ctx.add(b); ctx.solid(x, z, 30, 2, 12);
}

export default function traffic(ctx: WorldCtx) {
  gantry(ctx);
  const rng = makeRng(512), rs = routes();
  const models = [(b: Builder) => sedan(b, false), (b: Builder) => sedan(b, true), pickup, bus];
  interface Car { r: Route; s: number; kind: number; slot: number; half: number; k: number }
  const cars: Car[] = [], counts = [0, 0, 0, 0];
  for (const r of rs) for (let i = 0; i < r.cars; i++) {
    const kind = i < (r.bus ?? 0) ? 3 : rng.pick([0, 0, 0, 1, 1, 2, 2]);
    cars.push({ r, s: ((i + rng.range(-0.28, 0.28)) / r.cars + 1) * r.len, kind, slot: counts[kind]++, half: kind === 3 ? 4.5 : 2.3, k: cars.length });
  }

  const mat = patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), { fx: true, cut: false, key: 'car' });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    base.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `vColor = color;
      #ifdef USE_INSTANCING_COLOR
        if (color.r + color.g + color.b > 2.98) vColor.rgb = instanceColor.rgb;
      #endif`);
  };
  const paints = [0xd8323c, 0x2f9c95, 0xf0e2c4, 0x7fa3d1, 0xe9b44c, 0xc9d6df, 0x9e1b32, 0x4b63b8, 0x86b06b, 0xe38fa3], col = new THREE.Color();
  const meshes = models.map((make, kind) => {
    const b = new Builder(); make(b);
    const g = (b.build({ actor: true }).children[0] as THREE.Mesh).geometry, m = new THREE.InstancedMesh(g, mat, counts[kind]);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true;
    ctx.root.add(m);
    return m;
  });
  for (const c of cars) meshes[c.kind].setColorAt(c.slot, col.setHex(c.kind === 3 ? 0xc92f3a : rng.pick(paints)));

  // light thrown on the road (instanced) and the glint of each lamp (points)
  const quad = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const beams = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
    uniforms: worldUniforms(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `${BEND_PARS} varying vec2 vUv; varying float vFogD;
      void main(){ vUv = uv; vec4 mv = viewMatrix * bendWorld(instanceMatrix * vec4(position, 1.0)); vFogD = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `${FOG_PARS} uniform float uGlow; varying vec2 vUv;
      void main(){
        float x = vUv.x, y = (vUv.y - 0.5) * 2.0;
        float head = smoothstep(0.56, 0.66, x) * pow(1.0 - clamp((x - 0.60) / 0.40, 0.0, 1.0), 1.3) * smoothstep(1.0, 0.0, abs(y) / (0.35 + (x - 0.55) * 1.3));
        float tail = smoothstep(0.42, 0.36, x) * smoothstep(0.24, 0.38, x) * smoothstep(0.55, 0.0, abs(y));
        gl_FragColor = vec4((vec3(1.0, 0.78, 0.45) * head * 0.62 + vec3(1.0, 0.10, 0.08) * tail * 0.42) * uGlow * (1.0 - cityFog()), 1.0);
      }`,
  }), cars.length);
  beams.instanceMatrix.setUsage(THREE.DynamicDrawUsage); beams.frustumCulled = false; beams.renderOrder = 2;
  ctx.root.add(beams);
  const lampPos = new Float32Array(cars.length * 4 * 3), lampCol = new Float32Array(cars.length * 4 * 4), lampInfo = new Float32Array(cars.length * 4 * 2);
  for (let i = 0; i < cars.length * 4; i++) { const front = i % 4 < 2; col.setHex(front ? 0xffd9a0 : 0xff2a20).multiplyScalar(front ? 0.5 : 0.55); lampCol.set([col.r, col.g, col.b, 0], i * 4); lampInfo.set([front ? 1.5 : 1.2, 0], i * 2); }
  const lg = new THREE.BufferGeometry(), lp = new THREE.BufferAttribute(lampPos, 3).setUsage(THREE.DynamicDrawUsage);
  lg.setAttribute('position', lp); lg.setAttribute('aCol', new THREE.BufferAttribute(lampCol, 4)); lg.setAttribute('aInfo', new THREE.BufferAttribute(lampInfo, 2));
  const glints = new THREE.Points(lg, bulbMaterial); glints.frustumCulled = false; glints.renderOrder = 4;
  ctx.root.add(glints);

  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3();
  const at = (a: Float32Array, r: Route, s: number) => {
    const u = s / STEP, i = Math.floor(u), f = u - i, n = r.n, j = r.loop ? ((i % n) + n) % n : clamp(i, 0, n - 1), k = r.loop ? (j + 1) % n : Math.min(j + 1, n - 1);
    return a[j] + (a[k] - a[j]) * f;
  };
  ctx.onFrame((f) => {
    for (const c of cars) {
      const { r } = c, h = c.half * 0.62;
      c.s = (c.s + r.speed * f.dt) % r.len;
      const x0 = at(r.x, r, c.s - h), z0 = at(r.z, r, c.s - h), y0 = at(r.y, r, c.s - h), x1 = at(r.x, r, c.s + h), z1 = at(r.z, r, c.s + h), y1 = at(r.y, r, c.s + h);
      E.set(0, Math.atan2(z0 - z1, x1 - x0), Math.atan2(y1 - y0, Math.hypot(x1 - x0, z1 - z0) || 1));
      const grow = r.loop ? 1 : smooth(2, 26, Math.min(c.s, r.len - c.s)); // slip in and out beyond the horizon
      P.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); Q.setFromEuler(E);
      meshes[c.kind].setMatrixAt(c.slot, M.compose(P, Q, S.setScalar(Math.max(0.001, grow))));
      for (let i = 0; i < 4; i++) { V.set(i < 2 ? c.half : -c.half, 0.95, i % 2 ? 0.68 : -0.68).applyMatrix4(M); lampPos.set([V.x, V.y, V.z], (c.k * 4 + i) * 3); }
      P.y += 0.1; beams.setMatrixAt(c.k, M.compose(P, Q, S.set((c.half + 7) * grow + 0.001, 1, 2.6 * grow + 0.001)));
    }
    for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    beams.instanceMatrix.needsUpdate = true; lp.needsUpdate = true;
  });
}
