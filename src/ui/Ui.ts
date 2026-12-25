import type { EndStats, HudState, MapState, TouchInput, UiHooks } from './types';
import { $, el } from './dom';
import { icons } from './icons';
import { Cards } from './Cards';
import { Hud } from './Hud';
import { endingScreen, pauseScreen, titleScreen } from './Screens';
import { Touch } from './Touch';
import './fonts.css';
import './base.css';
import './title.css';
import './hud.css';
import './cards.css';
import './screens.css';
import './touch.css';

type Screen = 'boot' | 'title' | 'play' | 'ending';

/** All DOM: title screen, HUD, minimap, toasts, pause, special-delivery banner, ending, touch controls. */
export class Ui {
  readonly touch: TouchInput = { x: 0, y: 0, boost: false };
  private readonly live = el('<div class="sr" role="status" aria-live="polite"></div>');
  private readonly bars = el('<div class="bars" aria-hidden="true"><i></i><i></i></div>');
  private readonly tools = el(`<div class="tools"><button type="button" class="btn round js-sound" aria-label="Sound" aria-pressed="false"><span class="on">${icons.soundOn}</span><span class="off">${icons.soundOff}</span></button><button type="button" class="btn round js-pause" aria-label="Pause">${icons.pause}</button></div>`);
  private readonly hudEl: Hud;
  private readonly cards: Cards;
  private readonly controls: Touch;
  private readonly title: ReturnType<typeof titleScreen>;
  private readonly pauseEl: ReturnType<typeof pauseScreen>;
  private readonly end: ReturnType<typeof endingScreen>;
  private screen: Screen = 'boot';
  private paused = false;
  private liveTimer = 0;

  constructor(readonly root: HTMLElement, readonly hooks: UiHooks) {
    const say = (s: string) => this.say(s);
    this.hudEl = new Hud(() => hooks.deliver(), say);
    this.cards = new Cards(say);
    this.controls = new Touch(this.touch, () => hooks.deliver());
    this.title = titleScreen(hooks);
    this.pauseEl = pauseScreen(hooks);
    this.end = endingScreen(hooks, say);
    root.classList.add('ui');
    root.append(this.bars, this.controls.root, this.hudEl.root, this.tools, this.cards.banner, this.cards.toasts, this.cards.postcard, this.title.root, this.end.root, this.pauseEl.root, this.live);

    $(this.tools, '.js-pause').addEventListener('click', () => hooks.pause());
    for (const b of root.querySelectorAll('.js-sound')) b.addEventListener('click', () => hooks.toggleSound());
    // A button clicked with the mouse keeps focus, and Space would then press it instead of delivering.
    this.tools.addEventListener('click', (e) => { const a = document.activeElement; if (e.detail > 0 && a instanceof HTMLElement && this.tools.contains(a)) a.blur(); });
    // Keys meant for a focused button must not also reach the game.
    root.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && (e.target as Element).closest('button, input')) e.stopPropagation(); });
    // The quiet focus set by script gets its ring as soon as the keyboard is used.
    addEventListener('keydown', () => { delete root.dataset.quiet; }, true);

    const coarse = matchMedia('(pointer: coarse)');
    this.setTouch(coarse.matches);
    coarse.addEventListener('change', () => this.setTouch(coarse.matches));
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.setTouch(true); }, true);
    // no pinch or double-tap zoom while playing (iOS ignores the viewport hint)
    for (const k of ['gesturestart', 'gesturechange'] as const) document.addEventListener(k, (e) => e.preventDefault());
    root.addEventListener('touchmove', (e) => { if (!(e.target as Element).closest('.en-in, .ps-hang')) e.preventDefault(); }, { passive: false });
    this.go('boot');
    this.setSound(true);
  }

  /** Loading finished: reveal the title. */
  showTitle(best: number) {
    this.title.best(best);
    this.go('title');
    const l = document.getElementById('loading');
    if (l) { l.classList.add('gone'); setTimeout(() => l.remove(), 900); }
    this.focus(this.title.focus);
  }
  showHud() {
    this.hudEl.reset();
    this.cards.clear();
    this.go('play');
    this.unfocus();
  }
  hud(s: HudState) {
    this.hudEl.update(s);
    this.controls.update(s.ready, s.magic);
  }
  map(s: MapState) { this.hudEl.map(s); }
  /** Small celebratory message at the lower third. */
  toast(text: string, points?: number) { this.cards.toast(text, points); }
  /** Easter-egg "postcard" card. */
  egg(name: string, line: string, found: number, total: number) { this.cards.egg(name, line, found, total); }
  /** Big banner for Cotton Street. HUD fades while visible. */
  special(on: boolean) { this.root.classList.toggle('is-special', on); this.cards.special(on); this.gate(); }
  /** Cinematic letterbox and HUD fade. */
  cinematic(on: boolean) { this.root.classList.toggle('is-cine', on); this.gate(); }
  showPause(on: boolean) {
    if (on === this.paused) return;
    this.paused = on;
    this.root.classList.toggle('is-paused', on);
    this.gate();
    if (on) this.focus(this.pauseEl.focus); else this.unfocus();
  }
  showEnding(s: EndStats) {
    this.cards.clear();
    this.end.show(s);
    this.go('ending');
    this.focus(this.end.focus);
    this.say('Merry Christmas, Austin! All presents delivered. Christmas is saved.');
  }
  setSound(on: boolean) { for (const b of this.root.querySelectorAll('.js-sound')) b.setAttribute('aria-pressed', String(on)); }

  private go(s: Screen) {
    this.screen = s;
    this.root.dataset.screen = s;
    this.paused = false;
    this.root.classList.remove('is-paused', 'is-special', 'is-cine');
    this.gate();
  }
  /** Only the layer in charge can be focused or clicked. */
  private gate() {
    const playing = this.screen === 'play' && !this.paused, clear = !this.root.classList.contains('is-cine') && !this.root.classList.contains('is-special');
    this.title.root.inert = this.screen !== 'title';
    this.end.root.inert = this.screen !== 'ending';
    this.pauseEl.root.inert = !this.paused;
    this.hudEl.root.inert = !(playing && clear);
    this.tools.inert = !(playing && clear);
    this.controls.root.inert = !(playing && !this.root.classList.contains('is-cine'));
    if (this.controls.root.inert) this.controls.reset();
  }
  private setTouch(on: boolean) { this.root.classList.toggle('is-touch', on); }
  private focus(e: HTMLElement) { this.root.dataset.quiet = ''; e.focus({ preventScroll: true }); }
  private unfocus() { const a = document.activeElement; if (a instanceof HTMLElement && this.root.contains(a)) a.blur(); }
  /** Screen-reader announcement. Cleared first so a repeated message is read again. */
  private say(s: string) {
    this.live.textContent = '';
    clearTimeout(this.liveTimer);
    this.liveTimer = window.setTimeout(() => { this.live.textContent = s; }, 60);
  }
}
