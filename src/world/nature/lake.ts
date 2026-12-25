import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { BEND_PARS, FOG_PARS, LIGHT_PARS, worldUniforms } from '../../kit/shaders';
import { C, WARM_BULBS } from '../../core/palette';
import { lakeAt } from '../layout';
import { lamp, wreath } from '../props/street';
import { BRIDGES, glowCard } from './bridges';
import type { WorldCtx } from '../types';

export const WATER_Y = -1.6;

const NOISE = /* glsl */ `
float wHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 wNoise(vec2 p){
  vec2 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
  float a = wHash(i), b = wHash(i+vec2(1,0)), c = wHash(i+vec2(0,1)), d = wHash(i+vec2(1,1));
  return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));
}`;

/**
 * GLSL (after LIGHT_PARS): what lamps, bulbs and lit windows look like in a wet or watery mirror. Walks a few steps up the
 * reflected ray and picks up baked light wherever a light really hangs at that height. `n` = steps.
 */
export const mirrorPars = (n: number) => /* glsl */ `
vec3 kitMirror(vec3 p, vec3 r, float t0, float dt, float tol){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${n}; i++) {
    vec3 q = p + r * (t0 + dt * float(i));
    vec4 c = texture2D(uLight, (q.xz - uLightRect.xy) * uLightRect.zw);
    float l = kitLum(c.rgb) + 1e-4, dh = (c.a / l - q.y) / tol, l3 = l * l * l;
    sum += c.rgb / (1.0 + l) * (l3 / (l3 + 0.045)) * exp(-dh * dh);
  }
  return mix(vec3(kitLum(sum)) * vec3(1.36, 0.90, 0.50), sum, 0.45) * uLocal;
}`;

