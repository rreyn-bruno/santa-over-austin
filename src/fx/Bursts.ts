import * as THREE from 'three';
import { SITES } from '../world/layout';
import type { Beacon, Beacons } from './Beacons';
import type { Dome } from './Dome';
import type { Ribbon } from './Ribbon';
import type { BurstKind } from './Fx';
import { FESTIVE, pick, rand, T, tint, type Clock, type Tint } from './common';
import { HEART, STAR5 } from './outlines';
import { Shape, type Particles, type Style } from './Particles';

/** Camera axes in world space, so pictures drawn in sparks always face the player. */
export interface View { right: THREE.Vector3; up: THREE.Vector3 }

const FLASH: Style = { shape: Shape.Glow, size: [13, 14], life: [0.55, 0.6], grow: 1.5 };
const FOUNTAIN: Style = { shape: Shape.Star, size: [1.0, 1.9], life: [1.5, 2.3], gravity: -17, drag: 0.7, spin: 5 };
const GLINT: Style = { shape: Shape.Spark, size: [0.9, 2.2], life: [0.8, 1.9], gravity: -5, drag: 1.4, twinkle: 0.8 };
const PAPER: Style = { shape: Shape.Confetti, size: [0.75, 1.2], life: [2.4, 3.6], gravity: -9, drag: 1.9, spin: 5, sway: 0.7 };
const BELL: Style = { shape: Shape.Bell, size: [2.0, 2.6], life: [2.2, 2.9], gravity: 1.6, drag: 0.9, sway: 0.8 };
const FLAKE: Style = { shape: Shape.Flake, size: [1.5, 2.5], life: [2.2, 3.2], gravity: 1.2, drag: 0.9, spin: 0.9, sway: 0.9 };
const HEARTS: Style = { shape: Shape.Heart, size: [1.3, 2.3], life: [2.0, 3.0], gravity: 1.8, drag: 1.0, sway: 0.7 };
const DUST: Style = { shape: Shape.Spark, size: [0.5, 1.3], life: [1.0, 2.2], gravity: -1.2, drag: 1.2, twinkle: 0.9, sway: 0.3 };
const GLOBE: Style = { shape: Shape.Glow, size: [0.45, 0.95], life: [2.6, 4.2], gravity: -0.9, drag: 0.7, twinkle: 0.45, sway: 1.8 };
const PICTURE: Style = { shape: Shape.Spark, size: [1.6, 2.1], life: [1.7, 2.3], gravity: -0.8, drag: 3.2, twinkle: 0.35 };
const PICTURE_STAR: Style = { shape: Shape.Star, size: [1.1, 1.6], life: [0.8, 1.2], drag: 3.4, spin: 2 };

const SPECIAL_SECONDS = 6.4;
const GLASS = tint(0xbcd2ff, 0.7), COLUMN: Tint = [1.0, 0.50, 0.14];

interface Wave { x: number; y: number; z: number; r: number; at: number; life: number; tint: Tint }
interface Column { x: number; y: number; z: number; r: number; h: number; at: number; life: number; gain: number }

/** Recipes for every one-off celebration, plus the rings, light columns and choreography they need over time. */
export class Bursts {
  private waves: Wave[] = []; private columns: Column[] = [];
  private show = { from: -100, x: 0, y: 0, z: 0, beat: 0 };
  private p = new THREE.Vector3();
  private b: Beacon = { x: 0, y: 0, z: 0, r: 1, tint: T.gold, beam: 0, beamGain: 0, beamWidth: 1, ground: 1, phase: 0, near: 0, special: 0, alpha: 1, icon: 0 };

  constructor(private pool: Particles, private clock: Clock, private view: View, private ribbon: Ribbon, private dome: Dome) {}

  play(kind: BurstKind, at: THREE.Vector3) {
    const { x, y, z } = at;
    if (kind === 'delivery') this.delivery(x, y, z);
    else if (kind === 'special') this.special(x, y, z);
    else if (kind === 'egg') this.egg(x, y, z);
    else if (kind === 'star') this.star(x, y, z);
    else this.finale(x, y, z);
  }

  /** Little puff of glints: gifts vanishing, stars being caught. */
  puff(x: number, y: number, z: number, n: number, speed: number, tints: readonly Tint[], delay = 0) {
    for (let i = this.pool.n(n); i > 0; i--) {
      const a = Math.random() * 6.283, e = rand(-0.5, 1), c = Math.sqrt(1 - e * e), v = speed * rand(0.4, 1);
      this.pool.emit(GLINT, x, y, z, Math.cos(a) * c * v, e * v, Math.sin(a) * c * v, pick(tints), delay);
    }
  }
  private fountain(s: Style, x: number, y: number, z: number, n: number, up: readonly [number, number], out: readonly [number, number], tints: readonly Tint[], delay = 0, spread = 0, stagger = 0) {
    for (let i = this.pool.n(n); i > 0; i--) {
      const a = (i + Math.random()) * 2.39996, o = rand(out[0], out[1]), c = Math.cos(a), d = Math.sin(a), r = spread * Math.sqrt(Math.random());
      this.pool.emit(s, x + c * r, y + 0.6, z + d * r, c * o, rand(up[0], up[1]), d * o, pick(tints), delay + Math.random() * stagger);
    }
  }
  private wave(x: number, y: number, z: number, r: number, t: Tint, delay = 0, life = 1.1) {
    if (this.waves.length < 14) this.waves.push({ x, y, z, r, at: this.clock.value + delay, life, tint: t });
  }
  /** Sparks fly out and hang in the air as a picture facing the camera. */
  private picture(o: readonly number[], x: number, y: number, z: number, size: number, s: Style, t: Tint, delay: number) {
    const { right: r, up: u } = this.view, k = s.drag! * size;
    for (let i = 0; i < o.length; i += 2) {
      const a = o[i] * k, b = o[i + 1] * k;
      this.pool.emit(s, x, y, z, r.x * a + u.x * b, r.y * a + u.y * b, r.z * a + u.z * b, t, delay);
    }
  }

