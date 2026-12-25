import { BOUNDS } from './layout';
import type { Solid } from './types';

const CELL = 4, PAD = 60, SLOPE = 1.05;

/**
 * Two height maps rasterised from every registered building:
 *  - top():   actual roof height, for shadows and falling presents.
 *  - glide(): the same city draped with a smooth tent, so the sleigh swoops up and over towers instead of hitting them.
 */
export class HeightField {
  private nx = Math.ceil((BOUNDS.maxX - BOUNDS.minX + PAD * 2) / CELL);
  private nz = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ + PAD * 2) / CELL);
  private raw = new Float32Array(this.nx * this.nz);
  private tent = new Float32Array(this.nx * this.nz);

  constructor(solids: Solid[]) {
    const { nx, nz } = this;
    for (const s of solids) {
      const reach = s.h / SLOPE, half = Math.hypot(s.w, s.d) / 2 + reach;
      const i0 = Math.max(0, this.ix(s.x - half)), i1 = Math.min(nx - 1, this.ix(s.x + half));
      const j0 = Math.max(0, this.iz(s.z - half)), j1 = Math.min(nz - 1, this.iz(s.z + half));
      const c = Math.cos(s.ry), n = Math.sin(s.ry);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = BOUNDS.minX - PAD + (i + 0.5) * CELL - s.x, dz = BOUNDS.minZ - PAD + (j + 0.5) * CELL - s.z;
        const lx = Math.abs(dx * c - dz * n) - s.w / 2, lz = Math.abs(dx * n + dz * c) - s.d / 2;
        const d = Math.hypot(Math.max(0, lx), Math.max(0, lz)), k = j * nx + i;
        if (d < CELL * 0.5) this.raw[k] = Math.max(this.raw[k], s.h);
        this.tent[k] = Math.max(this.tent[k], s.h - d * SLOPE);
      }
    }
  }
  private ix(x: number) { return Math.floor((x - BOUNDS.minX + PAD) / CELL); }
  private iz(z: number) { return Math.floor((z - BOUNDS.minZ + PAD) / CELL); }
  top(x: number, z: number): number {
    const i = this.ix(x), j = this.iz(z);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? 0 : this.raw[j * this.nx + i];
  }
  glide(x: number, z: number): number {
    const fx = (x - BOUNDS.minX + PAD) / CELL - 0.5, fz = (z - BOUNDS.minZ + PAD) / CELL - 0.5;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
    if (i < 0 || j < 0 || i >= this.nx - 1 || j >= this.nz - 1) return 0;
    const t = this.tent, k = j * this.nx + i;
    return (t[k] * (1 - u) + t[k + 1] * u) * (1 - v) + (t[k + this.nx] * (1 - u) + t[k + this.nx + 1] * u) * v;
  }
}
