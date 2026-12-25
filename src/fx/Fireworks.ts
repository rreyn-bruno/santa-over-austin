import * as THREE from 'three';
import type { View } from './Bursts';
import { pick, rand, T, tint, type Tint } from './common';
import { CIRCLE, HEART, STAR5, YULE } from './outlines';
import { Shape, type Particles, type Style } from './Particles';

const TAIL: Style = { shape: Shape.Glow, size: [0.7, 1.1], life: [0.35, 0.8], gravity: -4, drag: 1.5, grow: 0.3, twinkle: 0.5 };
const HEADLIGHT: Style = { shape: Shape.Spark, size: [2.2, 2.6], life: [0.06, 0.08] };
const FLASH: Style = { shape: Shape.Glow, size: [26, 30], life: [0.3, 0.36] };
const PETAL: Style = { shape: Shape.Streak, size: [2.8, 3.6], life: [1.5, 2.1], gravity: -5, drag: 2.0, grow: 0.7 };
const EMBER: Style = { shape: Shape.Spark, size: [1.4, 2.0], life: [1.9, 2.7], gravity: -3.5, drag: 1.9, twinkle: 1 };
const FROND: Style = { shape: Shape.Streak, size: [2.8, 3.8], life: [2.5, 3.5], gravity: -9, drag: 1.15, grow: 0.8, twinkle: 0.3 };
const PEN: Style = { shape: Shape.Spark, size: [1.6, 2.1], life: [1.9, 2.5], gravity: -1.6, drag: 2.7, twinkle: 0.25 };

type Pattern = 'peony' | 'willow' | 'ring' | 'heart' | 'star' | 'texas';
const PROGRAMME: Pattern[] = ['peony', 'willow', 'texas', 'ring', 'peony', 'heart', 'willow', 'star'];
const WHITE = tint(0xffe9cf, 0.8), BLUE = tint(0x5f86d8, 1.1);
const PAIRS: readonly (readonly [Tint, Tint])[] = [[T.red, T.gold], [T.green, WHITE], [T.gold, T.red], [T.ice, WHITE], [T.orange, T.gold], [T.green, WHITE]];

interface Shell { on: boolean; t: number; rise: number; from: THREE.Vector3; to: THREE.Vector3; pattern: Pattern }

/** A gently paced display over the skyline: single shells with room to breathe, then a chord of three. */
export class Fireworks {
  on = false;
  onBurst: ((x: number, y: number, z: number) => void) | null = null;
  readonly centre = new THREE.Vector3();
  private shells: Shell[] = Array.from({ length: 8 }, () => ({ on: false, t: 0, rise: 1, from: new THREE.Vector3(), to: new THREE.Vector3(), pattern: 'peony' as Pattern }));
  private wait = 0; private count = 0; private side = 1;
  constructor(private pool: Particles, private view: View) {}

  start(centre: THREE.Vector3) { this.centre.copy(centre); if (!this.on) { this.wait = 0.2; this.count = 0; } this.on = true; }

  private launch(delay: number) {
    const s = this.shells.find((q) => !q.on);
    if (!s) return;
    const { right: r, up: u } = this.view, len = Math.hypot(u.x, u.z) || 1;
    const across = this.side * rand(8, 52), depth = rand(-26, 18);
    this.side = -this.side;
    s.on = true; s.t = -delay; s.rise = rand(1.15, 1.5); s.pattern = PROGRAMME[this.count++ % PROGRAMME.length];
    // lay shells out across the screen, not across the map
    s.to.set(this.centre.x + r.x * across + (u.x / len) * depth, this.centre.y + rand(48, 74), this.centre.z + r.z * across + (u.z / len) * depth);
    s.from.set(s.to.x + rand(-7, 7), this.centre.y, s.to.z + rand(-7, 7));
  }
  update(dt: number) {
    if (this.on && (this.wait -= dt) <= 0) {
      const chord = this.count > 0 && this.count % 7 === 5;
      this.launch(0);
      if (chord) { this.launch(0.22); this.launch(0.44); }
      this.wait = chord ? 2.3 : rand(0.75, 1.35);
    }
    for (const s of this.shells) {
      if (!s.on) continue;
      s.t += dt;
      if (s.t < 0) continue;
      const u = Math.min(1, s.t / s.rise), e = 1 - (1 - u) * (1 - u);
      const x = s.from.x + (s.to.x - s.from.x) * e + Math.sin(s.t * 14) * 0.25, y = s.from.y + (s.to.y - s.from.y) * e, z = s.from.z + (s.to.z - s.from.z) * e;
      this.pool.emit(HEADLIGHT, x, y, z, 0, 0, 0, T.cream);
      for (let i = this.pool.n(2); i > 0; i--) this.pool.emit(TAIL, x + rand(-0.2, 0.2), y - rand(0, 1.4), z, rand(-1.5, 1.5), rand(-6, 0), rand(-1.5, 1.5), T.amber);
      if (u >= 1) { s.on = false; this.explode(s.pattern, x, y, z); this.onBurst?.(x, y, z); }
    }
  }

