import * as THREE from 'three';
import { Builder, type P } from '../../kit/Builder';
import { actorMaterial } from '../../kit/materials';
import { patchMaterial } from '../../kit/shaders';
import { C } from '../../core/palette';
import { clamp, damp, dampAngle, lerp, smooth } from '../../core/rng';

/**
 * The three dogs of Cotton Street: a brindle Boston Terrier and two Goldendoodles, one black, one golden.
 * Each is a small rig (torso > head > ears, tail, four legs) posed procedurally. Dogs face +z in their own space.
 */
export type DogKind = 'boston' | 'black' | 'golden';

/**
 * The dogs live in front of a bright house, so from the street they would be cut-outs. Light bouncing off the snow
 * and the open sky fills them in; their coats stay soft (no relief from the shared fur pattern at this size).
 */
const coatMaterial = patchMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), { fx: true, cut: false, actor: true, key: 'dogs' });
{
  const base = coatMaterial.onBeforeCompile;
  coatMaterial.onBeforeCompile = (sh, r) => {
    base.call(coatMaterial, sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('if (kitH != 0.0)', 'if (kitH != 0.0 && sid != 11 && sid != 12)').replace('* gloss * 1.6;', '* gloss * (sid == 8 ? 0.22 : 1.5);')
      .replace('#include <lights_fragment_end>', /* glsl */ `#include <lights_fragment_end>
        {
          vec3 nW = inverseTransformDirection(nonPerturbedNormal, viewMatrix), eye = normalize(cameraPosition - vWPos);
          float up = nW.y * 0.5 + 0.5, edge = pow(1.0 - clamp(dot(nW, eye), 0.0, 1.0), 3.0) * up;
          reflectedLight.directDiffuse += diffuseColor.rgb * mix(vec3(0.62, 0.50, 0.40), vec3(0.62, 0.68, 0.82), up) * (0.30 + 0.34 * clamp(dot(nW, eye), 0.0, 1.0));
          reflectedLight.directDiffuse += (diffuseColor.rgb + 0.05) * vec3(0.6, 0.72, 0.95) * edge * 0.7;
        }`);
  };
}

/* ------------------------------------------------------------------ geometry */

/** Cross-section of a limb or body: position along the spine (z, y), half-width, half-height. */
type Ring = [z: number, y: number, rx: number, ry: number];
interface TubeOpts { n: number; sides: number; /** squareness, 2 = ellipse */ e?: number; /** rounded end lengths, as a fraction */ c0?: number; c1?: number }

/** Smooth closed skin over a spine that bends in the YZ plane. */
function tube(ctrl: Ring[], o: TubeOpts): THREE.BufferGeometry {
  const n = Math.max(5, Math.round(o.n * 0.81)), sides = Math.round(o.sides * 0.77), e = 2 / (o.e ?? 2), c0 = o.c0 ?? 0.25, c1 = o.c1 ?? 0.25;
  const at = (t: number): Ring => {
    const f = clamp(t, 0, 1) * (ctrl.length - 1), i = Math.min(ctrl.length - 2, Math.floor(f)), k = f - i;
    const p = ctrl[Math.max(0, i - 1)], q = ctrl[i], r = ctrl[i + 1], s = ctrl[Math.min(ctrl.length - 1, i + 2)];
    return [0, 1, 2, 3].map((d) => 0.5 * (2 * q[d] + (r[d] - p[d]) * k + (2 * p[d] - 5 * q[d] + 4 * r[d] - s[d]) * k * k + (3 * q[d] - p[d] - 3 * r[d] + s[d]) * k * k * k)) as Ring;
  };
  const round = (t: number, c: number) => (t >= c ? 1 : Math.sqrt(Math.max(0, 1 - (1 - t / c) ** 2)));
  const pos: number[] = [], idx: number[] = [], sp = (v: number) => Math.sign(v) * Math.abs(v) ** e;
  for (let i = 1; i < n; i++) {
    const u = i / n, t = lerp(u, (1 - Math.cos(Math.PI * u)) / 2, 0.65), r = at(t), a = at(t - 0.01), b = at(t + 0.01);
    let tz = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tz, ty) || 1; tz /= l; ty /= l;
    const k = round(t, c0) * round(1 - t, c1);
    for (let j = 0; j < sides; j++) {
      const th = (j / sides) * Math.PI * 2, cx = sp(Math.cos(th)) * r[2] * k, cy = sp(Math.sin(th)) * r[3] * k;
      pos.push(cx, r[1] + cy * tz, r[0] - cy * ty);
    }
  }
  const first = at(0), last = at(1), A = pos.length / 3, B = A + 1;
  pos.push(0, first[1], first[0], 0, last[1], last[0]);
  for (let i = 0; i < n - 2; i++) for (let j = 0; j < sides; j++) {
    const a = i * sides + j, b = i * sides + ((j + 1) % sides), c = a + sides, d = b + sides;
    idx.push(a, b, d, a, d, c);
  }
  for (let j = 0; j < sides; j++) {
    const k = (j + 1) % sides, m = (n - 2) * sides;
    idx.push(A, k, j, B, m + j, m + k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const hash3 = (x: number, y: number, z: number, k: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + k * 53.3) * 43758.5453; return s - Math.floor(s); };
/** Rounded cellular bumps, 1 at the crown of a curl and 0 in the crease between curls. */
function curl(x: number, y: number, z: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let best = 9;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const X = ix + a, Y = iy + b, Z = iz + c;
    const dx = X + 0.15 + hash3(X, Y, Z, 1) * 0.7 - x, dy = Y + 0.15 + hash3(X, Y, Z, 2) * 0.7 - y, dz = Z + 0.15 + hash3(X, Y, Z, 3) * 0.7 - z;
    best = Math.min(best, dx * dx + dy * dy + dz * dz);
  }
  return clamp(1 - best / 0.62, 0, 1);
}
const mix = (() => { const a = new THREE.Color(), b = new THREE.Color(); return (p: number, q: number, t: number) => a.setHex(p).lerp(b.setHex(q), clamp(t, 0, 1)).getHex(); })();

/** Puff a smooth shape into curls and add it, creases dark and crowns light. */
function fleece(b: Builder, g: THREE.BufferGeometry, coat: Coat, p: P & { lift?: number; amp?: number; cell?: number } = {}) {
  const amp = (p.amp ?? 0.13) * 0.62, cell = (p.cell ?? 0.3) * 0.74, pos = g.attributes.position as THREE.BufferAttribute, nor = g.attributes.normal as THREE.BufferAttribute;
  const tone = new Map<string, number>(), key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const ox = (p.x ?? 0) + 7, oy = (p.y ?? 0) + 3, oz = (p.z ?? 0) + 5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), k = curl((x + ox) / cell, (y + oy) / (cell * 1.45), (z + oz) / cell); // locks hang, so they are longer than wide
    pos.setXYZ(i, x + nor.getX(i) * k * amp, y + nor.getY(i) * k * amp, z + nor.getZ(i) * k * amp);
    tone.set(key(pos.getX(i), pos.getY(i), pos.getZ(i)), k);
  }
  g.computeVertexNormals();
  b.mesh(g, (x, y, z) => {
    const k = tone.get(key(x, y, z)) ?? 0.5;
    return mix(mix(coat.deep, coat.main, smooth(0, 0.45, k)), coat.tip, smooth(0.35, 1, k) * (0.75 + (p.lift ?? 0)) + (p.lift ?? 0) * 0.45);
  }, { ...p, smooth: true, snow: 0, mat: 'fur' });
  g.dispose();
}

