import { EGGS } from '../world/layout';
import type { EndStats, UiHooks } from './types';
import { $, clock, el, fmt } from './dom';
import { icons } from './icons';
import { marqueeHtml } from './marquee';
import { stamp } from './stamps';

const soundBtn = (cls: string) => `<button type="button" class="${cls} js-sound" aria-label="Sound" aria-pressed="false"><span class="on">${icons.soundOn}</span><span class="off">${icons.soundOff}</span><span class="lbl" aria-hidden="true"></span></button>`;
const keys = `<ul class="keys">
  <li><span><kbd class="k-ar">${icons.arrow}</kbd><kbd class="k-ar l">${icons.arrow}</kbd><kbd class="k-ar d">${icons.arrow}</kbd><kbd class="k-ar r">${icons.arrow}</kbd></span> or <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span> <b>Steer</b></li>
  <li><kbd>Space</kbd> <b>Deliver</b></li><li><kbd>Shift</kbd> <b>Boost</b></li><li><kbd>Esc</kbd> <b>Pause</b></li></ul>`;
const thumbs = `<ul class="thumbs"><li>${icons.steer}<span><b>Left thumb</b> steers</span></li><li>${icons.gift}<span><b>Tap</b> to deliver</span></li><li>${icons.star}<span><b>Hold</b> to boost</span></li></ul>`;
const controls = `<div class="controls">${keys}${thumbs}</div>`;

export function titleScreen(h: UiHooks) {
  const root = el(`<section class="title" aria-labelledby="t-name">
    <div class="tt-in">
      <h1 id="t-name"><span class="sr">Santa Over Austin</span>${marqueeHtml()}</h1>
      <p class="tt-sub">Christmas Eve in the Live Music Capital of the World.</p>
      <div class="tt-foot">
        <div class="tt-row"><button type="button" class="btn primary js-start">Start Delivering</button>${soundBtn('btn round')}</div>
        <p class="tt-best" hidden></p>
        ${controls}
      </div>
    </div></section>`);
  const start = $<HTMLButtonElement>(root, '.js-start'), best = $(root, '.tt-best');
  start.addEventListener('click', () => h.start());
  return { root, focus: start, best(n: number) { best.hidden = !(n > 0); best.innerHTML = `${icons.star} Best score so far: <b>${fmt(n)}</b>`; } };
}

export function pauseScreen(h: UiHooks) {
  const root = el(`<section class="pause" role="dialog" aria-modal="true" aria-labelledby="p-name">
    <div class="ps-hang"><svg class="ps-string" viewBox="0 0 200 70" aria-hidden="true" focusable="false"><path d="M22 70L100 10L178 70"/><circle cx="100" cy="10" r="7"/></svg>
    <div class="ps-sign"><div class="ps-rule">
      <h2 id="p-name">Back in a jingle</h2><p class="ps-sub">Paused. The reindeer are having a snack.</p>
      <div class="ps-btns"><button type="button" class="btn primary js-resume">${icons.play}Resume</button>
        <button type="button" class="btn js-restart">${icons.again}Start over</button>${soundBtn('btn')}</div>
      ${controls}
    </div></div></div></section>`);
  const resume = $<HTMLButtonElement>(root, '.js-resume');
  resume.addEventListener('click', () => h.resume());
  $(root, '.js-restart').addEventListener('click', () => h.restart());
  // keep Tab inside the sign
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...root.querySelectorAll<HTMLElement>('button')], i = f.indexOf(document.activeElement as HTMLElement);
    e.preventDefault();
    f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  });
  return { root, focus: resume };
}

export function endingScreen(h: UiHooks, announce: (s: string) => void) {
  const root = el(`<section class="ending" aria-labelledby="e-name">
    <div class="en-in">
      <h2 id="e-name" tabindex="-1"><span>Merry Christmas,</span> <span>Austin!</span></h2>
      <div class="en-paper"><div class="en-sheet">
        <p class="en-line">All presents delivered. Christmas is saved.</p>
        <div class="en-score"><span>Final score</span><b></b><i class="en-new" hidden>New best!</i></div>
        <dl></dl>
        <ul class="en-eggs"></ul>
        <div class="en-btns"><button type="button" class="btn primary js-again">${icons.again}Play Again</button>
          <button type="button" class="btn js-share">${icons.share}<span>Share Game</span></button>
          <button type="button" class="btn js-copy">${icons.link}<span>Copy Link</span></button></div>
        <label class="en-manual" hidden>Copy this link to share<input type="text" readonly /></label>
      </div></div>
    </div></section>`);
  const url = () => location.href.replace(/[?#].*$/, '');
  let score = 0;
  $(root, '.js-again').addEventListener('click', () => h.restart());

  const confirm = (b: HTMLElement, icon: string) => {
    const label = $(b, 'span'), was = b.dataset.was ?? label.textContent!;
    b.dataset.was = was;
    b.classList.add('done');
    label.textContent = 'Link copied';
    $(b, '.ico').outerHTML = icons.check;
    announce('Link copied');
    clearTimeout(Number(b.dataset.t));
    b.dataset.t = String(window.setTimeout(() => { b.classList.remove('done'); label.textContent = was; $(b, '.ico').outerHTML = icon; }, 2400));
  };
  const copy = async (b: HTMLElement, icon: string) => {
    if (await copyText(url(), root)) return confirm(b, icon);
    // last resort: show the link, already selected
    const m = $(root, '.en-manual'), i = $<HTMLInputElement>(m, 'input');
    m.hidden = false; i.value = url(); i.focus(); i.select();
  };
  const share = $(root, '.js-share'), copyBtn = $(root, '.js-copy');
  copyBtn.addEventListener('click', () => copy(copyBtn, icons.link));
  share.addEventListener('click', async () => {
    const data = { title: 'Santa Over Austin', text: `I delivered Christmas to Austin and scored ${fmt(score)}. Your sleigh is waiting.`, url: url() };
    if (typeof navigator.share === 'function') {
      try { await navigator.share(data); return; } catch (e) { if ((e as DOMException).name === 'AbortError') return; }
    }
    await copy(share, icons.share);
  });

  return {
    root, focus: $(root, '#e-name'),
    show(s: EndStats) {
      score = s.score;
      $(root, '.en-score b').textContent = fmt(s.score);
      $(root, '.en-new').hidden = !s.isBest;
      const row = (k: string, v: string) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
      $(root, 'dl').innerHTML = row('Best score', fmt(Math.max(s.best, s.score))) + row('Presents delivered', `${s.delivered}/${s.total}`) + row('Time', clock(s.seconds))
        + (s.starsTotal ? row('Stars caught', `${s.stars}/${s.starsTotal}`) : '') + row('Easter eggs found', `${s.eggs.length}/${s.eggsTotal}`);
      $(root, '.en-eggs').innerHTML = EGGS.map((e) => (s.eggs.includes(e.id) ? `<li title="${e.name}">${stamp(e.id)}<span class="sr">${e.name}</span></li>` : '<li class="miss"><span class="sr">Not found yet</span></li>')).join('');
      $(root, '.en-manual').hidden = true;
      $(root, '.en-in').scrollTop = 0;
    },
  };
}

/** Clipboard API first, then the old textarea trick for insecure origins and in-app browsers. */
async function copyText(text: string, host: HTMLElement): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* blocked or missing */ }
  const back = document.activeElement as HTMLElement | null, t = document.createElement('textarea');
  t.value = text; t.readOnly = true; t.className = 'sr';
  host.append(t);
  t.select(); t.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* not supported */ }
  t.remove();
  back?.focus();
  return ok;
}
