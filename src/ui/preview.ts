/**
 * Dev-only: every UI state over a fake night, without the game.
 *   /ui-preview.html?state=title|hud|ready|egg|special|pause|ending|touch|toast|edge|cine
 */
import { CAMERA_YAW, DELIVERIES, EGGS } from '../world/layout';
import type { HudState, MapState } from './types';
import { loadFonts } from './fonts';
import { Ui } from './Ui';

const q = new URLSearchParams(location.search), state = q.get('state') ?? 'title', stop = Number(q.get('stop') ?? 4);

/** A quick painted stand-in for the 3D scene: sky, moon, blocks of lit windows, a sleigh-sized blob in the middle. */
function backdrop() {
  const c = document.getElementById('game') as HTMLCanvasElement, w = (c.width = innerWidth), h = (c.height = innerHeight), g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, h * 0.5);
  sky.addColorStop(0, '#0b0e2e'); sky.addColorStop(0.7, '#3b2f7c'); sky.addColorStop(1, '#d6779a');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffe2a6'; g.beginPath(); g.arc(w * 0.7, h * 0.14, 34, 0, 7); g.fill();
  g.fillStyle = '#8089c9'; g.fillRect(0, h * 0.34, w, h);
  let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let y = 0.34; y < 1.15; y += 0.07) for (let x = -20; x < w; x += 70 + rnd() * 60) {
    const s = 0.5 + y, bw = (40 + rnd() * 44) * s, bh = (30 + rnd() * 90) * s, by = y * h;
    g.fillStyle = ['#2b2c66', '#3c3a7c', '#523a6b', '#6b3f55'][(rnd() * 4) | 0]; g.fillRect(x, by - bh, bw, bh);
    g.fillStyle = '#dfe6ff'; g.fillRect(x - 2, by - bh - 5, bw + 4, 7);
    g.fillStyle = '#ffb65c';
    for (let i = 6; i < bw - 8; i += 12) for (let j = 10; j < bh - 8; j += 14) if (rnd() > 0.45) g.fillRect(x + i, by - bh + j, 6, 8);
  }
  g.fillStyle = '#d8323c'; g.beginPath(); g.ellipse(w / 2, h / 2, 40, 14, -0.2, 0, 7); g.fill();
}

const flying: HudState = {
  delivered: stop, total: DELIVERIES.length, score: 14250, magic: 0.68, dest: DELIVERIES[stop], blocks: 6, dir: 0.9,
  screen: { x: innerWidth * 0.62, y: innerHeight * 0.36 }, ready: false, eggs: 2, eggsTotal: EGGS.length,
};
const world: MapState = {
  x: 40, z: 60, heading: CAMERA_YAW + 0.7,
  stops: DELIVERIES.map((d, i) => ({ id: d.id, x: d.x, z: d.z, done: i < stop, current: i === stop, special: d.id === 'cotton', locked: d.id === 'cotton' && stop < 11 })),
  eggs: EGGS.map((e, i) => ({ id: e.id, x: e.x, z: e.z, found: i < 2 })),
};

(async () => {
  await loadFonts();
  backdrop(); addEventListener('resize', backdrop);
  const s = { ...flying };
  let sound = true;
  const ui: Ui = new Ui(document.getElementById('ui')!, {
    start: () => ui.showHud(), pause: () => ui.showPause(true), resume: () => ui.showPause(false), restart: () => ui.showHud(),
    toggleSound: () => ui.setSound((sound = !sound)),
    deliver: () => { s.score += 500; s.delivered = Math.min(s.total, s.delivered + 1); ui.toast(DELIVERIES[s.delivered - 1].toast, 500); },
  });
  const loop = () => { ui.hud(s); ui.map(world); requestAnimationFrame(loop); };
  loop();
  if (state === 'title') ui.showTitle(q.has('new') ? 0 : 18400);
  else if (state === 'ending') ui.showEnding({ score: 21350, best: 21350, isBest: true, delivered: 12, total: 12, seconds: 402, eggs: ['keepMerry', 'tacoTruck', 'bats', 'cowboySanta'], eggsTotal: 6, stars: 31, starsTotal: 48 });
  else {
    ui.showHud();
    if (state === 'edge') s.screen = null;
    if (state === 'ready' || state === 'touch') { s.ready = true; s.blocks = 0; s.screen = { x: innerWidth * 0.52, y: innerHeight * 0.4 }; }
    if (state === 'touch') {
      const pad = document.querySelector('.tc-pad')!, at = { bubbles: true, pointerId: 9, pointerType: 'touch' };
      pad.dispatchEvent(new PointerEvent('pointerdown', { ...at, clientX: 90, clientY: innerHeight - 130 }));
      pad.dispatchEvent(new PointerEvent('pointermove', { ...at, clientX: 122, clientY: innerHeight - 158 }));
    }
    if (state === 'egg') ui.egg(EGGS[Number(q.get('n') ?? 2)].name, EGGS[Number(q.get('n') ?? 2)].line, 3, 6);
    if (state === 'toast') { ui.toast('Delivered! 1.5 million bats say thanks.', 500); ui.toast('Boost magic topped up.'); }
    if (state === 'special') ui.special(true);
    if (state === 'cine') ui.cinematic(true);
    if (state === 'pause') ui.showPause(true);
  }
  Object.assign(window, { __ready: {}, __ui: ui });
})();
