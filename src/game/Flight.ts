import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../core/rng';
import { BOUNDS, CAMERA_YAW } from '../world/layout';
import type { HeightField } from '../world/HeightField';

export const CRUISE = 17.5, BOOST = 32, BASE_Y = 16;

/** Forgiving arcade flight: steer where you want to go, and the sleigh sweeps round and climbs over anything in the way. */
export class Flight {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  heading = 0; speed = 0; turn = 0; climb = 0;
  magic = 1; boosting = false;
  /** True while being nudged back from the edge of the map. */
  edge = false;
  private spent = false;

  constructor(private field: HeightField) {}
  reset(x: number, z: number, heading: number) {
    this.pos.set(x, this.floor(x, z), z); this.vel.set(0, 0, 0);
    this.heading = heading; this.speed = 0; this.turn = 0; this.climb = 0; this.magic = 1; this.boosting = false; this.spent = false;
  }
  floor(x: number, z: number) { return Math.max(BASE_Y, this.field.glide(x, z) + 7); }

  /** ix, iy = screen-space stick. */
  update(ix: number, iy: number, boost: boolean, dt: number) {
    const s = Math.sin(CAMERA_YAW), c = Math.cos(CAMERA_YAW), mag = Math.min(1, Math.hypot(ix, iy));
    let dx = c * ix - s * iy, dz = -s * ix - c * iy;
    // edge of the map: the wind gently turns Santa around
    const over = Math.max(BOUNDS.minX - this.pos.x, this.pos.x - BOUNDS.maxX, BOUNDS.minZ - this.pos.z, this.pos.z - BOUNDS.maxZ);
    this.edge = over > 0;
    if (over > 0) {
      const k = clamp(over / 14, 0, 1.6), cx = clamp(this.pos.x, BOUNDS.minX + 30, BOUNDS.maxX - 30) - this.pos.x, cz = clamp(this.pos.z, BOUNDS.minZ + 30, BOUNDS.maxZ - 30) - this.pos.z, l = Math.hypot(cx, cz) || 1;
      dx += (cx / l) * k; dz += (cz / l) * k;
    }
    const want = Math.hypot(dx, dz) > 0.08;

    if (this.magic <= 0) this.spent = true;
    if (!boost || this.magic > 0.25) this.spent = this.spent && boost && this.magic <= 0.25;
    this.boosting = boost && !this.spent && want && this.magic > 0;
    this.magic = clamp(this.magic + (this.boosting ? -dt / 4 : dt / 7), 0, 1);

    const top = this.boosting ? BOOST : CRUISE * (over > 0 ? 1 : mag);
    this.speed = damp(this.speed, want ? top : 0, want ? (this.boosting ? 3.2 : 2.4) : 1.5, dt);
    const prev = this.heading;
    if (want) this.heading = dampAngle(this.heading, Math.atan2(-dx, -dz), 3.4 + 3 * (1 - this.speed / BOOST), dt);
    const dh = Math.atan2(Math.sin(this.heading - prev), Math.cos(this.heading - prev));
    this.turn = damp(this.turn, dh / Math.max(dt, 1e-4), 8, dt);

    this.vel.set(-Math.sin(this.heading) * this.speed, 0, -Math.cos(this.heading) * this.speed);
    this.pos.addScaledVector(this.vel, dt);
    this.lift(dt);
  }
  /** Follow the draped city, looking slightly ahead so climbs begin early. */
  lift(dt: number) {
    const look = 0.35, y = Math.max(this.floor(this.pos.x, this.pos.z), this.floor(this.pos.x + this.vel.x * look, this.pos.z + this.vel.z * look));
    const before = this.pos.y;
    this.pos.y = damp(this.pos.y, y, y > before ? 4.5 : 1.7, dt);
    this.climb = damp(this.climb, (this.pos.y - before) / Math.max(dt, 1e-4), 7, dt);
  }
}
