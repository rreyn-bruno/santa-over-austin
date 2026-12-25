import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { BEND_PARS, FOG_PARS, worldUniforms } from '../../kit/shaders';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng } from '../../core/rng';
import { CAMERA_YAW, lakeAt } from '../layout';
import { lamp, wreath } from '../props/street';
import { BRIDGES, bridgeGlows, glowCard, type Glow } from './bridges';
import type { WorldCtx } from '../types';

export const WATER_Y = -1.6;

const NOISE = /* glsl */ `
float wHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 wNoise(vec2 p){
  vec2 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
  float a = wHash(i), b = wHash(i+vec2(1,0)), c = wHash(i+vec2(0,1)), d = wHash(i+vec2(1,1));
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));
}`;

/** Dark indigo water mirroring a make-believe skyline, with a rim of ice. */
function water(ctx: WorldCtx) {
  const mat = new THREE.ShaderMaterial({
    uniforms: worldUniforms(),
    vertexShader: /* glsl */ `
      ${BEND_PARS}
      attribute vec2 aShore; varying vec2 vShore; varying vec3 vP; varying float vFogD;
      void main(){
        vShore = aShore; vP = position;
        vec4 mv = viewMatrix * bendWorld(vec4(position, 1.0));
        vFogD = length(mv.xyz); gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      ${FOG_PARS} ${NOISE}
      uniform float uTime, uGlow; uniform vec3 uFocus;
      varying vec2 vShore; varying vec3 vP; // aShore = distance inside the shoreline, distance to the north bank
      // lights on the north bank seen in the mirror: x along the shore, y height
      vec3 city(float x, float y, float cell, float seed){
        float id = floor(x / cell); float h = wHash(vec2(id, seed)), h2 = wHash(vec2(id, seed + 7.0));
        float c = (id + 0.3 + 0.4 * h) * cell, w = 0.10 * cell + 0.012 * y;
        float town = exp(-pow((x + 40.0) / 150.0, 2.0)) + 0.35 * exp(-pow((x - 170.0) / 120.0, 2.0));
        float top = 7.0 + town * 58.0 * h2 * h2 + 4.0 * h2;
        float lamp = exp(-pow((x - c) / w, 2.0)) * smoothstep(top, top * 0.35, y) * step(0.30, h2);
        vec3 tint = h < 0.55 ? vec3(1.0, 0.56, 0.20) : h < 0.72 ? vec3(1.0, 0.74, 0.42) : h < 0.84 ? vec3(1.0, 0.26, 0.24) : h < 0.93 ? vec3(0.28, 0.85, 0.66) : vec3(0.45, 0.62, 1.0);
        return tint * lamp * (0.35 + 0.65 * h);
      }
      void main(){
        float t = uTime; vec2 p = vP.xz;
        float dist = length(cameraPosition - vP), calm = 1.0 - smoothstep(110.0, 260.0, dist);
        vec3 a = wNoise(p * vec2(0.16, 0.42) + vec2(t * 0.16, t * 0.30));
        vec3 b = wNoise(p * vec2(0.50, 1.35) + vec2(-t * 0.36, t * 0.52) + a.yz * 0.4);
        vec2 n = a.yz * vec2(0.030, 0.062) + b.yz * vec2(0.022, 0.058) * calm;
        vec3 V = normalize(vP - cameraPosition), N = normalize(vec3(n.x, 1.0, n.y)), R = reflect(V, N);
        float fres = 0.06 + 0.94 * pow(1.0 - max(0.0, -V.y), 4.0);

        // body colour: deep indigo, with a broad violet sheen riding the swell
        float swell = wNoise(p * vec2(0.018, 0.05) + t * 0.02).x;
        vec3 col = mix(vec3(0.010, 0.013, 0.058), vec3(0.030, 0.026, 0.110), swell);
        col += mix(vec3(0.030, 0.026, 0.13), vec3(0.21, 0.08, 0.17), smoothstep(0.62, 0.12, R.y)) * (0.20 + fres * 0.9);
        col += vec3(0.05, 0.06, 0.15) * smoothstep(0.52, 0.95, b.x * 0.6 + a.x * 0.4) * calm;

        // skyline reflection: long shimmering columns, broken by ripples
        float back = max(0.02, -R.z), tt = (vShore.y + 14.0) / back;
        float hx = vP.x + R.x * tt, hy = max(0.0, R.y * tt);
        float brk = smoothstep(0.20, 0.72, wNoise(vec2(p.x * 0.35, p.y * 1.5 + t * 0.9)).x * 0.7 + b.x * 0.45);
        vec3 lit = city(hx, hy, 5.5, 1.0) + city(hx + 2.0, hy, 9.0, 4.0) * 1.15 + city(hx, hy * 1.5, 3.1, 9.0) * 0.45;
        col += lit * (0.22 + 0.85 * brk) * uGlow * 0.62 * smoothstep(-0.2, 2.0, vShore.x);

        // moon glitter: a broken silver path running up toward the moon
        vec2 az = normalize(p - cameraPosition.xz), fw = normalize(uFocus.xz - cameraPosition.xz);
        float cr = fw.x * az.y - fw.y * az.x; // + = right of view centre
        float path = exp(-pow((cr + 0.27) / 0.12, 2.0));
        float gl = wNoise(p * vec2(0.9, 2.9) + vec2(t * 0.5, -t * 0.9)).x * 0.6 + b.x * 0.4;
        col += vec3(0.80, 0.70, 0.95) * smoothstep(0.60, 1.0, gl) * (path * 0.46 + 0.05) * (0.35 + 0.65 * calm);

        // ice shelf: pale plates against the bank, then a thin glassy skin
        float nz = wNoise(p * 0.23 + 3.0).x, nf = wNoise(p * 0.95).x, reach = 0.7 + nz * nz * 5.2 + nf * 0.9;
        float s = vShore.x, ice = smoothstep(reach + 0.10, reach - 0.12, s), skin = smoothstep(reach + 2.2, reach, s) * (1.0 - ice);
        vec2 cp = p * 0.45 + nf * 0.5; float crack = smoothstep(0.07, 0.0, abs(wNoise(cp).x - 0.5)) * 0.5;
        vec3 plate = mix(vec3(0.13, 0.145, 0.32), vec3(0.245, 0.265, 0.48), nf * 0.6 + (1.0 - s / max(0.2, reach)) * 0.4) - crack * 0.08;
        float rim = smoothstep(0.35, 0.0, abs(s - reach + 0.15));
        col = mix(col, col * 0.7 + vec3(0.05, 0.065, 0.14), skin * 0.7);
        col = mix(col, plate + rim * vec3(0.10, 0.12, 0.17) + lit * 0.10, ice);

        // bridges shade the water beneath them
        ${Object.values(BRIDGES).map((b) => `col *= 1.0 - 0.55 * smoothstep(${(b.w / 2 + 2.5).toFixed(1)}, ${(b.w / 2 - 1).toFixed(1)}, abs(p.x - (${(b.x + 1).toFixed(1)})));`).join('\n        ')}
        gl_FragColor = vec4(mix(col, uFogColor, cityFog()), 1.0);
      }`,
  });
  const X0 = -600, X1 = 640, dx = 5, rows = 10, chunk = 40, N = (X1 - X0) / dx;
  for (let c = 0; c < N; c += chunk) {
    const w = Math.min(chunk, N - c), pos: number[] = [], sh: number[] = [], idx: number[] = [];
    for (let i = 0; i <= w; i++) {
      const x = X0 + (c + i) * dx, l = lakeAt(x), R = l.r + 0.8;
      for (let j = 0; j <= rows; j++) {
        const d = -R + (2 * R * j) / rows; pos.push(x, WATER_Y, l.z + d); sh.push(l.r - Math.abs(d), d + l.r);
        if (i < w && j < rows) { const v = i * (rows + 1) + j; idx.push(v, v + 1, v + rows + 1, v + 1, v + rows + 2, v + rows + 1); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aShore', new THREE.Float32BufferAttribute(sh, 2));
    g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere!.radius += 30;
    ctx.root.add(new THREE.Mesh(g, mat));
  }
}

/** Individual lamps mirrored as wavering streaks that run toward the viewer. */
function streaks(ctx: WorldCtx, glows: Glow[]) {
  const pos: number[] = [], uv: number[] = [], col: number[] = [], c = new THREE.Color();
  const fx = Math.sin(CAMERA_YAW), fz = Math.cos(CAMERA_YAW);
  for (const g of glows) {
    const h = g.y - WATER_Y, near = h * 1.0, far = h * 2.6 + 3, hw = 0.55 * g.size; // mirror point sits ~1.66 h in front at the game's camera pitch
    c.setHex(g.color);
    const P = (d: number, s: number) => [g.x + fx * d + fz * s * hw, WATER_Y + 0.06, g.z + fz * d - fx * s * hw];
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const u0 = i / steps, u1 = (i + 1) / steps, a = near + (far - near) * u0, b = near + (far - near) * u1;
      for (const [d, s, u] of [[b, -1, u1], [b, 1, u1], [a, 1, u0], [b, -1, u1], [a, 1, u0], [a, -1, u0]]) { pos.push(...P(d, s)); uv.push(s, u); col.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: worldUniforms(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `${BEND_PARS}
      attribute vec3 aCol; varying vec3 vCol; varying vec2 vUv; varying vec2 vP; varying float vFogD;
      void main(){ vCol = aCol; vUv = uv; vP = position.xz; vec4 mv = viewMatrix * bendWorld(vec4(position, 1.0)); vFogD = length(mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `${FOG_PARS} ${NOISE}
      uniform float uTime, uGlow; varying vec3 vCol; varying vec2 vUv; varying vec2 vP;
      void main(){
        float wob = (wNoise(vec2(vP.x * 0.3, vP.y * 1.6 + uTime * 1.1)).x - 0.5) * 1.1;
        float side = exp(-pow((vUv.x + wob) * 2.3, 2.0));
        float along = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.35, vUv.y);
        float brk = smoothstep(0.30, 0.62, wNoise(vec2(vP.x * 0.5, vP.y * 2.4 + uTime * 1.4)).x);
        gl_FragColor = vec4(vCol * side * along * (0.18 + 0.82 * brk) * 0.62 * uGlow * (1.0 - cityFog()), 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 1;
  ctx.root.add(m);
}

/* ------------ boats ------------ */
/** Pedal swan in a Santa hat, faces +x. */
function swan(b: Builder, seed: number) {
  const w = 0xf6f0ff, ph = seed * 0.13;
  b.loft([[-2.2, -0.2, 0.7], [1.6, -0.2, 0.8], [2.2, -0.1, 0], [1.6, -0.2, -0.8], [-2.2, -0.2, -0.7]], [[-2.9, 1.0, 1.1], [1.7, 0.8, 1.35], [2.9, 1.15, 0], [1.7, 0.8, -1.35], [-2.9, 1.0, -1.1]], w, { snow: 0.2 });
  b.box(2.3, 0.1, 1.8, C.wood, { x: -0.5, y: 0.84, snow: 0 }).box(0.35, 0.95, 1.7, C.red, { x: -1.5, y: 0.9, snow: 0.4 });
  for (const s of [-1, 1]) b.loft([[-2.6, 0.7, s * 1.15], [0.9, 0.7, s * 1.4], [0.9, 0.7, s * 1.1], [-2.6, 0.7, s * 0.9]], [[-3.5, 2.0, s * 1.1], [-0.2, 1.5, s * 1.45], [-0.2, 1.5, s * 1.25], [-3.5, 2.0, s * 0.95]], w, { snow: 0.3 });
  const neck: [number, number, number][] = [[2.0, 0.8, 0], [2.7, 1.6, 0], [2.7, 2.6, 0], [2.15, 3.4, 0], [2.3, 4.1, 0]];
  for (let i = 0; i < 4; i++) b.rod(neck[i], neck[i + 1], 0.42 - i * 0.05, w, { r2: 0.37 - i * 0.05, sides: 7, snow: 0 });
  b.sphere(0.48, w, { x: 2.5, y: 4.3, smooth: true, snow: 0 }).cone(0.2, 0.75, 5, 0xff9a3c, { x: 2.85, y: 4.2, rz: -Math.PI / 2 - 0.15, snow: 0 });
  for (const s of [-1, 1]) b.sphere(0.07, C.ink, { x: 2.78, y: 4.42, z: s * 0.3, detail: 0, snow: 0 });
  b.cyl(0.5, 0.5, 0.18, 9, C.cream, { x: 2.42, y: 4.6, rz: 0.18, snow: 0 }).cone(0.42, 0.95, 8, C.red, { x: 2.4, y: 4.75, rz: 0.4, snow: 0 }).sphere(0.17, C.cream, { x: 2.0, y: 5.65, snow: 0 });
  wreath(b, 2.75, 2.0, 0, 0.6, Math.PI / 2);
  // canopy pole + lights
  b.rod([-1.9, 0.9, 0], [-1.9, 3.6, 0], 0.06, 0x2c2a55, { snow: 0 });
  b.lights([-1.9, 3.6, 0], [2.1, 3.5, 0], BULBS, { gap: 0.55, sag: 0.25, size: 0.7 }).lights([-1.9, 3.6, 0], [-3.4, 1.9, 0.9], BULBS, { gap: 0.5, size: 0.6 }).lights([-1.9, 3.6, 0], [-3.4, 1.9, -0.9], BULBS, { gap: 0.5, size: 0.6 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; b.bulb(Math.cos(a) * 2.6 - 0.1, 0.78, Math.sin(a) * 1.35, WARM_BULBS[i % 3], 0.55, 0.7, (ph + i * 0.21) % 1); }
  glowCard(b, 0, 1.8, 0, 4.4, C.amber, 0.34);
}
/** Kayak with a paddler in a Santa hat, faces +x. */
function kayak(b: Builder, hull: number, coat: number) {
  b.loft([[-2.2, -0.15, 0.1], [0, -0.2, 0.45], [2.2, -0.15, 0.1], [2.2, -0.15, -0.1], [0, -0.2, -0.45], [-2.2, -0.15, -0.1]], [[-3, 0.5, 0.05], [0, 0.32, 0.68], [3, 0.5, 0.05], [3, 0.5, -0.05], [0, 0.32, -0.68], [-3, 0.5, -0.05]], hull, { snow: 0 });
  b.box(1.2, 0.08, 0.8, C.ink, { x: -0.2, y: 0.3, snow: 0 }).cyl(0.3, 0.42, 1.0, 7, coat, { x: -0.3, y: 0.3, snow: 0 }).sphere(0.32, 0xc98c6c, { x: -0.25, y: 1.6, snow: 0 });
  b.torus(0.32, 0.11, C.gold, { x: -0.3, y: 1.28, rx: Math.PI / 2, segs: 9, snow: 0 });
  b.cyl(0.36, 0.36, 0.14, 8, C.cream, { x: -0.3, y: 1.74, snow: 0 }).cone(0.31, 0.7, 7, C.red, { x: -0.32, y: 1.85, rz: 0.35, snow: 0 }).sphere(0.13, C.cream, { x: -0.62, y: 2.5, snow: 0 });
  for (const s of [-1, 1]) b.rod([-0.3, 1.1, s * 0.3], [0.35, 0.95, s * 0.6], 0.1, coat, { snow: 0 });
  b.rod([0.55, 0.45, -1.9], [0.2, 1.4, 1.9], 0.05, C.wood, { snow: 0 }).box(0.1, 0.5, 0.75, C.gold, { x: 0.55, y: 0.2, z: -2.1, snow: 0 }).box(0.1, 0.5, 0.75, C.gold, { x: 0.18, y: 1.25, z: 2.1, snow: 0 });
  b.lights([-2.8, 0.55, 0], [-0.8, 0.5, 0], BULBS, { gap: 0.5, size: 0.55 }).lights([0.6, 0.45, 0], [2.8, 0.55, 0], BULBS, { gap: 0.5, size: 0.55 });
  b.sphere(0.16, C.candle, { x: 2.75, y: 0.65, glow: 1 });
  glowCard(b, 1, 0.9, 0, 3, C.amber, 0.3);
}

/** Timber dock with string lights and moored pedal boats, reaching out from the south bank. */
function dock(ctx: WorldCtx) {
  const b = new Builder(), x = 46, l = lakeAt(x), z0 = l.z + l.r + 3.4, len = 17, plank = [0x9a6a4a, 0x8a5a3c, 0xa87a58];
  b.push(x, 0, z0 - len / 2 + 0.6);
  for (let i = 0; i < len / 0.8; i++) b.box(3.4, 0.16, 0.7, plank[i % 3], { y: 0.12, z: len / 2 - 0.4 - i * 0.8, snow: 0.45 });
  for (let i = 0; i < 12; i++) b.box(0.7, 0.16, 5, plank[(i + 1) % 3], { x: -4.2 + i * 0.77, y: 0.12, z: -len / 2 - 2.2, snow: 0.45 });
  for (const s of [-1, 1]) {
    for (const z of [6, 1, -4, -8.2]) b.cyl(0.17, 0.2, 5.6, 6, 0x5f4038, { x: s * 1.75, y: -3, z, snow: 0.9 });
    b.lights([s * 1.75, 2.5, 6], [s * 1.75, 2.5, 1], WARM_BULBS, { sag: 0.5, gap: 0.6, size: 0.75, wire: true }).lights([s * 1.75, 2.5, 1], [s * 1.75, 2.5, -4], WARM_BULBS, { sag: 0.5, gap: 0.6, size: 0.75, wire: true }).lights([s * 1.75, 2.5, -4], [s * 1.75, 2.5, -8.2], WARM_BULBS, { sag: 0.4, gap: 0.6, size: 0.75, wire: true });
  }
  for (const [px, pz] of [[-4.2, -12.9], [4.3, -12.9], [-4.2, -8.6], [4.3, -8.6]]) b.cyl(0.17, 0.2, 5.8, 6, 0x5f4038, { x: px, y: -3, z: pz, snow: 0.9 });
  b.lights([-4.2, 2.7, -12.9], [4.3, 2.7, -12.9], BULBS, { sag: 0.6, gap: 0.6, size: 0.8, wire: true });
  b.sign('dock', 5.2, 1.25, (g, w, h) => {
    g.fillStyle = '#7a4b34'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f3e4c8'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#fff1d6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.58}px "Barlow Condensed"`; g.fillText('SWAN BOATS  25¢', w / 2, h * 0.55);
  }, { x: 0, y: 2.6, z: 7.4, glow: 0.3 }).box(5.4, 0.2, 0.25, 0x5f4038, { y: 3.85, z: 7.35 });
  for (const s of [-1, 1]) b.cyl(0.13, 0.13, 3.9, 6, 0x5f4038, { x: s * 2.7, z: 7.3, snow: 0 });
  lamp(b, 4.9, 7.6, { h: 4.4 });
  b.pool(0, 3, 5, C.amber, 0.4, 0.36).pool(0, -10, 6, C.amber, 0.45, 0.36);
  // two little pedal boats tied up, colours of the season
  for (const [px, pz, col, ry] of [[-3.6, -3.6, C.teal, 1.45], [3.7, -5, C.red, 1.7]] as const) {
    b.push(px, WATER_Y, pz, ry).loft([[-1.6, -0.1, 0.8], [1.6, -0.1, 0.8], [1.6, -0.1, -0.8], [-1.6, -0.1, -0.8]], [[-1.9, 0.75, 1.05], [2.0, 0.85, 1.0], [2.0, 0.85, -1.0], [-1.9, 0.75, -1.05]], col, { snow: 0.7 });
    b.box(0.3, 0.8, 1.6, C.cream, { x: -0.9, y: 0.7 }).cyl(0.06, 0.06, 1.8, 5, C.cream, { x: 0.8, y: 0.7, snow: 0 }).box(2.6, 0.12, 1.9, C.cream, { x: 0, y: 2.4 }).cyl(0.06, 0.06, 1.8, 5, C.cream, { x: -1.1, y: 0.7, snow: 0 }).pop();
  }
  ctx.add(b);
  ctx.solid(x, z0 - len / 2, 4, len, 0.3);
}

export default function lake(ctx: WorldCtx) {
  water(ctx); dock(ctx);
  const glows = bridgeGlows(), dk = lakeAt(46);
  for (const dx of [-4, 0, 4]) glows.push({ x: 46 + dx, y: 2.4, z: dk.z + dk.r - 17, color: C.amber, size: 1.2 });
  // lamps along the north shore trail
  const rng = makeRng(12);
  for (let x = -380; x < 430; x += 26) { const l = lakeAt(x); glows.push({ x: x + rng.range(-3, 3), y: 5, z: l.z - l.r - 3, color: rng.chance(0.75) ? C.amber : rng.pick(BULBS), size: 1.5 }); }
  streaks(ctx, glows);

  // drifting boats: [x, offset from mid-lake, loop radius x, z, speed, phase]
  const paths = [[62, -3, 11, 6, 0.10, 0], [-34, 3, 12, 6, -0.08, 2], [-150, -2, 14, 8, 0.07, 4], [38, 6, 13, 5, -0.13, 1], [-104, 2, 16, 8, 0.12, 5], [212, 0, 18, 9, 0.09, 3]];
  const fleet = paths.map(([x, off, rx, rz, sp, ph], i) => {
    const b = new Builder();
    if (i < 3) swan(b, i); else kayak(b, [C.teal, C.gold, C.red][i - 3], [C.red, C.pine, C.teal][i - 3]);
    const g = b.build({ actor: true });
    ctx.root.add(g);
    return { g, x, z: lakeAt(x).z + off, rx, rz, sp, ph, swan: i < 3 };
  });
  ctx.onFrame((f) => {
    for (const s of fleet) {
      if (f.t > 1 && Math.abs(f.sleigh.x) < 5000 && Math.hypot(f.sleigh.x - s.x, f.sleigh.z - s.z) > 170) continue;
      const a = f.t * s.sp + s.ph, dir = Math.sign(s.sp);
      s.g.position.set(s.x + Math.cos(a) * s.rx, WATER_Y + Math.sin(f.t * 1.1 + s.ph) * 0.09, s.z + Math.sin(a) * s.rz);
      s.g.rotation.set(Math.sin(f.t * 0.9 + s.ph) * 0.045, Math.atan2(-Math.cos(a) * s.rz * dir, -Math.sin(a) * s.rx * dir), Math.sin(f.t * 1.3 + s.ph) * 0.035);
    }
  });
}