/* ------------------------------------------------------------------ rig */

interface Coat { deep: number; main: number; tip: number }
const COATS: Record<'black' | 'golden', Coat> = {
  black: { deep: 0x141317, main: 0x28262b, tip: 0x4b4852 },
  golden: { deep: 0xa27443, main: 0xc0935c, tip: 0xdcb984 },
};
/** Proportions the poser needs. Hips and shoulders share a height, `py` below the body centre; L reaches the ground. */
interface Spec { H: number; L: number; py: number; zf: number; zh: number; px: number; rest: number; lie: number; head: [number, number]; tail: [number, number]; ear: [number, number, number]; stride: number; hop: number; shadow: [number, number] }
const DOODLE: Spec = { H: 1.5, L: 1.25, py: -0.25, zf: 0.62, zh: -0.68, px: 0.26, rest: 0.42, lie: 0.72, head: [0.62, 0.92], tail: [0.28, -0.98], ear: [0.37, 0.62, 0.12], stride: 1.25, hop: 0.95, shadow: [1.15, 1.75] };
const BOSTON: Spec = { H: 0.96, L: 0.76, py: -0.2, zf: 0.38, zh: -0.42, px: 0.2, rest: 0.27, lie: 0.44, head: [0.4, 0.5], tail: [0.2, -0.62], ear: [0.24, 0.62, 0.02], stride: 2.1, hop: 1.25, shadow: [0.75, 1.1] };

export type Act = 'stand' | 'sit' | 'bow' | 'lie' | 'sniff' | 'run';

/** Dark, wet and mostly pupil, with one small catch-light. */
const eye = (b: Builder, x: number, y: number, z: number, r: number, iris: number) => {
  const s = Math.sign(x), g = { smooth: true, detail: 1, snow: 0, mat: 'gloss' as const };
  b.sphere(r, iris, { x, y, z, ...g }).sphere(r * 0.86, 0x080607, { x: x + s * r * 0.12, y, z: z + r * 0.24, ...g });
  b.sphere(r * 0.17, 0xf4efe6, { x: x + s * r * 0.1 - r * 0.28, y: y + r * 0.42, z: z + r * 0.92, detail: 0, snow: 0, glow: 0.24 });
};
const tagged = (b: Builder, y: number, z: number, r: number, tube: number, color: number, rx: number) => {
  b.torus(r, tube, color, { y, z, rx: Math.PI / 2 + rx, segs: 20, sides: 6, smooth: true, snow: 0, mat: 'cloth', sy: 1.02 });
};