  private delivery(x: number, y: number, z: number) {
    this.pool.emit(FLASH, x, y + 2, z, 0, 0, 0, tint(0xffa040, 0.8));
    this.wave(x, y, z, 15, T.gold); this.wave(x, y, z, 11, T.pink, 0.22, 1.2);
    this.fountain(FOUNTAIN, x, y, z, 42, [16, 29], [2, 10], [T.gold, T.gold, T.amber, T.cream], 0, 0.5, 0.65);
    this.fountain(PAPER, x, y, z, 96, [16, 44], [6, 30], FESTIVE, 0, 0.5, 0.12);
    this.fountain(GLINT, x, y, z, 44, [6, 30], [5, 20], [T.gold, T.amber, T.pink], 0, 0.5, 0.3);
    this.fountain(BELL, x, y + 1.5, z, 5, [6, 11], [5, 9], [T.gold], 0.25, 1, 0.6);
    this.fountain(FLAKE, x, y + 1, z, 9, [4, 12], [5, 13], [T.ice, T.cream], 0.2, 1, 0.8);
  }
  private egg(x: number, y: number, z: number) {
    this.pool.emit(FLASH, x, y + 2, z, 0, 0, 0, tint(0x49d6a0, 0.55));
    this.wave(x, y, z, 14, T.mint); this.wave(x, y, z, 9, T.violet, 0.2);
    this.fountain(HEARTS, x, y + 1, z, 9, [6, 12], [2, 6], [T.pink, T.red], 0.05, 2, 0.5);
    this.fountain(FOUNTAIN, x, y, z, 26, [12, 24], [2, 9], [T.mint, T.gold, T.violet, T.pink]);
    this.fountain(PAPER, x, y, z, 40, [12, 28], [3, 15], [T.mint, T.violet, T.pink, T.gold]);
    this.fountain(GLINT, x, y, z, 36, [5, 20], [3, 13], [T.mint, T.cream, T.violet]);
  }
  private star(x: number, y: number, z: number) {
    this.pool.emit(FLASH, x, y, z, 0, 0, 0, tint(0xffa830, 0.6), 0, 0.6);
    this.picture(STAR5, x, y, z, 4.2, STAR_POP, T.gold, 0);
    this.fountain(PICTURE_STAR, x, y, z, 6, [4, 12], [5, 14], [T.gold, T.cream]);
    this.puff(x, y, z, 14, 9, [T.gold, T.cream, T.amber]);
  }
  private finale(x: number, y: number, z: number) {
    this.pool.emit(FLASH, x, y + 3, z, 0, 0, 0, tint(0xffa040, 0.9), 0, 1.6);
    for (let k = 0; k < 4; k++) {
      const a = k * 2.4, r = k ? 11 : 0, cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r, d = k * 0.45;
      this.wave(cx, y, cz, 20, [T.gold, T.red, T.green, T.pink][k], d, 1.5);
      this.fountain(FOUNTAIN, cx, y, cz, 34, [20, 38], [2, 11], [T.gold, T.amber, T.cream], d);
      this.fountain(PAPER, cx, y, cz, 90, [22, 52], [6, 28], FESTIVE, d);
      this.fountain(BELL, cx, y + 1.5, cz, 4, [7, 13], [3, 8], [T.gold], d, 3, 0.6);
      this.fountain(FLAKE, cx, y + 1, cz, 9, [6, 14], [3, 10], [T.ice, T.cream], d, 4, 0.8);
    }
    this.picture(STAR5, x, y + 26, z, 11, PICTURE, T.gold, 0.7);
    this.columns.push({ x, y, z, r: 4.5, h: 80, at: this.clock.value, life: 4.5, gain: 0.55 });
  }

