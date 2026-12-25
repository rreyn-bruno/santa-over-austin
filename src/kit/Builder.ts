import * as THREE from 'three';
import { C, WINDOWS } from '../core/palette';
import type { Rng } from '../core/rng';
import { actorMaterial, bulbMaterial, poolMaterial, solidMaterial } from './materials';
import { SURF, type Surf } from './shaders';
import { allocSign, signMaterial, type SignDraw } from './signs';

/** Placement + finish options shared by every primitive. */
export interface P {
  x?: number; y?: number; z?: number;
  rx?: number; ry?: number; rz?: number;
  s?: number; sx?: number; sy?: number; sz?: number;
  /** 0..1 emissive strength (uses the primitive's own colour). */
  glow?: number;
  /** 0..1 how much snow settles on upward faces. Default 1. Use 0 for actors, glass, lamps. */
  snow?: number;
  /** 0..1 non-zero = slowly flickering glow, value is the phase. */
  flicker?: number;
  /** Smooth normals (organic shapes). Default false = crisp facets. */
  smooth?: boolean;
  /** What it is made of: adds real texture, relief and shine. Guessed from well-known palette colours when left out. */
  mat?: Surf;
}
/** Palette colours that always mean one material. */
const GUESS = new Map<number, Surf>([[C.brick, 'brick'], [C.limestone, 'stone'], [C.granite, 'stone'], [C.graniteDark, 'stone'], [C.wood, 'wood'], [C.bark, 'bark'], [C.oak, 'foliage'],
  [C.pine, 'needles'], [C.pineDark, 'needles'], [C.glass, 'gloss'], [C.glassLight, 'gloss'], [C.gold, 'metal'], [C.ink, 'metal']]);
/** A colour, or a function of the primitive's LOCAL (pre-placement) position for gradients/patterns. */
export type Color = number | ((x: number, y: number, z: number) => number);

class Buf {
  a: Float32Array; n = 0;
  constructor(cap = 3072) { this.a = new Float32Array(cap); }
  room(k: number) {
    if (this.n + k <= this.a.length) return;
    const b = new Float32Array(Math.max(this.a.length * 2, this.n + k));
    b.set(this.a.subarray(0, this.n)); this.a = b;
  }
  done() { return this.a.slice(0, this.n); }
}

/** Pack xyz floats into a compact normalised 4-component array (4-byte aligned, which mobile GPUs prefer). */
function pad4<T extends Int8Array | Uint16Array>(b: Buf, Type: { new (n: number): T }, scale: number, w: number): T {
  const n = b.n / 3, out = new Type(n * 4);
  for (let i = 0; i < n; i++) {
    out[i * 4] = Math.round(b.a[i * 3] * scale); out[i * 4 + 1] = Math.round(b.a[i * 3 + 1] * scale);
    out[i * 4 + 2] = Math.round(b.a[i * 3 + 2] * scale); out[i * 4 + 3] = w;
  }
  return out;
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}
const seg = (d: number) => Math.max(1, Math.ceil(Math.abs(d) / 12)); // long things must be tessellated: the world is curved
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), N3 = new THREE.Matrix3();
const COL = new THREE.Color();

/**
 * Procedural modelling kit. Everything in the city is assembled from these calls and
 * merged into one mesh per Builder, so a whole landmark costs a single draw call
 * (plus one each for bulbs, light pools and signs if used).
 *
 * Conventions: +x east, +y up, +z south (toward the viewer). For box, cyl, cone, gable, hip and
 * extrude, `y` is the BOTTOM of the shape; x/z is its centre. Spheres and tori are centred.
 */
export class Builder {
  private pos = new Buf(); private nor = new Buf(); private col = new Buf(); private fx = new Buf(4096);
  private bPos = new Buf(384); private bCol = new Buf(512); private bInfo = new Buf(256);
  private pPos = new Buf(384); private pUv = new Buf(256); private pCol = new Buf(384);
  private signs = new Map<number, { pos: Buf; nor: Buf; uv: Buf; col: Buf }>();
  private stack: THREE.Matrix4[] = [];
  private m = new THREE.Matrix4();
  /** Set true on Builders for characters and vehicles: unspecified surfaces stay clean instead of weathered. */
  actorish = false;

