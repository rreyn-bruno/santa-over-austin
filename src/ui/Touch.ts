import type { TouchInput } from './types';
import { $, el } from './dom';
import { icons } from './icons';

const RADIUS = 54;

/** Thumb controls: a stick that appears where the left thumb lands, and two big buttons on the right. */
export class Touch {
  readonly root = el(`<div class="touch">
    <div class="tc-pad"></div>
    <div class="tc-hint" aria-hidden="true">${icons.steer}<span>Steer</span></div>
    <div class="tc-stick" aria-hidden="true"><i></i></div>
    <div class="tc-btns">
      <button type="button" class="tc-boost" aria-label="Boost, hold"><svg class="tc-ring" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="45"/><circle cx="50" cy="50" r="45" pathLength="100"/></svg>${icons.star}<span>Boost</span></button>
      <button type="button" class="tc-deliver" aria-label="Deliver present">${icons.gift}<span>Deliver</span></button>
    </div></div>`);
  private readonly stick = $(this.root, '.tc-stick');
  private readonly knob = $(this.root, '.tc-stick i');
  private readonly deliver = $<HTMLButtonElement>(this.root, '.tc-deliver');
  private readonly boost = $<HTMLButtonElement>(this.root, '.tc-boost');
  private readonly ring = $<SVGCircleElement>(this.root, '.tc-ring circle:last-child');
  private id = -1; private ox = 0; private oy = 0;
  private boostId = -1; private ready = false; private magic = -1;

  constructor(private readonly out: TouchInput, onDeliver: () => void) {
    const pad = $(this.root, '.tc-pad');
    pad.addEventListener('pointerdown', (e) => {
      if (this.id !== -1 || e.clientX > innerWidth * 0.55) return;
      e.preventDefault();
      this.id = e.pointerId;
      capture(pad, e.pointerId);
      // keep the whole stick on screen when the thumb lands near an edge
      this.ox = Math.max(RADIUS + 10, e.clientX);
      this.oy = Math.min(innerHeight - RADIUS - 10, Math.max(RADIUS + 10, e.clientY));
      this.stick.classList.add('on');
      this.root.classList.add('used');
      this.move(e.clientX, e.clientY);
    });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === this.id) this.move(e.clientX, e.clientY); });
    const up = (e: PointerEvent) => { if (e.pointerId === this.id) this.letGo(); };
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) pad.addEventListener(k, up);

    this.deliver.addEventListener('pointerdown', (e) => { e.preventDefault(); this.deliver.classList.add('down'); onDeliver(); });
    for (const k of ['pointerup', 'pointercancel', 'pointerleave'] as const) this.deliver.addEventListener(k, () => this.deliver.classList.remove('down'));
    // keyboards and screen readers arrive as a click with no pointer behind it
    this.deliver.addEventListener('click', (e) => { if (e.detail === 0) onDeliver(); });

    this.boost.addEventListener('pointerdown', (e) => { e.preventDefault(); this.boostId = e.pointerId; capture(this.boost, e.pointerId); this.setBoost(true); });
    const off = (e: PointerEvent) => { if (e.pointerId === this.boostId) this.setBoost(false); };
    for (const k of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.boost.addEventListener(k, off);
    this.boost.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.setBoost(true); } });
    this.boost.addEventListener('keyup', () => this.setBoost(false));
    this.boost.addEventListener('blur', () => this.setBoost(false));

    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('blur', () => this.reset());
    addEventListener('orientationchange', () => this.reset());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
  }
  private move(x: number, y: number) {
    let dx = x - this.ox, dy = y - this.oy;
    const d = Math.hypot(dx, dy);
    if (d > RADIUS) {
      // the base trails a thumb that wanders, so turning back is always instant
      const over = Math.min(d - RADIUS, 1e4) / d;
      this.ox += dx * over; this.oy += dy * over;
      dx *= RADIUS / d; dy *= RADIUS / d;
    }
    this.out.x = dx / RADIUS; this.out.y = -dy / RADIUS;
    this.stick.style.transform = `translate(${this.ox}px,${this.oy}px)`;
    this.knob.style.transform = `translate(${dx}px,${dy}px)`;
  }
  private letGo() {
    this.id = -1; this.out.x = this.out.y = 0;
    this.stick.classList.remove('on');
  }
  private setBoost(on: boolean) {
    if (!on) this.boostId = -1;
    this.out.boost = on;
    this.boost.classList.toggle('down', on);
  }
  /** Let go of everything (pause, screen change, lost focus). */
  reset() { this.letGo(); this.setBoost(false); this.deliver.classList.remove('down'); }

  update(ready: boolean, magic: number) {
    if (ready !== this.ready) { this.ready = ready; this.deliver.classList.toggle('armed', ready); }
    const m = Math.round(magic * 100);
    if (m !== this.magic) {
      this.magic = m;
      this.ring.style.strokeDasharray = `${m} 100`;
      this.boost.classList.toggle('low', m < 15);
    }
  }
}

function capture(e: Element, id: number) {
  try { e.setPointerCapture(id); } catch { /* pointer already gone */ }
}
