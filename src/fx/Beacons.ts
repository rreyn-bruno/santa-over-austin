import * as THREE from 'three';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../kit/shaders';
import { BLEND, SDF, type Clock, type Tint } from './common';

const CAP = 32;

/** One lit spot on the map, for a single frame. */
export interface Beacon {
  x: number; y: number; z: number; r: number;
  tint: Tint;
  /** Beam height; 0 = no beam. */
  beam: number; beamGain: number; beamWidth: number;
  /** 0 marker, 1 shockwave, -1 no ground art. */
  ground: number;
  /** marker: 0..1 current. shockwave: 0..1 progress. */
  phase: number;
  /** 0..1 Santa is overhead. */
  near: number; special: number; alpha: number;
  /** Height of the icon halo above the ground, 0 = none. */
  icon: number;
}

/** Light beams plus everything painted on the ground: two instanced draws fed by the same small buffers, rewritten each frame. */
export class Beacons {
  readonly beams: THREE.Mesh; readonly ground: THREE.Mesh;
  private n = 0;
  private pos = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private col = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private st = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private bm = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  private attrs = [this.pos, this.col, this.st, this.bm];
  constructor(clock: Clock) {
    const make = (g: THREE.InstancedBufferGeometry, vs: string, fs: string, order: number) => {
      for (const [k, a] of [['iPos', this.pos], ['iCol', this.col], ['iState', this.st], ['iBeam', this.bm]] as const) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...worldUniforms(), uNow: clock }, vertexShader: HEAD + vs, fragmentShader: fs, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      m.frustumCulled = false; m.renderOrder = order; m.visible = false;
      return m;
    };
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 28, 6, true).translate(0, 0.5, 0);
    const bg = new THREE.InstancedBufferGeometry(); bg.setIndex(cyl.index); bg.setAttribute('position', cyl.attributes.position);
    this.beams = make(bg, BEAM_V, BEAM_F, 9);
    // a flat quad on the ground (z = 0) and a camera-facing one behind the gift icon (z = 1)
    const q = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1], v: number[] = [];
    for (const k of [0, 1]) for (let i = 0; i < 12; i += 2) v.push(q[i], q[i + 1], k);
    const gg = new THREE.InstancedBufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    this.ground = make(gg, GROUND_V, GROUND_F, 8);
    (this.ground.material as THREE.ShaderMaterial).side = THREE.DoubleSide;
  }
  begin() { this.n = 0; }
  put(b: Beacon) {
    if (this.n >= CAP || b.alpha <= 0.002) return;
    const i = this.n++;
    this.pos.setXYZW(i, b.x, b.y, b.z, b.r); this.col.setXYZW(i, b.tint[0], b.tint[1], b.tint[2], b.alpha);
    this.st.setXYZW(i, b.ground, b.phase, b.near, b.special); this.bm.setXYZW(i, b.beam, b.beamGain, b.beamWidth, b.icon);
  }
  end() {
    (this.beams.geometry as THREE.InstancedBufferGeometry).instanceCount = (this.ground.geometry as THREE.InstancedBufferGeometry).instanceCount = this.n;
    this.beams.visible = this.ground.visible = this.n > 0;
    if (this.n) for (const a of this.attrs) a.needsUpdate = true;
  }
}

