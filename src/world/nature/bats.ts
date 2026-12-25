import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { BEND_PARS, FOG_PARS, LIGHT_PARS, worldUniforms } from '../../kit/shaders';
import { FONT_DISPLAY, FONT_SIGN, fitText } from '../../kit/signs';
import { C, WARM_BULBS } from '../../core/palette';
import { clamp, damp, makeRng } from '../../core/rng';
import { CAMERA_YAW, EGGS } from '../layout';
import { garland, lamp } from '../props/street';
import type { WorldCtx } from '../types';

const COUNT = 44;

/**
 * One free-tailed bat, facing +z, wingspan about 2.4, wearing a tiny Santa hat. `aWing` is how far a vertex
 * sits out along the wing (0 at the body, 1 at the tip) so the shader can flap it.
 */
function batGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], wing: number[] = [], c = new THREE.Color();
  const tri = (hex: number, ...v: number[][]) => { c.setHex(hex); for (const p of v) { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); wing.push(p[3] ?? 0); } };
  const solid = (g: THREE.BufferGeometry, hex: number) => {
    const n = g.index ? g.toNonIndexed() : g, a = n.attributes.position;
    for (let i = 0; i < a.count; i += 3) tri(hex, ...[0, 1, 2].map((k) => [a.getX(i + k), a.getY(i + k), a.getZ(i + k)]));
  };
  const fur = 0x62483a, fur2 = 0x7a5a48, skin = 0x3e2f28, skin2 = 0x524037;
  solid(new THREE.IcosahedronGeometry(0.25, 1).scale(1, 0.9, 1.7), fur);
  solid(new THREE.IcosahedronGeometry(0.235, 1).translate(0, 0.12, 0.46), fur2);
  solid(new THREE.ConeGeometry(0.05, 0.45, 4).rotateX(-1.7).translate(0, -0.02, -0.6), skin); // the free tail
  for (const s of [-1, 1]) {
    solid(new THREE.ConeGeometry(0.11, 0.26, 4).rotateZ(-s * 0.6).translate(s * 0.23, 0.27, 0.42), fur);
    solid(new THREE.IcosahedronGeometry(0.045, 0).translate(s * 0.1, 0.17, 0.67), 0x0c0b0d);
    // scalloped membrane: shoulder, wrist, tip, two trailing points, hip
    const S = [s * 0.16, 0.05, 0.3, 0], W = [s * 0.74, 0.05, 0.54, 0.5], T = [s * 1.5, 0.05, 0.08, 1], A = [s * 1.06, 0.05, -0.4, 0.72], M = [s * 0.86, 0.05, -0.06, 0.58], B = [s * 0.54, 0.05, -0.52, 0.34], H = [s * 0.13, 0.05, -0.36, 0];
    const f = (hex: number, a: number[], b: number[], d: number[]) => (s > 0 ? tri(hex, a, b, d) : tri(hex, a, d, b));
    f(skin2, W, T, A); f(skin, W, A, M); f(skin2, W, M, B); f(skin, S, W, B); f(skin2, S, B, H);
  }
  // hat, tipped back at a jaunty angle
  const hat = (g: THREE.BufferGeometry) => g.rotateX(-0.42).rotateZ(0.16).translate(0.02, 0.33, 0.42);
  solid(hat(new THREE.CylinderGeometry(0.19, 0.21, 0.085, 7)), 0xcfc6b8);
  solid(hat(new THREE.ConeGeometry(0.165, 0.43, 7).translate(0, 0.24, 0)), 0xb01f27);
  solid(hat(new THREE.IcosahedronGeometry(0.085, 0).translate(0, 0.48, 0)), 0xcfc6b8);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1));
  return g;
}

