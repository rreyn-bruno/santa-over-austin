import * as THREE from 'three';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../kit/shaders';
import { BLEND, type Clock } from './common';

/** The snow-globe shimmer that closes over Cotton Street for its big moment. */
export class Dome {
  readonly mesh: THREE.Mesh;
  private u = { uAt: { value: new THREE.Vector4(0, 0, 0, 1) }, uAmt: { value: 0 } };
  constructor(clock: Clock) {
    const g = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI * 0.5);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...worldUniforms(), ...this.u, uNow: clock }, vertexShader: VERT, fragmentShader: FRAG }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 11; this.mesh.visible = false;
  }
  /** amount 0..1; also inflates the dome as it appears. */
  set(x: number, y: number, z: number, r: number, amount: number) {
    this.u.uAt.value.set(x, y, z, r * (0.75 + 0.25 * amount)); this.u.uAmt.value = amount; this.mesh.visible = amount > 0.003;
  }
}
const VERT = /* glsl */ `
${BEND_PARS}
uniform vec4 uAt; varying vec3 vN, vE; varying float vFogD;
void main(){
  vec4 w = bendWorld(vec4(uAt.xyz + position * uAt.w, 1.0)), mv = viewMatrix * w;
  vN = position; vE = cameraPosition - w.xyz; vFogD = length(mv.xyz); gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */ `
${FOG_PARS}
uniform float uNow, uGlow, uAmt; varying vec3 vN, vE;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main(){
  vec3 n = normalize(vN), e = normalize(vE);
  float rim = pow(clamp(1.0 - dot(n, e), 0.001, 1.0), 3.2);
  float ang = atan(n.x, n.z);
  vec3 c = mix(vec3(0.34, 0.48, 0.70), vec3(0.95, 0.62, 0.32), smoothstep(0.45, 0.0, n.y) * 0.6) * rim * 0.55; // cold glass, warm where it meets the lit snow
  float sweep = pow(max(0.001, 0.5 + 0.5 * sin(ang * 1.0 + n.y * 4.0 - uNow * 1.6)), 24.0);
  c += vec3(1.0, 0.72, 0.42) * sweep * (0.03 + rim * 0.35);
  float gl = pow(max(0.001, dot(n, normalize(vec3(-0.45, 0.72, 0.62)))), 60.0); // window glint on the glass
  c += vec3(0.8, 0.9, 1.0) * gl * 0.22;
  vec2 g = vec2(ang * 16.0, n.y * 22.0), id = floor(g); float r = h(id);
  c += vec3(0.85, 0.90, 1.0) * step(0.95, r) * smoothstep(0.22, 0.0, length(fract(g) - 0.5)) * pow(max(0.001, 0.5 + 0.5 * sin(uNow * (2.0 + r * 4.0) + r * 80.0)), 6.0) * 0.8;
  gl_FragColor = vec4(c * uAmt * smoothstep(0.0, 0.08, n.y) * uGlow * (1.0 - cityFog()), 0.0);
}`;
