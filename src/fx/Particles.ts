import * as THREE from 'three';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../kit/shaders';
import { BLEND, rand, SDF, type Clock, type Tint } from './common';

export const enum Shape { Glow, Spark, Star, Heart, Flake, Confetti, Bell, Streak }

/** A family of particles. Ranges are [min, max]. */
export interface Style {
  shape: Shape; size: readonly [number, number]; life: readonly [number, number];
  gravity?: number; drag?: number;
  /** 0..1 how strongly it blinks. */
  twinkle?: number;
  /** Radians per second, either direction. */
  spin?: number;
  /** Sideways flutter in world units. */
  sway?: number;
  /** Size multiplier reached at the end of life. */
  grow?: number;
}

const STRIDE = 20, CAP = 6144;

/**
 * Every loose particle in the game: one ring buffer, one draw call. The CPU writes a particle once at birth;
 * flight (velocity, drag, gravity, flutter), fading and shape are all worked out in the shader.
 */
export class Particles {
  readonly points: THREE.Points;
  /** Scales how many particles recipes spawn; lowered on weak devices. */
  density = 1;
  private a = new Float32Array(CAP * STRIDE);
  private buf = new THREE.InterleavedBuffer(this.a, STRIDE);
  private head = 0; private dirty = 0; private aliveUntil = -1;

  constructor(private clock: Clock) {
    for (let i = 0; i < CAP; i++) { this.a[i * STRIDE + 3] = -1e4; this.a[i * STRIDE + 7] = 0.001; }
    this.buf.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.BufferGeometry();
    const attr = (name: string, size: number, offset: number) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buf, size, offset));
    attr('position', 3, 0); attr('aBirth', 1, 3); attr('aVel', 4, 4); attr('aCol', 4, 8); attr('aLook', 4, 12); attr('aMove', 4, 16);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...worldUniforms(), uNow: clock }, vertexShader: VERT, fragmentShader: FRAG }));
    this.points.frustumCulled = false; this.points.renderOrder = 12;
  }

  /** How many to spawn for a nominal count. */
  n(count: number) { return Math.max(1, Math.round(count * this.density)); }

  emit(s: Style, x: number, y: number, z: number, vx: number, vy: number, vz: number, c: Tint, delay = 0, size = 1, life = 1) {
    const a = this.a, o = this.head * STRIDE, born = this.clock.value + delay, l = rand(s.life[0], s.life[1]) * life;
    a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = born;
    a[o + 4] = vx; a[o + 5] = vy; a[o + 6] = vz; a[o + 7] = l;
    a[o + 8] = c[0]; a[o + 9] = c[1]; a[o + 10] = c[2]; a[o + 11] = s.shape;
    a[o + 12] = rand(s.size[0], s.size[1]) * size; a[o + 13] = s.grow ?? 1; a[o + 14] = (s.spin ?? 0) * rand(-1, 1); a[o + 15] = Math.random();
    a[o + 16] = s.gravity ?? 0; a[o + 17] = Math.max(0.02, s.drag ?? 0); a[o + 18] = s.twinkle ?? 0; a[o + 19] = s.sway ?? 0;
    this.aliveUntil = Math.max(this.aliveUntil, born + l);
    this.head = (this.head + 1) % CAP; this.dirty = Math.min(CAP, this.dirty + 1);
  }

  /** Send only the newly born particles to the GPU. */
  flush() {
    if (this.dirty) {
      const from = (this.head - this.dirty + CAP) % CAP, first = Math.min(this.dirty, CAP - from);
      this.buf.addUpdateRange(from * STRIDE, first * STRIDE);
      if (first < this.dirty) this.buf.addUpdateRange(0, (this.dirty - first) * STRIDE);
      this.buf.needsUpdate = true; this.dirty = 0;
    }
    this.points.visible = this.clock.value < this.aliveUntil;
  }
}

const VERT = /* glsl */ `
${BEND_PARS}
uniform float uNow, uPixel;
attribute float aBirth;
attribute vec4 aVel, aCol, aLook, aMove; // velocity+life, colour+shape, size/grow/spin/seed, gravity/drag/twinkle/sway
varying vec3 vCol; varying float vFogD; varying vec2 vRot; varying float vPx; varying float vFlip; varying float vHot; varying float vFade;
flat varying int vShape;
void main(){
  float age = uNow - aBirth, life = aVel.w, u = age / life;
  if (age < 0.0 || u >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  vShape = int(aCol.w + 0.5);
  float k = aMove.y, e = exp(-k * age);
  vec3 g = vec3(0.0, aMove.x, 0.0);
  vec3 p = position + (aVel.xyz - g / k) * (1.0 - e) / k + g * age / k;
  float ph = aLook.w * 6.283;
  p.xz += aMove.w * min(1.0, age * 1.5) * vec2(sin(age * 2.3 + ph), cos(age * 1.9 + ph * 3.0));
  vec4 mv = viewMatrix * bendWorld(vec4(p, 1.0));
  vFogD = length(mv.xyz);
  if (vShape == 0) mv.xyz *= 1.0 - aLook.x * 0.75 / vFogD; // lift big glows clear of the ground they light
  gl_Position = projectionMatrix * mv;

  float pop = vShape >= 2 && vShape <= 6 ? 1.0 - pow(1.0 - min(1.0, age * 5.0), 3.0) * (1.0 - age * 6.0) : min(1.0, 0.35 + age * 9.0);
  float size = aLook.x * pop * mix(1.0, aLook.y, u);
  float ang = ph + aLook.z * age;
  if (vShape == 6 || vShape == 3) ang = sin(age * 3.0 + ph) * 0.35;            // bells and hearts rock, they don't spin
  if (vShape == 1) ang = aLook.z * age;
  if (vShape == 7) {
    vec3 v = mat3(viewMatrix) * ((aVel.xyz - g / k) * e + g / k);
    ang = atan(v.y, v.x + 1e-4); size *= 1.0 + min(2.4, length(v.xy) * 0.09);
  }
  vRot = vec2(cos(ang), sin(ang));
  vFlip = sin(age * (5.0 + aLook.w * 6.0) + ph);
  float px = size * uPixel / -mv.z;
  vPx = clamp(px, 1.6, 420.0);
  gl_PointSize = vPx;
  float tw = mix(1.0, 0.15 + 1.2 * pow(max(0.001, 0.5 + 0.5 * sin(age * (9.0 + 13.0 * fract(aLook.w * 7.7)) + ph)), 2.0), aMove.z);
  float fade = smoothstep(1.0, 0.55, u) * tw * min(1.0, px / 1.6);
  vHot = exp(-age * 7.0);
  vCol = aCol.rgb * fade;
  vFade = fade;
}`;

