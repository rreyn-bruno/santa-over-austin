import * as THREE from 'three';
import { CAMERA_YAW } from '../world/layout';
import { damp } from '../core/rng';

export interface Shot { target: THREE.Vector3; dist: number; pitch: number; yaw: number; fov: number }

/** An orbit camera that eases between shots. All framing in the game is expressed as target + distance + angles. */
export class CameraRig {
  readonly now: Shot = { target: new THREE.Vector3(), dist: 95, pitch: 0.54, yaw: CAMERA_YAW, fov: 42 };
  constructor(private cam: THREE.PerspectiveCamera) {}
  /** Cut instantly. */
  cut(s: Shot) { this.now.target.copy(s.target); this.now.dist = s.dist; this.now.pitch = s.pitch; this.now.yaw = s.yaw; this.now.fov = s.fov; }
  /** Ease toward a shot. Position follows at `rate`; framing (distance and angles) at `frame`. */
  ease(s: Shot, rate: number, frame: number, dt: number) {
    const n = this.now;
    n.target.x = damp(n.target.x, s.target.x, rate, dt);
    n.target.y = damp(n.target.y, s.target.y, rate * 0.7, dt);
    n.target.z = damp(n.target.z, s.target.z, rate, dt);
    n.dist = damp(n.dist, s.dist, frame, dt); n.pitch = damp(n.pitch, s.pitch, frame, dt);
    n.yaw = damp(n.yaw, s.yaw, frame, dt); n.fov = damp(n.fov, s.fov, frame, dt);
  }
  apply() {
    const { target: t, dist, pitch, yaw, fov } = this.now, h = Math.cos(pitch) * dist;
    this.cam.position.set(t.x + Math.sin(yaw) * h, t.y + Math.sin(pitch) * dist, t.z + Math.cos(yaw) * h);
    this.cam.lookAt(t);
    if (Math.abs(this.cam.fov - fov) > 0.01) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); }
    this.cam.updateMatrixWorld();
  }
}
