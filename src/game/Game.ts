import * as THREE from 'three';
import { Audio } from '../audio/Audio';
import { bus } from '../core/bus';
import { clamp, damp, dampAngle, makeRng } from '../core/rng';
import { Engine } from '../engine/Engine';
import { Fx } from '../fx/Fx';
import { Snowfall } from '../fx/Snowfall';
import { bendPoint, patchMaterial, shared } from '../kit/shaders';
import { Ui } from '../ui/Ui';
import type { HudState, MapState } from '../ui/types';
import { HeightField } from '../world/HeightField';
import { BRIDGE_DECK_Y, CAMERA_YAW, DELIVERIES, EGGS, type Delivery, type DeliveryId, type EggId } from '../world/layout';
import type { Frame, WorldCtx } from '../world/types';
import { CameraRig, type Shot } from './CameraRig';
import { CRUISE, Flight } from './Flight';
import { Input } from './Input';
import { save, store } from './save';
import { TitleDogs } from './TitleDogs';
import { Sleigh } from './Sleigh';

type Mode = 'title' | 'play' | 'special' | 'ending';

const REACH = 17; // how close (on the map) counts as "over" a destination
const COTTON = DELIVERIES[DELIVERIES.length - 1];
const START = { x: 14, z: 326, heading: 0.15 };
const EGG_POINTS = 250, STAR_POINTS = 25;
const V = new THREE.Vector3();

/** Owns the night: modes, deliveries, scoring, camera direction and wiring between systems. */
export class Game {
  private mode: Mode = 'title';
  private paused = false;
  private modeT = 0; private t = 0; private playT = 0;
  private score = 0; private sinceLast = 0; private streak = 0; private lastStar = -99;
  private done = new Set<DeliveryId>(); private falling = new Set<DeliveryId>(); private found = new Set<EggId>();
  private stars: { p: THREE.Vector3; got: boolean }[] = [];
  private inRange: Delivery | null = null;
  private hinted = -99;
  private calm: boolean = matchMedia('(prefers-reduced-motion: reduce)').matches;

  private field: HeightField;
  private flight: Flight;
  private sleigh = new Sleigh();
  private fx: Fx; private snow: Snowfall; private rig: CameraRig;
  private ui: Ui; private input: Input; private audio = new Audio();
  private shadow: THREE.Mesh;
  private shot: Shot = { target: new THREE.Vector3(), dist: 95, pitch: 0.54, yaw: CAMERA_YAW, fov: 42 };
  private lead = new THREE.Vector3();
  private frame: Frame;
  private hud: HudState; private mapState: MapState;