/** Black winter water: a dim blue sky, the moon's broken path, long warm streaks from the real shore lights, broken ice at the banks. */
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
      ${FOG_PARS} ${LIGHT_PARS} ${NOISE} ${mirrorPars(6)}
      uniform float uTime, uGlow; uniform vec3 uFocus;
      varying vec2 vShore; varying vec3 vP; // aShore = distance inside the shoreline, distance to the north bank
      // tower windows on the north bank, too high up for the light map: x along the shore, y height
      float tower(float x, float y){
        float id = floor(x / 6.5), h = wHash(vec2(id, 1.0)), h2 = wHash(vec2(id, 8.0)), c = (id + 0.25 + 0.5 * h) * 6.5;
        float ta = (x + 40.0) / 120.0, tb = (x - 170.0) / 90.0, tc = (x - c) / (0.7 + 0.012 * y), town = exp(-ta * ta) + 0.25 * exp(-tb * tb), top = 10.0 + town * 50.0 * h2;
        return exp(-tc * tc) * smoothstep(top, top * 0.3, y) * smoothstep(7.0, 14.0, y) * step(0.42, h2) * town;
      }
      void main(){
        float t = uTime; vec2 p = vP.xz;
        float dist = length(cameraPosition - vP), calm = 1.0 - smoothstep(110.0, 260.0, dist);
        // long low swell, wind ripples riding on it, and glassy patches where the wind does not reach
        vec3 a = wNoise(p * vec2(0.13, 0.34) + vec2(t * 0.10, t * 0.20));
        vec3 b = wNoise(p * vec2(0.55, 1.50) + vec2(-t * 0.30, t * 0.42) + a.yz * 0.4);
        vec3 c = wNoise(p * vec2(1.70, 3.90) + vec2(t * 0.55, -t * 0.62) + b.yz * 0.3);
        float wind = 0.35 + 0.65 * smoothstep(0.30, 0.70, wNoise(p * vec2(0.020, 0.045) + t * 0.015).x);
        vec2 n = a.yz * vec2(0.016, 0.034) + (b.yz * vec2(0.020, 0.050) + c.yz * vec2(0.012, 0.030) * calm) * wind;
        vec3 V = normalize(vP - cameraPosition), N = normalize(vec3(n.x, 1.0, n.y)), R = reflect(V, N);
        R.y = max(R.y, 0.04);
        float fres = 0.05 + 0.95 * pow(1.0 - max(0.0, dot(-V, N)), 5.0);

        // deep water is all but black; the rest is mirrored sky
        vec3 sky = mix(vec3(0.050, 0.075, 0.125), vec3(0.016, 0.034, 0.082), smoothstep(0.02, 0.62, R.y));
        vec3 col = vec3(0.0012, 0.0034, 0.0088) + sky * (fres * 1.5 + 0.045) + vec3(0.007, 0.016, 0.036) * smoothstep(0.45, 0.85, b.x * 0.55 + c.x * 0.45) * wind * calm;

        // lights along the banks and bridges, stretched toward us by the ripples
        float k = 1.0 / max(0.25, length(R.xz)), brk = smoothstep(0.26, 0.74, b.x * 0.55 + c.x * 0.45);
        vec3 lit = kitMirror(vP, R * k, 1.4 + b.x * 1.6, 2.7, 1.9);
        float tt = (vShore.y + 14.0) / max(0.05, -R.z);
        lit += vec3(1.0, 0.60, 0.27) * tower(vP.x + R.x * tt, R.y * tt) * 0.20;
        col += lit * (0.06 + 0.94 * brk) * uGlow * 0.62;

        // the moon's broken path
        vec2 az = normalize(p - cameraPosition.xz), fw = normalize(uFocus.xz - cameraPosition.xz);
        float cr = fw.x * az.y - fw.y * az.x, pc = (cr + 0.27) / 0.085, path = exp(-pc * pc), gl = wNoise(p * vec2(2.6, 6.4) + vec2(-t * 0.5, t * 0.8) + b.yz * 0.5).x * 0.62 + b.x * 0.38;
        col += vec3(0.62, 0.74, 0.92) * (smoothstep(0.52, 0.92, gl) * (path * 0.20 + 0.006) * (1.0 - smoothstep(0.25, 1.1, fwidth(p.y) * 6.4) * 0.75) + path * 0.026) * (0.35 + 0.65 * calm);

        // broken shelf ice against the bank: real plates with black water between, powdered with snow nearer the shore
        float s = vShore.x;
        if (s < 9.0) {
          float side = s > vShore.y - 0.01 ? 1.0 : -1.0, nz = wNoise(p * 0.10 + 3.0).x, reach = 0.4 + nz * nz * 9.0;
          vec2 q = p * 0.50 + (wNoise(p * 0.45).yz) * 0.22 + (wNoise(p * 1.7).yz) * 0.035, g = floor(q), f = fract(q); float f1 = 9.0, f2 = 9.0; vec2 id = g, at = p;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 o = vec2(float(i), float(j)), h = vec2(wHash(g + o), wHash(g + o + 31.0)); float d = length(o + 0.12 + h * 0.76 - f);
            if (d < f1) { f2 = f1; f1 = d; id = g + o; at = (g + o + 0.12 + h * 0.76) / 0.50; } else if (d < f2) f2 = d;
          }
          float sc = s + (at.y - p.y) * side, hh = wHash(id + 7.0), open = smoothstep(reach * 0.35, reach, sc + hh), px = fwidth(q.x) + fwidth(q.y);
          float loose = smoothstep(0.35, 0.9, open), plate = step(sc + hh * 2.4, reach) * smoothstep(loose * 0.05 - 0.02, loose * (0.10 + 0.34 * hh) + px * 0.6, f2 - f1);
          float seam = (1.0 - loose) * smoothstep(0.05 + px, 0.0, f2 - f1) * smoothstep(0.35, 0.65, wNoise(p * 0.33 + 9.0).x);
          float fast = smoothstep(0.5, 0.2, s - 0.9 * wNoise(p * 0.7).x); // frozen fast to the stones
          float dust = smoothstep(0.38, 0.72, wNoise(p * 0.7 + 5.0).x * 0.45 + wNoise(p * 2.3).x * 0.2 + (1.0 - open) * 0.42);
          vec3 alb = mix(vec3(0.20, 0.26, 0.33) * (0.75 + 0.5 * hh), vec3(0.62, 0.68, 0.76), max(dust, fast)) * (1.0 - seam * 0.20);
          vec3 ll = kitLocal(vP, vec3(0.0, 1.0, 0.0)); ll = mix(vec3(kitLum(ll)) * vec3(1.34, 0.91, 0.56), ll, 0.40);
          vec3 ice = alb * (vec3(0.064, 0.094, 0.158) + ll * 0.8) + lit * 0.10 * (1.0 - dust);
          col = mix(col * mix(0.7, 1.0, smoothstep(0.0, 3.0, s)), ice, max(plate, fast));
        }

        // bridges shade the water beneath them
        ${Object.values(BRIDGES).map((b) => `col *= 1.0 - 0.45 * smoothstep(${(b.w / 2 + 2.5).toFixed(1)}, ${(b.w / 2 - 1).toFixed(1)}, abs(p.x - (${(b.x + 1).toFixed(1)})));`).join('\n        ')}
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

