import * as THREE from 'three';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../kit/shaders';
import { BLEND, type Clock } from './common';

const N = 48, STRANDS = 4;

/**
 * A ribbon of light that remembers where its head has been. The path lives in a uniform array, so the mesh itself
 * never changes: each of four strands weaves around the path, sinks, widens and dissolves with age.
 */
export class Ribbon {
  readonly mesh: THREE.Mesh;
  private path = new Float32Array(N * 4); // xyz, birth time
  private info = new Float32Array(N * 4); // distance travelled, aurora amount, strength, unused
  private lastPush = -10; private lastCall = -10; private dist = 0; private head = new THREE.Vector3();

  constructor(private clock: Clock, private life: number, width: number, order: number) {
    const v: number[] = [], idx: number[] = [];
    for (let s = 0; s < STRANDS; s++) for (let i = 0; i < N; i++) {
      v.push(i, -1, s, i, 1, s);
      if (i < N - 1) { const o = (s * N + i) * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      ...BLEND, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { ...worldUniforms(), uNow: clock, uPath: { value: this.path }, uInfo: { value: this.info }, uLife: { value: life }, uWidth: { value: width } },
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
  }

  /** Move the head. Call every frame while the ribbon should flow; it dissolves by itself afterwards. */
  move(p: THREE.Vector3, aurora: number, strength = 1) {
    const now = this.clock.value, step = p.distanceTo(this.head);
    if (now - this.lastCall > 0.25 || step > 30) this.restart(p, now); else this.dist += step;
    this.head.copy(p); this.lastCall = now;
    if (now - this.lastPush >= this.life / (N - 3)) {
      this.path.copyWithin(4, 0, (N - 1) * 4); this.info.copyWithin(4, 0, (N - 1) * 4);
      this.lastPush = now;
    }
    this.path[0] = p.x; this.path[1] = p.y; this.path[2] = p.z; this.path[3] = now;
    this.info[0] = this.dist; this.info[1] = aurora; this.info[2] = strength;
  }
  private restart(p: THREE.Vector3, now: number) {
    for (let i = 0; i < N; i++) {
      this.path[i * 4] = p.x; this.path[i * 4 + 1] = p.y; this.path[i * 4 + 2] = p.z; this.path[i * 4 + 3] = now - (i ? 1e3 : 0);
      this.info[i * 4] = this.dist; this.info[i * 4 + 2] = 0;
    }
    this.lastPush = now;
  }
  update() { this.mesh.visible = this.clock.value - this.lastCall < this.life; }
}

const VERT = /* glsl */ `
${BEND_PARS}
#define N ${N}
uniform float uNow, uLife, uWidth; uniform vec4 uPath[N]; uniform vec4 uInfo[N];
varying float vV, vAge, vAlong, vStrand, vAurora, vFogD, vK;
vec3 flow(int i){ // horizontal direction of travel at a sample
  vec3 d = uPath[max(i - 1, 0)].xyz - uPath[min(i + 1, N - 1)].xyz;
  return length(d) > 0.001 ? normalize(d) : vec3(0.0, 0.0, 1.0);
}
vec3 strand(int i, float s){
  float age = uNow - uPath[i].w, au = uInfo[i].y, along = uInfo[i].x;
  vec3 dir = flow(i), side = normalize(cross(dir, vec3(0.0, 1.0, 0.0)) + vec3(1e-4, 0.0, 0.0)), up = cross(side, dir);
  float open = smoothstep(0.0, 0.7, age);
  float a = along * 0.16 + s * 1.5708 + age * 1.1;
  float amp = (s < 0.5 && au < 0.5 ? 0.12 : 1.0) * mix(0.7, 1.7, au) * uWidth * (0.25 + open);
  vec3 p = uPath[i].xyz + side * cos(a) * amp + up * sin(a) * amp * 0.65;
  p.y -= age * 0.5 + age * age * 1.0;
  return p;
}
void main(){
  int i = int(position.x + 0.5); float s = position.z;
  float age = max(0.0, uNow - uPath[i].w), u = clamp(age / uLife, 0.0, 1.0), au = uInfo[i].y;
  vec3 c = strand(i, s), t = strand(max(i - 1, 0), s) - strand(min(i + 1, N - 1), s);
  vec4 w = bendWorld(vec4(c, 1.0));
  vec3 eye = normalize(cameraPosition - w.xyz);
  vec3 across = cross(length(t) > 0.001 ? normalize(t) : vec3(1.0, 0.0, 0.0), eye);
  across = length(across) > 0.001 ? normalize(across) : vec3(0.0, 1.0, 0.0);
  float wide = uWidth * mix(s < 0.5 ? 1.0 : 0.34, 0.95, au) * smoothstep(-0.02, 0.22, age) * (1.0 + u * 0.7);
  w.xyz += across * position.y * wide;
  vec4 mv = viewMatrix * w;
  vV = position.y; vAge = u; vAlong = uInfo[i].x; vStrand = s; vAurora = au; vK = uInfo[i].z; vFogD = length(mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */ `
${FOG_PARS}
uniform float uNow, uGlow;
varying float vV, vAge, vAlong, vStrand, vAurora, vK;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float e = clamp(1.0 - abs(vV), 0.0, 1.0), age = clamp(vAge, 0.0, 1.0); // antialiasing can sample outside the edge
  float silk = n(vec2(vAlong * 0.22 - uNow * 0.8, vV * 3.5 + vStrand * 9.0)); // long combed streaks
  float body = pow(e, 1.7) * (0.35 + 0.9 * silk) + pow(e, 9.0) * 0.55;
  vec3 gold = mix(vec3(1.0, 0.62, 0.24), vec3(0.95, 0.34, 0.08), age);
  float q = mod(vStrand + vAlong * 0.018 + uNow * 0.25, 4.0);
  vec3 cs[4]; cs[0] = vec3(1.0, 0.60, 0.20); cs[1] = vec3(1.0, 0.80, 0.52); cs[2] = vec3(0.50, 0.66, 0.90); cs[3] = vec3(1.0, 0.44, 0.12);
  int k = int(q); vec3 aur = mix(cs[k], cs[(k + 1) % 4], smoothstep(0.55, 1.0, fract(q)));
  float dust = step(0.90, h(floor(vec2(vAlong * 3.0, vV * 5.0 + 5.0)))) * (0.5 + 0.5 * sin(uNow * 14.0 + vAlong * 7.0));
  float fade = pow(1.0 - age, 1.5) * smoothstep(0.0, 0.05, age) * clamp(vK, 0.0, 1.3);
  vec3 c = mix(gold, aur, clamp(vAurora, 0.0, 1.0)) * (body + dust * e * 1.4) * mix(vStrand < 0.5 ? 0.46 : 0.30, 0.46, vAurora);
  fade *= uGlow * (1.0 - cityFog() * 0.7);
  gl_FragColor = vec4(c * fade, min(0.6, body * fade * 0.42)); // a little cover keeps gold gold over blue snow
}`;
