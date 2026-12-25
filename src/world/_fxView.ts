import * as THREE from 'three';
import { Fx, type BurstKind, type MarkerState } from '../fx/Fx';
import { Snowfall } from '../fx/Snowfall';
import { Sleigh } from '../game/Sleigh';
import type { WorldCtx } from './types';

/**
 * Dev-only stage for the effects, centred on &at=x,y,z (default 0,0,0; use it with other modules in m= to check them over scenery):
 *   /viewer.html?m=_fxView&fx=trail,markers,stars,drop,snow&t=4
 * fx: trail boost markers inrange stars drop snow fireworks delivery special egg star finale. Bursts repeat every &rep= seconds (default 4; special 7).
 * &hold=1 freezes the effects once the &t= pre-roll is over, so a moment can be framed exactly. &low=1 weak-device mode.
 */
export default function fxView(ctx: WorldCtx) {
  const q = new URLSearchParams(location.search), on = new Set((q.get('fx') ?? 'trail,markers,stars,drop,snow').split(','));
  const fx = new Fx(ctx.root as unknown as THREE.Scene), snow = on.has('snow') ? new Snowfall(ctx.root) : null;
  const [ox, oy, oz] = (q.get('at') ?? '0,0,0').split(',').map(Number);
  const O = new THREE.Vector3(ox, oy, oz), hold = q.has('hold') ? Number(q.get('t') ?? 0) - 0.01 : Infinity;
  const kinds = (['delivery', 'special', 'egg', 'star', 'finale'] as BurstKind[]).filter((k) => on.has(k));

  if (on.has('markers') || on.has('inrange')) {
    const m = (id: string, x: number, y: number, z: number, current = false, special = false): MarkerState => ({ id, x: x + ox, y: y + oy, z: z + oz, current, special });
    fx.setMarkers([m('a', 0, 0, 8, true), m('b', -34, 0, -6), m('c', 34, 0, -10, false, true), m('d', -70, 17, -60), m('e', 60, 0, -120), m('f', -20, 0, -170)]);
    if (on.has('inrange')) fx.setInRange('a');
  }
  if (on.has('stars')) {
    fx.setStars(Array.from({ length: 10 }, (_, i) => new THREE.Vector3(ox - 36 + i * 8, oy + 16 + Math.sin(i) * 3, oz + 18 - (i % 3) * 8)));
  }
  if (on.has('fireworks')) fx.fireworks(true, O);

  const sleigh = on.has('trail') || on.has('boost') ? new Sleigh() : null;
  if (sleigh) ctx.root.add(sleigh.group);
  const pos = new THREE.Vector3(), vel = new THREE.Vector3(), radius = Number(q.get('r') ?? 26), v = on.has('boost') ? 58 : 34;
  let next = 0.2, drop = 0.3, star = 1.5, picked = 0, logged = false;
  ctx.onFrame((f) => {
    if (f.t > hold) return;
    const frame = { ...f, low: q.has('low'), sleigh: sleigh ? pos : f.sleigh };
    if (sleigh) {
      const w = v / radius, a = f.t * w;
      pos.set(ox + Math.cos(a) * radius, oy + 17 + Math.sin(a * 1.7) * 2, oz + Math.sin(a) * radius);
      vel.set(-Math.sin(a) * v, 0, Math.cos(a) * v);
      sleigh.group.position.copy(pos); sleigh.group.rotation.y = Math.atan2(-vel.x, -vel.z);
      sleigh.update({ t: f.t, dt: f.dt, speed: on.has('boost') ? 1.7 : 1, turn: -w, climb: 0, boost: on.has('boost') });
      fx.trail(sleigh.tail, vel, on.has('boost'), f.dt);
    }
    if (kinds.length && f.t > next) {
      for (const k of kinds) fx.burst(k, k === 'star' ? new THREE.Vector3(ox, oy + 14, oz) : O);
      next = f.t + Number(q.get('rep') ?? (on.has('special') ? 7 : 4));
    }
    if (on.has('drop') && f.t > drop) { fx.drop(new THREE.Vector3(ox + 9, oy + 17, oz - 6), O, on.has('special'), () => fx.burst('delivery', O)); drop = f.t + 4; }
    if (on.has('stars') && f.t > star) { fx.collectStar(picked++ % 10); star = f.t + 1.5; }
    fx.update(frame); snow?.update(frame, O);
    if (!logged && f.t > 2) {
      logged = true;
      let draws = snow ? 1 : 0, tris = 0;
      for (const o of fx.root.children) if (o.visible && 'geometry' in o) {
        const m = o as THREE.InstancedMesh, g = m.geometry as THREE.InstancedBufferGeometry;
        draws++; if (m.isMesh) tris += ((g.index ?? g.attributes.position).count / 3) * (g.isInstancedBufferGeometry ? g.instanceCount : m.count ?? 1);
      }
      console.info(`[fx] draws=${draws} tris=${tris}`);
    }
  });
}