export default function bats(ctx: WorldCtx) {
  const egg = EGGS.find((e) => e.id === 'bats')!;
  sign(ctx);

  const rng = makeRng(1500000), base = batGeometry(), geo = new THREE.InstancedBufferGeometry();
  for (const k of ['position', 'color', 'aWing']) geo.setAttribute(k, base.attributes[k]);
  const info = new Float32Array(COUNT * 4), info2 = new Float32Array(COUNT * 2);
  for (let i = 0; i < COUNT; i++) {
    info.set([i / COUNT + rng.range(-0.008, 0.008), rng.range(-1, 1), rng.range(-1, 1), rng()], i * 4);
    info2.set([rng.range(1.02, 1.4), rng.range(8.5, 12)], i * 2);
  }
  geo.setAttribute('aBat', new THREE.InstancedBufferAttribute(info, 4));
  geo.setAttribute('aBat2', new THREE.InstancedBufferAttribute(info2, 2));
  geo.instanceCount = COUNT;
  const own = { uLap: { value: 0 }, uWild: { value: 0 }, uHome: { value: new THREE.Vector3(egg.x, 11.5, egg.z) }, uLure: { value: new THREE.Vector3() } };
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...worldUniforms(), ...own }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${BEND_PARS}
      uniform float uTime, uLap, uWild; uniform vec3 uHome, uLure;
      attribute vec3 color; attribute float aWing; attribute vec4 aBat; attribute vec2 aBat2;
      varying vec3 vCol; varying float vFogD; varying vec3 vW;
      // a rolling ribbon that doubles back over itself
      vec3 ribbon(float s){
        float a = s * 6.28318, r = 1.0 + uWild * 0.35;
        return vec3(cos(a) * 11.5 * r + sin(a * 2.0) * 3.0, sin(a * 2.0 + 0.6) * (3.0 + uWild * 1.6) + sin(a * 3.0) * 0.8, sin(a) * 8.0 * r);
      }
      vec3 place(float s){
        float a = s * 6.28318, w = 1.4 + uWild * 1.2;
        vec3 p = ribbon(s);
        p += vec3(cos(a) * aBat.y, aBat.z * 0.9, sin(a) * aBat.y) * w * (0.6 + 0.4 * sin(a * 3.0 + 1.0));
        p.y += sin(uTime * 2.3 + aBat.w * 40.0) * 0.35;
        return uHome + p + uLure * (0.5 + 0.5 * aBat.w);
      }
      void main(){
        float s = aBat.x + uLap;
        vec3 o = place(s), fwd = normalize(place(s + 0.012) - o), nxt = normalize(place(s + 0.05) - o);
        vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fwd)), up = cross(fwd, right);
        float bank = clamp(dot(nxt - fwd, right) * 2.4, -0.9, 0.9); // lean into the turn
        vec3 r2 = right * cos(bank) - up * sin(bank), u2 = up * cos(bank) + right * sin(bank);
        float beat = sin(uTime * aBat2.y * (1.0 + uWild * 0.5) + aBat.w * 30.0), lag = sin(uTime * aBat2.y * (1.0 + uWild * 0.5) + aBat.w * 30.0 - 0.9);
        vec3 p = position;
        float sd = sign(p.x), k = aWing;
        p.y += k * (0.10 + beat * 0.42) + k * k * lag * 0.42;
        p.x -= sd * k * k * abs(beat) * 0.22;
        p.y -= (1.0 - smoothstep(0.0, 0.2, k)) * beat * 0.06;
        vec3 w = o + (r2 * p.x + u2 * p.y + fwd * p.z) * aBat2.x;
        vCol = color; vW = w;
        vec4 mv = viewMatrix * bendWorld(vec4(w, 1.0));
        vFogD = length(mv.xyz); gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${FOG_PARS} ${LIGHT_PARS}
      varying vec3 vCol; varying vec3 vW;
      void main(){
        vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
        if (dot(n, cameraPosition - vW) < 0.0) n = -n;
        float moon = max(0.0, dot(n, normalize(vec3(-0.62, 0.76, -0.2)))), lamp = max(0.0, dot(n, normalize(vec3(-0.75, -0.35, 0.45)))), front = max(0.0, dot(n, normalize(cameraPosition - vW)));
        float rim = pow(1.0 - front, 3.0), warm = min(1.0, kitLum(texture2D(uLight, (vW.xz - uLightRect.xy) * uLightRect.zw).rgb) * 1.6);
        vec3 c = vCol * (vec3(0.52, 0.60, 0.80) * (0.55 + moon * 1.2) + vec3(1.0, 0.66, 0.38) * (lamp * 1.0 + 0.22) * (0.45 + warm)) + vec3(0.075, 0.095, 0.140) * rim;
        c += vCol * step(vCol.g * 3.0, vCol.r) * 0.45; // the hats still have to read
        gl_FragColor = vec4(mix(c, uFogColor, cityFog()), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  ctx.root.add(mesh);

  const lure = own.uLure.value;
  ctx.onFrame((f) => {
    const dx = f.sleigh.x - egg.x, dz = f.sleigh.z - egg.z, d = Math.hypot(dx, dz), far = d > 260 && d < 5000;
    mesh.visible = !far;
    if (far) return;
    const near = clamp(1 - (d - 16) / 34, 0, 1);
    own.uWild.value = damp(own.uWild.value, near, 2.2, f.dt);
    own.uLap.value = (own.uLap.value + f.dt * (0.055 + own.uWild.value * 0.10)) % 1;
    // the colony leans toward Santa as he passes
    lure.set(damp(lure.x, dx * near * 0.4, 1.6, f.dt), damp(lure.y, near * 5, 1.6, f.dt), damp(lure.z, dz * near * 0.4, 1.6, f.dt));
  });
}

/** Hand-painted notice on the south bank. */
function sign(ctx: WorldCtx) {
  const b = new Builder(), x = 21, z = 173.5;
  b.push(x, 0, z, CAMERA_YAW * 0.8);
  for (const s of [-4.4, 4.4]) b.cyl(0.24, 0.3, 7.6, 7, C.wood, { x: s, z: -0.36, snow: 0 }).cone(0.42, 0.45, 7, C.wood, { x: s, y: 7.6, z: -0.36 });
  b.box(10.6, 5.2, 0.35, 0x4d3a2d, { y: 1.9, mat: 'wood' }).box(11.2, 0.35, 0.8, C.wood, { y: 7.05 });
  b.sign('bats-notice', 10.1, 4.75, (g, w, h) => {
    g.fillStyle = '#1d2a33'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b8924e'; g.lineWidth = 5; g.strokeRect(9, 9, w - 18, h - 18);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#e9dfc8'; fitText(g, 'Gone to Mexico.', w / 2, h * 0.27, w * 0.84, h * 0.3, FONT_DISPLAY);
    g.fillStyle = '#d3a551'; fitText(g, 'BACK IN SPRING.', w / 2, h * 0.56, w * 0.8, h * 0.29, FONT_SIGN, '700');
    g.fillStyle = '#c98a76'; fitText(g, '— THE BATS', w / 2 + w * 0.06, h * 0.82, w * 0.5, h * 0.19, FONT_SIGN, '600');
    // a small bat, for the avoidance of doubt
    const c = w * 0.2, y = h * 0.81, u = h * 0.1;
    g.fillStyle = '#8d8478'; g.beginPath(); g.moveTo(c, y - u * 0.5);
    for (const k of [1, -1]) { const q = (a: number, d: number) => g.lineTo(c + k * a * u, y + d * u); if (k > 0) { q(0.35, -0.9); q(0.5, -0.35); q(1.4, -0.9); q(2.5, 0.1); q(1.7, 0.05); q(1.2, 0.55); q(0.6, 0.35); q(0, 0.9); } else { q(0.6, 0.35); q(1.2, 0.55); q(1.7, 0.05); q(2.5, 0.1); q(1.4, -0.9); q(0.5, -0.35); q(0.35, -0.9); } }
    g.fill();
  }, { y: 2.12, z: 0.18, glow: 0.16 });
  garland(b, [-5, 7.3, 0.35], [5, 7.3, 0.35], 0.35, WARM_BULBS);
  // a Santa hat somebody hung on the corner post
  b.cyl(0.55, 0.6, 0.25, 9, C.cream, { x: 4.4, y: 7.75, snow: 0 }).cone(0.5, 1.1, 10, C.red, { x: 4.4, y: 7.95, rz: -0.2, snow: 0.3, smooth: true, mat: 'cloth' }).sphere(0.2, C.cream, { x: 4.65, y: 9.05, snow: 0, smooth: true, mat: 'fur' });
  for (const s of [-2.6, 2.6]) b.rod([s, 7.2, 0.4], [s, 7.7, 1.5], 0.05, C.ink, { snow: 0 }).cyl(0.1, 0.3, 0.3, 8, C.ink, { x: s, y: 7.5, z: 1.5, rx: -0.5 }).pushR(s, 5.2, 1.0, 1.4, 0, 0).pool(0, 0, 2.6, C.amber, 0.34, 0).pop();
  b.pool(0, 2.4, 4.2, C.amber, 0.26);
  b.pop();
  lamp(b, x - 7.2, z + 2.4);
  ctx.add(b); ctx.solid(x, z, 11, 2, 8, CAMERA_YAW * 0.8);
}
