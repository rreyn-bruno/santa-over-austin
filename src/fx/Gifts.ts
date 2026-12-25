import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Builder, type P } from '../kit/Builder';
import { actorMaterial } from '../kit/materials';
import { C } from '../core/palette';
import { CAMERA_YAW } from '../world/layout';

const CAP = 24;
const M = new THREE.Matrix4(), CENTRE = new THREE.Matrix4(), COL = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

/** A satin band following a curve in the x-y plane, `w` wide along z, visible from both sides. */
function satin(b: Builder, pts: [number, number, number?][], w: number, color: number, p: P) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z ?? 0))), n = pts.length * 2, q = c.getPoints(n), v: number[] = [], idx: number[] = [];
  q.forEach((o, i) => { const k = (w / 2) * (0.55 + 0.45 * Math.sin((Math.min(1, (i / n) * 1.15)) * Math.PI)); v.push(o.x, o.y, o.z - k, o.x, o.y, o.z + k); });
  for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  for (const side of [0, 1]) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.setIndex(side ? idx.map((_, i) => idx[i - (i % 3) + 2 - (i % 3)]) : idx); g.computeVertexNormals(); b.mesh(g, color, p); g.dispose();
  }
}
/** A parcel somebody wrapped by hand: soft-cornered box, folded paper, satin ribbon, tied bow and a paper tag. Unit size, base at y = 0. */
function parcel(b: Builder, paper: number, ribbon: number, foil: boolean) {
  const g = 0.21, pp: P = { snow: 0, glow: g, smooth: true, mat: foil ? 'metal' : 'plaster' }, rp: P = { snow: 0, glow: g, smooth: true, mat: 'cloth' };
  const box = new RoundedBoxGeometry(0.96, 0.74, 0.96, 1, 0.045); b.mesh(box, paper, { ...pp, y: 0.37 }); box.dispose();
  for (const s of [-1, 1]) for (const k of [-1, 1]) b.rod([k * 0.44, 0.70, s * 0.484], [k * 0.12, 0.38, s * 0.484], 0.008, foil ? 0x8f6a2a : 0x4e0d12, { snow: 0, sides: 3 }); // creases of the folded ends
  b.box(0.15, 0.752, 0.982, ribbon, { ...rp, y: -0.006, smooth: false }).box(0.982, 0.750, 0.15, ribbon, { ...rp, y: -0.005, smooth: false });
  for (const [ry, k] of [[0.45, 1], [0.45 + Math.PI, 1], [2.05, 0.8], [2.05 + Math.PI, 0.8]]) b.at(0, 0.76, 0, ry, () => satin(b, [[0, 0], [0.16, 0.15], [0.38, 0.25], [0.44, 0.13], [0.26, 0.03], [0, 0]], 0.17, ribbon, rp), k);
  for (const ry of [-0.5, -2.4]) b.at(0, 0.76, 0, ry, () => satin(b, [[0, 0.01], [0.18, 0.05], [0.36, 0.01], [0.50, -0.02], [0.54, -0.20]], 0.13, ribbon, rp));
  b.sphere(0.075, ribbon, { ...rp, y: 0.80, detail: 0, sy: 0.8 });
  b.box(0.20, 0.012, 0.13, 0xd8cdb4, { x: 0.30, y: 0.755, z: 0.28, ry: -0.5, snow: 0, glow: g });
}
/** Evergreen ring laid on the snow, small warm bulbs wound through it, a bow toward the player. Radius 1, flat on y = 0. */
function groundWreath(b: Builder, special: boolean) {
  const g = new THREE.TorusGeometry(1, 0.095, 7, 44).rotateX(Math.PI / 2), p = g.attributes.position, h = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) { // lumpy, not a hosepipe; first and last column must agree
    const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.030 * Math.sin(a * 17) * Math.sin(a * 5 + 1) + 0.012 * Math.sin(a * 41); p.setXYZ(i, p.getX(i) * k, p.getY(i) * (0.95 + 0.3 * Math.sin(a * 23)) + 0.03, p.getZ(i) * k);
  }
  g.computeVertexNormals(); b.mesh(g, (x, _y, z) => (Math.sin(x * 37 + z * 23) > 0.1 ? C.pine : C.pineDark), { snow: 0.06, glow: 0.16, smooth: true, mat: 'needles' }); g.dispose();
  const v: number[] = [];
  for (let i = 0; i < 340; i++) { // sprigs
    const a = (i / 340) * Math.PI * 2 + h(i) * 0.03, r = 1 + (h(i + 7) - 0.5) * 0.17, dir = a + Math.PI / 2 + (h(i + 31) - 0.5) * 2.4, l = 0.11 + h(i + 13) * 0.06, w = 0.028;
    const x = Math.cos(a) * r, z = Math.sin(a) * r, dx = Math.cos(dir), dz = Math.sin(dir), y = 0.085 + h(i + 3) * 0.05, up = 0.01 + h(i + 5) * 0.04;
    v.push(x - dz * w, y, z + dx * w, x + dx * l, y + up, z + dz * l, x + dz * w, y, z - dx * w);
  }
  const s = new THREE.BufferGeometry(); s.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); s.computeVertexNormals();
  b.mesh(s, (x, _y, z) => (Math.sin(x * 91 + z * 57) > 0 ? 0x3f9a5e : 0x27704a), { snow: 0.05, glow: 0.19, mat: 'plain' }); s.dispose();
  const oct = new THREE.OctahedronGeometry(0.032);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; b.mesh(oct, i % 2 ? 0xffd08a : 0xffdfae, { x: Math.cos(a) * 1.005, y: 0.155, z: Math.sin(a) * 1.005, glow: 0.95 }); }
  for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * Math.PI * 2; b.sphere(special ? 0.050 : 0.042, special ? C.gold : i % 2 ? C.red : C.berry, { x: Math.cos(a) * 0.985, y: 0.14, z: Math.sin(a) * 0.985, detail: 0, snow: 0, glow: special ? 0.2 : 0.22, mat: 'metal' }); }
  oct.dispose();
  const bow: P = { snow: 0.1, glow: 0.17, smooth: true, mat: 'cloth' }, red = special ? C.gold : C.red, a = CAMERA_YAW;
  b.push(Math.sin(a) * 1.02, 0.08, Math.cos(a) * 1.02, a, 1.55);
  for (const k of [-1, 1]) {
    b.pushR(0, 0, 0, 1.0, 0, 0); satin(b, [[0, 0], [k * 0.08, 0.055], [k * 0.19, 0.06], [k * 0.19, -0.03], [k * 0.08, -0.03], [0, 0]], 0.075, red, bow); b.pop();
    b.pushR(k * 0.02, 0, 0.03, 0.25, -k * 1.15, 0); satin(b, k > 0 ? [[0, 0], [0.09, 0.0], [0.19, -0.03], [0.26, -0.05]] : [[0, 0], [-0.09, 0.0], [-0.19, -0.03], [-0.26, -0.05]], 0.06, red, bow); b.pop();
  }
  b.sphere(0.034, red, { ...bow, detail: 0 }).pop();
}

