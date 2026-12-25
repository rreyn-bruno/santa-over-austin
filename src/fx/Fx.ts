import * as THREE from 'three';
import type { Frame } from '../world/types';
import { Beacons, type Beacon } from './Beacons';
import { Bursts, type View } from './Bursts';
import { EMBERS, rand, T, tint, type Tint } from './common';
import { Dome } from './Dome';
import { Fireworks } from './Fireworks';
import { Drops, Gifts } from './Gifts';
import { Particles, Shape, type Style } from './Particles';
import { Ribbon } from './Ribbon';
import { Stars } from './Stars';

export type BurstKind = 'delivery' | 'special' | 'egg' | 'star' | 'finale';
export interface MarkerState { id: string; x: number; y: number; z: number; current: boolean; special: boolean }

interface Marker extends MarkerState { shown: number; cur: number; near: number; phase: number; wanted: boolean }

const STARDUST: Style = { shape: Shape.Spark, size: [0.35, 0.95], life: [0.9, 1.9], gravity: -2.2, drag: 1.3, twinkle: 0.95, sway: 0.25 };
const BIG_GLINT: Style = { shape: Shape.Spark, size: [1.1, 1.7], life: [0.6, 1.2], gravity: -1.6, drag: 1.4, twinkle: 0.6 };
/** Hearth sparks drifting up Cotton Street's light, and now and then a heart among them. */
const RISE: Style = { shape: Shape.Glow, size: [0.40, 0.8], life: [2.6, 3.8], gravity: 0.6, drag: 0.4, sway: 1.0, twinkle: 0.6, grow: 0.4 };
const LOVE: Style = { shape: Shape.Heart, size: [0.7, 1.0], life: [2.4, 3.2], gravity: 0.6, drag: 0.4, sway: 0.8 };
const GOLD_MIX = EMBERS, AURORA_MIX = [T.gold, T.cream, T.ice, T.amber, T.gold] as const;
const BEAM_GOLD: Tint = [1.0, 0.56, 0.22], BEAM_COOL: Tint = [0.46, 0.58, 0.80], SPECIAL_GOLD = tint(0xffb84e, 1.1);
const UP = new THREE.Vector3(0, 1, 0);
const ICON_H = 7;

/** Every particle, beam and sparkle in the game. One instance, added to the scene by the constructor. */
export class Fx {
  readonly root = new THREE.Group();
  /** Fired when a firework shell bursts, so audio can thump. */
  onFirework: ((x: number, y: number, z: number) => void) | null = null;

