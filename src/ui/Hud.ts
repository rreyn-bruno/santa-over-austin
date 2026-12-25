import { BULBS } from '../core/palette';
import type { HudState, MapState } from './types';
import { $, el, fmt, glows, hex, reducedMotion, replay } from './dom';
import { icons } from './icons';
import { Minimap } from './Minimap';

/** Everything on screen while flying. Each value is compared before it touches the DOM. */
export class Hud {
  readonly root = el(`<div class="hud">
    <div class="pin" aria-hidden="true"><div class="pin-tag">${icons.gift}<b></b></div><div class="pin-edge"><i>${icons.arrow}</i><b></b></div></div>
    <section class="ticket" aria-label="Next stop">
      <div class="tk-in">
        <div class="tk-stub"><i class="tk-dir" aria-hidden="true">${icons.arrow}</i><span class="tk-far"><b>0</b> <small>blocks</small></span></div>
        <div class="tk-body"><p class="tk-k">Next stop</p><h2></h2><p class="tk-blurb"></p></div>
      </div>
    </section>
    <section class="tally" aria-label="Score">
      <p class="score"><b>0</b></p>
      <div class="string" aria-hidden="true"></div>
      <p class="count"></p>
    </section>
    <div class="map"><canvas role="img" aria-label="Map of Austin showing your sleigh and the remaining stops"></canvas></div>
    <div class="magic" role="meter" aria-label="Boost magic" aria-valuemin="0" aria-valuemax="100">
      <span class="mg-key"><kbd>Shift</kbd> Boost</span><div class="mg-tube"><i></i></div><span class="mg-star">${icons.star}</span>
    </div>
    <button type="button" class="ready" tabindex="-1"><span class="rd-key"><kbd>Space</kbd></span><span class="rd-tap">Tap</span><em>to deliver</em></button>
  </div>`);
  private readonly pin = $(this.root, '.pin');
  private readonly pinTxt = [...this.root.querySelectorAll<HTMLElement>('.pin b')];
  private readonly pinArrow = $(this.root, '.pin-edge i');
  private readonly dir = $(this.root, '.tk-dir');
  private readonly far = $(this.root, '.tk-far b');
  private readonly farUnit = $(this.root, '.tk-far small');
  private readonly ticket = $(this.root, '.ticket');
  private readonly name = $(this.root, '.tk-body h2');
  private readonly blurb = $(this.root, '.tk-blurb');
  private readonly scoreEl = $(this.root, '.score b');
  private readonly string = $(this.root, '.string');
  private readonly countEl = $(this.root, '.count');
  private readonly magicEl = $(this.root, '.magic');
  private readonly magicFill = $(this.root, '.mg-tube i');
  readonly ready = $<HTMLButtonElement>(this.root, '.ready');
  private readonly minimap = new Minimap($<HTMLCanvasElement>(this.root, '.map canvas'));

  private last: Partial<Record<'dest' | 'blocks' | 'dir' | 'magic' | 'count' | 'pin' | 'ready', string | number | boolean | null>> = {};
  private shown = 0; private painted = -1; private time = 0; private spin = 0; private pinX = 0; private pinY = 0;
  private vw = innerWidth; private vh = innerHeight;

  constructor(onDeliver: () => void, private readonly announce: (s: string) => void) {
    // bottle-cap rim: 21 crimps, like the real thing
    const rim = Array.from({ length: 168 }, (_, i) => { const a = (i / 168) * Math.PI * 2, r = 48.4 + 1.6 * Math.cos(a * 21); return `${(50 + r * Math.sin(a)).toFixed(2)}% ${(50 - r * Math.cos(a)).toFixed(2)}%`; });
    this.root.style.setProperty('--cap', `polygon(${rim.join(',')})`);
    this.ready.addEventListener('pointerdown', (e) => { e.preventDefault(); onDeliver(); });
    addEventListener('resize', () => { this.vw = innerWidth; this.vh = innerHeight; });
  }
  /** Forget everything so the next update repaints from scratch. */
  reset() { this.last = {}; this.shown = 0; this.painted = -1; }

