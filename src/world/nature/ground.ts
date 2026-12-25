import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { patchMaterial } from '../../kit/shaders';
import { mirrorPars } from './lake';
import { C } from '../../core/palette';
import { clamp, makeRng, smooth } from '../../core/rng';
import { ROADS, lakeAt, shoreDist, type Road, type V2 } from '../layout';
import type { WorldCtx } from '../types';

/**
 * The snow under everything. One continuous surface: streets, sidewalks, trails and drifts are all drawn by the
 * ground shader from a baked distance map, so crossings join cleanly and nothing can z-fight.
 * Only the painted markings, highway barriers and the limestone lake edge are separate geometry.
 */
const X0 = -600, X1 = 640, Z0 = -560, Z1 = 488;
/** Flat land stops this far outside the waterline; the limestone edge drops from there. */
const LIP = 1.9;

/* ------------ plazas, trails, paved districts ------------ */
/** [x, z, radius] paved circles. */
const PLAZAS: [number, number, number][] = [[-130, 173, 7.5], [-40, 176, 6.5], [44, 186, 5]];
const shoreLine = (side: 1 | -1, off: number): V2[] => {
  const out: V2[] = [];
  for (let x = -590; x <= 630; x += 10) { const l = lakeAt(x); out.push([x, l.z + side * (l.r + off)]); }
  return out;
};
const PATHS: { pts: V2[]; w: number }[] = [
  { pts: shoreLine(-1, 6.5), w: 3 },
  { pts: shoreLine(1, 6.5), w: 3 },
  { pts: [[-212, 184], [-186, 176], [-160, 179], [-130, 173], [-104, 179], [-72, 172], [-40, 176], [-14, 184]], w: 2.4 },
  { pts: [[-130, 173], [-122, 164]], w: 2.2 },
  { pts: [[-22, -262], [-22, -236]], w: 12 },
];
/** Swept districts: x0, x1, z0, z1, strength. */
const PAVED: [number, number, number, number, number][] = [
  [-200, 142, -100, 96, 1], [-30, 30, 190, 338, 0.9], [68, 142, 60, 124, 0.9], [-60, 60, -124, -100, 1],
  [160, 300, -12, 44, 0.75], [-58, 16, -330, -240, 0.8],
];
const pavedAt = (x: number, z: number) => {
  let v = 0;
  for (const [a, b, c, d, s] of PAVED) v = Math.max(v, s * smooth(-9, 5, Math.min(x - a, b - x, z - c, d - z)));
  return v;
};

/* ------------ distance map ------------ */
const segDist = (x: number, z: number, pts: V2[]) => {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    best = Math.min(best, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2);
  }
  return Math.sqrt(best);
};
const lanesOf = (r: Road) => (r.kind === 'highway' ? 2 : r.kind === 'avenue' ? 1 : 0);

/**
 * One texel per world unit. r = distance to the nearest road edge (corners rounded), g = distance from that road's
 * centreline, b = distance to the nearest path edge (or, on a road, 0..1 how far inside a junction), a = lane layout (0 street, 1 avenue, 2 highway).
 */
