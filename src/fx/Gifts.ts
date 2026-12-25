import * as THREE from 'three';
import { Builder } from '../kit/Builder';
import { actorMaterial } from '../kit/materials';
import { C } from '../core/palette';
import { gift } from '../world/props/street';

const CAP = 24;
const M = new THREE.Matrix4(), CENTRE = new THREE.Matrix4(), COL = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);

/** Wrapped presents for marker icons and falling deliveries: two instanced meshes, refilled each frame. */
export class Gifts {
  readonly meshes: THREE.InstancedMesh[];
  /** Height of a unit-scale gift's body centre above its base. */
  private mid = 0.4;
  constructor() {
    this.meshes = [[C.red, C.gold], [C.gold, C.red]].map(([paper, ribbon]) => {
      const b = new Builder();
      gift(b, 0, 0, 0, 1, paper, ribbon);
      let src: THREE.BufferGeometry | null = null;
      b.build({ actor: true }).traverse((o) => { if (!src && o instanceof THREE.Mesh && o.geometry.getAttribute('aFx')) src = o.geometry; });
      const g = src as unknown as THREE.BufferGeometry, fx = g.getAttribute('aFx') as THREE.BufferAttribute;
      for (let i = 0; i < fx.count; i++) fx.setXYZW(i, 0.3, 0, 0, 0); // glow a little, no snow: these are magic
      const mesh = new THREE.InstancedMesh(g, actorMaterial, CAP);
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

/** Presents in flight: a lobbed arc with a lazy tumble, a squashy bounce, then a pop into sparkles. */
export class Drops {
  private list: Falling[] = Array.from({ length: 4 }, () => ({ on: false, t: 0, special: false, landed: false, from: new THREE.Vector3(), to: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0), turns: 1, onLand: () => {} }));
  private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private q2 = new THREE.Quaternion(); private s = new THREE.Vector3(); private white = new THREE.Color(1.15, 1.15, 1.15);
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
        sq = 1 + 0.12 * u; grow = Math.min(1, 0.4 + d.t * 4);
        q.setFromAxisAngle(d.axis, u * u * (3 - 2 * u) * d.turns * Math.PI * 2);
      } else {
        const b = d.t - FALL;
        p.copy(d.to); q.identity();
        // two shrinking hops with a jelly squash at each contact
        const hop = b < 0.34 ? Math.sin((b / 0.34) * Math.PI) * 1.5 : b < 0.55 ? Math.sin(((b - 0.34) / 0.21) * Math.PI) * 0.5 : 0;
        p.y += hop; sq = 1 - 0.42 * Math.exp(-b * 13) * Math.cos(b * 30) - 0.2 * Math.exp(-Math.abs(b - 0.34) * 26);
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
