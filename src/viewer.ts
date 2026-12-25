/**
 * Dev-only turntable for looking at one world module on its own.
 *   /viewer.html?m=landmarks/capitol&x=0&z=-160&y=12&dist=110&pitch=32&yaw=24
 * Extra: &bare=1 hides the plain snow ground, &sleigh=x,y,z places a fake sleigh, &t=seconds pre-rolls animation,
 * &m=a,b loads several, &emit=delivered:cotton fires a bus event after 1s, &day=1 neutral bright light for checking form.
 */
import * as THREE from 'three';
import './ui/fonts.css';
import { Engine } from './engine/Engine';
import { bakeLights } from './engine/LightMap';
import { shared } from './kit/shaders';
import { Builder } from './kit/Builder';
import { bus } from './core/bus';
import { C } from './core/palette';
import { loadFonts } from './ui/fonts';
import { WorldCtx, type BuildModule } from './world/types';

const q = new URLSearchParams(location.search);
const num = (k: string, d: number) => (q.has(k) ? Number(q.get(k)) : d);
const mods = import.meta.glob<{ default: BuildModule }>('./world/**/*.ts');

(async () => {
  await loadFonts();
  const eng = new Engine(document.getElementById('game') as HTMLCanvasElement);
  const ctx = new WorldCtx();
  for (const m of (q.get('m') ?? '').split(',').filter(Boolean)) {
    const load = mods[`./world/${m}.ts`];
    if (!load) throw new Error(`no module ./world/${m}.ts`);
    (await load()).default(ctx);
  }
  const target = new THREE.Vector3(num('x', 0), num('y', 6), num('z', 0));
  if (!q.has('bare')) {
    const g = new Builder();
    for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) g.box(24, 1, 24, C.snow, { x: target.x + i * 24, y: -1, z: target.z + j * 24, snow: 0.7 });
    ctx.add(g);
  }
  eng.scene.add(ctx.root);
  bakeLights(eng.renderer, ctx.root);
  if (q.has('day')) { eng.scene.add(new THREE.AmbientLight(0xffffff, 1.6)); }
  const sl = (q.get('sleigh') ?? '9999,0,9999').split(',').map(Number);
  const sleigh = new THREE.Vector3(...(sl as [number, number, number]));
  const pitch = THREE.MathUtils.degToRad(num('pitch', 31)), yaw = THREE.MathUtils.degToRad(num('yaw', 24)), dist = num('dist', 90);
  const vel = new THREE.Vector3();
  let t = 0;
  const step = (dt: number) => {
    t += dt;
    eng.camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    eng.camera.lookAt(target);
    shared.uFocus.value.copy(target);
    shared.uTime.value = t;
    ctx.update({ t, dt, sleigh, vel, camera: eng.camera, low: false });
  };
  for (let i = 0; i < num('t', 0) * 60; i++) step(1 / 60);
  const ev = q.get('emit');
  if (ev) {
    const [name, id] = ev.split(':');
    setTimeout(() => bus.emit(name as never, { id, x: target.x, y: 0, z: target.z, points: 0, special: id === 'cotton' } as never), 1000);
  }
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    step(dt); eng.render(target, dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  let tris = 0, draws = 0;
  ctx.root.traverse((o) => { const g = (o as THREE.Mesh).geometry; if (g) { draws++; tris += ((g.index ? g.index.count : g.attributes.position.count) / 3) | 0; } });
  (window as unknown as { __ready: unknown }).__ready = { tris, draws };
  console.info(`[viewer] tris=${tris} draws=${draws}`);
})().catch((e) => { console.error(e); (window as unknown as { __ready: unknown }).__ready = { error: String(e) }; });