  constructor(private engine: Engine, private world: WorldCtx, uiRoot: HTMLElement) {
    this.field = new HeightField(world.solids);
    this.flight = new Flight(this.field);
    this.rig = new CameraRig(engine.camera);
    this.fx = new Fx(engine.scene);
    this.snow = new Snowfall(engine.scene);
    engine.scene.add(world.root, this.sleigh.group);

    // soft shadow that tells you exactly where Santa is over the ground
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d')!, gr = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(3,7,18,0.58)'); gr.addColorStop(0.45, 'rgba(3,7,18,0.30)'); gr.addColorStop(1, 'rgba(3,7,18,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(7, 17).rotateX(-Math.PI / 2),
      patchMaterial(new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), { cut: false, key: 'blob' }),
    );
    this.shadow.renderOrder = 3; this.shadow.frustumCulled = false;
    engine.scene.add(this.shadow);

    this.ui = new Ui(uiRoot, {
      start: () => this.start(), pause: () => this.pause(true), resume: () => this.pause(false),
      restart: () => this.start(),
      toggleSound: () => this.sound(!save.sound), deliver: () => this.deliver(),
    });
    this.titleDogs = new TitleDogs(uiRoot); engine.scene.add(this.titleDogs.group);
    this.input = new Input(this.ui.touch);
    this.input.onDeliver = () => this.deliver();
    this.input.onEscape = () => { if (this.mode === 'play') this.pause(!this.paused); };
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'play') this.pause(true);
      this.audio.suspend(document.hidden);
    });
    addEventListener('pointerdown', () => this.audio.unlock(), { once: true });
    addEventListener('keydown', () => this.audio.unlock(), { once: true });
    this.fx.onFirework = () => this.audio.firework();
    this.ui.setSound(save.sound); this.audio.setEnabled(save.sound);

    this.frame = { t: 0, dt: 0, sleigh: this.flight.pos, vel: this.flight.vel, camera: engine.camera, low: engine.quality === 0 };
    this.hud = { delivered: 0, total: DELIVERIES.length, score: 0, magic: 1, dest: null, blocks: 0, dir: 0, screen: null, ready: false, eggs: 0, eggsTotal: EGGS.length };
    this.mapState = {
      x: 0, z: 0, heading: 0,
      stops: DELIVERIES.map((d) => ({ id: d.id, x: d.x, z: d.z, done: false, current: false, special: d === COTTON, locked: d === COTTON })),
      eggs: EGGS.map((e) => ({ id: e.id, x: e.x, z: e.z, found: false })),
    };
    this.layStars();
    this.title();
  }

  /** Trails of stars that arc from each stop to the next: a reward, and a gentle guide. */
  private layStars() {
    const rng = makeRng(1225);
    let ax = START.x, az = START.z;
    for (const d of DELIVERIES) {
      const dx = d.x - ax, dz = d.z - az, len = Math.hypot(dx, dz), n = clamp(Math.round(len / 32), 1, 7), bow = rng.range(-0.16, 0.16) * len;
      for (let i = 1; i <= n; i++) {
        const t = i / (n + 1), side = Math.sin(t * Math.PI) * bow, x = ax + dx * t - (dz / len) * side, z = az + dz * t + (dx / len) * side;
        this.stars.push({ p: new THREE.Vector3(x, this.flight.floor(x, z), z), got: false });
      }
      ax = d.x; az = d.z;
    }
  }

  /* ---------------- modes ---------------- */
  private enter(m: Mode) { this.mode = m; this.modeT = 0; this.input.clear(); this.input.enabled = m === 'play'; }

  private title() {
    this.titleDogs.group.visible = true;
    this.paused = false; this.ui.showPause(false); this.ui.cinematic(false); this.ui.special(false);
    bus.emit('reset', undefined);
    this.fx.fireworks(false); this.fx.setMarkers([]); this.fx.setStars([]);
    this.enter('title');
    this.ui.showTitle(save.best);
    this.sleigh.wave(true);
    this.rig.cut(this.wide(0));
    this.flight.reset(40, 150, -0.9); this.flight.pos.y = 41;
    this.audio.scene('title');
  }

  private start() {
    this.audio.unlock();
    this.paused = false; this.ui.showPause(false); this.ui.cinematic(false); this.ui.special(false);
    bus.emit('reset', undefined);
    this.fx.fireworks(false);
    this.done.clear(); this.falling.clear(); this.found.clear();
    this.score = 0; this.streak = 0; this.sinceLast = 0; this.playT = 0; this.lastStar = -99; this.inRange = null;
    this.stars.forEach((s) => (s.got = false));
    this.fx.setStars(this.stars.map((s) => s.p));
    this.flight.reset(START.x, START.z, START.heading);
    this.flight.speed = CRUISE;
    this.sleigh.wave(false); this.titleDogs.group.visible = false;
    this.enter('play');
    this.lead.set(0, 0, 0);
    // open wide on the skyline and swoop down to Santa
    this.rig.cut({ target: V.set(0, 30, 250).clone(), dist: 190, pitch: 0.3, yaw: CAMERA_YAW, fov: 42 });
    this.engine.fade = 1; this.fadeV = 1;
    this.refreshMarkers();
    this.ui.showHud();
    this.audio.scene('play');
    bus.emit('start', undefined);
  }

  private pause(on: boolean) {
    if (this.mode !== 'play' || this.paused === on) return;
    this.paused = on; this.input.clear();
    this.input.enabled = !on;
    this.ui.showPause(on); this.audio.pause(on);
  }
  private sound(on: boolean) { save.sound = on; store(); this.audio.unlock(); this.audio.setEnabled(on); this.ui.setSound(on); }

  /* ---------------- deliveries ---------------- */
  private get current(): Delivery | null { return DELIVERIES.find((d) => !this.done.has(d.id) && !this.falling.has(d.id)) ?? null; }
  private unlocked(d: Delivery) { return d !== COTTON || this.done.size >= DELIVERIES.length - 1; }

  private refreshMarkers() {
    const cur = this.current;
    this.fx.setMarkers(DELIVERIES.filter((d) => !this.done.has(d.id) && !this.falling.has(d.id) && this.unlocked(d))
      .map((d) => ({ id: d.id, x: d.x, y: d.y, z: d.z, current: d === cur, special: d === COTTON })));
    for (const s of this.mapState.stops) {
      const d = DELIVERIES.find((q) => q.id === s.id)!;
      s.done = this.done.has(s.id) || this.falling.has(s.id); s.current = d === cur; s.locked = !this.unlocked(d);
    }
  }

  private deliver() {
    if (this.mode !== 'play' || this.paused) return;
    const d = this.inRange;
    if (!d) {
      if (this.t - this.hinted > 2.5) {
        this.hinted = this.t;
        const near = Math.hypot(this.flight.pos.x - COTTON.x, this.flight.pos.z - COTTON.z) < REACH * 1.6;
        this.ui.toast(near && !this.unlocked(COTTON) ? 'Saving the best stop for last.' : 'Fly over a glowing marker, then drop.');
      }
      return;
    }
    const special = d === COTTON;
    this.falling.add(d.id); this.inRange = null; this.fx.setInRange(null);
    this.refreshMarkers();
    this.sleigh.toss(); this.audio.drop(special);
    bus.emit('drop', { id: d.id });
    const to = new THREE.Vector3(d.x, d.y, d.z);
    if (special) { this.enter('special'); this.ui.cinematic(true); this.audio.scene('special'); }
    this.fx.drop(V.copy(this.flight.pos).setY(this.flight.pos.y - 1).clone(), to, special, () => this.landed(d, to));
  }

  private landed(d: Delivery, at: THREE.Vector3) {
    if (!this.falling.delete(d.id)) return; // the player restarted while it was in the air
    this.done.add(d.id);
    const special = d === COTTON;
    const quick = Math.round(500 * clamp(1 - (this.sinceLast - 9) / 30, 0, 1) / 10) * 10;
    const points = special ? 1225 : 500 + quick;
    this.sinceLast = 0; this.score += points;
    this.fx.burst(special ? 'special' : 'delivery', at);
    this.glow(at, special ? 60 : 75);
    this.audio.delivered(special);
    bus.emit('delivered', { id: d.id, x: at.x, y: at.y, z: at.z, points, special });
    if (special) this.ui.special(true); else this.ui.toast(d.toast, points);
    this.refreshMarkers();
    if (!special && this.done.size === DELIVERIES.length - 1) setTimeout(() => { if (this.mode === 'play') this.ui.toast('One present left, and it is a special one.'); }, 2600);
  }

  /* ---------------- frame ---------------- */
  private fadeV = 1; private burstI = 0;
  private glow(at: THREE.Vector3, power: number) { this.engine.burst.position.set(at.x, at.y + 9, at.z); this.burstI = power; }

  /** draw = false advances the simulation without rendering (used by the fast-forward test mode). */
  update(dt: number, draw = true) {
    if (this.paused) { if (draw) this.engine.render(this.focus, dt); return; }
    this.t += dt; this.modeT += dt;
    shared.uTime.value = this.t;
    switch (this.mode) {
      case 'title': this.cruise(dt); break;
      case 'play': this.fly(dt); break;
      case 'special': this.cottonStreet(dt); break;
      case 'ending': this.ending(dt); break;
    }
    // wide shots see further before the haze closes in
    const far = this.mode === 'title' || this.mode === 'ending' ? 1 : 0;
    shared.uFogRange.value.set(damp(shared.uFogRange.value.x, 170 + far * 90, 2, dt), damp(shared.uFogRange.value.y, 430 + far * 170, 2, dt));

    const f = this.flight, s = this.sleigh, fr = this.frame;
    s.group.position.copy(f.pos); s.group.rotation.y = f.heading;
    s.update({ t: this.t, dt, speed: f.speed / CRUISE, turn: f.turn, climb: f.climb, boost: f.boosting });
    this.fx.trail(s.tail, f.vel, f.boosting, dt);

    const top = this.field.top(f.pos.x, f.pos.z), onBridge = Math.abs(f.pos.x) < 9 && f.pos.z > 100 && f.pos.z < 180;
    this.shadow.position.set(f.pos.x, Math.max(top, onBridge ? BRIDGE_DECK_Y : 0) + 0.25, f.pos.z);
    this.shadow.rotation.y = f.heading;
    this.shadow.visible = this.mode === 'play' || this.mode === 'special';

    const { lantern, burst } = this.engine;
    lantern.position.set(f.pos.x, f.pos.y - 3, f.pos.z); lantern.intensity = this.mode === 'title' ? 40 : f.boosting ? 85 : 52;
    this.burstI = damp(this.burstI, 0, this.mode === 'special' ? 0.45 : 1.6, dt); burst.intensity = this.burstI;
    this.engine.flash = this.calm ? 0 : clamp(this.burstI / 900, 0, 0.08);
    this.fadeV = damp(this.fadeV, this.fadeTo, 3.2, dt); this.engine.fade = this.fadeV < 0.004 ? 0 : this.fadeV;

    this.rig.apply();
    shared.uFocus.value.copy(this.focus);
    // the see-through tunnel wants the sleigh in view space
    shared.uCut.value.copy(bendPoint(V.copy(f.pos))).applyMatrix4(this.engine.camera.matrixWorldInverse);
    shared.uCutRadius.value = this.mode === 'play' ? 10 : 0;

    this.titleDogs.update(dt, this.t, this.engine.camera, f.pos);
    fr.t = this.t; fr.dt = dt; fr.low = this.engine.quality === 0;
    this.world.update(fr);
    this.fx.update(fr);
    this.snow.update(fr, this.rig.now.target);
    const dog = Math.hypot(f.pos.x - COTTON.x, f.pos.z - COTTON.z);
    this.audio.update(dt, f.speed / CRUISE, f.boosting, this.mode === 'play' || this.mode === 'special' ? dog : 999);
    if (this.mode === 'play') this.updateHud();
    if (draw) this.engine.render(this.focus, dt);
  }
  private fadeTo = 0;
  private titleDogs: TitleDogs;
  private focus = new THREE.Vector3();

  /** Portrait phones need more distance to see enough of the city either side. */
  private get narrow() { return clamp((1.25 - this.engine.camera.aspect) / 0.8, 0, 1); }

  private fly(dt: number) {
    const f = this.flight, inp = this.input;
    this.playT += dt; this.sinceLast += dt; this.fadeTo = 0;
    inp.poll();
    // glide straight ahead for a moment at the start so the opening swoop reads
    const intro = this.modeT < 1.4 && !inp.x && !inp.y;
    const was = f.boosting, hadEdge = f.edge;
    f.update(intro ? 0 : inp.x, intro ? 0.8 : inp.y, inp.boost, dt);
    if (f.boosting !== was) { bus.emit('boost', { on: f.boosting }); if (f.boosting) this.audio.whoosh(); }
    if (f.edge && !hadEdge && this.t - this.hinted > 6) { this.hinted = this.t; this.ui.toast('That way lies Round Rock. Back to Austin!'); }

    // stars
    this.stars.forEach((s, i) => {
      if (s.got || Math.abs(s.p.x - f.pos.x) > 6 || Math.abs(s.p.z - f.pos.z) > 6) return;
      s.got = true; this.fx.collectStar(i);
      this.streak = this.t - this.lastStar < 4 ? this.streak + 1 : 1; this.lastStar = this.t;
      const points = STAR_POINTS * Math.min(8, this.streak);
      this.score += points; f.magic = Math.min(1, f.magic + 0.18);
      this.audio.star(this.streak);
      bus.emit('star', { x: s.p.x, y: s.p.y, z: s.p.z, points, streak: this.streak });
    });
    // easter eggs
    for (const e of EGGS) if (!this.found.has(e.id) && Math.hypot(e.x - f.pos.x, e.z - f.pos.z) < e.r) {
      this.found.add(e.id); this.score += EGG_POINTS;
      this.mapState.eggs.find((m) => m.id === e.id)!.found = true;
      this.fx.burst('egg', V.set(e.x, 9, e.z).clone()); this.audio.egg();
      this.ui.egg(e.name, e.line, this.found.size, EGGS.length);
      bus.emit('egg', { id: e.id, x: e.x, y: 9, z: e.z, points: EGG_POINTS });
    }
    // destination in reach?
    let best: Delivery | null = null, bd = REACH;
    for (const d of DELIVERIES) {
      if (this.done.has(d.id) || this.falling.has(d.id) || !this.unlocked(d)) continue;
      const q = Math.hypot(d.x - f.pos.x, d.z - f.pos.z);
      if (q < bd) { bd = q; best = d; }
    }
    if (best !== this.inRange) { this.inRange = best; this.fx.setInRange(best?.id ?? null); if (best) this.audio.ready(); }

    // camera: lead the motion a little, pull back with speed and height
    const n = this.narrow, high = clamp((f.pos.y - 20) / 50, 0, 1), k = f.speed / CRUISE;
    this.lead.x = damp(this.lead.x, f.vel.x * 0.55, 1.8, dt); this.lead.z = damp(this.lead.z, f.vel.z * 0.55, 1.8, dt);
    const s = this.shot;
    s.target.set(f.pos.x + this.lead.x * (1 - n * 0.6), f.pos.y - 3 - high * 6, f.pos.z + this.lead.z);
    s.dist = 66 + k * 7 + high * 14 + n * 30; s.pitch = 0.535 + high * 0.05; s.yaw = CAMERA_YAW; s.fov = 42 + n * 10 + (f.boosting ? 3 : 0);
    const open = clamp(this.modeT / 3, 0, 1);
    this.rig.ease(s, 1.2 + open * 4.3, 1.1 + open * 0.9, dt);
    this.focus.set(f.pos.x, 0, f.pos.z);
  }

  /** Cotton Street: Santa circles while the camera drops in close on the house and the dogs. */
  private cottonStreet(dt: number) {
    const t = this.modeT, a = t * 0.42 + 2.5, n = this.narrow;
    // a slow circle behind and above the house, so Santa crosses the top of the frame
    const px = COTTON.x - 10 + Math.cos(a) * 20, pz = COTTON.z - 22 + Math.sin(a) * 12;
    this.autopilot(px, 21 + Math.sin(t * 0.8) * 1.2, pz, 17, dt);
    const s = this.shot, pull = clamp((t - 8.5) / 4, 0, 1);
    s.target.set(COTTON.x - 3.5, 8.6 - n * 3 + pull * 6, COTTON.z - 6); // leaves room for the banner above the roof
    s.dist = (44 + pull * 46) * (1 + n * 0.5); s.pitch = 0.33; s.yaw = CAMERA_YAW + Math.sin(t * 0.22) * 0.1; s.fov = 40 + n * 12;
    this.rig.ease(s, 1.9, 1.5, dt);
    this.focus.set(COTTON.x, 0, COTTON.z);
    if (t > 10.2) this.ui.special(false);
    this.fadeTo = t > 11.2 ? 1 : 0;
    if (t > 12.6) this.finale();
  }

  private finale() {
    this.enter('ending');
    this.fx.setMarkers([]); this.fx.setStars([]);
    this.flight.pos.set(20, 41, 165); this.flight.heading = -1.1; this.flight.speed = CRUISE;
    this.sleigh.wave(true);
    this.rig.cut(this.wide(0));
    this.fx.fireworks(true, new THREE.Vector3(6, 22, 0));
    this.audio.scene('ending');
    bus.emit('finale', undefined);
    const isBest = this.score > save.best;
    if (isBest) { save.best = this.score; store(); }
    this.endShown = false; this.endBest = isBest;
  }
  private endShown = false; private endBest = false;

  /** Skyline from over the lake, looking north up Congress to the Capitol. */
  private wide(t: number): Shot {
    const n = this.narrow;
    return { target: new THREE.Vector3(-14 + Math.sin(t * 0.05) * 14, 30 + n * 6, 62), dist: 178 + n * 60, pitch: 0.2, yaw: CAMERA_YAW * 0.55 + Math.sin(t * 0.045) * 0.16, fov: 42 + n * 14 };
  }
  /** Chase a moving point with believable banking. */
  private autopilot(x: number, y: number, z: number, max: number, dt: number) {
    const f = this.flight, dx = x - f.pos.x, dz = z - f.pos.z, d = Math.hypot(dx, dz), prev = f.heading;
    if (d > 0.5) f.heading = dampAngle(f.heading, Math.atan2(-dx, -dz), 2.4, dt);
    const dh = Math.atan2(Math.sin(f.heading - prev), Math.cos(f.heading - prev));
    f.turn = damp(f.turn, dh / Math.max(dt, 1e-4), 6, dt);
    f.speed = damp(f.speed, clamp(d * 1.4, 9, max), 2, dt);
    f.vel.set(-Math.sin(f.heading) * f.speed, 0, -Math.cos(f.heading) * f.speed);
    f.pos.addScaledVector(f.vel, dt);
    const y0 = f.pos.y; f.pos.y = damp(f.pos.y, y, 1.6, dt); f.climb = damp(f.climb, (f.pos.y - y0) / Math.max(dt, 1e-4), 5, dt);
    f.boosting = false;
  }
  /** sink lowers the aim point, lifting the scene clear of the score card on phones. */
  private cruise(dt: number, sink = 0) {
    const a = (this.modeT + 2) * 0.24; // lazy figure-eight over the lake
    const cx = 36 - this.narrow * 24; // the title and results sit on the left, so Santa plays on the right
    this.autopilot(cx + Math.sin(a) * (24 - this.narrow * 10), 41 + Math.sin(a * 1.7) * 4, 128 + Math.sin(a * 2) * 16, 17, dt);
    const shot = this.wide(this.modeT); shot.target.y -= sink;
    this.rig.ease(shot, 1, 1, dt);
    this.focus.copy(this.rig.now.target).setY(0);
  }
  private ending(dt: number) {
    this.fadeTo = 0;
    this.cruise(dt, this.narrow * 34);
    if (this.modeT > 2.6 && !this.endShown) {
      this.endShown = true;
      this.ui.showEnding({
        score: this.score, best: save.best, isBest: this.endBest, delivered: this.done.size, total: DELIVERIES.length, seconds: this.playT,
        eggs: [...this.found], eggsTotal: EGGS.length, stars: this.stars.filter((s) => s.got).length, starsTotal: this.stars.length,
      });
    }
  }
  private updateHud() {
    const h = this.hud, f = this.flight, d = this.inRange ?? this.current;
    h.delivered = this.done.size; h.score = this.score; h.magic = f.magic; h.eggs = this.found.size; h.ready = !!this.inRange;
    h.dest = d;
    if (d) {
      h.blocks = Math.max(1, Math.round(Math.hypot(d.x - f.pos.x, d.z - f.pos.z) / 14));
      const w = innerWidth, ht = innerHeight;
      bendPoint(V.set(d.x, d.y + 9, d.z)).project(this.engine.camera);
      const sx = (V.x * 0.5 + 0.5) * w, sy = (0.5 - V.y * 0.5) * ht, visible = V.z < 1 && sx > 30 && sx < w - 30 && sy > 70 && sy < ht - 40;
      h.screen = visible ? { x: sx, y: sy } : null;
      // direction on screen comes from the ground plane, so it stays right even for points behind the camera
      const dx = d.x - f.pos.x, dz = d.z - f.pos.z, s = Math.sin(CAMERA_YAW), c = Math.cos(CAMERA_YAW);
      h.dir = Math.atan2(dx * c - dz * s, -(dx * s + dz * c));
    }
    this.ui.hud(h);
    const m = this.mapState; m.x = f.pos.x; m.z = f.pos.z; m.heading = f.heading;
    this.ui.map(m);
  }
}