/** Bodywork for the two doodles. Returns the parts, each around its own pivot. */
function doodleParts(kind: 'black' | 'golden') {
  const coat = COATS[kind], pale = kind === 'golden' ? 0.35 : 0.12;
  const torso = new Builder(), head = new Builder(), tail = new Builder(), tongue = new Builder();
  fleece(torso, tube([[-1.02, 0.03, 0.36, 0.38], [-0.7, 0.06, 0.45, 0.47], [-0.2, 0.09, 0.40, 0.40], [0.3, 0.02, 0.46, 0.52], [0.7, 0.06, 0.45, 0.55], [1.0, 0.16, 0.33, 0.42]], { n: 30, sides: 34, c0: 0.22, c1: 0.24 }), coat);
  fleece(torso, tube([[0.5, 0.12, 0.36, 0.38], [0.8, 0.46, 0.33, 0.35], [1.0, 0.86, 0.30, 0.30]], { n: 12, sides: 22, c0: 0.1, c1: 0.2 }), coat);
  fleece(torso, tube([[0.84, 0.34, 0.24, 0.18], [0.95, 0.0, 0.28, 0.21], [0.82, -0.40, 0.18, 0.14]], { n: 11, sides: 16, c0: 0.3, c1: 0.4 }), coat, { lift: pale * 0.8 }); // chest ruff
  if (kind === 'black') {
    // green bandana, knotted behind, point hanging down the chest
    tagged(torso, 0.6, 0.88, 0.385, 0.085, 0x23603c, -0.62);
    torso.pushR(0, 0.46, 1.17, -0.2, 0, 0, 0.92);
    torso.extrude([[-0.44, 0.1], [0, -0.68], [0.44, 0.1]], 0.05, 0x23603c, { snow: 0, mat: 'cloth' });
    for (const [x, y] of [[-0.2, -0.03], [0.2, -0.03], [0, -0.03], [-0.1, -0.24], [0.1, -0.24], [0, -0.45]]) torso.sphere(0.036, 0xd8cdb8, { x, y, z: 0.03, sz: 0.4, detail: 0, snow: 0 });
    torso.pop();
    for (const s of [-1, 1]) torso.cone(0.09, 0.3, 5, 0x1d5133, { x: s * 0.05, y: 0.86, z: 0.54, rx: -1.0, rz: s * 1.0, snow: 0, mat: 'cloth' });
  } else {
    tagged(torso, 0.6, 0.88, 0.385, 0.06, C.red, -0.62);
    torso.cyl(0.095, 0.095, 0.025, 12, 0xb0843f, { y: 0.3, z: 1.2, rx: Math.PI / 2 - 0.15, snow: 0, mat: 'metal' });
  }

  // head: pivot at the top of the neck
  fleece(head, tube([[-0.28, 0.34, 0.35, 0.36], [0.0, 0.40, 0.43, 0.43], [0.3, 0.38, 0.41, 0.40], [0.56, 0.29, 0.29, 0.29]], { n: 20, sides: 28, c0: 0.4, c1: 0.4 }), coat, { amp: 0.12, cell: 0.27 });
  fleece(head, tube([[-0.18, 0.70, 0.27, 0.16], [0.12, 0.78, 0.32, 0.18], [0.40, 0.69, 0.28, 0.13]], { n: 12, sides: 18, c0: 0.4, c1: 0.4 }), coat, { amp: 0.12, cell: 0.24, lift: 0.1 }); // topknot
  fleece(head, tube([[0.42, 0.21, 0.27, 0.24], [0.72, 0.17, 0.235, 0.205], [1.0, 0.16, 0.215, 0.185], [1.16, 0.17, 0.165, 0.15]], { n: 15, sides: 22, c0: 0.1, c1: 0.32 }), coat, { amp: 0.09, cell: 0.22, lift: pale });
  fleece(head, tube([[0.5, -0.04, 0.19, 0.14], [0.78, -0.07, 0.19, 0.13], [0.98, -0.03, 0.13, 0.10]], { n: 10, sides: 16, c0: 0.3, c1: 0.4 }), coat, { amp: 0.09, cell: 0.2, lift: pale }); // beard
  head.sphere(0.115, 0x100d10, { y: 0.255, z: 1.19, sx: 1.15, sy: 0.82, sz: 0.8, smooth: true, detail: 1, snow: 0, mat: 'gloss' });
  for (const s of [-1, 1]) {
    eye(head, s * 0.2, 0.445, 0.595, 0.08, kind === 'black' ? 0x6b4020 : 0x5a3018);
    fleece(head, tube([[0, -0.12, 0.06, 0.05], [0, 0, 0.075, 0.06], [0, 0.10, 0.05, 0.04]], { n: 6, sides: 9, c0: 0.5, c1: 0.5 }), coat, { x: s * 0.19, y: 0.575, z: 0.56, rz: s * 1.2, amp: 0.05, cell: 0.16, lift: 0.3 }); // brows, inner ends raised
  }
  if (kind === 'golden') {
    head.pushR(0.07, 0.84, 0.06, -0.12, 0, -0.2, 0.78);
    head.torus(0.43, 0.115, 0xe4dccd, { rx: Math.PI / 2, segs: 18, sides: 8, smooth: true, snow: 0, mat: 'fur' });
    head.mesh(tube([[0, 0, 0.43, 0.43], [-0.03, 0.34, 0.33, 0.33], [-0.16, 0.64, 0.2, 0.2], [-0.44, 0.78, 0.1, 0.1], [-0.66, 0.66, 0.05, 0.05]], { n: 14, sides: 16, c0: 0.01, c1: 0.1 }), C.red, { smooth: true, snow: 0, mat: 'cloth' });
    head.sphere(0.125, 0xe4dccd, { y: 0.62, z: -0.7, smooth: true, detail: 1, snow: 0, mat: 'fur' }).pop();
  }
  // plume tail
  fleece(tail, tube([[0.1, -0.05, 0.11, 0.11], [-0.28, 0.24, 0.13, 0.14], [-0.52, 0.68, 0.18, 0.22], [-0.46, 1.12, 0.16, 0.22], [-0.2, 1.42, 0.06, 0.09]], { n: 20, sides: 16, c0: 0.1, c1: 0.3 }), coat, { amp: 0.13, cell: 0.24, lift: pale * 0.8 });
  tongue.mesh(tube([[0, 0, 0.085, 0.025], [0.12, -0.02, 0.09, 0.025], [0.18, -0.14, 0.09, 0.025], [0.18, -0.26, 0.07, 0.02]], { n: 8, sides: 10, c0: 0.1, c1: 0.3 }), 0xb8606c, { y: 0.03, z: 0.99, smooth: true, snow: 0, mat: 'gloss' });
  const ear = (s: number) => {
    const b = new Builder();
    fleece(b, tube([[0, 0.06, 0.07, 0.13], [0.02, -0.18, 0.09, 0.20], [0.04, -0.46, 0.10, 0.235], [0.05, -0.72, 0.07, 0.15]], { n: 14, sides: 18, c0: 0.25, c1: 0.35 }), kind === 'golden' ? { ...coat, deep: 0x86592e, main: 0x9f6f3d, tip: 0xbd9058 } : coat, { x: s * 0.06, amp: 0.09, cell: 0.22 });
    return b;
  };
  const leg = (front: boolean) => {
    const b = new Builder();
    fleece(b, tube([[0, front ? 0.2 : 0.28, front ? 0.19 : 0.22, front ? 0.24 : 0.35], [0, -0.3, 0.165, front ? 0.185 : 0.25], [front ? 0 : -0.08, -0.68, 0.125, 0.14], [0, -1.0, 0.135, 0.15], [0.06, -1.21, 0.155, 0.21]], { n: 16, sides: 18, c0: 0.25, c1: 0.12 }), coat, { amp: 0.09, cell: 0.24 });
    return b;
  };
  return { torso, head, tail, tongue, ears: [ear(-1), ear(1)], legs: [leg(true), leg(true), leg(false), leg(false)] };
}

const WHITE = 0xe6ded1;
/** Tiger-stripe brindle, slightly wobbly, running around the barrel of the body. */
const brindle = (x: number, y: number, z: number) => {
  const w = Math.sin(z * 17 + Math.sin(y * 7 + z * 3) * 1.5 + Math.abs(x) * 5) + 0.55 * Math.sin(z * 31 - y * 11 + x * 4);
  return mix(0x211713, 0x7c5030, smooth(0.35, 1.0, w) * 0.9);
};