/* ------------ boats ------------ */
/** Pedal swan in a Santa hat, faces +x. Moulded fibreglass, a little tired. */
function swan(b: Builder, seed: number) {
  const w = 0xe4e2da, ph = seed * 0.13, body = { smooth: true, snow: 0.25, glow: 0.13 } as const;
  b.sphere(1, w, { ...body, x: -0.2, y: 0.35, sx: 2.75, sy: 0.95, sz: 1.28, detail: 2 }).cyl(1, 1, 0.3, 14, 0x3a3f46, { x: -0.55, y: 0.93, sx: 1.5, sz: 0.85, snow: 0 });
  b.box(1.9, 0.1, 1.35, C.wood, { x: -0.5, y: 1.18, snow: 0 }).box(0.24, 0.75, 1.3, C.berry, { x: -1.45, y: 1.2, rz: 0.12, snow: 0.6, mat: 'cloth' });
  for (const s of [-1, 1]) b.sphere(1, w, { ...body, x: -0.95, y: 0.95, z: s * 1.08, sx: 1.75, sy: 0.72, sz: 0.24, rz: -0.2, rx: s * 0.12, detail: 1 });
  b.cone(0.5, 1.2, 8, w, { ...body, x: -2.6, y: 0.55, rz: 1.0, sz: 1.3 });
  const curve = new THREE.CatmullRomCurve3([[1.9, 0.5], [2.75, 1.25], [2.75, 2.3], [2.2, 3.15], [2.1, 3.95], [2.55, 4.35]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const neck = new THREE.TubeGeometry(curve, 14, 0.31, 8); b.mesh(neck, w, { ...body, snow: 0 }); neck.dispose();
  b.sphere(0.44, w, { x: 2.55, y: 4.3, sx: 1.15, smooth: true, snow: 0, glow: 0.13 }).cone(0.17, 0.72, 7, 0xb8692a, { x: 2.95, y: 4.24, rz: -Math.PI / 2 - 0.2, snow: 0, smooth: true });
  for (const s of [-1, 1]) b.sphere(0.07, C.ink, { x: 2.86, y: 4.42, z: s * 0.28, detail: 0, snow: 0, mat: 'gloss' });
  b.torus(0.4, 0.1, C.cream, { x: 2.42, y: 4.66, rx: Math.PI / 2, rz: 0, segs: 10, snow: 0, mat: 'fur' }).cone(0.4, 0.95, 9, C.red, { x: 2.4, y: 4.68, rz: 0.4, snow: 0, smooth: true, mat: 'cloth' }).sphere(0.15, C.cream, { x: 2.0, y: 5.6, snow: 0, detail: 0, smooth: true, mat: 'fur' });
  wreath(b, 2.86, 1.75, 0, 0.55, Math.PI / 2);
  // a pole with warm lights run to head and tail, and a lantern on the seat
  b.rod([-1.9, 0.9, 0], [-1.9, 3.6, 0], 0.05, 0x23262b, { snow: 0 });
  b.lights([-1.9, 3.6, 0], [2.1, 3.5, 0], WARM_BULBS, { gap: 0.6, sag: 0.3, size: 0.5, twinkle: 0.3 }).lights([-1.9, 3.6, 0], [-3.2, 1.2, 0], WARM_BULBS, { gap: 0.6, size: 0.45, twinkle: 0.3 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; b.bulb(Math.cos(a) * 2.6 - 0.2, 0.72, Math.sin(a) * 1.25, WARM_BULBS[i % 3], 0.42, 0.3, (ph + i * 0.21) % 1); }
  b.cyl(0.14, 0.17, 0.4, 7, C.candle, { x: -0.1, y: 1.28, z: 0.3, glow: 0.9 }).cone(0.2, 0.18, 7, 0x23262b, { x: -0.1, y: 1.68, z: 0.3, snow: 0 });
  glowCard(b, 0, 1.6, 0, 3.4, C.amber, 0.26);
}
/** Kayak with a paddler in a Santa hat, faces +x. */
function kayak(b: Builder, hull: number, coat: number) {
  b.loft([[-2.2, -0.15, 0.1], [0, -0.2, 0.45], [2.2, -0.15, 0.1], [2.2, -0.15, -0.1], [0, -0.2, -0.45], [-2.2, -0.15, -0.1]], [[-3, 0.5, 0.05], [0, 0.32, 0.68], [3, 0.5, 0.05], [3, 0.5, -0.05], [0, 0.32, -0.68], [-3, 0.5, -0.05]], hull, { snow: 0, mat: 'gloss' });
  b.box(1.2, 0.08, 0.8, C.ink, { x: -0.2, y: 0.3, snow: 0 }).cyl(0.3, 0.42, 1.0, 9, coat, { x: -0.3, y: 0.3, snow: 0, smooth: true, mat: 'cloth' }).sphere(0.3, 0xb07a5c, { x: -0.25, y: 1.6, snow: 0, smooth: true });
  b.torus(0.3, 0.11, C.berry, { x: -0.3, y: 1.28, rx: Math.PI / 2, segs: 9, snow: 0, smooth: true, mat: 'cloth' });
  b.cyl(0.36, 0.36, 0.14, 8, C.cream, { x: -0.3, y: 1.74, snow: 0 }).cone(0.31, 0.7, 8, C.red, { x: -0.32, y: 1.85, rz: 0.35, snow: 0, smooth: true, mat: 'cloth' }).sphere(0.12, C.cream, { x: -0.6, y: 2.5, snow: 0, detail: 0 });
  for (const s of [-1, 1]) b.rod([-0.3, 1.1, s * 0.3], [0.35, 0.95, s * 0.6], 0.1, coat, { snow: 0 });
  b.rod([0.55, 0.45, -1.9], [0.2, 1.4, 1.9], 0.05, C.wood, { snow: 0 }).box(0.1, 0.5, 0.75, C.wood, { x: 0.55, y: 0.2, z: -2.1, snow: 0 }).box(0.1, 0.5, 0.75, C.wood, { x: 0.18, y: 1.25, z: 2.1, snow: 0 });
  b.lights([-2.8, 0.6, 0], [-0.8, 0.55, 0], WARM_BULBS, { gap: 0.6, size: 0.42, twinkle: 0.3 }).lights([0.6, 0.5, 0], [2.8, 0.6, 0], WARM_BULBS, { gap: 0.6, size: 0.42, twinkle: 0.3 });
  b.sphere(0.16, C.candle, { x: 2.75, y: 0.65, glow: 1 });
  glowCard(b, 1, 0.9, 0, 2.6, C.amber, 0.22);
}

/** Timber dock with string lights and moored pedal boats, reaching out from the south bank. */
function dock(ctx: WorldCtx) {
  const b = new Builder(), x = 46, l = lakeAt(x), z0 = l.z + l.r + 3.4, len = 17, plank = [0x6e5a48, 0x5f4d3e, 0x7b6754];
  b.push(x, 0, z0 - len / 2 + 0.6);
  for (let i = 0; i < len / 0.8; i++) b.box(3.4, 0.16, 0.7, plank[i % 3], { y: 0.12, z: len / 2 - 0.4 - i * 0.8, snow: 0.62, mat: 'wood' });
  for (let i = 0; i < 12; i++) b.box(0.7, 0.16, 5, plank[(i + 1) % 3], { x: -4.2 + i * 0.77, y: 0.12, z: -len / 2 - 2.2, snow: 0.62, mat: 'wood' });
  for (const s of [-1, 1]) {
    for (const z of [6, 1, -4, -8.2]) b.cyl(0.17, 0.2, 5.6, 6, 0x4a3d33, { x: s * 1.75, y: -3, z, snow: 0.9, mat: 'wood' });
    b.lights([s * 1.75, 2.5, 6], [s * 1.75, 2.5, 1], WARM_BULBS, { sag: 0.5, gap: 0.6, size: 0.62, twinkle: 0.3, wire: true }).lights([s * 1.75, 2.5, 1], [s * 1.75, 2.5, -4], WARM_BULBS, { sag: 0.5, gap: 0.6, size: 0.62, twinkle: 0.3, wire: true }).lights([s * 1.75, 2.5, -4], [s * 1.75, 2.5, -8.2], WARM_BULBS, { sag: 0.4, gap: 0.6, size: 0.62, twinkle: 0.3, wire: true });
  }
  for (const [px, pz] of [[-4.2, -12.9], [4.3, -12.9], [-4.2, -8.6], [4.3, -8.6]]) b.cyl(0.17, 0.2, 5.8, 6, 0x4a3d33, { x: px, y: -3, z: pz, snow: 0.9, mat: 'wood' });
  b.lights([-4.2, 2.7, -12.9], [4.3, 2.7, -12.9], WARM_BULBS, { sag: 0.6, gap: 0.6, size: 0.62, twinkle: 0.3, wire: true });
  b.sign('dock', 5.2, 1.25, (g, w, h) => {
    g.fillStyle = '#4a3a2e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#cdbb98'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#e8dcc0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${h * 0.58}px "Barlow Condensed"`; g.fillText('SWAN BOATS  25¢', w / 2, h * 0.55);
  }, { x: 0, y: 2.6, z: 7.4, glow: 0.3 }).box(5.4, 0.2, 0.25, 0x4a3d33, { y: 3.85, z: 7.35 });
  for (const s of [-1, 1]) b.cyl(0.13, 0.13, 3.9, 6, 0x4a3d33, { x: s * 2.7, z: 7.3, snow: 0 });
  lamp(b, 4.9, 7.6, { h: 4.4 });
  b.pool(0, -10, 5, C.amber, 0.32, 0.36);
  // two little pedal boats tied up, colours of the season
  for (const [px, pz, col, ry] of [[-3.6, -3.6, C.teal, 1.45], [3.7, -5, C.red, 1.7]] as const) {
    b.push(px, WATER_Y, pz, ry).loft([[-1.6, -0.1, 0.8], [1.6, -0.1, 0.8], [1.6, -0.1, -0.8], [-1.6, -0.1, -0.8]], [[-1.9, 0.75, 1.05], [2.0, 0.85, 1.0], [2.0, 0.85, -1.0], [-1.9, 0.75, -1.05]], col, { snow: 0.8, mat: 'metal' });
    b.box(0.3, 0.8, 1.6, 0xb9b4a6, { x: -0.9, y: 0.7 }).cyl(0.06, 0.06, 1.8, 5, C.cream, { x: 0.8, y: 0.7, snow: 0 }).box(2.6, 0.12, 1.9, C.cream, { x: 0, y: 2.4 }).cyl(0.06, 0.06, 1.8, 5, C.cream, { x: -1.1, y: 0.7, snow: 0 }).pop();
  }
  ctx.add(b);
  ctx.solid(x, z0 - len / 2, 4, len, 0.3);
}

export default function lake(ctx: WorldCtx) {
  water(ctx); dock(ctx);

  // drifting boats: [x, offset from mid-lake, loop radius x, z, speed, phase]
  const paths = [[62, -3, 11, 6, 0.10, 0], [-34, 3, 12, 6, -0.08, 2], [-150, -2, 14, 8, 0.07, 4], [38, 6, 13, 5, -0.13, 1], [-104, 2, 16, 8, 0.12, 5], [212, 0, 18, 9, 0.09, 3]];
  const fleet = paths.map(([x, off, rx, rz, sp, ph], i) => {
    const b = new Builder();
    if (i < 3) swan(b, i); else kayak(b, [C.teal, C.gold, C.red][i - 3], [C.red, C.pine, C.teal][i - 3]);
    const g = b.build({ actor: true });
    g.userData.actor = true; ctx.root.add(g); // moving, so not part of the baked light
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