const FRAG = /* glsl */ `
${FOG_PARS}
${SDF}
uniform float uGlow;
varying vec3 vCol; varying vec2 vRot; varying float vPx; varying float vFlip; varying float vHot; varying float vFade;
flat varying int vShape;
float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
void main(){
  vec2 p = (gl_PointCoord - 0.5) * 2.0; p.y = -p.y;
  p = vec2(p.x * vRot.x + p.y * vRot.y, p.y * vRot.x - p.x * vRot.y);
  float r = length(p), aa = 2.4 / vPx, light = 0.0, solid = 0.0, shade = 1.0;
  float halo = pow(max(0.0, 1.0 - r), 2.4);
  if (vShape == 0) light = halo;
  else if (vShape == 1) {
    vec2 q = abs(p);
    float arms = exp(-q.x * 26.0) * pow(max(0.0, 1.0 - q.y), 2.0) + exp(-q.y * 26.0) * pow(max(0.0, 1.0 - q.x), 2.0);
    light = arms * 0.95 + halo * 0.45 + smoothstep(0.2, 0.05, r) * 0.6;
  } else if (vShape == 7) {
    light = exp(-p.y * p.y * 170.0) * pow(max(0.0, 1.0 - abs(p.x)), 1.4) * (0.55 + 0.45 * p.x) * 1.7 + halo * 0.12;
  } else if (vShape == 5) {
    vec2 q = abs(vec2(p.x, p.y / max(0.12, abs(vFlip))));
    solid = smoothstep(aa, -aa, max(q.x - 0.42, q.y - 0.72));
    shade = 0.68 + 0.42 * vFlip;
  } else {
    float d;
    if (vShape == 2) { d = sdStar5(p, 0.8, 0.46); float a = atan(p.x, p.y + 1e-5) / 0.628318; shade = mix(0.72, 1.18, step(0.5, fract(a * 0.5 + 0.001))); }
    else if (vShape == 3) { d = sdHeart(p * 1.12); shade = 0.9 + 0.7 * smoothstep(0.3, 0.0, length(p - vec2(-0.3, 0.32))); }
    else if (vShape == 4) {
      float a = atan(p.x, p.y + 1e-5), s = 1.0471976; a = abs(mod(a + s * 0.5, s) - s * 0.5);
      vec2 q = r * vec2(sin(a), cos(a));
      d = min(seg(q, vec2(0.0), vec2(0.0, 0.82)), min(seg(q, vec2(0.0, 0.36), vec2(0.17, 0.53)), seg(q, vec2(0.0, 0.58), vec2(0.15, 0.73)))) - 0.045;
    } else {
      vec2 q = vec2(abs(p.x), p.y);
      float w = q.y > 0.15 ? sqrt(max(0.0, 0.1225 - (q.y - 0.15) * (q.y - 0.15))) : 0.35 + 0.24 * pow(max(0.0, 0.15 - q.y) / 0.55, 2.0);
      d = max((q.x - w) * 0.85, max(q.y - 0.52, -0.42 - q.y));
      d = min(d, length(q - vec2(min(q.x, 0.6), -0.44)) - 0.08);
      d = min(d, min(length(q - vec2(0.0, -0.62)) - 0.15, abs(length(q - vec2(0.0, 0.6)) - 0.11) - 0.04));
      shade = (0.8 + 0.6 * smoothstep(0.28, 0.0, abs(p.x + 0.16))) * (1.0 - 0.45 * smoothstep(0.05, 0.0, abs(q.y + 0.34)));
    }
    solid = smoothstep(aa, -aa, d);
    light = 0.30 * exp(-max(0.0, d) * 5.0) * smoothstep(1.0, 0.55, r) * (1.0 - solid);
  }
  float haze = 1.0 - cityFog() * 0.7;
  vec3 c = vCol * (light + solid * shade) + vec3(1.0, 0.85, 0.65) * light * vHot * 0.5 * vFade;
  float a = solid * min(1.0, vFade) * (vShape == 5 ? 1.0 : 0.72);
  if (light + solid < 0.004) discard;
  gl_FragColor = vec4(c * mix(uGlow, 1.0, solid) * haze, a * haze);
}`;