function bostonParts() {
  const torso = new Builder(), head = new Builder(), tail = new Builder(), tongue = new Builder();
  const coat = { smooth: true, snow: 0, mat: 'fur' as const }, white = coat;
  torso.mesh(tube([[-0.64, 0.02, 0.23, 0.24], [-0.42, 0.04, 0.29, 0.30], [-0.08, 0.08, 0.235, 0.235], [0.22, 0.0, 0.31, 0.37], [0.46, 0.03, 0.31, 0.37], [0.62, 0.12, 0.2, 0.25]], { n: 34, sides: 32, c0: 0.2, c1: 0.24 }),
    (x, y, z) => (z > 0.3 + y * 0.55 + Math.abs(x) * 0.55 || (y < -0.2 && z > -0.05) ? WHITE : brindle(x, y, z)), coat);
  torso.mesh(tube([[0.32, 0.12, 0.25, 0.27], [0.46, 0.34, 0.21, 0.23], [0.52, 0.6, 0.19, 0.2]], { n: 10, sides: 20, c0: 0.1, c1: 0.2 }), WHITE, white);
  tagged(torso, 0.36, 0.49, 0.245, 0.042, C.red, -0.42);
  torso.cyl(0.07, 0.07, 0.02, 12, 0xb0843f, { y: 0.16, z: 0.73, rx: Math.PI / 2 - 0.1, snow: 0, mat: 'metal' });

  // boxy head with a wide blaze running into a white muzzle
  head.mesh(tube([[-0.24, 0.31, 0.29, 0.28], [-0.04, 0.35, 0.385, 0.35], [0.18, 0.34, 0.39, 0.345], [0.36, 0.28, 0.31, 0.27]], { n: 26, sides: 36, e: 2.7, c0: 0.4, c1: 0.34 }),
    (x, y, z) => (z > -0.2 && y > 0.3 && Math.abs(x) < 0.085 + Math.max(0, z - 0.1) * 0.12 || (z > 0.38 && y < 0.32 && Math.abs(x) < 0.27) ? WHITE : brindle(x * 1.4, y, z * 0.8)), coat);
  for (const s of [-1, 1]) {
    head.sphere(0.165, WHITE, { x: s * 0.105, y: 0.15, z: 0.42, sy: 0.86, sz: 0.95, detail: 2, ...white }); // jowls
    eye(head, s * 0.235, 0.375, 0.315, 0.1, 0x4a2c1a);
  }
  head.sphere(0.135, WHITE, { y: 0.26, z: 0.45, sx: 1.1, sy: 0.7, sz: 0.75, detail: 1, ...white });
  head.sphere(0.115, 0xcdbdb4, { y: 0.04, z: 0.38, sx: 1.35, sy: 0.6, detail: 1, ...white }); // chin
  head.sphere(0.078, 0x100d10, { y: 0.285, z: 0.555, sx: 1.3, sy: 0.8, sz: 0.75, smooth: true, detail: 1, snow: 0, mat: 'gloss' });
  tail.mesh(tube([[0.08, -0.04, 0.09, 0.09], [-0.1, 0.06, 0.085, 0.085], [-0.2, 0.2, 0.05, 0.05]], { n: 8, sides: 10 }), brindle, coat);
  tongue.mesh(tube([[0, 0, 0.065, 0.02], [0.08, -0.03, 0.07, 0.02], [0.11, -0.16, 0.055, 0.018]], { n: 7, sides: 10, c0: 0.1, c1: 0.3 }), 0xb8606c, { y: 0.06, z: 0.48, smooth: true, snow: 0, mat: 'gloss' });
  const ear = (s: number) => {
    const b = new Builder();
    b.mesh(tube([[0, -0.08, 0.145, 0.07], [-0.01, 0.14, 0.14, 0.05], [-0.02, 0.36, 0.09, 0.035], [-0.02, 0.52, 0.025, 0.02]], { n: 12, sides: 14, c0: 0.1, c1: 0.14 }), brindle, { rz: -s * 0.2, ry: s * 0.18, ...coat });
    b.mesh(tube([[0, 0.02, 0.095, 0.03], [0, 0.16, 0.085, 0.028], [-0.01, 0.36, 0.035, 0.02]], { n: 7, sides: 10, c0: 0.2, c1: 0.2 }), 0xa8756a, { z: 0.034, rz: -s * 0.2, ry: s * 0.18, smooth: true, snow: 0 });
    return b;
  };
  const leg = (front: boolean) => {
    const b = new Builder(), sock = front ? -0.26 : -0.5;
    b.mesh(tube([[0, 0.14, front ? 0.12 : 0.14, front ? 0.16 : 0.24], [0, -0.16, 0.095, front ? 0.105 : 0.16], [front ? 0 : -0.06, -0.44, 0.062, 0.07], [0.01, -0.62, 0.066, 0.075], [0.05, -0.74, 0.088, 0.13]], { n: 16, sides: 14, c0: 0.25, c1: 0.12 }), (x, y, z) => (y < sock ? WHITE : brindle(x, y, z + 0.3)), coat);
    return b;
  };
  return { torso, head, tail, tongue, ears: [ear(-1), ear(1)], legs: [leg(true), leg(true), leg(false), leg(false)] };
}

const blobMaterial = patchMaterial(new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { cut: false, key: 'blob' });
/** Soft dark disc, fading out to its rim. */
function blobGeometry() {
  const pos: number[] = [], col: number[] = [], idx: number[] = [], nor: number[] = [], n = 20;
  [[0, 0.62], [0.55, 0.5], [1, 0]].forEach(([r, a]) => { for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; pos.push(Math.cos(t) * r, 0, Math.sin(t) * r); nor.push(0, 1, 0); col.push(0.02, 0.015, 0.09, a); } });
  for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = k * n; idx.push(a + i, a + j, a + n + j, a + i, a + n + j, a + n + i); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx);
  return g;
}

const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), eu = new THREE.Euler();

/** One posable dog. Set the fields under "intent", then call update(). */
export class Dog {
  readonly group = new THREE.Group();
  readonly shadow: THREE.Mesh;
  /* intent */
  x = 0; z = 0; yaw = 0; speed = 0;
  act: Act = 'stand';
  /** Continuous hopping, 0..1. */ hop = 0;
  /** One-off extra height, e.g. a leap. */ leap = 0;
  /** Where to look, in the pack's space; null = straight ahead. */ look: THREE.Vector3 | null = null;
  tilt = 0; wag = 0.3; tongueOut = 0;
  readonly spec: Spec;