  /* ---- transform stack ---- */
  /** Enter a local frame. Always pair with pop(). */
  push(x = 0, y = 0, z = 0, ry = 0, s = 1): this {
    this.stack.push(this.m.clone());
    this.m.multiply(M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(s, s, s)));
    return this;
  }
  /** Enter a local frame with full rotation. */
  pushR(x: number, y: number, z: number, rx: number, ry: number, rz: number, s = 1): this {
    this.stack.push(this.m.clone());
    this.m.multiply(M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(s, s, s)));
    return this;
  }
  pop(): this { this.m.copy(this.stack.pop()!); return this; }
  /** push + callback + pop. */
  at(x: number, y: number, z: number, ry: number, fn: () => void, s = 1): this { this.push(x, y, z, ry, s); fn(); return this.pop(); }
  /** Local point -> this Builder's space. */
  toWorld(x: number, y: number, z: number, out = new THREE.Vector3()) { return out.set(x, y, z).applyMatrix4(this.m); }

  /* ---- solids ---- */
  /** Add any three.js geometry. */
  mesh(g: THREE.BufferGeometry, color: Color, p: P = {}): this {
    const s = p.s ?? 1;
    const m = new THREE.Matrix4().compose(
      V.set(p.x ?? 0, p.y ?? 0, p.z ?? 0),
      Q.setFromEuler(E.set(p.rx ?? 0, p.ry ?? 0, p.rz ?? 0, 'YXZ')),
      S.set(s * (p.sx ?? 1), s * (p.sy ?? 1), s * (p.sz ?? 1)),
    ).premultiply(this.m);
    N3.getNormalMatrix(m);
    const gp = g.attributes.position, gn = g.attributes.normal, idx = g.index;
    const n = idx ? idx.count : gp.count;
    this.pos.room(n * 3); this.nor.room(n * 3); this.col.room(n * 3); this.fx.room(n * 4);
    const fnCol = typeof color === 'function';
    if (!fnCol) COL.setHex(color as number);
    const glow = p.glow ?? 0, snow = glow > 0 ? (p.snow ?? 0) : (p.snow ?? 1), fl = p.flicker ?? 0;
    const surf = SURF[p.mat ?? (fnCol ? 'plaster' : GUESS.get(color as number) ?? (this.actorish ? 'plain' : 'plaster'))] / 17, pane = p.mat === 'window';
    const flip = m.determinant() < 0;
    const vs = [A, B, D];
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) {
        const kk = flip ? 2 - k : k;
        const j = idx ? idx.getX(i + kk) : i + kk;
        const v = vs[k].fromBufferAttribute(gp as THREE.BufferAttribute, j);
        if (fnCol) COL.setHex((color as (x: number, y: number, z: number) => number)(v.x, v.y, v.z));
        this.col.a[this.col.n++] = COL.r; this.col.a[this.col.n++] = COL.g; this.col.a[this.col.n++] = COL.b;
        this.fx.a[this.fx.n++] = glow; this.fx.a[this.fx.n++] = pane ? v.x + 0.5 : snow; this.fx.a[this.fx.n++] = pane ? v.y : fl; this.fx.a[this.fx.n++] = surf;
        if (p.smooth) {
          N.fromBufferAttribute(gn as THREE.BufferAttribute, j).applyMatrix3(N3).normalize();
          this.nor.a[this.nor.n++] = N.x; this.nor.a[this.nor.n++] = N.y; this.nor.a[this.nor.n++] = N.z;
        }
        v.applyMatrix4(m);
        this.pos.a[this.pos.n++] = v.x; this.pos.a[this.pos.n++] = v.y; this.pos.a[this.pos.n++] = v.z;
      }
      if (!p.smooth) {
        N.subVectors(D, B); V.subVectors(A, B); N.cross(V).normalize();
        for (let k = 0; k < 3; k++) { this.nor.a[this.nor.n++] = N.x; this.nor.a[this.nor.n++] = N.y; this.nor.a[this.nor.n++] = N.z; }
      }
    }
    return this;
  }
  box(w: number, h: number, d: number, color: Color, p: P = {}): this {
    const k = `b${w},${h},${d}`;
    return this.mesh(geo(k, () => new THREE.BoxGeometry(w, h, d, seg(w), seg(h), seg(d)).translate(0, h / 2, 0)), color, p);
  }
  /** Cylinder / tapered drum. rTop, rBottom. */
  cyl(rTop: number, rBot: number, h: number, sides: number, color: Color, p: P = {}): this {
    return this.mesh(geo(`c${rTop},${rBot},${h},${sides}`, () => new THREE.CylinderGeometry(rTop, rBot, h, sides, seg(h)).translate(0, h / 2, 0)), color, p);
  }
  cone(r: number, h: number, sides: number, color: Color, p: P = {}): this { return this.cyl(0, r, h, sides, color, p); }
  /** detail 0..3. Faceted icosphere by default; pass smooth:true for organic shapes. */
  sphere(r: number, color: Color, p: P & { detail?: number } = {}): this {
    const d = p.detail ?? 1;
    if (p.smooth) return this.mesh(geo(`S${r},${d}`, () => new THREE.SphereGeometry(r, 8 + d * 4, 6 + d * 3)), color, p);
    return this.mesh(geo(`s${r},${d}`, () => new THREE.IcosahedronGeometry(r, d)), color, p);
  }
  /** Upper half dome; y = base. */
  dome(r: number, color: Color, p: P & { sides?: number; rings?: number } = {}): this {
    const s = p.sides ?? 16, n = p.rings ?? 5;
    return this.mesh(geo(`d${r},${s},${n}`, () => new THREE.SphereGeometry(r, s, n, 0, Math.PI * 2, 0, Math.PI / 2)), color, p);
  }
  capsule(r: number, len: number, color: Color, p: P = {}): this {
    return this.mesh(geo(`k${r},${len}`, () => new THREE.CapsuleGeometry(r, len, 4, 10)), color, { smooth: true, ...p });
  }
  torus(r: number, tube: number, color: Color, p: P & { arc?: number; segs?: number; sides?: number } = {}): this {
    const a = p.arc ?? Math.PI * 2, n = p.segs ?? 20, sd = p.sides ?? 6;
    return this.mesh(geo(`t${r},${tube},${a},${n},${sd}`, () => new THREE.TorusGeometry(r, tube, sd, n, a)), color, p);
  }
  /** Gable roof / triangular prism. Ridge runs along x; gable ends face +-x. Rotate with ry for a street-facing gable. */
  gable(w: number, h: number, d: number, color: Color, p: P = {}): this {
    return this.mesh(geo(`g${w},${h},${d}`, () => {
      const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]);
      return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, steps: seg(w) }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
    }), color, p);
  }
  /** Hipped roof. `ridge` = ridge length along x (0 = pyramid). */
  hip(w: number, h: number, d: number, ridge: number, color: Color, p: P = {}): this {
    return this.mesh(geo(`h${w},${h},${d},${ridge}`, () => {
      const a = w / 2, b = d / 2, r = ridge / 2;
      const v = [[-a, 0, b], [a, 0, b], [a, 0, -b], [-a, 0, -b], [-r, h, 0], [r, h, 0]];
      const t = [0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 1, 2, 5, 3, 0, 4, 0, 3, 2, 0, 2, 1];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(t.flatMap((i) => v[i]), 3));
      g.computeVertexNormals();
      return g;
    }), color, p);
  }
  /** Extrude a 2D outline [x, y][] by `depth` along z (centred). Good for parapets, crowns, letters, cut-outs. */
  extrude(pts: [number, number][], depth: number, color: Color, p: P = {}): this {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
    this.mesh(g, color, p); g.dispose();
    return this;
  }
  /** Extrude a floor plan [x, z][] upward by h. */
  prism(plan: [number, number][], h: number, color: Color, p: P = {}): this {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(plan.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h, bevelEnabled: false, steps: seg(h) }).rotateX(-Math.PI / 2);
    this.mesh(g, color, p); g.dispose();
    return this;
  }
  /** Any tapered/folded form: corresponding bottom and top rings of [x,y,z] points (same count, counter-clockwise from above). */
  loft(bottom: [number, number, number][], top: [number, number, number][], color: Color, p: P & { cap?: boolean } = {}): this {
    const t: number[] = [], n = bottom.length;
    const c = top.reduce((a, v) => [a[0] + v[0] / n, a[1] + v[1] / n, a[2] + v[2] / n], [0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      t.push(...bottom[i], ...bottom[j], ...top[j], ...bottom[i], ...top[j], ...top[i]);
      if (p.cap !== false) t.push(...top[i], ...top[j], ...c);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals();
    this.mesh(g, color, p); g.dispose();
    return this;
  }
  /** Rod between two points: wires, rails, branches, antlers. */
  rod(a: [number, number, number], b: [number, number, number], r: number, color: Color, p: P & { r2?: number; sides?: number } = {}): this {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), len = va.distanceTo(vb) || 0.001;
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
    const g = new THREE.CylinderGeometry(p.r2 ?? r, r, len, p.sides ?? 5, 1).translate(0, len / 2, 0).applyQuaternion(q).translate(va.x, va.y, va.z);
    this.mesh(g, color, { ...p, x: 0, y: 0, z: 0 }); g.dispose();
    return this;
  }
  /** Flat ribbon on the ground along a polyline [x,z][]; auto-tessellated for the curved world. */
  strip(pts: [number, number][], width: number, color: Color, p: P = {}): this {
    const fine: THREE.Vector2[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = new THREE.Vector2(...pts[i]), b = new THREE.Vector2(...pts[i + 1]), n = Math.max(1, Math.ceil(a.distanceTo(b) / 6));
      for (let k = i ? 1 : 0; k <= n; k++) fine.push(a.clone().lerp(b, k / n));
    }
    const t: number[] = [], L: number[][] = [], R: number[][] = [];
    fine.forEach((q, i) => {
      const d = (fine[i + 1] ?? q).clone().sub(fine[i - 1] ?? q).normalize().multiplyScalar(width / 2);
      L.push([q.x + d.y, 0, q.y - d.x]); R.push([q.x - d.y, 0, q.y + d.x]);
    });
    for (let i = 0; i < fine.length - 1; i++) t.push(...L[i], ...R[i], ...R[i + 1], ...L[i], ...R[i + 1], ...L[i + 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3)); g.computeVertexNormals();
    // guarantee it faces up whatever the direction of travel
    if ((g.attributes.normal as THREE.BufferAttribute).getY(0) < 0) {
      const a = g.attributes.position.array as Float32Array;
      for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const s = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = s; }
      g.computeVertexNormals();
    }
    this.mesh(g, color, p); g.dispose();
    return this;
  }

  /* ---- facades ---- */
  /**
   * A grid of windows on a vertical wall. (x, y, z) is the bottom-centre of the grid on the wall plane;
   * ry turns the wall (0 faces south/+z, PI/2 faces east/+x, PI north, -PI/2 west).
   */
  windows(o: { x?: number; y?: number; z?: number; ry?: number; w: number; h: number; cols: number; rows: number; rng: Rng;
    lit?: number; fillX?: number; fillY?: number; colors?: readonly number[]; dark?: number; glow?: number; arch?: boolean }): this {
    const { cols, rows, rng } = o, cw = o.w / cols, ch = o.h / rows, ww = cw * (o.fillX ?? 0.6), wh = ch * (o.fillY ?? 0.62);
    const g = geo(o.arch ? 'winArch' : 'win', () => o.arch
      ? new THREE.ShapeGeometry(new THREE.Shape([[-0.5, 0], [0.5, 0], [0.5, 0.7], [0.32, 0.92], [0, 1], [-0.32, 0.92], [-0.5, 0.7]].map(([x, y]) => new THREE.Vector2(x, y))))
      : new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
    this.push(o.x ?? 0, o.y ?? 0, o.z ?? 0, o.ry ?? 0);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const lit = rng() < (o.lit ?? 0.65);
      this.mesh(g, lit ? rng.pick(o.colors ?? WINDOWS) : (o.dark ?? 0x23295c), {
        x: -o.w / 2 + cw * (c + 0.5), y: ch * r + (ch - wh) / 2, z: 0.05, sx: ww, sy: wh,
        glow: lit ? (o.glow ?? 0.5) * rng.range(0.6, 1.1) : 0, mat: 'window', flicker: lit && rng() < 0.3 ? rng() : 0,
      });
    }
    return this.pop();
  }
  /** One window with a room behind it, w x h, bottom-centre at (x, y, z), facing +z before ry. glow 0 = nobody home. */
  pane(w: number, h: number, color: number, p: P = {}): this {
    return this.mesh(geo('win', () => new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)), color, { ...p, sx: w * (p.sx ?? 1), sy: h * (p.sy ?? 1), mat: 'window' });
  }
  /** Windows on all four sides of a w x d block. */
  windowsAll(w: number, d: number, y: number, h: number, colsW: number, colsD: number, rows: number, rng: Rng, o: Partial<Parameters<Builder['windows']>[0]> = {}): this {
    this.windows({ ...o, x: 0, y, z: d / 2, ry: 0, w, h, cols: colsW, rows, rng });
    this.windows({ ...o, x: 0, y, z: -d / 2, ry: Math.PI, w, h, cols: colsW, rows, rng });
    this.windows({ ...o, x: w / 2, y, z: 0, ry: Math.PI / 2, w: d, h, cols: colsD, rows, rng });
    return this.windows({ ...o, x: -w / 2, y, z: 0, ry: -Math.PI / 2, w: d, h, cols: colsD, rows, rng });
  }
  /**
   * A painted sign or mural, drawn with canvas 2D. (x,y,z) = bottom-centre; faces +z before ry. Transparent
   * pixels are cut out. `glow` 0..1 = how neon it is. `key` must be unique per distinct artwork.
   */
  sign(key: string, w: number, h: number, draw: SignDraw, p: P & { ppu?: number; both?: boolean } = {}): this {
    const ppu = p.ppu ?? 40, slot = allocSign(key, w * ppu, h * ppu, draw);
    let t = this.signs.get(slot.page);
    if (!t) { t = { pos: new Buf(), nor: new Buf(), uv: new Buf(2048), col: new Buf() }; this.signs.set(slot.page, t); }
    const nx = seg(w);
    for (const side of p.both ? [0, Math.PI] : [0]) {
      const m = new THREE.Matrix4().compose(V.set(p.x ?? 0, p.y ?? 0, p.z ?? 0), Q.setFromEuler(E.set(p.rx ?? 0, (p.ry ?? 0) + side, p.rz ?? 0, 'YXZ')), S.set(p.s ?? 1, p.s ?? 1, p.s ?? 1)).premultiply(this.m);
      N.set(0, 0, 1).applyMatrix3(N3.getNormalMatrix(m)).normalize();
      for (let i = 0; i < nx; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        const fx = (i + a) / nx;
        A.set((fx - 0.5) * w, b * h, 0.06).applyMatrix4(m);
        for (const buf of [t.pos, t.nor, t.uv, t.col]) buf.room(3);
        t.pos.a[t.pos.n++] = A.x; t.pos.a[t.pos.n++] = A.y; t.pos.a[t.pos.n++] = A.z;
        t.nor.a[t.nor.n++] = N.x; t.nor.a[t.nor.n++] = N.y; t.nor.a[t.nor.n++] = N.z;
        t.uv.a[t.uv.n++] = slot.u0 + (slot.u1 - slot.u0) * fx; t.uv.a[t.uv.n++] = slot.v0 + (slot.v1 - slot.v0) * b;
        for (let k = 0; k < 3; k++) t.col.a[t.col.n++] = p.glow ?? 0.25;
      }
    }
    return this;
  }

  /* ---- lights ---- */
  /** One glowing bulb. size in world units (visible halo diameter), twinkle 0..1. */
  bulb(x: number, y: number, z: number, color: number, size = 0.9, twinkle = 0.7, phase = Math.random()): this {
    A.set(x, y, z).applyMatrix4(this.m); COL.setHex(color);
    this.bPos.room(3); this.bCol.room(4); this.bInfo.room(2);
    this.bPos.a[this.bPos.n++] = A.x; this.bPos.a[this.bPos.n++] = A.y; this.bPos.a[this.bPos.n++] = A.z;
    this.bCol.a[this.bCol.n++] = COL.r; this.bCol.a[this.bCol.n++] = COL.g; this.bCol.a[this.bCol.n++] = COL.b; this.bCol.a[this.bCol.n++] = twinkle;
    this.bInfo.a[this.bInfo.n++] = size; this.bInfo.a[this.bInfo.n++] = phase;
    return this;
  }
  /** String of bulbs from a to b, sagging. Colours cycle. */
  lights(a: [number, number, number], b: [number, number, number], colors: readonly number[], o: { gap?: number; sag?: number; size?: number; twinkle?: number; wire?: boolean } = {}): this {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(len / (o.gap ?? 0.8)));
    let prev: [number, number, number] | null = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n, sag = (o.sag ?? 0) * 4 * t * (1 - t);
      const q: [number, number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag, a[2] + (b[2] - a[2]) * t];
      this.bulb(q[0], q[1], q[2], colors[i % colors.length], o.size ?? 0.8, o.twinkle ?? 0.7, (i * 0.381) % 1);
      if (o.wire && prev) this.rod(prev, q, 0.03, 0x2b2748, { snow: 0, sides: 3 });
      prev = q;
    }
    return this;
  }
  /** Large soft steady glow in the air (lamp, doorway, neon). */
  halo(x: number, y: number, z: number, color: number, size = 6, strength = 0.3): this {
    COL.setHex(color).multiplyScalar(strength);
    return this.bulb(x, y, z, COL.getHex(), size, 0);
  }
  /** Light pooled on the ground around (x, z). strength ~0.2..0.9 */
  pool(x: number, z: number, r: number, color: number, strength = 0.5, y = 0.14, rz = r): this {
    COL.setHex(color).multiplyScalar(strength);
    this.pPos.room(18); this.pCol.room(18); this.pUv.room(12);
    for (const [a, b] of [[-1, 1], [1, 1], [1, -1], [-1, 1], [1, -1], [-1, -1]]) {
      A.set(x + a * r, y, z + b * rz).applyMatrix4(this.m);
      this.pPos.a[this.pPos.n++] = A.x; this.pPos.a[this.pPos.n++] = A.y; this.pPos.a[this.pPos.n++] = A.z;
      this.pUv.a[this.pUv.n++] = a / 2 + 0.5; this.pUv.a[this.pUv.n++] = b / 2 + 0.5;
      this.pCol.a[this.pCol.n++] = COL.r; this.pCol.a[this.pCol.n++] = COL.g; this.pCol.a[this.pCol.n++] = COL.b;
    }
    return this;
  }

  /* ---- reuse + output ---- */
  /** Copy everything modelled in another Builder into this one at the current transform (cheap repeated props). */
  stamp(o: Builder, x = 0, y = 0, z = 0, ry = 0, s = 1): this {
    this.push(x, y, z, ry, s);
    const m = this.m; N3.getNormalMatrix(m);
    const copyV = (src: Buf, dst: Buf, normal: boolean) => {
      dst.room(src.n);
      for (let i = 0; i < src.n; i += 3) {
        A.set(src.a[i], src.a[i + 1], src.a[i + 2]);
        if (normal) A.applyMatrix3(N3).normalize(); else A.applyMatrix4(m);
        dst.a[dst.n++] = A.x; dst.a[dst.n++] = A.y; dst.a[dst.n++] = A.z;
      }
    };
    const copy = (src: Buf, dst: Buf) => { dst.room(src.n); dst.a.set(src.a.subarray(0, src.n), dst.n); dst.n += src.n; };
    copyV(o.pos, this.pos, false); copyV(o.nor, this.nor, true); copy(o.col, this.col); copy(o.fx, this.fx);
    copyV(o.bPos, this.bPos, false); copy(o.bCol, this.bCol);
    this.bInfo.room(o.bInfo.n);
    for (let i = 0; i < o.bInfo.n; i += 2) { this.bInfo.a[this.bInfo.n++] = o.bInfo.a[i] * s; this.bInfo.a[this.bInfo.n++] = (o.bInfo.a[i + 1] + x * 0.137 + z * 0.071) % 1; }
    copyV(o.pPos, this.pPos, false); copy(o.pUv, this.pUv); copy(o.pCol, this.pCol);
    for (const [page, src] of o.signs) {
      let t = this.signs.get(page);
      if (!t) { t = { pos: new Buf(), nor: new Buf(), uv: new Buf(2048), col: new Buf() }; this.signs.set(page, t); }
      copyV(src.pos, t.pos, false); copyV(src.nor, t.nor, true); copy(src.uv, t.uv); copy(src.col, t.col);
    }
    return this.pop();
  }
  get triangles() { return this.pos.n / 9; }

  /** Finish: returns a Group ready to add to the scene. actor:true = never cut away and no static shadow. */
  build(o: { actor?: boolean; castShadow?: boolean } = {}): THREE.Group {
    const out = new THREE.Group();
    const add = (obj: THREE.Mesh | THREE.Points, pad: number) => {
      obj.geometry.computeBoundingSphere();
      obj.geometry.boundingSphere!.radius += pad; // curved world shifts things: pad culling volume
      out.add(obj);
    };
    if (this.pos.n) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pos.done(), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(pad4(this.nor, Int8Array, 127, 0), 4, true));
      g.setAttribute('color', new THREE.BufferAttribute(pad4(this.col, Uint16Array, 65535, 65535), 4, true));
      g.setAttribute('aFx', new THREE.BufferAttribute(Uint8Array.from(this.fx.done(), (v) => Math.round(Math.min(1, v) * 255)), 4, true));
      const mesh = new THREE.Mesh(g, o.actor ? actorMaterial : solidMaterial);
      mesh.castShadow = o.castShadow ?? !o.actor; mesh.receiveShadow = true;
      add(mesh, o.actor ? 2 : 30);
    }
    for (const [page, t] of this.signs) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(t.pos.done(), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(t.nor.done(), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(t.uv.done(), 2));
      g.setAttribute('color', new THREE.BufferAttribute(t.col.done(), 3));
      add(new THREE.Mesh(g, signMaterial(page)), 30);
    }
    if (this.pPos.n) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.pPos.done(), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(this.pUv.done(), 2));
      g.setAttribute('aCol', new THREE.BufferAttribute(this.pCol.done(), 3));
      const mesh = new THREE.Mesh(g, poolMaterial); mesh.renderOrder = 2;
      add(mesh, 30);
    }
    if (this.bPos.n) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(this.bPos.done(), 3));
      g.setAttribute('aCol', new THREE.BufferAttribute(this.bCol.done(), 4));
      g.setAttribute('aInfo', new THREE.BufferAttribute(this.bInfo.done(), 2));
      const pts = new THREE.Points(g, bulbMaterial); pts.renderOrder = 4;
      add(pts, 30);
    }
    return out;
  }
}
