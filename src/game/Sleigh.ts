import * as THREE from 'three';
import { Builder, type Color, type P } from '../kit/Builder';
import { actorMaterial } from '../kit/materials';
import { BEND_PARS, FOG_PARS, patchMaterial, worldUniforms } from '../kit/shaders';
import { C, WARM_BULBS } from '../core/palette';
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
const mix = (() => { const a = new THREE.Color(), b = new THREE.Color(); return (p: number, q: number, t: number) => a.setHex(p).lerp(b.setHex(q), clamp(t, 0, 1)).getHex(); })();
/* cloth, hide and horn */
const COAT = 0x98806a, COAT_DARK = 0x64503f, PALE = 0xd6cab8, HORN = 0x9c8362, HORN_TIP = 0xe6d8bc, SKIN = 0xd09a7c, RUDDY = 0xb9604e, FUR = 0xe9e2d6, FUR_SHADE = 0xa9a29a, HAIR = 0xded9d0, HAIR_SHADE = 0x9d9a98;
const SUIT = 0xa3161f, SUIT_DARK = 0x740e17, LEATHER = 0x2b1a14, BLACK = 0x15131a;
/* the sleigh */
const LACQUER = 0xa5101b, LACQUER_DARK = 0x4a070d, BRASS = 0xa9793a, WOODEN = 0x4a2c1d;

/* ------------------------------------------------------------------ light carried by the sleigh */

/** Lantern on its crook, coach lamps on the dash, the leader's nose: world position, then colour times strength. */
const lamps = { uLampP: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] }, uLampC: { value: [new THREE.Vector3(2.5, 1.28, 0.46), new THREE.Vector3(1.25, 0.68, 0.28), new THREE.Vector3(0.95, 0.05, 0.02)] } };

/**
 * The actor surface, truly lit by the sleigh's own lamps: warm light falls off across Santa, the sack and the nearest
 * reindeer, brass and lacquer catch it, and the moon draws a thin cool edge so the team stands out from dark streets.
 */