const HEAD = /* glsl */ `
${BEND_PARS}
uniform float uNow;
attribute vec4 iPos, iCol, iState, iBeam;
varying vec4 vC, vS; varying float vFogD; varying vec3 vP;
`;
const BEAM_V = /* glsl */ `
varying float vEdge, vSeed;
void main(){
  float far = distance(iPos.xz, uFocus.xz);
  float r = iBeam.z * (1.0 + max(0.0, far - 90.0) / 220.0) * (1.0 + 0.25 * position.y); // stay readable across town
  vec3 c = vec3(iPos.x, iPos.y + position.y * iBeam.x, iPos.z);
  c.xz += position.xz * r;
  vec4 w = bendWorld(vec4(c, 1.0)); vec4 mv = viewMatrix * w;
  vec2 e = normalize(cameraPosition.xz - iPos.xz);
  vEdge = dot(normalize(position.xz), e);
  vP = vec3(atan(position.x, position.z), position.y, position.y * iBeam.x);
  vC = vec4(iCol.rgb, iCol.a * iBeam.y); vS = iState; vFogD = length(mv.xyz); vSeed = iPos.x * 0.37 + iPos.z * 0.11;
  gl_Position = iBeam.x > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
}`;
const BEAM_F = /* glsl */ `
${FOG_PARS}
uniform float uNow, uGlow; varying vec4 vC, vS; varying vec3 vP; varying float vEdge, vSeed;
void main(){
  float e = clamp(vEdge, 0.0, 1.0), up = clamp(vP.y, 0.0, 1.0); // antialiasing can sample outside slivers of triangle
  float soft = e * e * (0.45 + 0.55 * pow(e, 10.0));
  float fade = pow(max(0.0, 1.0 - up), 1.7) * (vS.x < 0.0 ? smoothstep(0.0, 0.22, up) : mix(0.4, 1.0, smoothstep(0.05, 0.22, up)));
  float bands = 0.80 + 0.20 * sin(vP.z * 0.42 - uNow * 1.7 + vSeed) + 0.13 * sin(vP.z * 0.17 + uNow * 0.6 + vSeed * 3.0);
  float swirl = 0.88 + 0.22 * sin(vP.x * 3.0 + vP.z * 0.22 - uNow * 1.1);
  vec3 c = vC.rgb;
  if (vS.w > 0.5) { // Cotton Street: red, gold and green climbing the beam
    float q = fract(vP.z * 0.035 - uNow * 0.16 + vP.x * 0.16) * 3.0;
    vec3 a = vec3(1.0, 0.13, 0.14), b = vec3(1.0, 0.58, 0.12), g = vec3(0.12, 0.72, 0.28);
    c = mix(mix(a, b, smoothstep(0.5, 1.0, q)), mix(g, a, smoothstep(2.5, 3.0, q)), smoothstep(1.5, 2.0, q));
  }
  float k = soft * fade * bands * swirl * vC.a * uGlow * (1.0 - cityFog() * 0.45);
  gl_FragColor = vec4(c * k, min(0.55, k * 0.95)); // partial cover keeps the hue true over pale snow
}`;
const GROUND_V = /* glsl */ `
varying float vKind;
void main(){
  bool icon = position.z > 0.5;
  vec3 p; vec4 mv;
  if (icon) {
    mv = viewMatrix * bendWorld(vec4(iPos.x, iPos.y + iBeam.w, iPos.z, 1.0));
    mv.xyz += normalize(mv.xyz) * 2.6;                        // sit behind the gift
    mv.xy += position.xy * (iState.w > 0.5 ? 5.4 : 4.6);
  } else {
    float s = iState.x > 0.5 ? 1.25 : 1.7;
    mv = viewMatrix * bendWorld(vec4(iPos.xyz + vec3(position.x, 0.0, -position.y) * iPos.w * s + vec3(0.0, 0.32, 0.0), 1.0));
    p = vec3(position.xy * s, 0.0);
  }
  vP = icon ? vec3(position.xy, 1.0) : p; vC = iCol; vS = iState; vFogD = length(mv.xyz); vKind = iState.x;
  bool off = icon ? iBeam.w <= 0.0 : iState.x < -0.5;
  gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;
const GROUND_F = /* glsl */ `
${FOG_PARS}
${SDF}
uniform float uNow, uGlow; varying vec4 vC, vS; varying vec3 vP; varying float vKind;
void main(){
  vec2 p = vP.xy; float r = length(p), aa = fwidth(r) + 0.004, haze = 1.0 - cityFog() * 0.75, near = vS.z, sp = vS.w;
  vec3 c = vec3(0.0); float a = 0.0;
  if (vP.z > 0.5) {                                             // halo behind the floating gift
    float ang = atan(p.x, p.y + 1e-5), glow = pow(max(0.0, 1.0 - r), 2.2);
    float rays = pow(max(0.001, 0.5 + 0.5 * cos(ang * 8.0 + uNow * 0.5)), 5.0) * pow(max(0.0, 1.0 - r), 1.5);
    c = vC.rgb * (glow * 0.42 + rays * 0.4 * max(vS.y, near)); a = glow * 0.3;
    if (sp > 0.5) {
      float beat = 1.0 + 0.07 * pow(max(0.001, 0.5 + 0.5 * sin(uNow * 4.2)), 3.0), d = sdHeart(p * 1.28 / beat) ;
      float line = smoothstep(0.055, 0.015, abs(d));
      c = vec3(1.0, 0.16, 0.22) * (line * 1.5 + 0.30 * exp(-abs(d) * 9.0) * smoothstep(1.0, 0.75, r)) + vec3(1.0, 0.55, 0.14) * glow * 0.3;
      a += line * 0.5;
    }
  } else if (vKind > 0.5) {                                     // expanding ring of light
    float k = clamp(vS.y, 0.0, 1.0), R = 1.0 - pow(1.0 - k, 2.6), d = r - R, w = mix(0.03, 0.055, k);
    float ring = exp(-(d * d) / (w * w)) + 0.35 * exp(-abs(d) * 11.0), wake = smoothstep(R - 0.55, R, r) * smoothstep(w, -w, d) * 0.28;
    float ang = atan(p.x, p.y + 1e-5), glint = 0.82 + 0.18 * sin(ang * 36.0 + k * 9.0);
    float sparks = pow(max(0.001, 0.5 + 0.5 * cos(ang * 24.0)), 40.0) * exp(-(d + 0.10) * (d + 0.10) * 800.0); // beads of light chasing the rim
    float q = (ring * glint + wake + sparks * 0.9) * pow(max(0.0, 1.0 - k), 1.2) * smoothstep(1.25, 1.1, r);
    c = vC.rgb * q; a = min(0.6, q * 0.5);
  } else {                                                      // landing ring with rotating candy-cane dashes
    float R = 1.0 + 0.045 * sin(uNow * 3.0) + near * 0.24, w = 0.10 + 0.025 * vS.y + near * 0.03;
    float band = smoothstep(w + aa, w - aa, abs(r - R));
    float t = fract((atan(p.y, p.x + 1e-5) / 6.2831853) * 14.0 + (r - R) * 2.6 - uNow * (0.35 + near * 0.8));
    float at = min(0.25, fwidth((r - R) * 2.6) + 14.0 * aa / 6.28 / max(r, 0.2));
    float stripe = smoothstep(0.0, at, t) * smoothstep(0.5 + at, 0.5, t);
    vec3 A = mix(vec3(0.42, 0.62, 1.0), vec3(1.0, 0.09, 0.11), max(vS.y, near)), B = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.88, 0.70), max(vS.y, near));
    if (sp > 0.5) { A = mod(floor((atan(p.y, p.x + 1e-5) / 6.2831853) * 14.0 + (r - R) * 2.6 - uNow * (0.35 + near * 0.8)), 2.0) < 0.5 ? vec3(1.0, 0.09, 0.11) : vec3(0.06, 0.55, 0.20); B = vec3(1.0, 0.62, 0.16); }
    vec3 candy = mix(B, A, stripe) * (0.80 - 0.06 * near);
    float glow = exp(-abs(r - R) * 6.5) * 0.30;
    float call = fract(uNow * (0.55 + near * 0.5)), in1 = exp(-(r - R * (1.0 - call)) * (r - R * (1.0 - call)) * 400.0) * call * (1.0 - call) * 2.2 * step(r, R);
    float disc = smoothstep(R, 0.0, r) * 0.16;
    c = candy * band + vC.rgb * vec3(1.0, 0.92, 0.8) * ((glow + disc) * (1.0 - band) * (1.0 + 0.7 * near) + in1 * (0.35 + 0.4 * max(vS.y, near)));
    a = band * 0.88 + (glow + disc) * 0.5 * (1.0 - band); c *= mix(0.62, 1.0, max(max(vS.y, near), sp)); 
    float edge = smoothstep(1.7, 1.35, r); c *= edge; a *= edge;
  }
  gl_FragColor = vec4(c * vC.a * uGlow * haze, a * vC.a * haze);
}`;