  private torso: THREE.Group; private head: THREE.Group; private tail: THREE.Group; private tongue: THREE.Group;
  private ears: THREE.Group[]; private legs: THREE.Group[];
  private py = 0; private pp = 0; private fa = 0; private ba = 0; private spl = 0; private run = 0; private walk = 0;
  private hy = 0; private hp = 0; private hr = 0; private hopNow = 0; private wagNow = 0.3; private tng = 0;
  private gait = 0; private hopT = 0; private wagT = 0; private flap = 0; private lastY = 0; private seed: number;

  constructor(readonly kind: DogKind, readonly base = 0) {
    const small = kind === 'boston', sp = (this.spec = small ? BOSTON : DOODLE), parts = kind === 'boston' ? bostonParts() : doodleParts(kind);
    this.seed = kind === 'boston' ? 1.7 : kind === 'black' ? 4.1 : 0;
    const grp = (b: Builder) => { const g = b.build({ actor: true }); g.traverse((o) => { if ((o as THREE.Mesh).material === actorMaterial) (o as THREE.Mesh).material = coatMaterial; }); return g; };
    this.torso = grp(parts.torso); this.head = grp(parts.head); this.tail = grp(parts.tail); this.tongue = grp(parts.tongue);
    this.ears = parts.ears.map(grp); this.legs = parts.legs.map(grp);
    this.torso.rotation.order = 'YXZ'; this.tail.rotation.order = 'YXZ';
    this.head.position.set(0, sp.head[0], sp.head[1]); this.tail.position.set(0, sp.tail[0], sp.tail[1]);
    this.ears.forEach((e, i) => { e.position.set((i ? 1 : -1) * sp.ear[0], sp.ear[1], sp.ear[2]); this.head.add(e); });
    this.legs.forEach((l, i) => { l.position.set((i % 2 ? 1 : -1) * sp.px, sp.py, i < 2 ? sp.zf : sp.zh); this.torso.add(l); });
    this.head.add(this.tongue); this.torso.add(this.head, this.tail); this.group.add(this.torso);
    this.shadow = new THREE.Mesh(blobGeometry(), blobMaterial); this.shadow.renderOrder = 1;
    this.py = sp.H;
  }

  /** Jump straight to the current intent, skipping the blend. */
  snap() { this.update(1, 0); this.update(1, 0); }

  update(dt: number, t: number) {
    const s = this.spec, small = this.kind === 'boston', time = t + this.seed;
    /* target pose */
    let y = s.H, p = 0, fa = 0, ba = 0, spl = 0;
    if (this.act === 'sit') { p = Math.asin((s.L - s.rest) / (s.zf - s.zh)); y = s.L - s.py * Math.cos(p) - s.zf * Math.sin(p); fa = 0.06; ba = 1.35; spl = 0.42; }
    else if (this.act === 'bow') { p = -0.5; y = s.L - s.py * Math.cos(p) - s.zh * Math.sin(p); fa = Math.acos(clamp((y + s.py * Math.cos(p) + s.zf * Math.sin(p)) / s.L, 0, 1)); ba = -0.08; }
    else if (this.act === 'lie') { p = 0.1; y = s.lie; fa = 1.4; ba = 1.3; spl = 0.5; }
    else if (this.act === 'sniff') { p = -0.12; y = s.H - 0.06; fa = 0.12; }
    const running = this.act === 'run';
    this.run = damp(this.run, running ? smooth(3, 7, this.speed) : 0, 9, dt);
    this.walk = damp(this.walk, running ? 1 - smooth(3, 7, this.speed) : 0, 9, dt);
    const k = running ? 12 : 8;
    this.py = damp(this.py, y, k, dt); this.pp = damp(this.pp, p, k, dt); this.fa = damp(this.fa, fa, k, dt); this.ba = damp(this.ba, ba, k, dt); this.spl = damp(this.spl, spl, k, dt);
    this.hopNow = damp(this.hopNow, this.hop, 7, dt); this.wagNow = damp(this.wagNow, this.wag, 5, dt); this.tng = damp(this.tng, this.tongueOut, 7, dt);

    /* cycles */
    this.gait += dt * this.speed * s.stride * (this.run > 0.5 ? 1 : 1.5);
    this.hopT += dt * (small ? 8.6 : 6.2);
    this.wagT += dt * (4 + this.wagNow * 15);
    const g = this.gait, air = Math.abs(Math.sin(this.hopT)), hopH = this.hopNow * s.hop * air;
    const bound = this.run * Math.max(0, Math.sin(g)) * (small ? 0.32 : 0.42);
    const breathe = Math.sin(time * 2.2) * 0.012;
    const lift = hopH + bound + this.leap;
    const pitch = this.pp + this.run * Math.sin(g + 1.1) * 0.2 + this.hopNow * Math.cos(this.hopT * 2) * 0.12 + clamp(this.leap, 0, 1) * 0.16;
    const wiggle = Math.sin(this.wagT) * this.wagNow * (small ? 0.16 : 0.07);

    this.group.position.set(this.x, this.base, this.z); this.group.rotation.y = this.yaw;
    const T = this.torso;
    T.position.y = this.py + lift + breathe;
    T.rotation.set(-pitch, wiggle, this.walk * Math.sin(g) * 0.03);
    // squash on landing, stretch in the air
    const sq = 1 + this.hopNow * (air - 0.45) * 0.07; T.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));

    /* legs: aim, then shorten any leg that would go through the ground, which reads as a bent knee */
    const tuck = clamp(lift / 0.6, 0, 1) * (1 - this.run);
    for (let i = 0; i < 4; i++) {
      const front = i < 2, left = i % 2 === 0, L = this.legs[i];
      const gallop = front ? 0.12 + 0.85 * Math.cos(g + (left ? 0 : 0.45)) : 0.85 * Math.cos(g + 2.5 + (left ? 0.4 : 0));
      const step = 0.42 * Math.sin(g + (front === left ? 0 : Math.PI));
      const a = (front ? this.fa : this.ba) + this.run * gallop + this.walk * step + tuck * (front ? 0.75 : -0.65);
      const hip = T.position.y + s.py * Math.cos(pitch) + (front ? s.zf : s.zh) * Math.sin(pitch), side = left ? -1 : 1;
      L.rotation.set(-a + pitch, 0, front ? 0 : side * this.spl);
      const reach = s.L * Math.max(0.12, Math.cos(a)) * (front ? 1 : Math.cos(this.spl));
      const fold = front ? 1 : 1 - this.spl * 0.65;
      L.scale.y = clamp(hip / reach, 0.5, fold);
    }

    /* head: aim in the pack's space, then undo the torso's lean so sitting dogs still look level */
    let hy = 0, hp = this.act === 'sniff' ? -0.95 + Math.sin(time * 9) * 0.07 : this.act === 'bow' ? 0.28 : 0.04;
    if (this.look && this.act !== 'sniff') {
      const dx = this.look.x - this.x, dz = this.look.z - this.z, dy = this.look.y - (this.base + s.H + s.head[0] + 0.3);
      const d = Math.atan2(dx, dz) - this.yaw, rel = Math.atan2(Math.sin(d), Math.cos(d));
      hy = clamp(rel, -1.15, 1.15) * (Math.abs(rel) > 2.5 ? 0.5 : 1); hp = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.75);
    } else if (this.act === 'sniff') hy = Math.sin(time * 1.3) * 0.45;
    this.hy = damp(this.hy, hy, 6, dt); this.hp = damp(this.hp, hp, 6, dt); this.hr = damp(this.hr, this.tilt, 5, dt);
    qa.setFromEuler(eu.set(-pitch, wiggle, 0, 'YXZ')).invert();
    this.head.quaternion.copy(qa.multiply(qb.setFromEuler(eu.set(-this.hp - this.run * Math.sin(g) * 0.1, this.hy, this.hr, 'YXZ'))));

    /* secondary motion */
    const vy = dt > 0 ? (T.position.y - this.lastY) / dt : 0; this.lastY = T.position.y;
    this.flap = damp(this.flap, clamp(-vy * 0.12, -0.35, 0.8) + this.run * 0.35, 12, dt);
    this.ears.forEach((e, i) => { const sd = i ? 1 : -1; if (small) e.rotation.set(-this.run * 0.35 - this.flap * 0.25, 0, -sd * 0.06 + Math.sin(time * 1.1 + i) * 0.03); else e.rotation.set(-this.run * 0.2, 0, sd * (0.14 + Math.max(0, this.flap))); });
    const up = small ? 0 : lerp(-0.45, 0.12, clamp(this.wagNow * 1.6, 0, 1));
    this.tail.rotation.set(up + pitch * 0.6, Math.sin(this.wagT) * (0.12 + this.wagNow * 0.75), Math.sin(this.wagT + 0.5) * this.wagNow * (small ? 0.4 : 0.55));
    this.tongue.visible = this.tng > 0.05; this.tongue.scale.set(1, 0.4 + this.tng * (0.7 + Math.sin(time * 11) * 0.09), this.tng);

    const sh = this.shadow, fade = 1 / (1 + lift * 0.45);
    sh.position.set(this.x + Math.sin(this.yaw) * 0.15, this.base + 0.03, this.z + Math.cos(this.yaw) * 0.15); sh.rotation.y = this.yaw;
    sh.scale.set(s.shadow[0] * fade, 1, s.shadow[1] * fade * (this.act === 'sit' ? 0.8 : 1));
  }
}

