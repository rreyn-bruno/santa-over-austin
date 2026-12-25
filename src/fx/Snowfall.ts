import * as THREE from 'three';
import type { Frame } from '../world/types';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../kit/shaders';
import { BLEND } from './common';

const COUNT = 2500;
/** One flake in this many is a big soft one drifting close to the lens. */
const NEAR_EVERY = 16;

/**
 * Gentle snow. A fixed cloud of points is wrapped around the camera's view in the vertex shader, so it follows
 * Santa for ever without any per-frame work, and nearer flakes slide past faster than far ones.
 */
export class Snowfall {
  private points: THREE.Points;
  private u = { uCentre: { value: new THREE.Vector3() }, uLens: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() }, uSnowT: { value: 0 } };
  private density = 1;
  constructor(scene: THREE.Object3D) {
    const p = new Float32Array(COUNT * 3), k = new Float32Array(COUNT * 3);
    for (let i = 0; i < COUNT; i++) {
      for (let j = 0; j < 3; j++) p[i * 3 + j] = Math.random();
      const near = i % NEAR_EVERY === 0;
      k[i * 3] = near ? 0.35 + Math.random() * 0.6 : 0.2 + 0.34 * Math.random() ** 2.2; k[i * 3 + 1] = Math.random(); k[i * 3 + 2] = near ? 1 : 0;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.BufferAttribute(k, 3)); // size, phase, near layer
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ ...BLEND, uniforms: { ...worldUniforms(), ...this.u }, vertexShader: VERT, fragmentShader: FRAG }));
    this.points.frustumCulled = false; this.points.renderOrder = 14;
    scene.add(this.points);
  }
  setDensity(n: number) { this.density = Math.min(1, Math.max(0, n)); }
  update(f: Frame, focus: THREE.Vector3) {
    const { uCentre, uLens, uDrift, uSnowT } = this.u, cam = f.camera.position, t = (uSnowT.value += f.dt);
    uLens.value.copy(cam);
    uCentre.value.lerpVectors(focus, cam, 0.35);
    // slow wandering breeze; integrated here so gusts never make flakes jump
    uDrift.value.x += (1.3 + Math.sin(t * 0.23) * 1.1) * f.dt; uDrift.value.y -= 3.4 * f.dt; uDrift.value.z += (0.5 + Math.sin(t * 0.17 + 2) * 0.7) * f.dt;
    const n = Math.floor(COUNT * this.density * (f.low ? 0.48 : 1));
    this.points.geometry.setDrawRange(0, n); this.points.visible = n > 0;
  }
}

const VERT = /* glsl */ `
${BEND_PARS}
uniform vec3 uCentre, uLens, uDrift; uniform float uSnowT, uPixel;
attribute vec3 aK; varying float vA, vNear, vFogD;
void main(){
  bool near = aK.z > 0.5;
  vec3 box = near ? vec3(74.0, 60.0, 74.0) : vec3(190.0, 96.0, 190.0), c = near ? uLens : uCentre;
  float ph = aK.y * 6.283, fall = 0.7 + 0.6 * fract(aK.y * 7.3);
  vec3 p = position * box + uDrift * vec3(1.0, fall, 1.0);
  p.xz += vec2(sin(uSnowT * 0.9 + ph), cos(uSnowT * 0.7 + ph * 2.0)) * (near ? 1.4 : 0.8);
  vec3 q = fract((p - c) / box + 0.5) - 0.5;                       // wrap into the box around the view
  float edge = smoothstep(0.5, 0.42, max(max(abs(q.x), abs(q.y)), abs(q.z)));
  p = c + q * box;
  vec4 mv = viewMatrix * bendWorld(vec4(p, 1.0));
  vFogD = length(mv.xyz); vNear = aK.z;
  float px = aK.x * uPixel / max(1.0, -mv.z);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(px, 1.5, 90.0);
  vA = edge * min(1.0, px / 1.5) * (near ? 0.13 * smoothstep(9.0, 22.0, -mv.z) : 0.62 * smoothstep(8.0, 26.0, -mv.z)) * smoothstep(0.0, 1.5, p.y);
}`;
const FRAG = /* glsl */ `
${FOG_PARS}
varying float vA, vNear;
void main(){
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float m = vNear > 0.5 ? pow(max(0.0, 1.0 - r * r), 1.5) : pow(max(0.0, 1.0 - r), 1.2);
  float a = m * vA * (1.0 - cityFog() * 0.8);
  if (a < 0.004) discard;
  gl_FragColor = vec4(vec3(0.66, 0.74, 1.0) * a, a * 0.55);
}`;