  /* ---- Cotton Street ---- */
  private special(x: number, y: number, z: number) {
    const s = this.show, site = SITES.cotton, near = Math.hypot(x - site.x, z - site.z) < 34;
    // the spiral wraps the house itself; the gift lands in its front yard
    s.from = this.clock.value; s.beat = 0; s.x = near ? site.x : x; s.y = y; s.z = near ? site.z : z;
    this.delivery(x, y, z);
    this.columns.push({ x: s.x, y, z: s.z, r: 7.5, h: 64, at: s.from + 0.2, life: SPECIAL_SECONDS - 0.4, gain: 0.62 });
    // four waves, each in its own Christmas colour, washing out from the doorstep
    [T.red, T.gold, T.green, T.pink].forEach((t, k) => {
      const d = 0.35 + k * 1.15;
      this.wave(x, y, z, 24, t, d, 1.9);
      for (let i = this.pool.n(18); i > 0; i--) {
        const a = Math.random() * 6.283, r = rand(9, 13), c = Math.cos(a), e = Math.sin(a);
        this.pool.emit(i % 3 ? HEARTS : FOUNTAIN, s.x + c * r, y + 0.8, s.z + e * r, c * rand(0, 3), i % 3 ? rand(5, 11) : rand(14, 24), e * rand(0, 3), i % 3 ? pick([T.red, T.pink]) : T.gold, d + Math.random() * 0.7);
      }
    });
    // flakes swirling inside the globe
    for (let i = this.pool.n(210); i > 0; i--) {
      const a = Math.random() * 6.283, r = 15 * Math.sqrt(Math.random()), h = rand(3, Math.sqrt(Math.max(9, 324 - r * r)));
      this.pool.emit(GLOBE, s.x + Math.cos(a) * r, y + h, s.z + Math.sin(a) * r, -Math.sin(a) * 5, rand(-0.5, 2), Math.cos(a) * 5, pick([GLASS, GLASS, T.cream]), rand(0.3, 3.4));
    }
    // and the last word: a heart above the roof, with a star inside
    this.picture(HEART, s.x, y + 27, s.z, 11, PICTURE, T.red, 4.0);
    this.picture(HEART, s.x, y + 27, s.z, 9.2, PICTURE, T.pink, 4.12);
    this.picture(STAR5, s.x, y + 27.6, s.z, 4.4, PICTURE, T.gold, 4.35);
    for (let i = this.pool.n(50); i > 0; i--) this.pool.emit(DUST, s.x + rand(-9, 9), y + 27 + rand(-7, 7), s.z + rand(-3, 3), 0, rand(-1, 1), 0, pick([T.gold, T.cream, T.pink]), rand(4.5, 5.6));
  }
  private runShow(dt: number) {
    const s = this.show, t = this.clock.value - s.from;
    if (t > SPECIAL_SECONDS + 0.2) { if (this.dome.mesh.visible) this.dome.set(0, 0, 0, 1, 0); return; }
    const ease = (a: number, b: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
    this.dome.set(s.x, s.y, s.z, 19, ease(0.1, 1.1) * (1 - ease(SPECIAL_SECONDS - 1.5, SPECIAL_SECONDS)));
    if (t < 4.1) {
      // ribbon of gold climbing around the house, tightening to a point where the heart will bloom
      const u = t / 4.1, a = t * 3.9 + 0.8, r = 13.5 * (1 - u * u * 0.93);
      this.p.set(s.x + Math.cos(a) * r, s.y + 1 + 26 * u ** 1.25, s.z + Math.sin(a) * r);
      this.ribbon.move(this.p, 0, 1.15);
      this.shed(this.p, dt, 110, 1.4);
    }
  }
  /** Loose stardust falling off a moving point. */
  shed(p: THREE.Vector3, dt: number, rate: number, jitter: number, tints: readonly Tint[] = GOLD) {
    let n = rate * dt * this.pool.density;
    n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
    while (n-- > 0) this.pool.emit(DUST, p.x + rand(-jitter, jitter) * 0.5, p.y + rand(-jitter, jitter) * 0.5, p.z + rand(-jitter, jitter) * 0.5, rand(-1, 1) * jitter, rand(-1, 0.6) * jitter, rand(-1, 1) * jitter, pick(tints));
  }

  update(dt: number, out: Beacons) {
    const now = this.clock.value, b = this.b;
    this.runShow(dt);
    b.ground = 1; b.beam = 0; b.alpha = 1;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i], u = (now - w.at) / w.life;
      if (u >= 1) { this.waves.splice(i, 1); continue; }
      if (u < 0) continue;
      b.x = w.x; b.y = w.y; b.z = w.z; b.r = w.r; b.tint = w.tint; b.phase = u; out.put(b);
    }
    b.ground = -1; b.tint = COLUMN; b.phase = 0;
    for (let i = this.columns.length - 1; i >= 0; i--) {
      const c = this.columns[i], u = (now - c.at) / c.life;
      if (u >= 1) { this.columns.splice(i, 1); continue; }
      if (u < 0) continue;
      b.x = c.x; b.y = c.y; b.z = c.z; b.beam = c.h * Math.min(1, u * 5); b.beamWidth = c.r; b.beamGain = c.gain * Math.min(1, u * 6) * Math.min(1, (1 - u) * 4); out.put(b);
    }
  }
}
const GOLD = [T.gold, T.gold, T.amber, T.cream] as const;
const STAR_POP: Style = { shape: Shape.Spark, size: [0.8, 1.2], life: [0.55, 0.8], drag: 5, twinkle: 0.2 };
