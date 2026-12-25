import * as THREE from 'three';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../kit/shaders';
import { BLEND, type Clock } from './common';

/**
 * Collectible stars. Spin, bob, sparkle and the collect pop all run in the shader; the CPU only writes a
 * timestamp when one is picked up. Each instance is a folded brass star ornament on a small hanging ring, plus a faint halo.
 */
export class Stars {
  readonly mesh: THREE.Mesh;
  private state = new THREE.InstancedBufferAttribute(new Float32Array(0), 2);
  constructor(private clock: Clock) {
    const mat = new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...worldUniforms(), uNow: clock }, vertexShader: VERT, fragmentShader: FRAG });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    this.set([]);
  }
  set(points: THREE.Vector3[]) {
    this.mesh.geometry.dispose();
    const g = new THREE.InstancedBufferGeometry(), { pos, nor } = starGeometry(1.4, 0.56, 0.40);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(Float32Array.from(points.flatMap((p) => [p.x, p.y, p.z])), 3));
    this.state = new THREE.InstancedBufferAttribute(Float32Array.from(points.flatMap((_, i) => [(i * 0.618) % 1, 1e6])), 2); // phase, time collected
    g.setAttribute('iState', this.state);
    g.instanceCount = points.length;
    this.mesh.geometry = g; this.mesh.visible = points.length > 0;
  }
  /** Returns false if it was already gone. */
  collect(i: number): boolean {
    if (i < 0 || i >= this.state.count || this.state.getY(i) < 1e5) return false;
    this.state.setY(i, this.clock.value); this.state.addUpdateRange(i * 2, 2); this.state.needsUpdate = true;
    return true;
  }
}

/** Five-pointed star with raised centre facets on both sides. A zero normal marks the halo quad, drawn first. */
function starGeometry(R: number, r: number, depth: number) {
  const pos: number[] = [], nor: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, 0); nor.push(0, 0, 0); }
  const at = (i: number) => { const t = (i / 10) * Math.PI * 2, k = i % 2 ? r : R; return [Math.sin(t) * k, Math.cos(t) * k, 0]; };
  for (const s of [1, -1]) for (let i = 0; i < 10; i++) {
    const p = s > 0 ? at(i + 1) : at(i), q = s > 0 ? at(i) : at(i + 1), c = [0, 0, depth * s];
    a.set(p[0] - c[0], p[1] - c[1], -c[2]); b.set(q[0] - c[0], q[1] - c[1], -c[2]); n.crossVectors(a, b).normalize();
    if (n.z * s < 0) n.negate();
    pos.push(...c, ...p, ...q); for (let k = 0; k < 3; k++) nor.push(n.x, n.y, n.z);
  }
  const o = R + 0.17; // hanging ring
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) {
    const P = (k: number, r1: number) => { const t = (k / 9) * Math.PI * 2 * s; return [Math.cos(t) * r1, o + Math.sin(t) * r1, 0.02 * s]; }, a0 = P(i, 0.13), a1 = P(i + 1, 0.13), b0 = P(i, 0.21), b1 = P(i + 1, 0.21);
    pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1); for (let k = 0; k < 6; k++) nor.push(0, 0.4 * (k % 2), s);
  }
  return { pos, nor };
}

const VERT = /* glsl */ `
${BEND_PARS}
uniform float uNow; attribute vec3 iPos; attribute vec2 iState;
varying vec3 vN, vQ, vE; varying float vFogD, vPop, vPh;
void main(){
  float gone = uNow - iState.y, u = clamp(gone / 0.38, 0.0, 1.0);
  float scale = gone > 0.38 ? 0.0 : 1.0 + sin(u * 3.1416) * 0.9 - u * u;
  float spin = uNow * 0.9 + iState.x * 6.283 + u * 9.0, c = cos(spin), s = sin(spin);
  vec3 w = iPos + vec3(0.0, sin(uNow * 1.6 + iState.x * 9.0) * 0.45 + u * 2.5, 0.0);
  vPop = u; vPh = iState.x; vQ = position; vE = cameraPosition - w;
  bool halo = dot(normal, normal) < 0.5;
  vec4 mv;
  if (halo) { mv = viewMatrix * bendWorld(vec4(w, 1.0)); mv.xy += position.xy * 3.4 * scale; vN = vec3(0.0); }
  else {
    mat3 m = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
    vN = m * normal; mv = viewMatrix * bendWorld(vec4(w + m * position * scale, 1.0));
  }
  vFogD = length(mv.xyz);
  gl_Position = scale <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
${FOG_PARS}
uniform float uNow, uGlow; varying vec3 vN, vQ, vE; varying float vPop, vPh;
void main(){
  float haze = 1.0 - cityFog();
  if (dot(vN, vN) < 0.1) {
    float r = length(vQ.xy); vec2 q = abs(vQ.xy);
    float blink = pow(max(0.001, 0.5 + 0.5 * sin(uNow * 2.1 + vPh * 40.0)), 6.0);
    float arms = (exp(-q.x * 22.0) * pow(max(0.0, 1.0 - q.y), 2.5) + exp(-q.y * 22.0) * pow(max(0.0, 1.0 - q.x), 2.5)) * (0.15 + 0.85 * blink);
    float g = pow(max(0.0, 1.0 - r), 2.6);
    gl_FragColor = vec4(vec3(1.0, 0.62, 0.26) * (g * 0.26 + arms * 0.42) * uGlow * (1.0 + 2.0 * vPop) * haze, g * 0.16 * haze);
    return;
  }
  // polished brass: it shows the dark sky above, the lit town below, and now and then the moon
  vec3 n = normalize(vN), e = normalize(vE), r = reflect(-e, n);
  vec3 env = mix(vec3(0.95, 0.58, 0.28), vec3(0.055, 0.085, 0.15), smoothstep(-0.35, 0.30, r.y)) * (0.75 + 0.25 * sin(r.x * 9.0 + r.z * 7.0));
  env += vec3(1.0, 0.95, 0.85) * (pow(max(0.0, dot(r, normalize(vec3(-0.45, 0.55, 0.70)))), 22.0) * 2.2 + pow(max(0.0, dot(r, normalize(vec3(0.7, 0.15, 0.7)))), 30.0) * 1.0);
  float crease = smoothstep(0.0, 0.55, length(vQ.xy));
  vec3 c = vec3(1.0, 0.70, 0.31) * (env * 0.66 + 0.05 + 0.17 * max(0.0, dot(n, normalize(vec3(-0.35, 0.65, 0.68))))) * (0.82 + 0.18 * crease);
  c += vec3(1.0, 0.8, 0.5) * vPop;
  gl_FragColor = vec4(mix(uFogColor, c, haze), 1.0);
}`;