/* ------------------------------------------------------------------ the pack */

/** Closed running track, sampled evenly by distance so dogs running at one speed keep their gaps and can never meet. */
class Track {
  private xs = new Float32Array(257); private zs = new Float32Array(257); readonly length: number;
  constructor(pts: [number, number][]) {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal');
    c.arcLengthDivisions = 600; this.length = c.getLength();
    for (let i = 0; i <= 256; i++) { const p = c.getPointAt(i / 256); this.xs[i] = p.x; this.zs[i] = p.z; }
  }
  x(u: number) { return this.read(this.xs, u); }
  z(u: number) { return this.read(this.zs, u); }
  private read(a: Float32Array, u: number) { const f = (u - Math.floor(u)) * 256, i = Math.min(255, Math.floor(f)); return lerp(a[i], a[i + 1], f - i); }
  yaw(u: number) { const e = 0.008; return Math.atan2(this.x(u + e) - this.x(u - e), this.z(u + e) - this.z(u - e)); }
  nearest(x: number, z: number) { let b = 0, bd = 1e9; for (let i = 0; i < 256; i++) { const d = Math.hypot(this.xs[i] - x, this.zs[i] - z); if (d < bd) { bd = d; b = i; } } return b / 256; }
}

export interface PackLayout {
  /** Closed loop round the yard, [x, z] in the pack's space. Listed in running direction. */
  track: [number, number][];
  gift: THREE.Vector3;
  /** Where each dog leaves the track once the present lands, and where it ends up sitting. Same order as KINDS (the second dog keeps its distance from the first, so its exit follows from that). */
  finish: { exit: [number, number]; at: [number, number]; yaw: number }[];
  ground: number;
}
const KINDS: DogKind[] = ['golden', 'black', 'boston'];
type Mode = 'idle' | 'excited' | 'zoom' | 'gather' | 'dance' | 'settled';

/** Each dog's place in the running order, as a fraction of a lap. At u = 0, where they always stop, all three have room to turn on the spot. */
const GAP = [0, 0.35, 0.73];
const HEARTS = 14;
function heartMesh() {
  const s = new THREE.Shape(); s.moveTo(0, -0.42); s.bezierCurveTo(-0.62, 0, -0.42, 0.5, 0, 0.2); s.bezierCurveTo(0.42, 0.5, 0.62, 0, 0, -0.42);
  const m = new THREE.InstancedMesh(new THREE.ShapeGeometry(s, 6), patchMaterial(new THREE.MeshBasicMaterial({ color: 0xc9505c, side: THREE.DoubleSide }), { cut: false, key: 'heart' }), HEARTS);
  m.frustumCulled = false; m.count = 0;
  return m;
}

