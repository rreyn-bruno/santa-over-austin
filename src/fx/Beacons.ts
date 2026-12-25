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
  float fade = pow(max(0.0, 1.0 - up), 1.7) * (vS.x < 0.0 ? smoothstep(0.0, 0.22, up) : smoothstep(0.02, 0.30, up)) /* rises out of nothing above the parcel */;
  float bands = 0.92 + 0.08 * sin(vP.z * 0.17 - uNow * 0.7 + vSeed) + (vS.w > 0.5 ? 0.12 * sin(vP.x * 2.0 + vP.z * 0.16 - uNow * 1.0) : 0.0), swirl = 1.0;
  vec3 c = mix(vC.rgb, vC.rgb * vec3(1.0, 1.12, 1.35), up);
  float k = soft * fade * bands * swirl * vC.a * uGlow * (1.0 - cityFog() * 0.45);
  gl_FragColor = vec4(c * k, min(0.35, k * 0.55)); // a little cover keeps the hue true over pale snow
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
    float glow = pow(max(0.0, 1.0 - r), 2.4);
    c = vC.rgb * glow * (0.20 + 0.20 * max(vS.y, near)); a = glow * 0.12;
    if (sp > 0.5) {                                             // Cotton Street: a heart bent from one glowing wire
      float d = sdHeart(p * 1.28), hum = 0.90 + 0.10 * sin(uNow * 2.1), line = smoothstep(0.034, 0.008, abs(d));
      c = (vec3(1.0, 0.60, 0.22) * line * 1.5 + vec3(1.0, 0.40, 0.12) * 0.22 * exp(-abs(d) * 9.0) * smoothstep(1.0, 0.75, r)) * hum + vec3(1.0, 0.62, 0.25) * glow * 0.22;
      a += line * 0.5;
    }
  } else if (vKind > 0.5) {                                     // expanding ring of light
    float k = clamp(vS.y, 0.0, 1.0), R = 1.0 - pow(1.0 - k, 2.6), d = r - R, w = mix(0.035, 0.09, k);
    float ring = exp(-(d * d) / (w * w)) + 0.35 * exp(-abs(d) * 11.0), wake = smoothstep(R - 0.55, R, r) * smoothstep(w, -w, d) * 0.28;
    float ang = atan(p.x, p.y + 1e-5), n = 0.75 + 0.25 * sin(ang * 23.0 + sin(ang * 7.0) * 3.0);
    float q = (ring * n * 0.42 + wake * 0.9) * pow(max(0.0, 1.0 - k), 1.2) * smoothstep(1.25, 1.1, r);
    c = vC.rgb * q; a = min(0.6, q * 0.5);
  } else {                                                      // lamplight on the snow inside the evergreen ring (the ring itself is a real wreath, see Gifts)
    float hot = max(vS.y, near), R = 1.0 + near * 0.16, d = r - R, breath = 0.90 + 0.10 * sin(uNow * 1.7), ang = atan(p.y, p.x + 1e-5) / 6.2831853;
    float bulb = pow(0.5 + 0.5 * cos(ang * 6.2831853 * 18.0), 3.0);        // light thrown by each little bulb
    float rim = exp(-abs(d) * 5.2) * (0.45 + 0.75 * bulb * exp(-abs(d) * 5.0)), disc = smoothstep(R, 0.15, r);
    float call = fract(uNow * 0.45), at = r - R * (1.0 - call), in1 = exp(-at * at * 160.0) * call * (1.0 - call) * step(r, R) * hot * (0.35 + near);
    vec3 warm = mix(vC.rgb, vec3(1.0, 0.66, 0.34), 0.35);
    float k = (rim * mix(0.42, 0.62, hot) + disc * mix(0.05, 0.17, hot) * (1.0 + near) + in1 * 0.45) * breath * (1.0 + 0.35 * sp);
    c = warm * k; a = min(0.35, k * 0.30);
    float edge0 = smoothstep(0.030 + aa, 0.018 - aa * 0.3, abs(d - 0.105)) * (1.0 - hot) * 0.10; c += vec3(1.0, 0.74, 0.44) * edge0; a += edge0 * 0.3; // thin candle-coloured rim while it waits its turn
    float edge = smoothstep(1.7, 1.35, r); c *= edge; a *= edge;
  }
  gl_FragColor = vec4(c * vC.a * uGlow * haze, a * vC.a * haze);
}`;