/** Wrapped parcels for marker icons and falling deliveries, and the evergreen ring under each marker: instanced meshes, refilled each frame. */
export class Gifts {
  readonly meshes: THREE.InstancedMesh[];
  /** Height of a unit-scale gift's body centre above its base. */
  private mid = 0.4;
  constructor() {
    const makes = [(b: Builder) => parcel(b, 0xb3242c, 0xf0e4c4, false), (b: Builder) => parcel(b, 0xc99438, 0x96151d, true), (b: Builder) => groundWreath(b, false), (b: Builder) => groundWreath(b, true)];
    this.meshes = makes.map((make) => {
      const b = new Builder(); b.actorish = true; make(b);
      const mesh = new THREE.InstancedMesh((b.build({ actor: true }).children[0] as THREE.Mesh).geometry, actorMaterial, CAP);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, COL.set(0xffffff)); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false;
      return mesh;
    });
    CENTRE.makeTranslation(0, -this.mid, 0);
  }
  begin() { for (const m of this.meshes) m.count = 0; }
  /** Position is the centre of the box. */
  put(special: boolean, p: THREE.Vector3, q: THREE.Quaternion, s: THREE.Vector3, tint: THREE.Color) {
    const m = this.meshes[special ? 1 : 0];
    if (m.count >= CAP) return;
    m.setMatrixAt(m.count, M.compose(p, q, s).multiply(CENTRE)); m.setColorAt(m.count, tint);
    m.count++;
  }
  /** Evergreen ring of radius r on the ground at p. */
  ring(special: boolean, x: number, y: number, z: number, r: number, tint: THREE.Color) {
    const m = this.meshes[special ? 3 : 2];
    if (m.count >= CAP) return;
    m.setMatrixAt(m.count, M.makeScale(r, r, r).setPosition(x, y, z)); m.setColorAt(m.count++, tint);
  }
  end() {
    for (const m of this.meshes) {
      m.visible = m.count > 0;
      if (m.visible) { m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; }
    }
  }
}

