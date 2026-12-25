import * as THREE from 'three';
import { Builder } from '../../kit/Builder';
import { patchMaterial } from '../../kit/shaders';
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
/** Where the city's light bounces off the snow: x, z, radius, strength. */
const WARMTH: [number, number, number, number][] = [
  [10, 0, 130, 0.75], [88, 0, 70, 0.5], [0, 262, 78, 0.8], [250, 22, 60, 0.6], [252, -160, 56, 0.65], [-300, 236, 60, 0.6], [0, -150, 70, 0.45], [-22, -290, 60, 0.5], [104, 92, 50, 0.4],
];
const warmAt = (x: number, z: number) => Math.min(1, WARMTH.reduce((s, [a, b, r, k]) => s + k * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / (r * r)), 0));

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
      .replace('#include <common>', '#include <common>\nattribute vec2 aGround; varying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = aGround;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
        uniform sampler2D uMap; uniform vec4 uRect; varying vec2 vGround;
        float gHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        // value noise with its gradient: (value, d/dx, d/dy)
        vec3 noised(vec2 p){
          vec2 i = floor(p), f = fract(p), u = f*f*(3.0-2.0*f), du = 6.0*f*(1.0-f);
          float a = gHash(i), b = gHash(i+vec2(1,0)), c = gHash(i+vec2(0,1)), d = gHash(i+vec2(1,1));
          return vec3(a+(b-a)*u.x+(c-a)*u.y+(a-b-c+d)*u.x*u.y, du*(vec2(b-a,c-a)+(a-b-c+d)*u.yx));
        }
        float wheel(float lat, float c, float w){ float d = abs(abs(lat - c) - 0.95); return smoothstep(w + 0.35, w - 0.1, d); }`)
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
        vec2 gp = vWPos.xz;
        vec4 gm = texture2D(uMap, (gp - uRect.xy) * uRect.zw);
        float px = max(length(dFdx(gp)), length(dFdy(gp)));      // world units per pixel: fades fine detail before it shimmers
        float fine = 1.0 - smoothstep(0.18, 0.6, px);
        float pave = vGround.x;
        // wind-combed drifts, long axis running north-east
        mat2 wind = mat2(0.80, 0.60, -0.60, 0.80);
        vec2 wp1 = wind * gp;
        vec3 big = noised(wp1 * vec2(0.022, 0.060));
        vec3 mid = noised(wp1 * vec2(0.085, 0.26) + 17.0 + big.x * 1.5);
        float grit = kitHash(floor(gp * 2.6));
        float rough = noised(gp * 0.83 + mid.yz * 0.7).x * 0.6 + noised(wp1 * 2.1 + 9.0).x * 0.4;
        vec2 slope = wind * vec2(0.0);
        slope += (big.yz * vec2(0.022, 0.060) * 5.0 + mid.yz * vec2(0.085, 0.26) * 1.0) * wind; // row-vector product = back to world axes

        // snow: moonlit crests, violet hollows, a little rose where the horizon light catches
        float hgt = big.x * 0.62 + mid.x * 0.38;
        vec3 snow = mix(vec3(0.42, 0.40, 0.65), vec3(0.80, 0.80, 0.93), smoothstep(0.18, 0.85, hgt));
        snow = mix(snow, vec3(0.74, 0.56, 0.76), smoothstep(0.40, 0.95, noised(gp * 0.013 + 4.0).x) * 0.55);
        snow *= 0.97 + 0.06 * grit * fine;

        float rd = gm.r + (rough - 0.5) * 0.35 * (1.0 - pave * 0.6);
        float path = gm.b + (rough - 0.5) * 0.7;

        // swept stone: districts, sidewalks and plazas, with snow left in the joints and corners
        vec2 slab = abs(fract(gp / 2.6) - 0.5) * 2.6;
        float joint = smoothstep(0.10, 0.02, min(1.3 - slab.x, 1.3 - slab.y)) * fine;
        vec2 sid = floor(gp / 2.6);
        vec3 stone = mix(vec3(0.250, 0.225, 0.345), vec3(0.330, 0.285, 0.385), kitHash(sid)) * (1.0 - joint * 0.30);
        float left = smoothstep(0.42, 0.72, mid.x * 0.62 + rough * 0.38 + joint * 0.06);
        float swept = clamp(1.0 - left * 0.80, 0.0, 1.0);
        float walk = smoothstep(2.75, 2.45, rd) * mix(0.72, 1.0, pave);
        float plaza = smoothstep(0.35, -0.25, path) * smoothstep(0.6, 1.4, gm.r);
        vec3 trail = mix(vec3(0.36, 0.30, 0.40), vec3(0.44, 0.40, 0.54), rough) * (0.93 + 0.14 * grit * fine);
        vec3 col = mix(snow, mix(snow, stone, swept), max(pave * 0.86, walk));
        col = mix(col, trail, plaza * (0.80 - left * 0.35) * (1.0 - walk));

        // kerb: pale lip then a dark gutter
        float land = smoothstep(-0.10, -0.02, vWPos.y);
        col = mix(col, vec3(0.44, 0.44, 0.66), smoothstep(0.55, 0.40, gm.r) * smoothstep(-0.05, 0.05, gm.r) * 0.85 * land);
        // asphalt: wheel tracks worn dark, slush between lanes, snow creeping in from the gutter
        float aw = clamp(px * 0.6, 0.03, 0.5), road = smoothstep(aw, -aw, gm.r) * land;
        float lat = gm.g, k = gm.a;
        float tr = k < 0.5 ? wheel(lat, 2.5, 0.34) : k < 1.5 ? max(wheel(lat, 1.95, 0.32), wheel(lat, 5.55, 0.32)) : max(wheel(lat, 4.6, 0.36), wheel(lat, 8.7, 0.36));
        tr = mix(tr, 0.8, clamp(gm.b, 0.0, 1.0));
        tr = mix(0.45, 1.0, tr * (0.45 + 0.8 * mid.x));
        vec3 tar = mix(vec3(0.072, 0.066, 0.128), vec3(0.098, 0.088, 0.156), rough) * (0.9 + 0.2 * grit * fine);
        vec3 slush = mix(vec3(0.112, 0.105, 0.190), vec3(0.215, 0.205, 0.33), smoothstep(0.35, 0.8, mid.x));
        vec3 asphalt = mix(slush, tar, clamp(tr, 0.0, 1.0));
        float creep = smoothstep(-1.5, -0.05, gm.r + (mid.x - 0.5) * 1.5 + (rough - 0.5) * 0.8);
        asphalt = mix(asphalt, snow * 0.86, creep * 0.85);
        col = mix(col, asphalt, road);
        // the city's glow bouncing off the snow
        col *= mix(vec3(1.0), vec3(1.16, 0.98, 0.86), vGround.y * 0.8);
        diffuseColor.rgb = col;
        float wild = (1.0 - road) * (1.0 - max(walk, pave * 0.8)) * (1.0 - plaza * 0.7);`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        {
          // ploughed bank beside the walk, shaded from the distance map's slope
          vec2 tx = uRect.zw; vec2 uv0 = (gp - uRect.xy) * uRect.zw;
          vec2 g = vec2(texture2D(uMap, uv0 + vec2(tx.x, 0.0)).r, texture2D(uMap, uv0 + vec2(0.0, tx.y)).r) - gm.r;
          float s = gm.r - 3.7 - (mid.x - 0.5) * 0.8, bank = -s * exp(-s * s * 0.9) * 1.1 * (1.0 - pave) * step(-3.0, s);
          vec2 sl = slope * (0.25 + 0.75 * wild) * 0.95 + g * bank;
          normal = normalize(normal - (viewMatrix * vec4(sl.x, 0.0, sl.y, 0.0)).xyz * land);
        }`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        totalEmissiveRadiance += col * vec3(1.0, 0.62, 0.36) * vGround.y * 0.055 * uGlow;
        { vec2 cell = floor(gp * 4.0); float gh = kitHash(cell);
          float tw = pow(max(0.0, sin(uTime * (0.35 + gh * 1.3) + gh * 400.0)), 10.0);
          vec2 q = fract(gp * 4.0) - 0.5;
          totalEmissiveRadiance += (wild * 0.9 + 0.1) * (1.0 - road) * step(0.978, gh) * tw * smoothstep(0.30, 0.05, length(q)) * vec3(0.85, 0.95, 1.25) * smoothstep(150.0, 50.0, vFogD); }`);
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
      const pos = new Float32Array((w + 1) * (h + 1) * 3), nor = new Int8Array((w + 1) * (h + 1) * 4), ag = new Float32Array((w + 1) * (h + 1) * 2), idx: number[] = [];
      for (let j = 0, v = 0; j <= h; j++) for (let i = 0; i <= w; i++, v++) {
        const x = X0 + (ci + i) * cell, z = grid[ci + i][cj + j];
        pos.set([x, 0, z], v * 3); nor[v * 4 + 1] = 127; ag.set([pavedAt(x, z), warmAt(x, z)], v * 2);
        if (i < w && j < h) idx.push(v, v + w + 1, v + 1, v + 1, v + w + 1, v + w + 2);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
      g.setAttribute('aGround', new THREE.BufferAttribute(ag, 2));
      g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere!.radius += 30;
      const mesh = new THREE.Mesh(g, mat); mesh.receiveShadow = true;
      ctx.root.add(mesh);
    }
  }
}

