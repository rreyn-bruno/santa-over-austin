import * as THREE from 'three';
import type { WorldCtx } from '../types';
import { Dog, type Act, type DogKind } from './dogs';

/** Dev-only line-up of the three dogs in every pose: /viewer.html?m=places/dogsView&y=1.5&dist=26&pitch=14 */
export default function dogsView(ctx: WorldCtx) {
  const kinds: DogKind[] = ['golden', 'boston', 'black'], acts: Act[] = ['sit', 'stand', 'run', 'bow', 'lie'];
  const all: Dog[] = [], look = new THREE.Vector3(9, 8, 40);
  acts.forEach((act, r) => kinds.forEach((k, c) => {
    const d = new Dog(k, 0);
    d.x = (c - 1) * 4.4 + (r % 2) * 1.6; d.z = 4 - r * 4.6; d.act = act; d.yaw = act === 'run' ? 1.4 : act === 'stand' ? 0.9 : act === 'bow' ? -0.8 : 0.3;
    d.speed = act === 'run' ? 9 : 0; d.look = act === 'run' ? null : look; d.wag = 0.8; d.tongueOut = c === 1 && r === 0 ? 0 : 1; d.tilt = r === 0 && c === 1 ? 0.3 : 0; d.snap();
    ctx.root.add(d.group, d.shadow); all.push(d);
  }));
  ctx.onFrame((f) => all.forEach((d) => d.update(f.dt, f.t)));
}
