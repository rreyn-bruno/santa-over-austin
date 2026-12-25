/**
 * Dev viewer for the sleigh: /viewer.html?m=_sleighView&dist=95
 *   default      flies a gentle figure-eight around the origin at y = 6
 *   &mode=hero   holds position at the origin; combine with &head=deg &turn= &climb= &speed=
 *   &at=x,y,z    where that origin is (to try it over other modules loaded with m=a,b)
 *   &boost=1 &wave=1 &toss=seconds (repeat interval)
 */
import { Sleigh, type SleighPose } from '../game/Sleigh';
import type { WorldCtx } from './types';

export default function sleighView(ctx: WorldCtx) {
  const q = new URLSearchParams(location.search), num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
  const s = new Sleigh(), hero = q.get('mode') === 'hero', every = num('toss', 0), offZ = num('offz', 5);
  const [ox, oy, oz] = (q.get('at') ?? '0,6,0').split(',').map(Number);
  const pose: SleighPose = { t: 0, dt: 0, speed: num('speed', q.has('boost') ? 1.8 : 1), turn: num('turn', 0), climb: num('climb', 0), boost: q.has('boost') };
  let next = every, last = NaN;
  ctx.add(s.group);
  if (q.has('wave')) s.wave(true);
  (window as unknown as { __sleigh: Sleigh }).__sleigh = s;
  ctx.onFrame((f) => {
    pose.t = f.t; pose.dt = f.dt;
    if (hero) {
      const h = (num('head', 0) * Math.PI) / 180;
      s.group.rotation.y = h;
      s.group.position.set(ox + Math.sin(h) * offZ, oy, oz + Math.cos(h) * offZ); // centre the whole team on the target
    } else {
      const w = 0.55, a = f.t * w, R = 16, vx = R * Math.cos(a) * w, vz = R * Math.cos(2 * a) * w, vy = Math.cos(a * 1.5) * 2;
      const h = Math.atan2(-vx, -vz);
      s.group.position.set(ox + R * Math.sin(a), oy + Math.sin(a * 1.5) * 1.6, oz + (R / 2) * Math.sin(2 * a));
      s.group.rotation.y = h;
      if (f.dt > 0 && !Number.isNaN(last)) pose.turn = Math.atan2(Math.sin(h - last), Math.cos(h - last)) / f.dt;
      last = h; pose.climb = vy;
    }
    if (every && f.t > next) { next = f.t + every; s.toss(); }
    s.update(pose);
  });
}
