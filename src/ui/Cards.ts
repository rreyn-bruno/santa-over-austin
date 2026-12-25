import { BULBS } from '../core/palette';
import { EGGS } from '../world/layout';
import { $, el, glows, hex, replay } from './dom';
import { stamp } from './stamps';

/** Moments that come and go: toasts, easter-egg postcards and the Cotton Street banner. */
export class Cards {
  readonly toasts = el('<div class="toasts" aria-hidden="true"></div>');
  readonly postcard = el(`<div class="postcard"><div class="pc-in" aria-hidden="true">
    <div class="pc-txt"><p class="pc-k">You found a postcard</p><h3></h3><p class="pc-line"></p><p class="pc-n"></p></div>
    <div class="pc-right"><div class="pc-stamp"></div>
      <svg class="pc-mark" viewBox="0 0 120 56" focusable="false"><g fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="28" cy="28" r="25"/><circle cx="28" cy="28" r="17"/><path d="M56 14q8-6 16 0t16 0 16 0 16 0M56 23q8-6 16 0t16 0 16 0 16 0M56 32q8-6 16 0t16 0 16 0 16 0M56 41q8-6 16 0t16 0 16 0 16 0"/></g><g fill="currentColor" font-family="Barlow Condensed" font-weight="700" text-anchor="middle"><text x="28" y="27" font-size="11">Dec 24</text><text x="28" y="37" font-size="9">Austin</text></g></svg>
      <div class="pc-to"><span>To Santa,</span><span>the sleigh,</span><span>over Austin</span></div>
    </div></div>
    <button type="button" class="pc-x" aria-label="Close postcard"><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M5 5l10 10M15 5L5 15"/></svg></button></div>`);
  readonly banner = el(`<div class="special" aria-hidden="true">
    <div class="sp-lights"></div>
    <p class="sp-text"><span>Special delivery</span> <span>to Cotton Street!</span></p>
  </div>`);
  private eggTimer = 0;

  constructor(private readonly announce: (s: string) => void) {
    // a tap or the start of a swipe anywhere on the card puts it away
    this.postcard.addEventListener('pointerdown', (e) => { e.preventDefault(); this.dismiss(); });
    // keyboards and screen readers arrive as a click with no pointer behind it
    $(this.postcard, '.pc-x').addEventListener('click', () => this.dismiss());
    // two swags of big bulbs meeting above the words
    const W = 1200, n = 36;
    let bulbs = '';
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * (W / n), t = (x % (W / 2)) / (W / 2), y = 4 + 74 * 4 * t * (1 - t) * 0.72;
      bulbs += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((t - 0.5) * -26).toFixed(1)})" style="--c:${hex(BULBS[i % 5])};--d:${(i % 5) * -0.32}s"><circle class="halo" cy="14" r="34" fill="url(#sb${i % 5})"/><rect x="-3.5" y="-2" width="7" height="7" rx="1.5"/><path class="glass" d="M0 4.5C7 8 8.5 16 0 25-8.5 16-7 8 0 4.5Z"/><path class="shine" d="M-2.6 10c-.9 2-.9 4 0 6"/></g>`;
    }
    const swag = (x: number) => `M${x} 4Q${x + W / 4} ${4 + 74 * 1.44} ${x + W / 2} 4`;
    $(this.banner, '.sp-lights').innerHTML = `<svg viewBox="0 0 ${W} 92" preserveAspectRatio="xMidYMin meet" focusable="false">${glows('sb', BULBS)}<path class="wire" d="${swag(0)}${swag(W / 2)}"/>${bulbs}</svg>`;
  }

  toast(text: string, points?: number) {
    const t = el('<div class="toast"><div class="ts-in"><span></span></div></div>');
    $(t, 'span').textContent = text;
    if (points) { const b = document.createElement('b'); b.textContent = `+${points.toLocaleString('en-US')}`; $(t, '.ts-in').append(b); }
    // the same message twice in a row refreshes instead of stacking
    const prev = this.toasts.lastElementChild as HTMLElement | null;
    if (prev?.dataset.text === text) prev.remove();
    t.dataset.text = text;
    this.toasts.append(t);
    while (this.toasts.childElementCount > 2) this.toasts.firstElementChild!.remove();
    this.announce(points ? `${text} Plus ${points} points.` : text);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, 2800);
  }

  egg(name: string, line: string, found: number, total: number) {
    const p = this.postcard, id = EGGS.find((e) => e.name === name)?.id ?? EGGS[0].id;
    $(p, 'h3').textContent = name;
    // hyphenated words stay whole when the line wraps
    $(p, '.pc-line').replaceChildren(...line.split(/(\S+-\S+)/).map((w, i) => { const s = document.createElement('span'); s.textContent = w; if (i % 2) s.style.whiteSpace = 'nowrap'; return s; }));
    $(p, '.pc-n').textContent = found >= total ? `All ${total} found. Show-off.` : `${found} of ${total} found`;
    $(p, '.pc-stamp').innerHTML = stamp(id);
    replay(p, 'on');
    this.announce(`Easter egg found: ${name}. ${line} ${found} of ${total}.`);
    clearTimeout(this.eggTimer);
    this.eggTimer = window.setTimeout(() => this.dismiss(), 5600);
  }
  private dismiss() {
    clearTimeout(this.eggTimer);
    this.postcard.classList.remove('on');
  }

  special(on: boolean) {
    if (on === this.banner.classList.contains('on')) return;
    this.banner.classList.toggle('on', on);
    if (on) this.announce('Special delivery to Cotton Street!');
  }
  clear() {
    this.toasts.replaceChildren();
    this.dismiss();
    this.banner.classList.remove('on');
  }
}