interface Falling { on: boolean; t: number; special: boolean; landed: boolean; from: THREE.Vector3; to: THREE.Vector3; axis: THREE.Vector3; turns: number; onLand: () => void }
export const FALL = 1.1;
const SIT = 0.95;

/** Presents in flight: a lobbed arc with a lazy tumble, a small bounce, then away into sparks. */
export class Drops {
  private list: Falling[] = Array.from({ length: 4 }, () => ({ on: false, t: 0, special: false, landed: false, from: new THREE.Vector3(), to: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0), turns: 1, onLand: () => {} }));
  private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private s = new THREE.Vector3(); private white = new THREE.Color(1.1, 1.1, 1.1);
  constructor(private gifts: Gifts, private shed: (p: THREE.Vector3, special: boolean, dt: number) => void, private pop: (p: THREE.Vector3, special: boolean) => void) {}

  add(from: THREE.Vector3, to: THREE.Vector3, special: boolean, onLand: () => void) {
    const d = this.list.find((f) => !f.on) ?? this.list.reduce((a, b) => (a.t > b.t ? a : b));
    if (d.on && !d.landed) d.onLand();
    d.on = true; d.t = 0; d.landed = false; d.special = special; d.onLand = onLand; d.from.copy(from); d.to.copy(to);
    d.axis.set(to.z - from.z, 0, from.x - to.x); // tumble forwards along the throw
    if (d.axis.lengthSq() < 0.01) d.axis.set(1, 0, 0.3);
    d.axis.normalize(); d.turns = special ? 1 : 2;
  }
  update(dt: number) {
    for (const d of this.list) {
      if (!d.on) continue;
      d.t += dt;
      const size = d.special ? 2.5 : 2.1, u = Math.min(1, d.t / FALL), { p, q, s } = this;
      let sq = 1, grow = 1;
      if (u < 1) {
        const lift = 3.2 + Math.max(0, d.to.y - d.from.y + 3);
        p.lerpVectors(d.from, d.to, u); p.y = d.from.y + (d.to.y - d.from.y) * u * u + lift * 4 * u * (1 - u) * (1 - u * 0.5);
        sq = 1 + 0.04 * u; grow = Math.min(1, 0.4 + d.t * 4);
        q.setFromAxisAngle(d.axis, u * u * (3 - 2 * u) * d.turns * Math.PI * 2);
      } else {
        const b = d.t - FALL;
        p.copy(d.to); q.identity();
        // two shrinking hops with the least give at each contact
        const hop = b < 0.34 ? Math.sin((b / 0.34) * Math.PI) * 0.9 : b < 0.55 ? Math.sin(((b - 0.34) / 0.21) * Math.PI) * 0.25 : 0;
        p.y += hop; sq = 1 - 0.13 * Math.exp(-b * 13) * Math.cos(b * 30) - 0.05 * Math.exp(-Math.abs(b - 0.34) * 26);
        const o = Math.max(0, (b - (SIT - 0.2)) / 0.2);
        grow = o > 0 ? 1 + Math.sin(Math.min(1, o * 1.25) * Math.PI) * 0.35 - o * o : 1;
      }
      q.multiply(this.q2.setFromAxisAngle(UP, 0.5 + (u < 1 ? u * 2.4 : 2.4)));
      s.set(size * grow / Math.sqrt(sq), size * grow * sq, size * grow / Math.sqrt(sq));
      p.y += 0.4 * s.y;
      if (u < 1) this.shed(p, d.special, dt);
      this.gifts.put(d.special, p, q, s, this.white);
      if (u >= 1 && !d.landed) { d.landed = true; d.onLand(); }
      if (d.t > FALL + SIT) { d.on = false; this.pop(p, d.special); }
    }
  }
}
