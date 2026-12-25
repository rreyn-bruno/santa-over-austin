import * as THREE from 'three';
import { Builder } from '../kit/Builder';

/** Per-frame info handed to anything animated in the world. */
export interface Frame {
  t: number; dt: number;
  /** Sleigh position (world). Parked far away in menus/viewer unless noted. */
  sleigh: THREE.Vector3; vel: THREE.Vector3;
  camera: THREE.PerspectiveCamera;
  /** true on weak devices: skip optional detail. */
  low: boolean;
}

/** Oriented block that exists in the height field: the sleigh rises over it and shadows/presents land on it. */
export interface Solid { x: number; z: number; w: number; d: number; h: number; ry: number }

export class WorldCtx {
  readonly root = new THREE.Group();
  readonly solids: Solid[] = [];
  private frames: ((f: Frame) => void)[] = [];
  /** Finish a Builder (its coordinates are world coordinates) or add any Object3D. */
  add(b: Builder | THREE.Object3D): THREE.Object3D {
    const o = b instanceof Builder ? b.build() : b;
    this.root.add(o);
    return o;
  }
  /** Register height so the sleigh flies over and shadows land properly. w along x, d along z before ry. */
  solid(x: number, z: number, w: number, d: number, h: number, ry = 0) { this.solids.push({ x, z, w, d, h, ry }); }
  onFrame(fn: (f: Frame) => void) { this.frames.push(fn); }
  update(f: Frame) { for (const fn of this.frames) fn(f); }
}
export type BuildModule = (ctx: WorldCtx) => void;