  update(s: HudState) {
    const L = this.last, now = performance.now(), dt = Math.min(0.1, (now - this.time) / 1000);
    this.time = now;

    const id = s.dest?.id ?? null;
    if (L.dest !== id) {
      const first = L.dest === undefined;
      L.dest = id;
      this.root.classList.toggle('no-dest', !s.dest);
      if (s.dest) {
        this.name.textContent = s.dest.name;
        this.blurb.textContent = s.dest.blurb;
        this.ticket.classList.toggle('is-special', s.dest.id === 'cotton');
        replay(this.ticket, 'punch');
        if (!first) this.announce(`Next stop: ${s.dest.name}`);
      }
    }
    const blocks = Math.max(0, Math.round(s.blocks));
    if (L.blocks !== blocks) {
      L.blocks = blocks;
      this.far.textContent = blocks ? String(blocks) : 'Here';
      this.farUnit.textContent = blocks ? (blocks === 1 ? 'block' : 'blocks') : '';
      for (const b of this.pinTxt) b.textContent = blocks ? String(blocks) : 'Here';
    }
    // unwrap the angle so the needle never spins the long way round
    const dirStep = Math.round(s.dir * 50) / 50;
    if (L.dir !== dirStep) {
      L.dir = dirStep;
      this.spin += Math.atan2(Math.sin(s.dir - this.spin), Math.cos(s.dir - this.spin));
      this.dir.style.transform = this.pinArrow.style.transform = `rotate(${this.spin.toFixed(3)}rad)`;
    }

    // score counts up, and simply jumps back to zero on a new game
    if (s.score < this.shown || reducedMotion()) this.shown = s.score;
    else if (s.score > this.shown) this.shown = Math.min(s.score, this.shown + Math.max(60, (s.score - this.shown) * 5) * dt);
    const pts = Math.round(this.shown);
    if (pts !== this.painted) { this.painted = pts; this.scoreEl.textContent = fmt(pts); }

    const count = `${s.delivered}/${s.total}`;
    if (L.count !== count) {
      const had = typeof L.count === 'string' ? Number(L.count.split('/')[0]) : s.delivered;
      L.count = count;
      const left = s.total - s.delivered;
      this.countEl.textContent = left ? `${s.delivered} delivered, ${left} to go` : `All ${s.total} delivered`;
      this.lights(s.delivered, s.total, had);
    }

    const magic = Math.round(s.magic * 100);
    if (L.magic !== magic) {
      L.magic = magic;
      this.magicFill.style.transform = `translateX(${magic - 100}%)`;
      this.magicEl.setAttribute('aria-valuenow', String(magic));
      this.magicEl.classList.toggle('low', magic < 15);
    }
    if (L.ready !== s.ready) {
      L.ready = s.ready;
      this.root.classList.toggle('is-ready', s.ready);
      if (s.ready) this.announce('In range. Deliver now.');
    }
    this.placePin(s);
  }

  /** Tag over the destination when we can see it, otherwise an arrow pinned to the edge of the view. */
  private placePin(s: HudState) {
    const mode = !s.dest ? 'off' : s.screen ? 'tag' : 'edge';
    if (this.last.pin !== mode) { this.last.pin = mode; this.pin.dataset.mode = mode; }
    if (mode === 'off') return;
    let x: number, y: number;
    if (s.screen) { x = Math.min(this.vw - 30, Math.max(30, s.screen.x)); y = Math.max(64, Math.min(this.vh - 16, s.screen.y)); }
    else {
      // walk from the centre along dir until we meet a rectangle that clears the corner furniture
      const short = this.vh < 480, sx = Math.sin(s.dir), sy = -Math.cos(s.dir), cx = this.vw / 2, cy = this.vh / 2;
      const halfW = Math.max(60, cx - (short ? 190 : 44)), up = Math.max(50, cy - (short ? 40 : this.vw < 640 ? 214 : 150)), down = Math.max(50, cy - (short ? 40 : this.vw < 640 ? 200 : 120));
      const k = Math.min(halfW / Math.max(1e-3, Math.abs(sx)), (sy < 0 ? up : down) / Math.max(1e-3, Math.abs(sy)));
      x = cx + sx * k; y = cy + sy * k;
    }
    x = Math.round(x * 2) / 2; y = Math.round(y * 2) / 2;
    if (x !== this.pinX || y !== this.pinY) { this.pinX = x; this.pinY = y; this.pin.style.transform = `translate3d(${x}px,${y}px,0)`; }
  }

  /** One bulb per present on a drooping wire. */
  private lights(done: number, total: number, had: number) {
    const W = 200, step = W / total;
    if (this.string.childElementCount === 0 || this.string.dataset.n !== String(total)) {
      this.string.dataset.n = String(total);
      const y = (x: number) => 5 + 9 * (1 - (2 * x / W - 1) ** 2);
      let bulbs = '';
      for (let i = 0; i < total; i++) {
        const x = step * (i + 0.5);
        bulbs += `<g transform="translate(${x.toFixed(1)} ${y(x).toFixed(1)}) rotate(${((x / W - 0.5) * -14).toFixed(1)})" style="--c:${hex(BULBS[i % BULBS.length])}"><g class="bulb"><circle class="halo" cy="8.5" r="15" fill="url(#hb${i % BULBS.length})"/><rect x="-2" y="-1.5" width="4" height="4.5" rx="1"/><path d="M0 2.5C3.8 4.5 4.8 9.5 0 14.5-4.8 9.5-3.8 4.5 0 2.5Z"/></g></g>`;
      }
      this.string.innerHTML = `<svg viewBox="0 0 ${W} 32" focusable="false">${glows('hb', BULBS)}<path class="wire" d="M0 5Q${W / 2} 23 ${W} 5"/>${bulbs}</svg>`;
    }
    this.string.querySelectorAll('.bulb').forEach((b, i) => {
      b.classList.toggle('lit', i < done);
      if (i >= had && i < done) replay(b, 'pop');
    });
  }

  map(s: MapState) { this.minimap.draw(s, performance.now() / 1000); }
}