const crewMaterial = patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), { fx: true, cut: false, actor: true, key: 'crew' });
{
  const base = crewMaterial.onBeforeCompile;
  crewMaterial.onBeforeCompile = (sh, r) => {
    base.call(crewMaterial, sh, r);
    Object.assign(sh.uniforms, lamps);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLampP[3]; uniform vec3 uLampC[3];')
      // fur and wool are too fine for relief at this size, and lacquer should look red before it looks shiny
      .replace('if (kitH != 0.0)', 'if (kitH != 0.0 && sid != 11 && sid != 12)').replace('* gloss * 1.6;', '* gloss * (sid == 8 ? 0.65 : 1.5);')
      // the light that brightens the streets hangs under the sleigh: keep it off the crew, who have lamps of their own
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getPointLightInfo( pointLight, geometryPosition, directLight );', 'getPointLightInfo( pointLight, geometryPosition, directLight ); directLight.color *= UNROLLED_LOOP_INDEX == 0 ? 0.05 : 0.5;'))
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        {
          vec3 nW = inverseTransformDirection(normal, viewMatrix), eye = normalize(cameraPosition - vWPos), shine = vec3(0.0);
          for (int i = 0; i < 3; i++) {
            vec3 d = uLampP[i] - vWPos; float r2 = dot(d, d); d *= inversesqrt(r2 + 1e-4);
            vec3 e = uLampC[i] / (0.7 + r2 * 0.34);
            reflectedLight.directDiffuse += diffuseColor.rgb * e * clamp(dot(nW, d) * 0.72 + 0.28, 0.0, 1.0);
            shine += e * pow(max(0.0, dot(nW, normalize(d + eye))), 26.0);
          }
          const vec3 moonD = vec3(-0.62, 0.757, -0.207);
          vec3 nS = inverseTransformDirection(nonPerturbedNormal, viewMatrix); // the outline follows the form, not the nap of the cloth
          float edge = pow(1.0 - clamp(dot(nS, eye), 0.0, 1.0), 2.6) * smoothstep(-0.45, 0.6, dot(nS, moonD));
          reflectedLight.directDiffuse += (diffuseColor.rgb * 1.1 + 0.09) * vec3(0.55, 0.72, 1.05) * edge * 1.35;
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(0.62, 0.70, 0.86) * clamp(dot(nW, moonD) * 0.7 + 0.3, 0.0, 1.0) * 0.55; // up here nothing stands between them and the moon
          shine += vec3(0.5, 0.65, 0.9) * pow(max(0.0, dot(nW, normalize(moonD + eye))), 40.0) * 0.8;
          reflectedLight.directDiffuse += shine * (sid == 6 ? diffuseColor.rgb * 3.4 : vec3(sid == 8 ? 0.16 : 0.0));
        }`);
  };
}

/* ------------------------------------------------------------------ modelling helpers */

/** Builder for the crew: nothing lights itself, nothing collects snow unless asked. */
class Craft extends Builder {
  override mesh(g: THREE.BufferGeometry, color: Color, p: P = {}): this {
    return super.mesh(g, color, { ...p, snow: p.snow ?? 0, mat: p.mat ?? 'plain' });
  }
  /** Low-cost ellipsoid. */
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, color: Color, p: P & { w?: number; h?: number } = {}): this {
    return this.mesh(ballGeo(p.w ?? 8, p.h ?? 6), color, { smooth: true, ...p, x, y, z, sx: rx, sy: ry, sz: rz });
  }
  tube(t: Tube, color: Color, p: P & { ruffle?: (x: number, y: number, z: number) => number } = {}): this {
    return this.mesh(ruffle(grid(t.rings.map((_, i) => ringPoints(t, i, 0, 0, TAU, t.sides)), true), p.ruffle), color, { smooth: true, ...p });
  }
  /** A strip of cloth or leather lying on a tube's surface: ring range a..b, angle range from..to (0 = top, + = right). */
  wrap(t: Tube, a: number, b: number, from: number, to: number, off: number, color: Color, p: P & { ruffle?: (x: number, y: number, z: number) => number } = {}): this {
    const nt = Math.max(1, Math.ceil(b - a)), full = to - from > TAU - 0.01;
    const na = Math.max(2, Math.ceil(((to - from) / TAU) * t.sides * 1.5)), rows: THREE.Vector3[][] = [];
    for (let i = 0; i <= nt; i++) rows.push(ringPoints(t, lerp(a, b, i / nt), off, from, to, na));
    return this.mesh(ruffle(grid(rows, full), p.ruffle), color, { smooth: true, ...p });
  }
  /** Round wire through points. */
  wire(pts: V3[], r: number, segs: number, color: Color, p: P & { closed?: boolean; sides?: number } = {}): this {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), !!p.closed);
    return this.mesh(new THREE.TubeGeometry(curve, segs, r, p.sides ?? 5, !!p.closed), color, { smooth: true, ...p });
  }
  /** Tapering limb through points: x, y, z, radius. For tines, locks of hair, fingers. */
  taper(pts: [number, number, number, number][], sides: number, color: Color, p: P = {}): this {
    return this.tube({ rings: pts.map(([x, y, z, r]) => [x, y, z, r, r]), sides, up: new THREE.Vector3(0.31, 0.2, 0.93) }, color, p);
  }
  /** Roll of thick fur, lumpy so its outline is never a clean circle. */
  furRoll(r: number, thick: number, segs: number, p: P = {}): this {
    return this.mesh(ruffle(new THREE.TorusGeometry(r, thick, 6, segs), tufts(thick * 0.34, 11 / (r + thick))), (x, y, z) => mix(FUR_SHADE, FUR, 0.62 + tufts(0.5, 11 / (r + thick))(x, y, z)), { smooth: true, mat: 'fur', ...p });
  }
  /** Parcel in paper, tied with ribbon. */
  gift(x: number, y: number, z: number, w: number, h: number, d: number, paper: number, ribbon: number, rx = 0, ry = 0, rz = 0): this {
    this.pushR(x, y, z, rx, ry, rz);
    this.box(w, h, d, paper, { mat: 'cloth' });
    this.box(w * 0.11, h + 0.02, d + 0.02, ribbon).box(w + 0.02, h + 0.02, d * 0.11, ribbon);
    for (const s of [-1, 1]) this.mesh(ballGeo(5, 3), ribbon, { x: s * w * 0.13, y: h + 0.04, sx: w * 0.15, sy: 0.05, sz: 0.07, rz: s * 0.5, smooth: true });
    return this.pop();
  }
  /** Build without shadows. Actors never cast (the game draws a blob) and never fall into a tower's shade. */
  finish(): THREE.Group {
    const g = this.build({ actor: true, castShadow: false });
    g.children.forEach((o) => { o.receiveShadow = false; o.frustumCulled = false; if ((o as THREE.Mesh).material === actorMaterial) (o as THREE.Mesh).material = crewMaterial; });
    return g;
  }
}

/** Smooth lumps as a function of place, for fur, folds and locks. */
const tufts = (amp: number, f: number) => (x: number, y: number, z: number) => amp * (Math.sin(x * f + z * f * 0.7) * Math.cos(z * f * 1.1 - y * f * 0.6) * 0.6 + Math.sin(y * f * 1.7 + x * f * 1.3 + 1.7) * 0.4);
/** Push a skin in and out along its normals. */
function ruffle(g: THREE.BufferGeometry, by?: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  if (!by) return g;
  const p = g.attributes.position as THREE.BufferAttribute, n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = by(x, y, z); p.setXYZ(i, x + n.getX(i) * k, y + n.getY(i) * k, z + n.getZ(i) * k); }
  if (!(g instanceof THREE.TorusGeometry)) g.computeVertexNormals();
  return g;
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
const rim = (k: number) => (k > 0 ? lerp(0.4, 1.42, smooth(0.05, 1, k)) : lerp(0.4, 1.2, smooth(0.3, 1, -k)));
/** Lacquered shell as a surface: u goes round the plan (0 = back, .25 = right, .5 = front), v goes up. */
function hull(u: number, v: number, inset = 0): THREE.Vector3 {
  const a = u * TAU, x0 = pw(Math.sin(a), 0.66), k = pw(Math.cos(a), 0.66);
  const belly = 0.66 + 0.40 * Math.sin(Math.min(1, v * 1.3) * Math.PI * 0.5) + 0.07 * v * v;
  const rake = k > 0 ? 0.62 : 0.85;
  return new THREE.Vector3(x0 * (1.2 * belly - inset), lerp(-0.62, rim(k), v), k * (1.6 * (0.84 + 0.16 * belly) - inset + rake * v * v * Math.abs(k)));
}
/** Coach lamps sit either side of the dash. */
const COACH: V3 = [1.12, 1.0, -1.72];

function buildSleigh(): THREE.Group {
  const b = new Craft(), N = 32;
  const row = (v: number, inset = 0) => Array.from({ length: N }, (_, i) => hull(i / N, v, inset));
  const loop = (v: number, out: number) => row(v, -out).map((p) => p.toArray() as V3);
  // outside: near-black keel, deep red varnish above, darkening towards the bottom as old lacquer does
  b.mesh(grid([row(0), row(0.12), row(0.26)], true), LACQUER_DARK, { smooth: true, mat: 'gloss' });
  b.mesh(grid([row(0.26), row(0.42), row(0.58), row(0.74), row(0.88), row(1)], true), (_, y, z) => mix(LACQUER_DARK, LACQUER, 0.3 + smooth(-0.45, 0.1 + Math.abs(z) * 0.25, y)), { smooth: true, mat: 'gloss' });
  // inside: bare boards and a buttoned bench
  b.mesh(grid([row(1, 0.05), row(0.62, 0.08), row(0.3, 0.1), Array.from({ length: N }, () => new THREE.Vector3(0, -0.2, 0))], true), 0x3b2217, { smooth: true, mat: 'wood' });
  b.box(1.86, 0.3, 1.0, 0x23362c, { y: 0.02, z: -0.1, mat: 'cloth' });
  for (let i = 0; i < 5; i++) b.ball(-0.76 + i * 0.38, 0.72, 0.5, 0.22, 0.56, 0.13, 0x263c30, { mat: 'cloth', w: 6, h: 4 });
  b.wire([[-0.98, 1.2, 0.52], [-0.5, 1.34, 0.56], [0, 1.38, 0.57], [0.5, 1.34, 0.56], [0.98, 1.2, 0.52]], 0.055, 6, WOODEN, { mat: 'wood', sides: 5 });
  // rim: a turned wooden rail with a fine brass bead beneath it; more beads frame the side panels
  b.wire(loop(1, 0), 0.06, 36, WOODEN, { closed: true, sides: 4, mat: 'gloss' });
  b.wire(loop(0.93, 0.022), 0.022, 30, BRASS, { closed: true, sides: 3, mat: 'metal' });
  b.wire(loop(0.27, 0.02), 0.03, 24, BRASS, { closed: true, sides: 3, mat: 'metal' });
  // rolled scrolls that finish the dash and the back rest
  for (const [u, r, w] of [[0.5, 0.15, 1.36], [0, 0.12, 1.46]] as const) {
    const p = hull(u, 1), z = p.z + (u ? -1 : 1) * 0.11;
    b.mesh(new THREE.CylinderGeometry(r, r, w, 12), LACQUER, { x: 0, y: p.y + 0.02, z, rz: Math.PI / 2, smooth: true, mat: 'gloss' });
    for (const s of [-1, 1]) b.torus(r * 0.86, 0.026, BRASS, { x: (s * w) / 2, y: p.y + 0.02, z, ry: Math.PI / 2, segs: 10, sides: 3, smooth: true, mat: 'metal' }).ball((s * w) / 2, p.y + 0.02, z, 0.045, 0.045, 0.045, BRASS, { w: 5, h: 3, mat: 'metal' });
  }
  // runners: bent ash rails shod with worn brass, on turned posts with a cross-bar between each pair
  for (const s of [-1, 1]) {
    const x = s * 1.08, line: V3[] = [[x, -0.98, 2.62], [x, -1.16, 2.2], [x, -1.22, 1.2], [x, -1.22, -1.4], [x, -1.08, -2.3], [x, -0.66, -2.86], [x, -0.1, -2.98], [x, 0.26, -2.76], [x, 0.24, -2.5], [x, 0.06, -2.46]];
    b.wire(line, 0.066, 18, WOODEN, { sides: 4, mat: 'gloss' });
    b.wire(line.map(([a, y, z], i): V3 => [a, y - (i < 4 ? 0.075 : i < 6 ? 0.055 : 0), z - (i > 4 && i < 7 ? 0.07 : 0)]), 0.034, 18, BRASS, { sides: 3, mat: 'metal' });
    b.ball(x, 0.06, -2.46, 0.075, 0.075, 0.075, BRASS, { w: 5, h: 3, mat: 'metal' }).ball(x, -0.97, 2.66, 0.07, 0.07, 0.07, BRASS, { w: 5, h: 3, mat: 'metal' });
    for (const z of [-1.3, 0.05, 1.4]) {
      b.wire([[s * 0.74, -0.5, z], [s * 0.98, -0.66, z], [s * 0.9, -0.94, z], [x, -1.2, z]], 0.04, 4, BRASS, { sides: 3, mat: 'metal' });
      if (s > 0) b.rod([-0.92, -0.92, z], [0.92, -0.92, z], 0.04, WOODEN, { sides: 4, mat: 'wood' });
    }
    // hand-painted panel line and a small brass boss on the door
    const at = (u: number, v: number): V3 => { const q = hull(s > 0 ? u : 1 - u, v, -0.012); return [q.x, q.y, q.z]; };
    b.wire([at(0.135, 0.42), at(0.13, 0.72), at(0.19, 0.76), at(0.25, 0.8), at(0.31, 0.76), at(0.37, 0.72), at(0.365, 0.42), at(0.25, 0.38)], 0.013, 14, 0xc49a55, { closed: true, sides: 3, mat: 'metal' });
    const q = at(0.25, 0.6); b.torus(0.17, 0.018, BRASS, { x: q[0], y: q[1], z: q[2], ry: Math.PI / 2, segs: 12, sides: 3, smooth: true, mat: 'metal' }).ball(q[0], q[1], q[2], 0.03, 0.1, 0.1, BRASS, { w: 6, h: 5, mat: 'metal' });
    for (const d of [-1, 1]) {
      const c = (dz: number, y: number): V3 => [q[0] - s * 0.012 * dz, q[1] + y, q[2] + d * dz];
      b.wire([c(0.2, 0), c(0.38, 0.09), c(0.56, 0.05), c(0.58, -0.05), c(0.48, -0.06)], 0.013, 7, BRASS, { sides: 3, mat: 'metal' });
    }
    // coach lamp on an iron bracket
    const [cx, cy, cz] = COACH;
    b.rod([s * (cx - 0.16), cy - 0.3, cz + 0.12], [s * cx, cy - 0.16, cz], 0.022, BLACK, { sides: 4, mat: 'metal' });
    b.box(0.17, 0.24, 0.17, 0xffb45a, { x: s * cx, y: cy - 0.12, z: cz, glow: 0.8 }).box(0.21, 0.035, 0.21, BRASS, { x: s * cx, y: cy - 0.155, z: cz, mat: 'metal' }).cone(0.17, 0.13, 4, BRASS, { x: s * cx, y: cy + 0.12, z: cz, ry: Math.PI / 4, mat: 'metal' });
    for (const [i, k] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) b.box(0.022, 0.24, 0.022, BRASS, { x: s * cx + i * 0.09, y: cy - 0.12, z: cz + k * 0.09, mat: 'metal' });
  }
  // spruce garland swagged along the rim, with small warm lights in it
  const G = 40, lay = (i: number) => { const p = hull(i / G, 0.93, -0.055); p.y -= 0.05 + 0.055 * (1 - Math.cos((i / G) * TAU * 10)) * 0.5; return p; };
  b.mesh(ruffle(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: G }, (_, i) => lay(i)), true), 48, 0.068, 3, true), tufts(0.045, 19)), (x, y, z) => mix(0x14301f, 0x2c5236, 0.5 + tufts(0.6, 9)(x, y, z)), { smooth: true, mat: 'needles', snow: 0.08 });
  for (let i = 0; i < 26; i++) { const p = lay((i + 0.5) * (G / 26)), o = hull((i + 0.5) / 26, 0.93, -0.12); b.bulb(o.x, p.y, o.z, WARM_BULBS[i % 3], 0.3, 0.35, (i * 0.381) % 1); }
  // a small wreath with a red ribbon on the back panel: the view players see most
  b.pushR(0, 0.36, hull(0, 0.62).z + 0.05, 0.22, 0, 0);
  b.mesh(ruffle(new THREE.TorusGeometry(0.33, 0.1, 5, 18), tufts(0.06, 17)), (x, y, z) => mix(0x14301f, 0x31593b, 0.5 + tufts(0.6, 12)(x, y, z)), { smooth: true, mat: 'needles', snow: 0.12 });
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3; b.ball(Math.cos(a) * 0.33, Math.sin(a) * 0.33, 0.1, 0.034, 0.034, 0.034, 0x9c1820, { w: 5, h: 4, mat: 'gloss' }); }
  for (const s of [-1, 1]) b.ball(s * 0.11, -0.31, 0.13, 0.12, 0.07, 0.05, SUIT, { rz: s * 0.45, w: 6, h: 4, mat: 'cloth' }).box(0.065, 0.3, 0.02, SUIT, { x: s * 0.08, y: -0.63, z: 0.12, rz: s * 0.24, mat: 'cloth' });
  b.pop();
  // wrought-iron crook for the lantern
  b.wire([[-0.98, 0.5, 1.6], [-1.12, 1.6, 1.78], [-1.16, 2.35, 1.84], [-1.3, 2.62, 1.96], [-1.5, 2.6, 2.09], [-1.56, 2.46, 2.13]], 0.034, 11, BLACK, { sides: 4, mat: 'metal' });
  // Santa's knees under a heavy wool rug, and his boots on the boards
  const rug: THREE.Vector3[][] = [];
  for (let j = 0; j <= 7; j++) {
    const v = j / 7, y = [0.62, 0.72, 0.84, 0.9, 0.78, 0.5, 0.18, -0.04][j], z = [-0.62, -0.84, -1.04, -1.2, -1.34, -1.41, -1.42, -1.42][j];
    rug.push(Array.from({ length: 13 }, (_, i) => { const x = (i / 12 - 0.5) * 2, knee = Math.exp(-(((Math.abs(x) - 0.42) / 0.26) ** 2)); return new THREE.Vector3(x * lerp(0.92, 0.84, v), y - Math.max(0, Math.abs(x) - 0.72) * 1.5 + (j < 6 ? (knee - 0.6) * 0.14 : 0) + Math.sin(i * 1.9 + j) * 0.012, z - knee * 0.05 - Math.sin(i * 1.4) * 0.015); }));
  }
  const plaid = (x: number, y: number, z: number) => { const f = (v: number) => Math.abs(((v % 1) + 1) % 1 - 0.5); const u = (y - z) * 2.2; return f(x * 2.6) < 0.09 || f(u) < 0.09 ? 0x7d1820 : f(x * 2.6 + 0.5) < 0.05 || f(u + 0.5) < 0.05 ? 0xa08a5c : 0x1d3a2a; };
  b.mesh(flipped(grid(rug, false)), plaid, { smooth: true, mat: 'cloth' });
  for (const s of [-1, 1]) b.ball(s * 0.34, -0.1, -1.42, 0.14, 0.13, 0.2, BLACK, { mat: 'gloss', w: 6, h: 4 });
  const g = b.finish();
  g.add(softGlow([[COACH[0], COACH[1], COACH[2]], [-COACH[0], COACH[1], COACH[2]]], 0xffa64a, 1.5, 0.5, 0.3));
  return g;
}
/** Turn a skin inside out. */
function flipped(g: THREE.BufferGeometry) {
  const a = g.index!; for (let i = 0; i < a.count; i += 3) { const t = a.getX(i + 1); a.setX(i + 1, a.getX(i + 2)); a.setX(i + 2, t); }
  g.computeVertexNormals(); return g;
}

function buildLantern(): THREE.Group {
  const b = new Craft(), m = { mat: 'metal' as const };
  b.torus(0.055, 0.014, BLACK, { y: -0.05, segs: 10, sides: 4, ...m });
  b.cyl(0.045, 0.06, 0.06, 8, BRASS, { y: -0.14, ...m }).cone(0.17, 0.14, 8, BRASS, { y: -0.27, smooth: true, ...m }).cyl(0.17, 0.17, 0.03, 8, BRASS, { y: -0.29, ...m });
  b.cyl(0.115, 0.115, 0.28, 8, 0xffb860, { y: -0.57, glow: 0.62 }).cone(0.045, 0.16, 6, 0xfff0c0, { y: -0.52, glow: 1 });
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (TAU / 4); b.rod([Math.cos(a) * 0.14, -0.58, Math.sin(a) * 0.14], [Math.cos(a) * 0.14, -0.28, Math.sin(a) * 0.14], 0.012, BRASS, { sides: 3, ...m }); }
  b.cyl(0.16, 0.17, 0.06, 8, BRASS, { y: -0.63, ...m });
  const g = b.finish();
  g.add(softGlow([[0, -0.43, 0]], C.amber, 2.7, 0.8, 0.5));
  return g;
}

/** Origin at the mouth's base so it can jiggle. */
function buildSack(): THREE.Group {
  const b = new Craft(), HESSIAN = 0x6d5337;
  const bag = tube([[0, -0.4, -0.12, 0.55, 0.4], [0, -0.1, -0.1, 0.78, 0.56], [0, 0.25, -0.07, 0.9, 0.68], [0, 0.6, -0.03, 0.92, 0.7], [0, 0.86, 0, 0.82, 0.62], [0, 1.0, 0, 0.7, 0.52], [0, 1.16, 0, 0.84, 0.66], [0, 1.12, 0, 0.7, 0.52], [0, 0.95, 0, 0.1, 0.1]], 15, [0, 0, 1]);
  const crease = (x: number, y: number, z: number) => Math.sin(Math.atan2(z, x) * 9 + Math.sin(y * 3) * 1.2) * 0.035 * (0.35 + smooth(0.3, 1.0, y)) + tufts(0.03, 3.1)(x, y, z);
  b.tube(bag, (x, y, z) => mix(0x3f2e1f, HESSIAN, 0.55 + crease(x, y, z) * 9), { mat: 'cloth', ruffle: crease });
  b.wrap(bag, 4.75, 5.15, 0, TAU, 0.035, 0xa58a5a, { mat: 'cloth' });
  b.gift(-0.4, 0.98, 0.16, 0.56, 0.5, 0.5, 0x7c1c22, 0xc9b184, 0.12, 0.35, 0.2);
  b.gift(0.38, 0.98, 0.18, 0.5, 0.62, 0.46, 0x7a5d3e, 0x9c1b22, 0.05, -0.3, -0.22);
  b.gift(0.02, 1.08, -0.22, 0.58, 0.54, 0.44, 0x21452f, 0xd8cdb4, -0.12, 0.1, 0.04);
  b.gift(0.0, 1.02, 0.44, 0.4, 0.36, 0.34, 0xc3b698, 0x24513a, 0.3, 0.1, -0.06);
  b.gift(-0.02, 1.56, 0.02, 0.36, 0.28, 0.36, 0x33486a, 0xc9b184, 0.05, 0.7, 0.1);
  // candy cane
  b.wire([[0.62, 1.0, -0.3], [0.72, 1.56, -0.34], [0.77, 1.86, -0.36], [0.88, 1.98, -0.36], [0.99, 1.9, -0.34], [0.98, 1.78, -0.33]], 0.042, 12, (_, y) => (Math.floor(y * 9) & 1 ? 0xa81c24 : 0xe8e0d2), { sides: 5, mat: 'gloss' });
  // a well-loved teddy peeking out
  const T = 0x7c5836, f = { mat: 'fur' as const };
  b.push(-0.7, 1.4, -0.24, 0.5);
  b.ball(0, 0.1, 0, 0.21, 0.2, 0.19, T, f).ball(0, -0.2, 0.02, 0.2, 0.22, 0.17, T, f);
  for (const s of [-1, 1]) b.ball(s * 0.155, 0.27, 0, 0.075, 0.075, 0.045, T, { w: 6, h: 4, ...f }).ball(s * 0.075, 0.14, -0.175, 0.02, 0.022, 0.016, BLACK, { w: 5, h: 3, mat: 'gloss' });
  b.ball(0, 0.05, -0.17, 0.085, 0.065, 0.07, 0xa58763, { w: 6, h: 4, ...f }).ball(0, 0.075, -0.235, 0.025, 0.02, 0.016, BLACK, { w: 5, h: 3 });
  b.pop();
  return b.finish();
}

/* ------------------------------------------------------------------ Santa */

function buildSantaBody(): THREE.Group {
  const b = new Craft();
  // angle 0 faces forward; a big man in a heavy coat, widest at the belt
  const coat = tube([[0, -0.42, -0.04, 0.74, 0.7], [0, -0.1, -0.07, 0.82, 0.8], [0, 0.2, -0.09, 0.8, 0.82], [0, 0.5, -0.06, 0.77, 0.73], [0, 0.78, 0, 0.72, 0.58], [0, 0.98, 0.02, 0.6, 0.45], [0, 1.14, 0.02, 0.38, 0.33], [0, 1.26, 0, 0.2, 0.2]], 16, [0, 0, -1]);
  const folds = (x: number, y: number, z: number) => { const a = Math.atan2(x, -z); return y < 0.15 ? Math.sin(a * 11 + y * 2) * 0.024 * smooth(0.2, -0.3, y) : Math.sin(a * 5 + y * 9) * 0.013 + tufts(0.012, 5)(x, y, z); };
  b.tube(coat, (x, y, z) => mix(SUIT_DARK, SUIT, 0.55 + folds(x, y, z) * 17 + y * 0.25), { mat: 'cloth', ruffle: folds });
  b.wrap(coat, 1.78, 2.2, 0, TAU, 0.035, BLACK, { mat: 'gloss' });
  const pelt = { mat: 'fur' as const, ruffle: tufts(0.035, 13) };
  b.wrap(coat, 2.2, 6, -0.125, 0.125, 0.05, FUR, pelt).wrap(coat, 0, 1.78, -0.125, 0.125, 0.05, FUR, pelt);
  b.wrap(coat, 0, 0.5, 0, TAU, 0.07, FUR, pelt);
  // buckle: a plain brass frame
  for (const s of [-1, 1]) b.box(0.3, 0.05, 0.05, BRASS, { y: 0.14 + s * 0.095, z: -0.965, mat: 'metal' }).box(0.05, 0.24, 0.05, BRASS, { x: s * 0.13, y: 0.045, z: -0.96, mat: 'metal' });
  b.furRoll(0.36, 0.15, 18, { y: 1.05, z: 0.02, rx: Math.PI / 2 - 0.12, sx: 1.12 });
  return b.finish();
}

/** Bent arm; origin at the shoulder, glove reaching forward. side: -1 left, 1 right. */
const HAND: V3 = [-0.1, -0.36, -0.98];
function buildArm(side: number): THREE.Group {
  const b = new Craft(), s = side;
  const sleeve = tube([[-0.14 * s, 0.1, 0.02, 0.1, 0.1], [-0.04 * s, 0.06, 0.02, 0.22, 0.22], [0.1 * s, -0.1, 0.03, 0.245, 0.24], [0.19 * s, -0.3, 0.0, 0.225, 0.22], [0.2 * s, -0.42, -0.14, 0.215, 0.205], [0.13 * s, -0.42, -0.4, 0.19, 0.185], [0.04 * s, -0.39, -0.7, 0.175, 0.17]], 10, [0, 0.3, 1]);
  const folds = (x: number, y: number, z: number) => Math.sin((y - z) * 21 + x * 8) * 0.016 * (0.3 + Math.exp(-(((y + 0.36) / 0.2) ** 2)));
  b.tube(sleeve, (x, y, z) => mix(SUIT_DARK, SUIT, 0.75 + folds(x, y, z) * 24), { mat: 'cloth', ruffle: folds });
  b.pushR(0.03 * s, -0.385, -0.74, 0, s * 0.3, 0).furRoll(0.15, 0.085, 14).pop();
  // leather glove closed round the rein
  const G = { mat: 'gloss' as const }, [hx, hy, hz] = [HAND[0] * s, HAND[1], HAND[2]];
  b.ball(hx + 0.02 * s, hy, hz + 0.06, 0.12, 0.105, 0.16, LEATHER, { w: 8, h: 6, ...G });
  for (let i = 0; i < 4; i++) b.taper([[hx + (0.1 - i * 0.062) * s, hy + 0.05, hz - 0.02, 0.036], [hx + (0.1 - i * 0.064) * s, hy + 0.03, hz - 0.12, 0.04], [hx + (0.1 - i * 0.066) * s, hy - 0.07, hz - 0.1, 0.032]], 4, LEATHER, G);
  b.taper([[hx - 0.09 * s, hy + 0.03, hz + 0.07, 0.04], [hx - 0.13 * s, hy + 0.07, hz - 0.02, 0.042], [hx - 0.08 * s, hy + 0.08, hz - 0.1, 0.03]], 5, LEATHER, G);
  return b.finish();
}

/** Hair or beard hanging in locks round the head: a = angle from the front, v = root..tip. */
function locks(b: Craft, from: number, to: number, na: number, nv: number, at: (a: number, v: number, out: THREE.Vector3) => void, freq: number, depth: number) {
  const rows: THREE.Vector3[][] = [], tone = new Map<string, number>(), key = (x: number, y: number, z: number) => `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
  for (let i = 0; i <= nv; i++) rows.push(Array.from({ length: na + 1 }, (_, j) => {
    const a = lerp(from, to, j / na), v = i / nv, q = new THREE.Vector3(), wave = Math.sin(a * freq + Math.sin(v * 5 + a * 2) * 0.9) * 0.65 + Math.sin(a * freq * 1.9 + v * 6 + 1) * 0.35;
    at(a, v, q);
    q.x *= 1 + wave * depth; q.z *= 1 + wave * depth * 0.8;
    q.y += Math.cos(a * freq) * 0.05 * smooth(0.55, 1, v);
    tone.set(key(q.x, q.y, q.z), wave); return q;
  }));
  b.mesh(grid(rows, false), (x, y, z) => mix(HAIR_SHADE, HAIR, 0.68 + (tone.get(key(x, y, z)) ?? 0) * 0.42), { smooth: true, mat: 'fur' });
}

/** Origin at the neck. */
function buildSantaHead(): THREE.Group {
  const b = new Craft(), hair = { mat: 'fur' as const };
  // a weathered, kindly face
  b.ball(0, 0.35, 0, 0.27, 0.33, 0.29, (x, y, z) => mix(SKIN, RUDDY, smooth(0.62, 0.1, Math.hypot((Math.abs(x) - 0.55) * 1.3, y + 0.05, (z + 0.75) * 1.2)) * 0.7), { w: 10, h: 7 });
  for (const s of [-1, 1]) {
    b.ball(s * 0.135, 0.335, -0.205, 0.085, 0.06, 0.075, mix(SKIN, RUDDY, 0.55), { w: 7, h: 5 });
    b.ball(s * 0.1, 0.432, -0.25, 0.046, 0.03, 0.03, 0xa87258, { w: 6, h: 4 }).ball(s * 0.1, 0.43, -0.268, 0.024, 0.021, 0.018, 0x1a1210, { w: 5, h: 4, mat: 'gloss' });
    b.taper([[s * 0.03, 0.475, -0.285, 0.018], [s * 0.1, 0.5, -0.285, 0.034], [s * 0.19, 0.47, -0.235, 0.012]], 5, HAIR, hair);
    // moustache, sweeping out over the beard
    b.taper([[s * 0.0, 0.3, -0.315, 0.03], [s * 0.07, 0.275, -0.345, 0.056], [s * 0.17, 0.215, -0.33, 0.05], [s * 0.26, 0.15, -0.28, 0.03], [s * 0.31, 0.14, -0.23, 0.006]], 6, HAIR, hair);
  }
  b.taper([[0, 0.46, -0.27, 0.026], [0, 0.39, -0.315, 0.036], [0, 0.345, -0.335, 0.05], [0, 0.32, -0.32, 0.03]], 8, mix(SKIN, RUDDY, 0.6));
  b.ball(0, 0.232, -0.3, 0.06, 0.02, 0.03, 0x7c3a34, { w: 6, h: 4 });
  // full beard resting on his chest, and white hair to the collar
  const W = 1.85;
  locks(b, -W, W, 24, 6, (a, v, q) => {
    const k = Math.abs(a) / W, top = 0.235 + 0.24 * k * k, len = 0.92 * (1 - 0.62 * k ** 1.6);
    const rx = 0.3 + 0.12 * Math.sin(Math.PI * v * 0.85) - 0.31 * v ** 2.4, rz = 0.24 + 0.1 * Math.sin(Math.PI * v) - 0.19 * v ** 2.4;
    q.set(Math.sin(a) * rx, top - v * len, -0.06 - 0.27 * v * (1 - k * 0.7) - Math.cos(a) * rz);
  }, 8.5, 0.065);
  locks(b, W - 0.35, TAU - W + 0.35, 14, 4, (a, v, q) => { const r = 0.29 + 0.07 * Math.sin(v * 2.2); q.set(Math.sin(a) * r, 0.58 - v * (0.46 + 0.06 * Math.sin(a * 5)), 0.02 - Math.cos(a) * (r + 0.03 * v)); }, 9, 0.05);
  b.furRoll(0.285, 0.088, 16, { y: 0.565, z: 0.015, rx: Math.PI / 2 + 0.2, sy: 1.06 });
  const crown = (x: number, y: number, z: number) => tufts(0.016, 7)(x, y, z);
  b.tube(tube([[0, 0.55, 0.01, 0.3, 0.31], [0, 0.7, 0.03, 0.285, 0.295], [0, 0.83, 0.06, 0.24, 0.25], [0, 0.9, 0.08, 0.15, 0.16], [0, 0.92, 0.09, 0.02, 0.02]], 12, [0, 0, 1]), (x, y, z) => mix(SUIT_DARK, SUIT, 0.75 + crown(x, y, z) * 20), { mat: 'cloth', ruffle: crown });
  return b.finish();
}
function buildHat(tip: boolean): THREE.Group {
  const b = new Craft(), cloth = { mat: 'cloth' as const, ruffle: (x: number, y: number, z: number) => Math.sin(y * 24 + x * 6) * 0.012 + tufts(0.01, 8)(x, y, z) };
  if (tip) {
    b.tube(tube([[0, -0.08, 0, 0.12, 0.12], [0, 0, 0, 0.165, 0.165], [0, 0.18, 0, 0.12, 0.12], [0, 0.36, 0, 0.075, 0.075], [0, 0.42, 0, 0.04, 0.04]], 10, [0, 0, 1]), SUIT, cloth);
    b.mesh(ruffle(new THREE.SphereGeometry(0.105, 10, 8), tufts(0.022, 31)), FUR, { y: 0.45, smooth: true, mat: 'fur' });
  } else b.tube(tube([[0, -0.14, 0, 0.18, 0.18], [0, 0, 0, 0.245, 0.245], [0, 0.18, 0, 0.21, 0.21], [0, 0.34, 0, 0.165, 0.165], [0, 0.42, 0, 0.08, 0.08]], 12, [0, 0, 1]), SUIT, cloth);
  return b.finish();
}

/* ------------------------------------------------------------------ reindeer */

interface DeerSpec { coat: number; ribbon: number; row: number; side: number; phase: number; antler: number; rudolph?: boolean }
const TEAM: DeerSpec[] = [
  { coat: COAT, ribbon: 0x1f4a33, row: 0, side: -1, phase: 0, antler: 0.92 },
  { coat: 0x846f5e, ribbon: 0x8a1a22, row: 0, side: 1, phase: 1.7, antler: 0.98 },
  { coat: 0xa88d70, ribbon: 0x8a1a22, row: 1, side: -1, phase: 3.1, antler: 0.86 },
  { coat: 0x8d7868, ribbon: 0x1f4a33, row: 1, side: 1, phase: 4.7, antler: 0.94 },
  { coat: 0xa27e5c, ribbon: 0x8a1a22, row: 2, side: 0, phase: 2.2, antler: 0.88, rudolph: true },
];
const DEER_SCALE = 1.2;
const BODY = tube([[0, 0.17, 1.08, 0.05, 0.05], [0, 0.16, 1.01, 0.2, 0.22], [0, 0.12, 0.78, 0.31, 0.37], [0, 0.06, 0.38, 0.33, 0.37], [0, 0.0, -0.05, 0.36, 0.42], [0, 0.0, -0.45, 0.36, 0.47], [0, 0.08, -0.78, 0.28, 0.42], [0, 0.18, -1.0, 0.12, 0.2], [0, 0.2, -1.05, 0.03, 0.03]], 10);
/** Winter coat: dark saddle, greyer flanks, pale belly, chest and rump. */
const hide = (coat: number) => (x: number, y: number, z: number) => {
  const n = tufts(0.12, 6)(x, y, z);
  const c = mix(coat, COAT_DARK, smooth(0.2, 0.46, y + n * 0.6) * 0.75);
  return mix(c, PALE, Math.max(smooth(-0.14, -0.36, y + n), smooth(0.86, 1.0, z + n * 0.5), smooth(-0.72, -0.98, z + n) * 0.8) * 0.9);
};
const BELLS = { mat: 'metal' as const };

function buildDeerBody(d: DeerSpec): THREE.Group {
  const b = new Craft();
  b.tube(BODY, hide(d.coat), { mat: 'fur', ruffle: tufts(0.018, 7) });
  b.taper([[0, 0.34, 0.98, 0.05], [0, 0.32, 1.12, 0.075], [0, 0.18, 1.2, 0.045], [0, 0.08, 1.2, 0.008]], 6, 0xd4cab8, { mat: 'fur' });
  // leather harness: breast collar, girth, breeching and a strap along the spine, with small brass bells
  const L = { mat: 'gloss' as const };
  b.wrap(BODY, 4.55, 4.75, 0, TAU, 0.022, LEATHER, L).wrap(BODY, 6.05, 6.3, 0, TAU, 0.03, LEATHER, L).wrap(BODY, 1.6, 1.72, -2.1, 2.1, 0.022, LEATHER, L);
  b.wrap(BODY, 1.6, 6.2, -0.07, 0.07, 0.026, LEATHER, L);
  b.wrap(BODY, 4.25, 5.05, -0.75, 0.75, 0.03, 0x4c1a18, { mat: 'cloth' }); // small wool pad under the girth
  for (const s of [-1, 1]) b.wrap(BODY, 1.65, 6.1, s * 1.35 - 0.05, s * 1.35 + 0.05, 0.024, LEATHER, L);
  for (let i = -2; i <= 2; i++) { const p = ringPoints(BODY, 6.18, 0.06, i * 0.5, i * 0.5 + 0.1, 1)[0]; b.ball(p.x, p.y, p.z, 0.047, 0.047, 0.047, 0xc18e42, { w: 5, h: 2, ...BELLS }); }
  for (const r of [2.4, 3.2, 4.0]) { const p = ringPoints(BODY, r, 0.05, 0, 0.1, 1)[0]; b.ball(p.x, p.y, p.z, 0.043, 0.043, 0.043, 0xc18e42, { w: 5, h: 2, ...BELLS }); }
  return b.finish();
}

/** Neck, head and antlers. Origin at the base of the neck. */
function buildDeerHead(d: DeerSpec): THREE.Group {
  const b = new Craft(), R = !!d.rudolph, fur = { mat: 'fur' as const }, L = { mat: 'gloss' as const };
  const neck = tube([[0, -0.26, 0.2, 0.24, 0.36], [0, 0.02, 0.0, 0.215, 0.33], [0, 0.32, -0.2, 0.17, 0.26], [0, 0.58, -0.36, 0.14, 0.19], [0, 0.76, -0.45, 0.13, 0.15]], 8, [0, 0.4, 1]);
  b.tube(neck, (x, y, z) => mix(mix(d.coat, PALE, 0.35), PALE, smooth(-0.02, -0.26, z + y * 0.62 + tufts(0.05, 9)(x, y, z))), fur);
  // the shaggy pale mane that hangs under a reindeer's throat
  b.tube(tube([[0, 0.56, -0.5, 0.04, 0.04], [0, 0.36, -0.45, 0.095, 0.1], [0, 0.08, -0.32, 0.14, 0.15], [0, -0.2, -0.2, 0.13, 0.15], [0, -0.42, -0.16, 0.03, 0.03]], 7, [0, 0.4, 1]), (x, y, z) => mix(0x8f8373, 0xcfc4b2, 0.6 + tufts(0.5, 14)(x, y, z)), { ...fur, ruffle: tufts(0.04, 15) });
  b.wrap(neck, 1.35, 1.6, 0, TAU, 0.024, LEATHER, L);
  for (let i = -2; i <= 2; i++) { const p = ringPoints(neck, 1.48, 0.055, Math.PI + i * 0.45, Math.PI + i * 0.45 + 0.1, 1)[0]; b.ball(p.x, p.y, p.z, 0.043, 0.043, 0.043, 0xc18e42, { w: 5, h: 2, ...BELLS }); }

  b.pushR(0, 0.8, -0.46, -0.3, 0, 0);
  const skull = tube([[0, 0.0, 0.22, 0.05, 0.05], [0, 0.02, 0.13, 0.135, 0.15], [0, 0.03, -0.04, 0.16, 0.175], [0, 0.01, -0.2, 0.142, 0.158], [0, -0.03, -0.4, 0.103, 0.12], [0, -0.05, -0.58, 0.088, 0.093], [0, -0.055, -0.72, 0.09, 0.083], [0, -0.055, -0.8, 0.066, 0.058], [0, -0.055, -0.83, 0.01, 0.01]], 8);
  b.tube(skull, (x, y, z) => mix(mix(d.coat, COAT_DARK, smooth(0.02, 0.16, y) * 0.6 + smooth(0, -0.5, z) * 0.35), PALE, Math.max(smooth(-0.6, -0.68, z), smooth(-0.04, -0.13, y) * 0.8)), fur);
  if (R) b.ball(0, -0.015, -0.815, 0.092, 0.084, 0.08, 0xff2a1c, { w: 8, h: 6, glow: 0.58 });
  else b.ball(0, -0.02, -0.8, 0.062, 0.05, 0.045, 0x1b1516, { w: 7, h: 5, ...L });
  // bridle
  b.wrap(skull, 4.2, 4.45, 0, TAU, 0.014, LEATHER, L);
  for (const s of [-1, 1]) {
    b.rod([s * 0.155, -0.02, -0.1], [s * 0.112, -0.05, -0.44], 0.014, LEATHER, { sides: 3 });
    b.ball(s * 0.137, 0.07, -0.17, 0.026, 0.032, 0.036, 0x120c0a, { w: 5, h: 3, ...L });
    b.ball(s * 0.12, 0.112, -0.16, 0.04, 0.02, 0.06, mix(d.coat, COAT_DARK, 0.7), { w: 5, h: 3, ...fur });
    // ears
    b.pushR(s * 0.12, 0.1, 0.12, 0.5, s * -0.45, s * -1.15);
    b.ball(0, 0.15, 0, 0.055, 0.17, 0.03, d.coat, { w: 4, h: 4, ...fur }).ball(0, 0.15, -0.016, 0.034, 0.125, 0.022, PALE, { w: 4, h: 3 });
    b.pop();
    // antlers: the beam sweeps back and out, then up and forward, tines leaving its front edge
    const a = d.antler, k = s < 0 ? 1 : 0.94, horn = (_x: number, y: number) => mix(HORN, HORN_TIP, smooth(0.25, 1.45 * a, y));
    const tine = (sides: number, ...pts: [number, number, number, number][]) => b.taper(pts.map(([x, y, z, r]) => [s * (0.065 + x * a), 0.14 + y * a * k, -0.02 + z * a, r]), sides, horn);
    tine(4, [0, -0.02, 0, 0.05], [0.1, 0.17, 0.17, 0.047], [0.27, 0.44, 0.35, 0.043], [0.42, 0.78, 0.36, 0.039], [0.48, 1.08, 0.18, 0.033], [0.45, 1.3, -0.06, 0.026], [0.4, 1.4, -0.24, 0.006]);
    tine(3, [0.03, 0.06, 0.05, 0.036], [0.03, 0.2, -0.16, 0.036], [0.0, 0.32, -0.34, 0.03], [-0.03, 0.42, -0.42, 0.006]);
    tine(3, [0.02, 0.22, -0.2, 0.026], [0.07, 0.26, -0.36, 0.022], [0.1, 0.34, -0.45, 0.005]);
    tine(3, [0.2, 0.34, 0.28, 0.04], [0.25, 0.52, 0.08, 0.034], [0.25, 0.7, -0.08, 0.026], [0.2, 0.82, -0.14, 0.006]);
    tine(3, [0.38, 0.68, 0.36, 0.036], [0.5, 0.84, 0.46, 0.028], [0.54, 1.0, 0.5, 0.006]);
    tine(3, [0.46, 0.98, 0.26, 0.034], [0.62, 1.18, 0.24, 0.026], [0.68, 1.36, 0.18, 0.006]);
    tine(3, [0.48, 1.16, 0.12, 0.03], [0.54, 1.36, 0.06, 0.022], [0.54, 1.52, -0.02, 0.006]);
  }
  const nose = b.toWorld(0, -0.01, -0.84);
  b.pop();
  const g = b.finish();
  if (R) { g.add(softGlow([[nose.x, nose.y, nose.z]], 0xff2a08, 1.35, 0.8, 0.8)); g.userData.nose = nose; }
  return g;
}

/** Leg segments hang down -y from their joint. */
function legGeo(front: boolean, lower: boolean): THREE.BufferGeometry {
  const b = new Craft(), fur = { mat: 'fur' as const }, SHANK = 0x6a5645;
  if (lower) {
    b.tube(tube([[0, 0.06, 0, 0.03, 0.03], [0, 0, 0.005, 0.068, 0.078], [0, -0.12, 0, 0.05, 0.056], [0, -0.42, 0, 0.04, 0.045], [0, -0.54, -0.01, 0.054, 0.062], [0, -0.62, -0.03, 0.048, 0.055]].map((r) => r as Ring), 5, [0, 0, 1]), (_, y) => mix(SHANK, 0xc4b8a6, smooth(-0.42, -0.52, y)), fur);
    b.cyl(0.048, 0.078, 0.12, 5, 0x1d1613, { y: -0.72, z: -0.045, rx: 0.2, smooth: true });
  } else {
    const w = front ? 0.12 : 0.185, z = front ? 0 : 0.05;
    b.tube(tube([[0, 0.24, z, 0.05, 0.05], [0, 0.1, z, w, w * 1.3], [0, -0.14, z * 0.6, w * 0.82, w * 1.05], [0, -0.36, 0, 0.082, 0.1], [0, -0.56, 0, 0.066, 0.075], [0, -0.64, 0, 0.02, 0.02]], 5, [0, 0, 1]), (_, y) => mix(COAT, SHANK, smooth(-0.05, -0.5, y)), fur);
  }
  return (b.finish().children[0] as THREE.Mesh).geometry;
}
const KNEE = -0.6;

/* ------------------------------------------------------------------ motion helpers */

/** Damped spring for follow-through. */
class Spring {
  x = 0; v = 0;
  constructor(private k: number, private c: number) {}
  step(target: number, dt: number) { this.v += ((target - this.x) * this.k - this.v * this.c) * dt; return (this.x += this.v * dt); }
}

const GAP = [4.95, 3.05, 3.0]; // sleigh -> pair -> pair -> Rudolph
const PAIR_X = 1.2;
const SANTA = 1.32;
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
  private present: THREE.Group; private nose = new THREE.Vector3();
  private deer: { spec: DeerSpec; root: THREE.Group; head: THREE.Group }[] = [];
  private legs: THREE.InstancedMesh[]; // front upper, front lower, hind upper, hind lower
  private scarves: THREE.InstancedMesh; private ropes: THREE.InstancedMesh; private bells: THREE.Points;
  /** A breath of dark mist behind the team that quietens busy streets, so sleigh and antlers stay legible. */
  private aura = softGlow([[0, 0.7, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], 0x24355c, 13, 0.10, 0.82, 3.2);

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
    this.head.add(this.hat1); this.hat1.position.set(0, 0.8, 0.05);
    this.hat1.add(this.hat2); this.hat2.position.set(0, 0.34, 0);
    this.armL.position.set(-0.58, 0.82, 0); this.armR.position.set(0.58, 0.82, 0);
    this.head.rotation.order = 'YXZ'; this.armL.rotation.order = this.armR.rotation.order = 'ZYX';

    const g = new Craft();
    g.gift(0, -0.28, 0, 0.56, 0.54, 0.56, 0x8a1a22, 0xd8c79c);
    this.present = g.finish(); this.present.visible = false;
    (this.aura.geometry.attributes.position as THREE.BufferAttribute).setUsage(THREE.DynamicDrawUsage);
    group.add(ride, this.present, this.aura);

    for (const spec of TEAM) {
      const root = new THREE.Group(), head = buildDeerHead(spec);
      root.rotation.order = 'YXZ'; root.scale.setScalar(DEER_SCALE);
      head.position.set(0, 0.26, -0.78);
      root.add(buildDeerBody(spec), head); group.add(root);
      if (head.userData.nose) this.nose.copy(head.userData.nose as THREE.Vector3);
      this.deer.push({ spec, root, head });
    }

    const inst = (geo: THREE.BufferGeometry, n: number) => {
      const m = new THREE.InstancedMesh(geo, crewMaterial, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false;
      group.add(m);
      return m;
    };
    const n = TEAM.length * 2;
    this.legs = [inst(legGeo(true, false), n), inst(legGeo(true, true), n), inst(legGeo(false, false), n), inst(legGeo(false, true), n)];
    const cloth = new Craft().box(0.11, 0.022, 0.4, 0xffffff, { y: -0.01, z: 0.19, mat: 'cloth' });
    this.scarves = inst((cloth.finish().children[0] as THREE.Mesh).geometry, n);
    const cord = new Craft().mesh(new THREE.CylinderGeometry(1, 1, 1, 4, 1, true).translate(0, 0.5, 0), 0xffffff, { smooth: true });
    this.ropes = inst((cord.finish().children[0] as THREE.Mesh).geometry, ROPE_COUNT);
    const col = new THREE.Color();
    TEAM.forEach((d, i) => { this.scarves.setColorAt(i * 2, col.setHex(d.ribbon)); this.scarves.setColorAt(i * 2 + 1, col.setHex(d.ribbon).multiplyScalar(1.1)); });
    for (let i = 0; i < ROPE_COUNT; i++) this.ropes.setColorAt(i, col.setHex(i < 6 * REIN_SEGS ? 0x4a2c1c : i < 6 * REIN_SEGS + 3 * TRACE_SEGS ? LEATHER : WOODEN));

    // tiny warm lights along the reins, so the team reads as one line from far away
    const bb = new Builder(), rng = makeRng(12);
    for (let i = 0; i < 6 * BELLS_PER_SPAN; i++) bb.bulb(0, 0, 0, WARM_BULBS[i % 3], 0.34, 0.5, rng());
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
    const L = lamps.uLampP.value;
    L[0].set(0, -0.43, 0).applyMatrix4(this.lantern.matrixWorld);
    L[1].set(0, COACH[1] + 0.35, COACH[2] - 0.35).applyMatrix4(ride.matrixWorld);
    L[2].copy(this.nose).applyMatrix4(this.deer[4].head.matrixWorld);
    lamps.uLampC.value[0].set(2.5, 1.28, 0.46).multiplyScalar(1 + Math.sin(t * 7.1) * 0.03 + Math.sin(t * 12.7) * 0.025); // a flame, not a bulb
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
        const x = s ? 0.2 : -0.2, n = i * 2 + s, fp = ph + s * 0.7, hp = ph + 2.5 + s * 0.6;
        joint(m1, root.matrix, x, -0.18, -0.6, lerp(0.35 + Math.sin(fp) * 0.88, 1.05 + s * 0.1, g));
        fu.setMatrixAt(n, m1);
        fl.setMatrixAt(n, joint(m1, m1, 0, KNEE, 0, lerp(-0.2 - Math.max(0, Math.cos(fp)) * 1.25, -1.95, g)));
        joint(m1, root.matrix, x * 1.08, -0.1, 0.66, lerp(-0.15 + Math.sin(hp) * 0.8, -1.12 - s * 0.08, g));
        hu.setMatrixAt(n, m1);
        hl.setMatrixAt(n, joint(m1, m1, 0, KNEE, 0, lerp(-0.25 - Math.max(0, Math.cos(hp)) * 0.95, -0.22, g)));
      }
      // scarf tails ripple behind the neck
      m2.multiplyMatrices(root.matrix, head.matrix);
      m1.makeRotationY(0.35 + Math.sin(t * 6 + i) * 0.2).setPosition(0.1, 0.26, 0.14);
      m1.premultiply(m2);
      joint(m1, m1, 0, 0, 0, 0.1 + Math.sin(t * 9 + i * 2) * 0.25);
      this.scarves.setMatrixAt(i * 2, m1);
      this.scarves.setMatrixAt(i * 2 + 1, joint(m1, m1, 0, 0, 0.37, 0.25 + Math.sin(t * 9 + i * 2 - 1.3) * 0.5));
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
        v2.set(s * 0.3, 0.36, -0.66).applyMatrix4(d.root.matrix);
        this.rope(v1, v2, REIN_SEGS, r ? 0.22 : 0.3, 0.026, t + r * 2 + s, true);
        v1.copy(v2);
      }
    }
    // centre trace with a swingletree behind each pair
    v1.set(0, -0.3, -1.5).applyMatrix4(this.ride.matrix);
    for (let r = 0; r < 3; r++) {
      if (r === 2) v2.set(0, -0.1, 1.0).applyMatrix4(this.deer[4].root.matrix);
      else v2.set(this.rowX[r], this.rowY[r] - 0.05 + r * 0.14, this.rowZ[r]);
      this.rope(v1, v2, TRACE_SEGS, 0.12, 0.034, t + r, false);
      v1.copy(v2);
    }
    for (let i = 0; i < 4; i++) {
      const d = this.deer[i], r = d.spec.row;
      v1.set(this.rowX[r], this.rowY[r] - 0.05 + r * 0.14, this.rowZ[r]);
      v2.set(-d.spec.side * 0.44, -0.05, 0).applyMatrix4(d.root.matrix);
      this.rope(v1, v2, 1, 0, 0.042, 0, false);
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