  private sphere(s: Style, n: number, x: number, y: number, z: number, radius: number, rough: number, c: Tint, delay = 0) {
    const k = radius * s.drag!; n = this.pool.n(n);
    for (let i = 0; i < n; i++) { // evenly spread directions (golden spiral) so shells read as perfect globes
      const h = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - h * h), a = i * 2.39996, v = k * rand(1 - rough, 1);
      this.pool.emit(s, x, y, z, Math.cos(a) * q * v, h * v, Math.sin(a) * q * v, c, delay);
    }
  }
  private draw(o: readonly number[], x: number, y: number, z: number, size: number, c: Tint, tilt = 0, delay = 0) {
    const { right: r, up: u } = this.view, k = size * PEN.drag!, cs = Math.cos(tilt), sn = Math.sin(tilt);
    for (let i = 0; i < o.length; i += 2) {
      const a = (o[i] * cs - o[i + 1] * sn) * k, b = (o[i] * sn + o[i + 1] * cs) * k;
      this.pool.emit(PEN, x, y, z, r.x * a + u.x * b, r.y * a + u.y * b, r.z * a + u.z * b, c, delay);
    }
  }
  private explode(pattern: Pattern, x: number, y: number, z: number) {
    const [a, b] = pick(PAIRS), glow = (c: Tint): Tint => [c[0] * 0.3, c[1] * 0.3, c[2] * 0.3];
    if (pattern === 'peony') {
      this.sphere(PETAL, 150, x, y, z, 18, 0.1, a); this.sphere(PETAL, 60, x, y, z, 10, 0.12, b);
      this.sphere(EMBER, 50, x, y, z, 18, 0.45, b, 0.35); this.pool.emit(FLASH, x, y, z, 0, 0, 0, glow(a));
    } else if (pattern === 'willow') {
      this.sphere(FROND, 110, x, y, z, 19, 0.35, T.amber); this.sphere(EMBER, 60, x, y, z, 17, 0.6, T.gold, 0.5);
      this.pool.emit(FLASH, x, y, z, 0, 0, 0, glow(T.amber));
    } else if (pattern === 'ring') {
      const t = rand(-0.5, 0.5), flat = CIRCLE.map((v, i) => (i % 2 ? v * 0.42 : v));
      this.draw(flat, x, y, z, 19, a, t); this.sphere(PETAL, 64, x, y, z, 9, 0.1, b); this.pool.emit(FLASH, x, y, z, 0, 0, 0, glow(a));
    } else if (pattern === 'heart') {
      this.draw(HEART, x, y, z, 15, T.red); this.draw(HEART, x, y, z, 11.5, T.amber, 0, 0.08); this.pool.emit(FLASH, x, y, z, 0, 0, 0, glow(T.red));
    } else if (pattern === 'star') {
      this.draw(YULE, x, y, z, 16, T.gold); this.draw(YULE, x, y, z, 8, T.orange, 0, 0.06); this.sphere(EMBER, 36, x, y, z, 17, 0.5, T.cream, 0.4);
      this.pool.emit(FLASH, x, y, z, 0, 0, 0, glow(T.gold));
    } else { // the Lone Star, ringed like the state seal
      this.draw(STAR5, x, y, z, 13, WHITE); this.draw(STAR5, x, y, z, 9.5, T.red, 0, 0.06); this.draw(CIRCLE, x, y, z, 17.5, BLUE, 0, 0.12);
      this.pool.emit(FLASH, x, y, z, 0, 0, 0, glow(BLUE));
    }
  }
}