/** Snow lip over layered limestone, dropping into the lake, with loose blocks at the waterline. */
function shoreline(ctx: WorldCtx) {
  const rng = makeRng(77), step = 4, chunk = 40;
  const strata = [0xf0e2c4, C.limestone, 0xdcc4a0, 0xc7a98c, 0x8d7a86];
  const N = Math.ceil((X1 - X0) / step), jit = Array.from({ length: N + 1 }, () => [rng.range(-0.35, 0.35), rng.range(-0.22, 0.22), rng.range(-0.3, 0.3)]);
  // [distance outside waterline, height, jitter weight]
  const prof: [number, number, number][] = [[LIP + 0.4, -0.06, 0], [1.7, 0.2, 0.4], [0.95, 0.04, 1], [0.88, -0.26, 1], [0.8, -0.72, 1], [0.38, -0.78, 1], [0.28, -1.2, 1], [0.2, -1.75, 1], [-1.2, -2.6, 0]];
  for (const side of [-1, 1] as const) for (let c = 0; c < N; c += chunk) {
    const b = new Builder(), at = (i: number, r: number): [number, number, number] => {
      const x = X0 + i * step, l = lakeAt(x), [d, y, w] = prof[r];
      return [x, y + jit[i][2] * w * (r > 2 ? 0.22 : 0.12), l.z + side * (l.r + d + jit[i][r % 2] * w)];
    };
    for (let r = 0; r < prof.length - 1; r++) {
      const t: number[] = [];
      for (let i = c; i < Math.min(N, c + chunk); i++) {
        const p = at(i, r), q = at(i + 1, r), s = at(i + 1, r + 1), u = at(i, r + 1);
        if (side < 0) t.push(...p, ...u, ...s, ...p, ...s, ...q); else t.push(...p, ...s, ...u, ...p, ...q, ...s);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals();
      b.mesh(g, r < 2 ? C.snow : (x) => strata[Math.min(4, (r >> 1) + ((Math.floor(x / 9) * 7 + r) % 3 === 0 ? 1 : 0))], { snow: r < 2 || r === 4 ? 1 : 0, glow: r > 2 ? 0.05 : 0 });
      g.dispose();
    }
    for (let i = c; i < Math.min(N, c + chunk); i++) if (rng.chance(0.42)) {
      const x = X0 + (i + rng()) * step, l = lakeAt(x), s = rng.range(0.45, 1.15);
      b.sphere(s, rng.pick([C.limestone, 0xcdb898, 0xb7a5a0]), { x, y: -1.5, z: l.z + side * (l.r - rng.range(-0.2, 0.7)), sy: 0.62, sx: 1.3, ry: rng() * 3, detail: 0, snow: 0.45, glow: 0.03 });
    }
    ctx.root.add(b.build({ castShadow: false }));
  }
}

/** Lane paint, crosswalks, and the snow-capped barrier down the middle of I-35. */
function markings(ctx: WorldCtx) {
  const bs = new Map<string, Builder>(), rng = makeRng(35);
  const at = (x: number, z: number) => {
    const k = `${Math.floor(x / 220)},${Math.floor(z / 220)}`;
    let b = bs.get(k); if (!b) bs.set(k, (b = new Builder()));
    return b;
  };
  const Y = 0.05, WHITE = 0xc9cdf0, YELLOW = 0xd9b45a;
  const dry = (x: number, z: number) => shoreDist(x, z) > 7;
  const tick = (x: number, z: number, ry: number, len: number, w: number, col: number) => {
    at(x, z).mesh(quad, col, { x, y: Y, z, ry, sx: len, sz: w, snow: 0, glow: 0.05 });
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
        at(x, z).box(6, 0.5, 1.1, 0x8f93c4, { x, z, ry }).box(6, 0.55, 0.5, 0xa9add6, { x, y: 0.5, z, ry });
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
