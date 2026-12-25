import * as THREE from 'three';
import { Builder } from '../kit/Builder';
import { bendPoint } from '../kit/shaders';
import { C, WARM_BULBS } from '../core/palette';
import { Dog, type DogKind } from '../world/places/dogs';

/** Seats along the ledge, from the outer corner inwards. Local +z looks away from the player, so +x is screen left. */
const SEATS: { kind: DogKind; x: number; yaw: number }[] = [{ kind: 'golden', x: 0, yaw: -0.16 }, { kind: 'boston', x: -2.05, yaw: 0.1 }, { kind: 'black', x: -4.2, yaw: 0.2 }];
const GLANCE = 7; // seconds between glances back at the player
const P = new THREE.Vector3(), Q = new THREE.Vector3();

/**
 * Start screen only: the three dogs of Cotton Street on a snowy rooftop in the near corner, backs to us, watching Santa
 * fly past. They are placed against the frame rather than the map, so every screen shape shows them.
 */
export class TitleDogs {
  readonly group = new THREE.Group();
  private dogs: Dog[];
  private row = 0; private rowAt = -1;

  constructor(private ui: HTMLElement) {
    this.dogs = SEATS.map((s) => new Dog(s.kind, 0));
    const b = new Builder(), left = 2.2, right = -60, mid = (left + right) / 2, len = left - right;
    b.box(len, 16, 2.6, 0x5a3a30, { x: mid, y: -16.75, snow: 0, mat: 'brick' });
    b.box(len + 0.5, 0.42, 3.1, 0x7b746c, { x: mid, y: -0.75, snow: 0, mat: 'stone' });
    b.box(len + 0.3, 0.3, 2.9, C.snow, { x: mid, y: -0.33, snow: 1 });
    b.lights([left + 0.2, -0.62, -1.62], [-46, -0.62, -1.62], WARM_BULBS, { gap: 1.05, sag: 0, size: 0.34, twinkle: 0.4 });
    // a lantern at the far end, so the black dog has some light to sit against
    b.box(0.62, 0.12, 0.62, 0x1b1a1e, { x: -6.5, y: -0.08, snow: 0, mat: 'metal' }).box(0.44, 0.72, 0.44, 0xffb45e, { x: -6.5, y: 0.04, glow: 0.62, flicker: 0.6, snow: 0 }).cone(0.42, 0.34, 4, 0x1b1a1e, { x: -6.5, y: 0.76, ry: Math.PI / 4, snow: 0.6, mat: 'metal' });
    b.halo(-6.5, 0.5, 0, 0xffa452, 7, 0.36);
    this.group.add(b.build({ actor: true, castShadow: false }));
    this.dogs.forEach((d, i) => { d.x = SEATS[i].x; d.yaw = SEATS[i].yaw; d.act = 'sit'; d.snap(); this.group.add(d.group, d.shadow); });
    this.group.traverse((o) => { o.frustumCulled = false; o.castShadow = false; });
  }

  /** Call after the camera has been placed for this frame. */
  update(dt: number, t: number, cam: THREE.PerspectiveCamera, santa: THREE.Vector3) {
    const g = this.group; if (!g.visible) return;
    const tall = innerWidth < innerHeight, half = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), D = tall ? 62 : innerHeight < 480 ? 34 : 45;
    if (t > this.rowAt || t < this.rowAt - 1) { // on phones held upright they sit just above the Start button
      this.rowAt = t + 0.4;
      const r = tall ? this.ui.querySelector('.title .js-start')?.getBoundingClientRect() : null;
      this.row = r && r.height ? 1 - (2 * (r.top - 16)) / innerHeight : -0.85;
    }
    const nx = tall ? 0.22 : 0.62;
    g.position.set(nx * half * cam.aspect * D, this.row * half * D, -D).applyMatrix4(cam.matrixWorld);
    P.copy(g.position); g.position.y += g.position.y - bendPoint(P).y; // cancel the curved world's drop
    cam.getWorldDirection(Q); g.rotation.y = Math.atan2(Q.x, Q.z); g.updateMatrixWorld();

    g.worldToLocal(Q.copy(santa));
    const turn = Math.floor(t / GLANCE), into = t - turn * GLANCE, who = turn % 3;
    this.dogs.forEach((d, i) => {
      const peek = turn > 0 && i === who && into < 2.1, side = i === 0 ? -1 : 1;
      d.look = d.look ?? new THREE.Vector3();
      if (peek) d.look.set(d.x + side * 7, 2.6, -5.5); else d.look.copy(Q);
      d.yaw += (SEATS[i].yaw + (peek ? side * 0.55 : 0) - d.yaw) * (1 - Math.exp(-dt * 5));
      d.tilt = peek ? side * 0.22 : 0; d.tongueOut = i === 0 || peek ? 1 : 0; d.wag = peek ? 1 : 0.35 + 0.25 * Math.sin(t * 0.7 + i * 2);
      d.update(dt, t);
    });
  }
}