  private clock = { value: 0 };
  private view: View = { right: new THREE.Vector3(1, 0, 0), up: new THREE.Vector3(0, 1, 0) };
  private pool = new Particles(this.clock);
  private wake = new Ribbon(this.clock, 1.6, 0.85, 7);
  private magic = new Ribbon(this.clock, 2.7, 1.3, 7);
  private beacons = new Beacons(this.clock);
  private dome = new Dome(this.clock);
  private stars = new Stars(this.clock);
  private starAt: THREE.Vector3[] = [];
  private gifts = new Gifts();
  private bursts = new Bursts(this.pool, this.clock, this.view, this.magic, this.dome);
  private shells = new Fireworks(this.pool, this.view);
  private drops = new Drops(
    this.gifts,
    (p, special, dt) => this.bursts.shed(p, dt, special ? 130 : 80, 0.9, special ? AURORA_MIX : GOLD_MIX),
    (p, special) => this.bursts.puff(p.x, p.y, p.z, special ? 34 : 22, 13, special ? AURORA_MIX : GOLD_MIX),
  );
  private markers: Marker[] = []; private inRange: string | null = null;
  private aurora = 0; private lastTail = new THREE.Vector3(); private lastTrail = -10; private owed = 0; private loveIn = 0;
  private beacon: Beacon = { x: 0, y: 0, z: 0, r: 5, tint: BEAM_GOLD, beam: 60, beamGain: 1, beamWidth: 2, ground: 0, phase: 0, near: 0, special: 0, alpha: 1, icon: ICON_H };
  private mixed: [number, number, number] = [0, 0, 0];
  private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private s = new THREE.Vector3(); private c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    this.root.add(this.wake.mesh, this.magic.mesh, this.beacons.ground, this.beacons.beams, this.stars.mesh, this.dome.mesh, this.pool.points, ...this.gifts.meshes);
    this.shells.onBurst = (x, y, z) => this.onFirework?.(x, y, z);
    scene.add(this.root);
  }

  /** Call once per frame while Santa is flying. Streams stardust from `tail`; thicker and more colourful when boosting. */
  trail(tail: THREE.Vector3, vel: THREE.Vector3, boost: boolean, dt: number) {
    const now = this.clock.value, fresh = now - this.lastTrail > 0.25 || tail.distanceTo(this.lastTail) > 30, speed = vel.length();
    this.aurora += ((boost ? 1 : 0) - this.aurora) * (1 - Math.exp(-dt * 5));
    // hovering Santa trails a whisper; full stardust from cruising speed
    const flow = Math.min(1, 0.2 + speed / 26);
    // the ribbon sinks as it ages, so a standing sleigh would hang a stripe under itself: it needs real speed to show
    const go = Math.min(1, Math.max(0, (speed - 3) / 9));
    this.wake.move(tail, this.aurora, flow * go * go * (3 - 2 * go) * (1 + this.aurora * 0.15));
    if (!fresh) {
      this.owed += dt * this.pool.density * flow * (95 + 120 * this.aurora);
      const mix = this.aurora > 0.35 ? AURORA_MIX : GOLD_MIX, w = 0.6 + this.aurora * 1.1, k = 0.1;
      for (; this.owed >= 1; this.owed--) {
        const u = Math.random(), big = Math.random() < 0.12;
        this.pool.emit(big ? BIG_GLINT : STARDUST,
          this.lastTail.x + (tail.x - this.lastTail.x) * u + rand(-w, w), this.lastTail.y + (tail.y - this.lastTail.y) * u + rand(-w, w) * 0.6, this.lastTail.z + (tail.z - this.lastTail.z) * u + rand(-w, w),
          vel.x * k + rand(-1.6, 1.6), vel.y * k + rand(-1.4, 1), vel.z * k + rand(-1.6, 1.6), mix[(Math.random() * mix.length) | 0]);
      }
    }
    this.lastTail.copy(tail); this.lastTrail = now;
  }

  /** Wrapped present with a tiny parachute-free magical fall: arcs from -> to in ~1.1s, tumbling, trailing sparkles, then onLand(). */
  drop(from: THREE.Vector3, to: THREE.Vector3, special: boolean, onLand: () => void) { this.drops.add(from, to, special, onLand); }

  /** One-off celebration at a point. */
  burst(kind: BurstKind, at: THREE.Vector3) { this.bursts.play(kind, at); }

  /** Delivery destinations still to do. Beams of light, ground rings, bobbing gift icon. `current` is brightest; `special` is Cotton Street. */
  setMarkers(list: MarkerState[]) {
    for (const m of this.markers) m.wanted = false;
    for (const s of list) {
      let m = this.markers.find((k) => k.id === s.id);
      if (!m) { m = { ...s, shown: 0, cur: s.current ? 1 : 0, near: 0, phase: this.markers.length * 0.37, wanted: true }; this.markers.push(m); }
      m.x = s.x; m.y = s.y; m.z = s.z; m.current = s.current; m.special = s.special; m.wanted = true;
    }
  }
  /** Highlights the marker Santa is in range of (or null). */
  setInRange(id: string | null) { this.inRange = id; }

  /** Floating collectible stars. Returns nothing; hide each by index when collected. */
  setStars(points: THREE.Vector3[]) { this.starAt = points.map((p) => p.clone()); this.stars.set(this.starAt); }
  collectStar(i: number) {
    if (this.stars.collect(i)) this.bursts.puff(this.starAt[i].x, this.starAt[i].y, this.starAt[i].z, 10, 8, GOLD_MIX);
  }

  /** Fireworks over the skyline (ending). centre = world point to scatter around. */
  fireworks(on: boolean, centre?: THREE.Vector3) { if (on) this.shells.start(centre ?? this.shells.centre); else this.shells.on = false; }

  update(f: Frame) {
    const dt = Math.min(f.dt, 0.1);
    this.clock.value += dt;
    this.pool.density = f.low ? 0.55 : 1;
    const m = f.camera.matrixWorld.elements;
    this.view.right.set(m[0], m[1], m[2]); this.view.up.set(m[4], m[5], m[6]);
    this.gifts.begin(); this.beacons.begin();
    this.updateMarkers(f, dt);
    this.bursts.update(dt, this.beacons);
    this.drops.update(dt);
    this.shells.update(dt);
    this.gifts.end(); this.beacons.end();
    this.wake.update(); this.magic.update();
    this.pool.flush();
  }

  private updateMarkers(f: Frame, dt: number) {
    const b = this.beacon, t = this.clock.value, slow = 1 - Math.exp(-dt * 4), quick = 1 - Math.exp(-dt * 9);
    let love = false;
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const k = this.markers[i];
      k.shown += ((k.wanted ? 1 : 0) - k.shown) * slow;
      if (!k.wanted && k.shown < 0.01) { this.markers.splice(i, 1); continue; }
      k.cur += ((k.current ? 1 : 0) - k.cur) * slow;
      k.near += ((k.wanted && this.inRange === k.id ? 1 : 0) - k.near) * quick;
      const hot = Math.max(k.cur, k.near), over = 1 - 0.6 * Math.max(0, 1 - Math.hypot(f.sleigh.x - k.x, f.sleigh.z - k.z) / 30); // step back when Santa is in the beam
      b.x = k.x; b.y = k.y; b.z = k.z; b.r = (4.2 + 0.8 * hot) * (1.35 - 0.35 * k.shown);
      { const w = Math.min(1, hot * 1.4), m = this.mixed; for (let j = 0; j < 3; j++) m[j] = BEAM_COOL[j] + (BEAM_GOLD[j] - BEAM_COOL[j]) * w; }
      b.tint = k.special ? SPECIAL_GOLD : this.mixed;
      b.beam = 52 + 26 * k.cur; b.beamGain = (k.special ? 0.44 : 0.17 + 0.33 * k.cur) * over; b.beamWidth = (1.5 + 1.1 * k.cur + (k.special ? 0.7 : 0)) * k.shown;
      b.phase = k.cur; b.near = k.near; b.special = k.special ? 1 : 0; b.alpha = k.shown;
      const y = ICON_H + Math.sin(t * 1.9 + k.phase * 6) * 0.55; b.icon = y;
      this.beacons.put(b);
      { const e = 0.60 + 0.45 * hot; this.gifts.ring(k.special, k.x, k.y + 0.06, k.z, b.r * (1 + 0.16 * k.near) * k.shown + 0.001, this.c.setRGB(e, e, e + (1 - hot) * 0.12)); }
      const size = (2.1 + 0.8 * hot + (k.special ? 0.5 : 0)) * k.shown, g = 0.88 + 0.22 * hot;
      this.p.set(k.x, k.y + y, k.z); this.q.setFromAxisAngle(UP, t * 0.6 + k.phase * 9); this.s.setScalar(size);
      this.gifts.put(k.special, this.p, this.q, this.s, k.special ? this.c.setRGB(1.1, 1.1, 1.1) : this.c.setRGB(g, g * 0.98, g + (1 - hot) * 0.12));
      if (k.special && k.wanted) { love = true; this.lure(k, dt); }
    }
    if (!love) this.loveIn = 0;
  }
  /** Sparks floating up Cotton Street's beam while it waits. */
  private lure(k: Marker, dt: number) {
    if ((this.loveIn -= dt) > 0) return;
    this.loveIn = 0.16;
    const a = Math.random() * 6.283, r = rand(1.5, 4), heart = Math.random() < 0.10;
    this.pool.emit(heart ? LOVE : RISE, k.x + Math.cos(a) * r, k.y + 0.5, k.z + Math.sin(a) * r, 0, rand(5, 8), 0, heart || Math.random() < 0.25 ? T.red : Math.random() < 0.6 ? T.gold : T.amber);
  }
}