/** Runs the show: idling, going wild when Santa is near, and celebrating the present. */
export class DogPack {
  readonly group = new THREE.Group();
  readonly dogs: Dog[];
  private track: Track; private mode: Mode = 'idle'; private modeT = 0; private clock = 0;
  private u = 0; private v = 0;
  /** Track position being run to, or null while parked; seconds since parking. */ private goal: number | null = null; private rest = 0;
  private exits: number[]; private from: { x: number; z: number; vx: number; vz: number; t: number; T: number }[];
  private out = [false, false, false]; private party = 0; private spin = 0;
  private hearts = heartMesh(); private puff = Array.from({ length: HEARTS }, () => ({ x: 0, y: 0, z: 0, t: 9, k: 0 })); private puffAt = 0; private puffN = 0;
  private tmp = new THREE.Matrix4(); private focus = new THREE.Vector3(); private sky = new THREE.Vector3(0, 15, 26);

  constructor(private L: PackLayout) {
    this.track = new Track(L.track);
    this.dogs = KINDS.map((k) => new Dog(k, L.ground));
    this.exits = L.finish.map((f) => this.track.nearest(f.exit[0], f.exit[1]));
    this.exits[1] = this.exits[0] + GAP[1] + 0.004; // leaves just behind the first dog, never a lap late
    this.from = L.finish.map(() => ({ x: 0, z: 0, vx: 0, vz: 0, t: 0, T: 1 }));
    for (const d of this.dogs) this.group.add(d.group, d.shadow);
    this.group.add(this.hearts);
    this.reset();
  }

  private to(m: Mode) { this.mode = m; this.modeT = 0; }
  private slot(i: number) { return this.u + GAP[i]; }

  reset() {
    this.to('idle'); this.u = 0; this.v = 0; this.goal = null; this.rest = 0; this.clock = 0; this.party = 0; this.out.fill(false); this.hearts.count = 0; this.puff.forEach((p) => (p.t = 9));
    this.dogs.forEach((d, i) => { const u = this.slot(i); d.x = this.track.x(u); d.z = this.track.z(u); d.yaw = this.track.yaw(u); d.speed = 0; d.leap = 0; d.hop = 0; d.look = null; d.act = 'sit'; d.snap(); });
  }
  delivered() {
    if (this.mode === 'zoom' || this.mode === 'gather' || this.mode === 'dance' || this.mode === 'settled') return;
    this.to('zoom'); this.party = 0; this.out.fill(false);
  }

  /** sleigh and camera in the pack's space. */
  update(dt: number, t: number, sleigh: THREE.Vector3, near: boolean, camera: THREE.Vector3) {
    this.modeT += dt; this.clock += dt;
    if (this.mode === 'idle' && near) { this.to('excited'); this.rest = 9; }
    else if (this.mode === 'excited' && !near) this.to('idle');
    if (this.mode === 'idle' || this.mode === 'excited') this.play(dt, sleigh, camera); else this.celebrate(dt, sleigh, camera);
    for (const d of this.dogs) d.update(dt, t);
    this.updateHearts(dt, t);
  }

  /** Follow the track; everyone shares one speed so the gaps between them stay constant. */
  private follow(i: number) {
    const d = this.dogs[i], u = this.slot(i);
    d.x = this.track.x(u); d.z = this.track.z(u); d.yaw = dampAngle(d.yaw, this.track.yaw(u), 14, 1 / 60); d.speed = this.v; d.act = 'run';
  }

  private play(dt: number, sleigh: THREE.Vector3, camera: THREE.Vector3) {
    // wild: a lap at full tilt, then stop to bow and bounce at Santa. idle: sit about, now and then stroll once round the yard.
    const wild = this.mode === 'excited', P = this.track.length;
    this.rest += dt;
    if (this.goal === null && this.rest > (wild ? 3.3 : 11)) this.goal = 1;
    if (this.goal !== null) {
      const left = Math.max(0, this.goal - this.u) * P, want = Math.min(wild ? 11 : 1.9, Math.sqrt(26 * left) + 0.35);
      this.v = Math.min(want, damp(this.v, want, 4, dt)); this.u += (this.v * dt) / P;
      if (this.u >= this.goal) { this.u = 0; this.goal = null; this.v = 0; this.rest = 0; }
    }
    const still = this.goal === null;
    this.dogs.forEach((d, i) => {
      d.leap = 0; d.tilt = 0;
      if (!still) {
        this.follow(i); d.hop = 0; d.wag = wild ? 1 : 0.4; d.tongueOut = wild ? 1 : 0.3; d.look = wild && Math.sin(this.modeT * 1.7 + i * 2) > 0.2 ? sleigh : null;
        return;
      }
      d.speed = 0;
      if (wild) {
        d.look = sleigh; d.wag = 1; d.tongueOut = 1;
        this.face(d, sleigh.x, sleigh.z, dt, 7);
        const k = this.rest + i * 0.35;
        d.act = i === 0 ? (k < 1.7 ? 'bow' : 'stand') : i === 1 ? (k > 1.4 && k < 2.7 ? 'bow' : 'stand') : 'stand';
        d.hop = d.act === 'bow' ? 0 : i === 2 ? 1 : 0.75;
      } else {
        // each dog has its own quiet routine
        const beat = (this.clock * 0.11 + i * 0.37) % 1; d.hop = 0; d.tongueOut = i === 0 ? 0.7 : 0;
        d.act = i === 0 ? (beat < 0.6 ? 'sit' : 'lie') : i === 1 ? (beat < 0.35 ? 'sniff' : beat < 0.8 ? 'lie' : 'stand') : beat < 0.45 ? 'sit' : beat < 0.75 ? 'sniff' : 'stand';
        d.wag = d.act === 'lie' ? 0.12 : 0.28; d.look = beat % 0.3 < 0.17 ? camera : null; d.tilt = d.act === 'sit' && beat % 0.3 < 0.12 ? 0.25 : 0;
        this.face(d, camera.x * 0.4 + (i - 1) * 9, camera.z, dt, 1.6);
      }
    });
  }
  private face(d: Dog, x: number, z: number, dt: number, rate: number) { d.yaw = dampAngle(d.yaw, Math.atan2(x - d.x, z - d.z), rate, dt); }