function bakeMap(): THREE.DataTexture {
  const W = X1 - X0, H = Z1 - Z0, FAR = 40, n = W * H;
  const d1 = new Float32Array(n).fill(FAR), d2 = new Float32Array(n).fill(FAR), lat = new Float32Array(n).fill(FAR), kind = new Float32Array(n), path = new Float32Array(n).fill(FAR);
  const each = (pts: V2[], reach: number, fn: (i: number, d: number) => void) => {
    // walk segment by segment so each only touches its own neighbourhood
    for (let s = 0; s < pts.length - 1; s++) {
      const two: V2[] = [pts[s], pts[s + 1]];
      const xa = Math.max(0, Math.floor(Math.min(two[0][0], two[1][0]) - reach - X0)), xb = Math.min(W - 1, Math.ceil(Math.max(two[0][0], two[1][0]) + reach - X0));
      const za = Math.max(0, Math.floor(Math.min(two[0][1], two[1][1]) - reach - Z0)), zb = Math.min(H - 1, Math.ceil(Math.max(two[0][1], two[1][1]) + reach - Z0));
      for (let j = za; j <= zb; j++) for (let i = xa; i <= xb; i++) {
        const d = segDist(X0 + i + 0.5, Z0 + j + 0.5, two);
        if (d < reach) fn(j * W + i, d);
      }
    }
  };
  const own = new Float32Array(n);
  for (const r of ROADS) {
    own.fill(FAR);
    each(r.pts, r.w / 2 + 16, (i, d) => { if (d < own[i]) own[i] = d; });
    for (let i = 0; i < n; i++) {
      if (own[i] >= FAR) continue;
      const e = own[i] - r.w / 2;
      if (e < d1[i]) { d2[i] = d1[i]; d1[i] = e; lat[i] = own[i]; kind[i] = lanesOf(r); } else if (e < d2[i]) d2[i] = e;
    }
  }
  for (const p of PATHS) each(p.pts, p.w / 2 + 12, (i, d) => { path[i] = Math.min(path[i], d - p.w / 2); });
  for (const [x, z, r] of PLAZAS) each([[x, z], [x + 0.01, z]], r + 8, (i, d) => { path[i] = Math.min(path[i], d - r); });
  const out = new Uint16Array(n * 4), half = THREE.DataUtils.toHalfFloat;
  for (let i = 0; i < n; i++) {
    const k = 5, h = Math.max(0, k - Math.abs(d1[i] - d2[i])) / k; // smooth union = curved kerbs at corners
    out[i * 4] = half(d1[i] - (h * h * k) / 4);
    out[i * 4 + 1] = half(lat[i]);
    out[i * 4 + 2] = half(d1[i] < 0 ? smooth(3.5, 0.5, d2[i]) : path[i]);
    out[i * 4 + 3] = half(kind[i]);
  }
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

/* ------------ material ------------ */
function groundMaterial(map: THREE.Texture): THREE.Material {
  const m = patchMaterial(new THREE.MeshLambertMaterial(), { cut: false, key: 'ground' });
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    base.call(m, sh, r);
    sh.uniforms.uMap = { value: map };
    sh.uniforms.uRect = { value: new THREE.Vector4(X0, Z0, 1 / (X1 - X0), 1 / (Z1 - Z0)) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGround; varying float vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = aGround;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', /* glsl */ `uniform sampler2D uMap; uniform vec4 uRect; varying float vGround;
        float gHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        // value noise with its gradient: (value, d/dx, d/dy)
        vec3 noised(vec2 p){
          vec2 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
          float a = gHash(i), b = gHash(i+vec2(1,0)), c = gHash(i+vec2(0,1)), d = gHash(i+vec2(1,1));
          return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));
        }
        float wheel(float lat, float c, float w){ float d = abs(abs(lat - c) - 0.95); return smoothstep(w + 0.22, w - 0.12, d); }
        // boot prints: one small oval dent per cell, turned at random
        float boots(vec2 p, float keep){
          vec2 i = floor(p), f = fract(p) - 0.5; float h = gHash(i + 3.0), a = h * 6.283; if (gHash(i + 11.0) > keep) return 0.0;
          f -= (vec2(h, gHash(i + 5.0)) - 0.5) * 0.45; f = vec2(f.x * cos(a) + f.y * sin(a), f.y * cos(a) - f.x * sin(a));
          return smoothstep(1.0, 0.45, length(f * vec2(6.4, 3.5))); }
        // lamplight on snow: paler and quicker to fade than the paint-bright colour of the lamp itself
        vec3 soften(vec3 l){ float q = kitLum(l); return mix(vec3(q) * vec3(1.34, 0.91, 0.56), l, 0.35) * (q / (q + 0.055)) * 0.94; }
        ${mirrorPars(4)}
        vec3 gWet = vec3(0.0); float gDent = 0.0;
        void main() {`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 gp = vWPos.xz;
        vec4 gm = texture2D(uMap, (gp - uRect.xy) * uRect.zw);
        float px = max(length(dFdx(gp)), length(dFdy(gp)));      // world units per pixel: fades fine detail before it shimmers
        float fine = 1.0 - smoothstep(0.18, 0.6, px);
        float pave = vGround;
        // wind-combed drifts, long axis running north-east
        mat2 wind = mat2(0.80, 0.60, -0.60, 0.80);
        vec2 wp1 = wind * gp;
        vec3 big = noised(wp1 * vec2(0.022, 0.060));
        vec3 mid = noised(wp1 * vec2(0.085, 0.26) + 17.0 + big.x * 1.5);
        vec3 sml = noised(gp * 0.83 + mid.yz * 0.7), tiny = noised(gp * 2.9 + sml.yz * 0.6);
        float grit = kitHash(floor(gp * 5.0));
        float rough = sml.x * 0.6 + tiny.x * 0.4;
        vec2 slope = (big.yz * vec2(0.022, 0.060) * 5.0 + mid.yz * vec2(0.085, 0.26) * 1.0) * wind; // row-vector product = back to world axes

        // snow: moonlit crests, blue hollows
        float hgt = big.x * 0.62 + mid.x * 0.38;
        vec3 snow = mix(vec3(0.46, 0.53, 0.66), vec3(0.80, 0.85, 0.92), smoothstep(0.18, 0.85, hgt));
        snow *= 0.86 + 0.16 * noised(gp * 0.013 + 4.0).x + 0.10 * (tiny.x - 0.5) * fine;

        float rd = gm.r + (rough - 0.5) * 0.35 * (1.0 - pave * 0.6);
        float path = gm.b + (rough - 0.5) * 0.7;
        float land = smoothstep(-0.10, -0.02, vWPos.y), off = smoothstep(-0.05, 0.10, gm.r);

        // swept stone: districts, sidewalks and plazas. Packed snow keeps a ragged edge, never a soft one
        vec2 slab = abs(fract(gp / 2.6) - 0.5) * 2.6;
        float joint = smoothstep(0.10, 0.02, min(1.3 - slab.x, 1.3 - slab.y)) * fine;
        vec3 stone = mix(vec3(0.155, 0.158, 0.166), vec3(0.205, 0.202, 0.200), kitHash(floor(gp / 2.6))) * (1.0 - joint * 0.45) * (0.86 + 0.28 * tiny.x);
        float lie = mid.x * 0.50 + big.x * 0.16 + sml.x * 0.24 + tiny.x * 0.10 + joint * 0.05, aw2 = clamp(px * 0.10, 0.012, 0.2);
        float left = smoothstep(0.445 - aw2, 0.485 + aw2, lie), thin = smoothstep(0.30, 0.445, lie) * (1.0 - left); // lying snow, then a trodden film
        float walk = smoothstep(2.75, 2.55, rd) * mix(0.80, 1.0, pave);
        float plaza = smoothstep(0.25, -0.15, path) * smoothstep(0.6, 1.4, gm.r);
        vec3 packed = snow * vec3(0.80, 0.80, 0.82);
        vec3 swept = mix(mix(stone, vec3(0.36, 0.38, 0.42), thin * 0.75), packed, left * 0.92);
        vec3 trail = mix(vec3(0.26, 0.25, 0.25), vec3(0.40, 0.41, 0.44), rough) * (0.90 + 0.2 * grit * fine);
        float paved = max(smoothstep(0.35, 0.60, pave + (sml.x - 0.5) * 0.3), walk);
        vec3 col = mix(snow, swept, paved);
        col = mix(col, mix(trail, packed, left * 0.6), plaza * 0.85 * (1.0 - walk));

        // people have been about: thick along the walks, and the odd line of prints wandering over the lawns
        float wander = abs(big.x - 0.5) / (length(big.yz * vec2(0.022, 0.060)) + 0.004);
        float tread = max(smoothstep(4.6, 2.6, gm.r) * 0.30, max(plaza * 0.5, smoothstep(0.50, 0.30, wander) * 0.60));
        gDent = boots(gp * 1.45, tread) * off * fine * mix(1.0, left, paved); col *= 1.0 - gDent * 0.30;

        // kerb: worn stone lip then a dark gutter
        float kerbed = smoothstep(0.50, 0.38, gm.r) * smoothstep(-0.05, 0.05, gm.r);
        col = mix(col, vec3(0.24, 0.245, 0.26), kerbed * 0.85 * land);
        // the plough's leavings: a broken, lumpy ridge along the kerb, dirty on the road side
        float ridge = gm.r - 0.65 - (sml.x - 0.5) * 0.7, heap = exp(-ridge * ridge * 3.2) * smoothstep(0.34 + pave * 0.16, 0.46 + pave * 0.18, mid.x * 0.6 + sml.x * 0.4) * land;
        heap *= smoothstep(-0.75, -0.2, gm.r);
        // asphalt: wheel tracks worn to wet black, slush between lanes, snow creeping in from the gutter
        float aw = clamp(px * 0.6, 0.03, 0.5), road = smoothstep(aw, -aw, gm.r) * land;
        float lat = gm.g + (sml.x - 0.5) * 0.16, k = gm.a;
        float tr = k < 0.5 ? wheel(lat, 2.5, 0.40) : k < 1.5 ? max(wheel(lat, 1.95, 0.38), wheel(lat, 5.55, 0.38)) : max(wheel(lat, 4.6, 0.42), wheel(lat, 8.7, 0.42));
        tr = mix(tr, 0.85, clamp(gm.b, 0.0, 1.0));
        float mush = smoothstep(0.50, 0.66, mid.x * 0.40 + big.x * 0.20 + sml.x * 0.27 + tiny.x * 0.13 - tr * 0.16 + 0.03);
        vec3 tar = mix(vec3(0.017, 0.018, 0.021), vec3(0.036, 0.037, 0.041), rough) * (0.85 + 0.3 * grit * fine);
        vec3 slush = mix(vec3(0.085, 0.092, 0.110), vec3(0.250, 0.268, 0.305), smoothstep(0.35, 0.75, rough));
        vec3 asphalt = mix(tar * (1.0 - tr * 0.45), slush, mush * 0.55);
        float creep = smoothstep(-1.15, -0.25, gm.r + (mid.x - 0.5) * 1.6 + (rough - 0.5) * 1.1);
        asphalt = mix(asphalt, mix(slush, snow * 0.8, 0.6), creep * 0.9);
        col = mix(col, asphalt, road);
        col = mix(col, mix(snow, slush, smoothstep(0.35, -0.35, ridge) * 0.65) * (0.90 + 0.2 * tiny.x), clamp(heap * 1.5, 0.0, 1.0));
        float wet = road * (1.0 - mush * 0.85) * (1.0 - creep) * (1.0 - clamp(heap * 1.5, 0.0, 1.0));
        if (wet > 0.02) { // lamps, windows and a breath of sky lying in the wet road
          vec3 V = normalize(vWPos - cameraPosition), R = reflect(V, normalize(vec3((sml.y + tiny.y * 0.7) * 0.030, 1.0, (sml.z + tiny.z * 0.7) * 0.030)));
          R.y = max(R.y, 0.06); float fr = 0.05 + 0.95 * pow(1.0 - max(0.0, -V.y), 5.0);
          gWet = (kitMirror(vWPos, R / max(0.3, length(R.xz)), 2.0 + tiny.x * 1.8 * fine, 3.0, 2.2) * vec3(0.92, 1.0, 1.22) * (0.03 + 0.12 * tr) + vec3(0.022, 0.040, 0.078) * (fr + 0.05)) * wet * (0.55 + 0.9 * mix(0.5, tiny.x, fine) * sml.x);
        }
        diffuseColor.rgb = col;
        float wild = (1.0 - road) * (1.0 - paved * 0.9) * (1.0 - plaza * 0.7);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          vec2 tx = uRect.zw; vec2 uv0 = (gp - uRect.xy) * uRect.zw;
          vec2 g = vec2(texture2D(uMap, uv0 + vec2(tx.x, 0.0)).r, texture2D(uMap, uv0 + vec2(0.0, tx.y)).r) - gm.r;
          vec2 bump = (sml.yz * 0.83 * 0.10 + tiny.yz * 2.9 * 0.030 * fine) * (0.25 + 0.75 * max(wild, heap * 1.6)) * (1.0 - road * 0.8);
          vec2 sl = slope * (0.25 + 0.75 * wild) * 0.95 + bump - g * ridge * heap * 3.4;
          normal = normalize(normal - (viewMatrix * vec4(sl.x, 0.0, sl.y, 0.0)).xyz * land);
        }`)
      .replace('reflectedLight.indirectDiffuse += diffuseColor.rgb * kitLocal(vWPos, inverseTransformDirection(normal, viewMatrix));',
        `reflectedLight.indirectDiffuse += diffuseColor.rgb * soften(kitLocal(vWPos, inverseTransformDirection(normal, viewMatrix)));
        { vec3 D = reflectedLight.directDiffuse; float q = kitLum(D) + 1e-5; // the sleigh's lantern on shaded snow: cream, not rust
          reflectedLight.directDiffuse = mix(D, vec3(1.12, 0.98, 0.80) * q, 0.75 * smoothstep(0.0, 0.7, (D.r - D.b) / q)); }`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += gWet * uGlow;
        { vec2 cell = floor(gp * 4.0); float gh = kitHash(cell);
          float tw = pow(max(0.0, sin(uTime * (0.35 + gh * 1.3) + gh * 400.0)), 10.0);
          vec2 q = fract(gp * 4.0) - 0.5;
          totalEmissiveRadiance += wild * (1.0 - road) * step(0.984, gh) * tw * smoothstep(0.30, 0.05, length(q)) * vec3(0.75, 0.85, 1.05) * 0.7 * smoothstep(150.0, 50.0, vFogD); }`);
  };
  return m;
}

/* ------------ geometry ------------ */
function land(ctx: WorldCtx, mat: THREE.Material) {
  const cell = 8, cols = Math.ceil((X1 - X0) / cell);
  const north: number[] = [], south: number[] = [];
  for (let z = Z0; z <= 56; z += cell) north.push(z);
  for (let z = 264; z <= Z1; z += cell) south.push(z);
  const nN = 11, nS = 13; // rows squeezed between the regular grid and the shore
  const rowsN = (x: number) => { const l = lakeAt(x), e = l.z - l.r - LIP, a = north[north.length - 1]; return [...north, ...Array.from({ length: nN }, (_, i) => a + ((e - a) * (i + 1)) / nN)]; };
  const rowsS = (x: number) => { const l = lakeAt(x), e = l.z + l.r + LIP, b = south[0]; return [...Array.from({ length: nS }, (_, i) => e + ((b - e) * i) / nS), ...south]; };
  for (const rows of [rowsN, rowsS]) {
    const grid: number[][] = [];
    for (let i = 0; i <= cols; i++) grid.push(rows(X0 + i * cell));
    const R = grid[0].length - 1, CX = 20, CZ = 18;
    for (let ci = 0; ci < cols; ci += CX) for (let cj = 0; cj < R; cj += CZ) {
      const w = Math.min(CX, cols - ci), h = Math.min(CZ, R - cj);
      const pos = new Float32Array((w + 1) * (h + 1) * 3), nor = new Int8Array((w + 1) * (h + 1) * 4), ag = new Float32Array((w + 1) * (h + 1)), idx: number[] = [];
      for (let j = 0, v = 0; j <= h; j++) for (let i = 0; i <= w; i++, v++) {
        const x = X0 + (ci + i) * cell, z = grid[ci + i][cj + j];
        pos.set([x, 0, z], v * 3); nor[v * 4 + 1] = 127; ag[v] = pavedAt(x, z);
        if (i < w && j < h) idx.push(v, v + w + 1, v + 1, v + 1, v + w + 1, v + w + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      g.setAttribute('aGround', new THREE.BufferAttribute(ag, 1));
      g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere!.radius += 30;
      const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true;
      ctx.root.add(mesh);
    }
  }
}

/** Snowed-over limestone bank sloping into the lake, bare rock showing where it is steep, with tumbled blocks along the waterline. */
function shoreline(ctx: WorldCtx) {
  const rng = makeRng(77), step = 2.5, chunk = 64, N = Math.ceil((X1 - X0) / step);
  const wav = (x: number, k: number) => Math.sin(x * 0.61 * k + k * 9) * 0.45 + Math.sin(x * 0.23 * k + 2) * 0.35 + Math.sin(x * 1.37 * k + k) * 0.3;
  const shelf = Array.from({ length: N + 1 }, (_, i) => [rng.range(-0.22, 0.22), rng.range(-0.22, 0.22), i]);
  // [distance outside waterline, height, how far it wanders]
  const prof: [number, number, number][] = [[LIP + 0.5, -0.06, 0], [1.75, 0.20, 0.12], [1.25, 0.06, 0.35], [0.80, -0.55, 0.5], [0.38, -0.86, 0.6], [-0.10, -1.50, 0.5], [-1.4, -2.6, 0]];
  for (const side of [-1, 1] as const) for (let c = 0; c < N; c += chunk) {
    const b = new Builder(), v: number[] = [], idx: number[] = [], w = Math.min(chunk, N - c), R = prof.length;
    for (let i = 0; i <= w; i++) {
      const x = X0 + (c + i) * step, l = lakeAt(x), j = shelf[c + i];
      prof.forEach(([d, y, k], r) => v.push(x, y + (wav(x + r * 13, 1.7) * 0.22 + j[0]) * k, l.z + side * (l.r + d + (wav(x + side * 40, 1) + wav(x + r * 31, 2.3) * 0.5 + j[1]) * k)));
      if (i < w) for (let r = 0; r < R - 1; r++) { const o = i * R + r; if (side < 0) idx.push(o, o + 1, o + R + 1, o, o + R + 1, o + R); else idx.push(o, o + R + 1, o + 1, o, o + R, o + R + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.computeVertexNormals();
    b.mesh(g, (x, y) => (y > -0.02 ? C.snow : y < -1.2 ? 0x4e4a43 : Math.sin(x * 0.7) + Math.sin(x * 0.19) > 0.3 ? 0x8f8674 : 0x7c7567), { smooth: true, mat: 'stone' });
    g.dispose();
    for (let i = c; i < c + w; i++) if (rng.chance(0.34)) {
      const x = X0 + (i + rng()) * step, l = lakeAt(x), s = rng.range(0.35, 1) ** 1.4 * 1.35, up = rng();
      b.mesh(rock, rng.pick([0x9a907c, 0x877f6e, 0x746f64]), { s, x, y: -1.62 + up * 0.8, z: l.z + side * (l.r - 0.5 + up * 1.2), sy: 0.6, sx: rng.range(1.0, 1.5), ry: rng() * 3, rx: rng.range(-0.25, 0.25), rz: rng.range(-0.2, 0.2), snow: 0.95, smooth: true, mat: 'stone' });
    }
    ctx.root.add(b.build({ castShadow: false }));
  }
}
/** A worn, squarish block. */
const rock = (() => {
  const g = new THREE.SphereGeometry(1, 7, 5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)], k = (Math.abs(v[0]) ** 4 + Math.abs(v[1]) ** 4 + Math.abs(v[2]) ** 4) ** 0.25, n = 0.9 + 0.16 * Math.sin(v[0] * 4.1 + v[2] * 2.7 + v[1] * 3.3);
    p.setXYZ(i, (v[0] / k) * n, (v[1] / k) * n, (v[2] / k) * n);
  }
  g.computeVertexNormals(); return g;
})();

/** Lane paint, crosswalks, and the snow-capped barrier down the middle of I-35. */
function markings(ctx: WorldCtx) {
  const bs = new Map<string, Builder>(), rng = makeRng(35);
  const at = (x: number, z: number) => {
    const k = `${Math.floor(x / 220)},${Math.floor(z / 220)}`;
    let b = bs.get(k); if (!b) bs.set(k, (b = new Builder()));
    return b;
  };
  const Y = 0.05, WHITE = 0x9fa1a3, YELLOW = 0xa8823a;
  const dry = (x: number, z: number) => shoreDist(x, z) > 7;
  const tick = (x: number, z: number, ry: number, len: number, w: number, col: number) => {
    at(x, z).mesh(quad, col, { x, y: Y, z, ry, sx: len, sz: w, snow: 0 });
  };
  for (const r of ROADS) {
    const others = ROADS.filter((o) => o !== r && !(o.id.startsWith('congress') && r.id.startsWith('congress')));
    const clearOf = (x: number, z: number) => Math.min(...others.map((o) => segDist(x, z, o.pts) - o.w / 2));
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len, ry = Math.atan2(-dz, dx);
      const lines: { off: number; col: number; dash: number; gap: number; w: number }[] = r.kind === 'highway'
        ? [-1, 1].flatMap((s) => [{ off: s * 2.5, col: YELLOW, dash: 6, gap: 0, w: 0.2 }, { off: s * 6.65, col: WHITE, dash: 3, gap: 4.5, w: 0.26 }, { off: s * 10.8, col: WHITE, dash: 6, gap: 0, w: 0.2 }])
        : r.kind === 'avenue'
          ? [-0.22, 0.22].map((off) => ({ off, col: YELLOW, dash: 6, gap: 0, w: 0.17 })).concat([-3.75, 3.75].map((off) => ({ off, col: WHITE, dash: 2, gap: 4, w: 0.2 })))
          : r.kind === 'street' ? [{ off: 0, col: YELLOW, dash: 2.2, gap: 2.8, w: 0.22 }] : [];
      for (const l of lines) for (let s = l.dash / 2; s < len - l.dash / 2; s += l.dash + l.gap) {
        const x = ax + dx * s - dz * l.off, z = az + dz * s + dx * l.off;
        if (clearOf(x, z) < (l.gap ? 4.2 : 4.6) || !dry(x, z) || rng() < 0.05) continue;
        tick(x, z, ry, l.dash, l.w, l.col);
      }
      if (r.kind === 'highway') for (let s = 3; s < len; s += 6) {
        const x = ax + dx * s, z = az + dz * s;
        if (clearOf(x, z) < 6 || !dry(x, z)) continue;
        at(x, z).box(6, 0.5, 1.1, 0x8a8a88, { x, z, ry }).box(6, 0.55, 0.5, 0x979692, { x, y: 0.5, z, ry });
      }
      // continental crosswalks wherever another street crosses
      for (const o of others) {
        if (r.kind === 'lane' || o.kind === 'lane') continue;
        for (let s = 0; s < len; s += 0.5) {
          const x = ax + dx * s, z = az + dz * s, d = segDist(x, z, o.pts) - o.w / 2, d2 = segDist(x + dx * 0.5, z + dz * 0.5, o.pts) - o.w / 2;
          if ((d - 1.6) * (d2 - 1.6) >= 0 || !dry(x, z) || clearOf(x, z) < 1) continue;
          for (let q = -r.w / 2 + 0.9; q <= r.w / 2 - 0.6; q += 1.25) if (r.kind !== 'highway' || Math.abs(q) > 2.4) tick(x - dz * q, z + dx * q, ry, 1.9, 0.56, WHITE);
        }
      }
    }
  }
  for (const b of bs.values()) ctx.root.add(b.build({ castShadow: false }));
}
const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

export default function ground(ctx: WorldCtx) {
  land(ctx, groundMaterial(bakeMap()));
  shoreline(ctx);
  markings(ctx);
}
