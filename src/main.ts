import './ui/fonts.css';
import { Engine } from './engine/Engine';
import { bakeLights } from './engine/LightMap';
import { Game } from './game/Game';
import { loadFonts } from './ui/fonts';
import { WORLD } from './world';
import { WorldCtx } from './world/types';

const nextFrame = () => new Promise<void>((r) => { const id = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(id); setTimeout(r); }); });

async function boot() {
  const engine = new Engine(document.getElementById('game') as HTMLCanvasElement);
  await loadFonts(); // signs and murals are painted with these
  const world = new WorldCtx();
  const query = new URLSearchParams(location.search), debug = query.has('debug');
  const ff = debug ? Math.max(1, Number(query.get('ff') ?? 1)) : 1; // ?debug&ff=4 runs the game at 4x for tests
  for (const [name, build] of WORLD) {
    const t0 = performance.now();
    build(world);
    if (debug) console.info(`[world] ${name} ${Math.round(performance.now() - t0)}ms`);
    await nextFrame(); // keep the loading screen alive
  }
  const redrawLights = bakeLights(engine.renderer, world.root, engine.quality === 2 ? 1 : 1.6);
  engine.renderer.domElement.addEventListener('webglcontextrestored', () => { redrawLights(); engine.refreshShadows(); });
  const game = new Game(engine, world, document.getElementById('ui')!);
  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    for (let i = 1; i < ff; i++) game.update(dt, false);
    game.update(dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  if (debug) Object.assign(window, { __game: game, __engine: engine, __ready: {} });
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('ui');
  if (el) el.innerHTML = '<p class="boot-error">Santa needs WebGL to fly, and this browser could not start it. Try an up-to-date Chrome, Safari, Firefox or Edge.</p>';
});