  private celebrate(dt: number, sleigh: THREE.Vector3, camera: THREE.Vector3) {
    this.party += dt;
    const { finish, gift } = this.L, P = this.track.length;
    if (this.mode === 'zoom') {
      this.v = damp(this.v, 14.5, 3.5, dt);
      const step = (this.v * dt) / P; this.u += step;
      this.dogs.forEach((d, i) => {
        if (this.out[i]) return;
        this.follow(i); d.hop = 0; d.wag = 1; d.tongueOut = 1; d.look = null; d.tilt = 0;
        const lp = (this.party * 1.15 + i * 0.41) % 1; d.leap = lp < 0.42 ? Math.sin((lp / 0.42) * Math.PI) * (i === 2 ? 1.2 : 0.95) : 0;
        // after the first wild lap, each peels off as it passes its exit
        const at = this.slot(i), rel = (((at - this.exits[i]) % 1) + 1) % 1;
        if (this.party > 2.3 && rel < step * 1.5 && (i === 0 || this.out[i - 1])) {
          this.out[i] = true; const f = this.from[i], yaw = this.track.yaw(at);
          f.x = d.x; f.z = d.z; f.vx = Math.sin(yaw) * this.v; f.vz = Math.cos(yaw) * this.v; f.t = 0; f.T = clamp(Math.hypot(finish[i].at[0] - d.x, finish[i].at[1] - d.z) / 4.6, 1.15, 1.6);
        }
      });
      if (this.out.every(Boolean)) this.to('gather');
    }
    let arrived = true;
    this.dogs.forEach((d, i) => {
      if (!this.out[i]) { arrived = false; return; }
      const f = this.from[i], [ex, ez] = finish[i].at, T = f.T;
      if (f.t < T) {
        arrived = false; f.t = Math.min(T, f.t + dt);
        // Hermite glide from the track to the resting spot
        const s = f.t / T, s2 = s * s, s3 = s2 * s, h0 = 2 * s3 - 3 * s2 + 1, h1 = s3 - 2 * s2 + s, k = Math.min(T * 0.62, i === 2 ? 0.42 : 0.72);
        const nx = h0 * f.x + h1 * f.vx * k + (1 - h0) * ex, nz = h0 * f.z + h1 * f.vz * k + (1 - h0) * ez;
        const sp = dt > 0 ? Math.hypot(nx - d.x, nz - d.z) / dt : 0;
        if (sp > 0.6) d.yaw = dampAngle(d.yaw, Math.atan2(nx - d.x, nz - d.z), 16, dt);
        d.x = nx; d.z = nz; d.speed = sp; d.act = 'run'; d.leap = damp(d.leap, 0, 10, dt); d.look = gift; d.hop = 0;
      } else if (this.mode !== 'settled') this.dance(d, i, f.t - T, dt, sleigh);
      if (f.t >= T) f.t += dt;
    });
    if (this.mode === 'gather' && arrived) this.to('dance');
    if (this.mode === 'dance' && this.party > 11.5) this.to('settled');
    if (this.mode === 'settled') this.settle(dt, sleigh, camera);
    if (this.party > 2.5 && this.party > this.puffAt) { this.puffAt = this.party + (this.mode === 'settled' ? 1.5 : 0.36); this.puffHeart(); }
  }

  /** Golden bows, black does a helicopter spin, Boston pogos; then they swap to hopping together. */
  private dance(d: Dog, i: number, k: number, dt: number, sleigh: THREE.Vector3) {
    const home = this.L.finish[i].yaw;
    d.speed = 0; d.leap = 0; d.wag = 1; d.tongueOut = 1; d.tilt = 0; d.look = Math.sin(this.party * 1.3) > 0.1 ? (sleigh.y < 90 && sleigh.length() < 120 ? sleigh : this.sky) : this.L.gift;
    if (i === 1 && k < 2.2) { d.act = 'stand'; d.hop = 0.45; d.look = null; this.spin = 7.6; d.yaw += this.spin * dt; return; }
    d.yaw = dampAngle(d.yaw, home, 7, dt);
    if (i === 0) { d.act = k < 1.9 ? 'bow' : 'stand'; d.hop = k < 1.9 ? 0 : 0.9; }
    else if (i === 1) { d.act = k > 3.6 && k < 5.2 ? 'bow' : 'stand'; d.hop = d.act === 'bow' ? 0 : 0.85; }
    else { d.act = 'stand'; d.hop = 1; if (k > 2.4 && k < 3.6) d.look = this.L.gift; }
  }

  /** Happily sitting around the present; one after another they tilt their heads or glance up at you. */
  private settle(dt: number, sleigh: THREE.Vector3, camera: THREE.Vector3) {
    const close = sleigh.length() < 70;
    this.dogs.forEach((d, i) => {
      const beat = (this.modeT * 0.16 - i * 0.045 + 10) % 1;
      d.act = 'sit'; d.speed = 0; d.leap = 0; d.hop = 0; d.wag = 0.62; d.tongueOut = i === 2 ? smooth(0.5, 0.6, beat) : 1;
      d.yaw = dampAngle(d.yaw, this.L.finish[i].yaw, 5, dt);
      d.look = beat < 0.3 ? this.L.gift : beat < 0.62 ? camera : close ? sleigh : this.sky;
      d.tilt = beat > 0.34 && beat < 0.58 ? (i === 1 ? -0.38 : 0.38) : 0;
    });
  }

  private puffHeart() {
    const p = this.puff[this.puffN++ % HEARTS], d = this.dogs[this.puffN % 3];
    p.x = d.x + (Math.random() - 0.5) * 0.8; p.z = d.z + 0.6; p.y = this.L.ground + d.spec.H * 2.5; p.t = 0; p.k = 0.5 + Math.random() * 0.4;
  }
  private updateHearts(dt: number, t: number) {
    let any = false;
    this.puff.forEach((p, i) => {
      if (p.t < 2) { p.t += dt; p.y += dt * (1.9 - p.t * 0.6); any = true; }
      const s = p.t >= 2 ? 0 : p.k * smooth(0, 0.25, p.t) * (1 - smooth(1.3, 2, p.t));
      this.tmp.makeRotationZ(Math.sin(t * 3 + i) * 0.25).scale(this.focus.set(s, s, s)).setPosition(p.x + Math.sin(t * 2 + i * 2) * 0.2, p.y, p.z);
      this.hearts.setMatrixAt(i, this.tmp);
    });
    this.hearts.count = any ? HEARTS : 0; this.hearts.instanceMatrix.needsUpdate = any;
  }
}
