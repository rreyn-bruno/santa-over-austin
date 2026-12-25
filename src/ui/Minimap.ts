import { CAMERA_YAW, LAKE, ROADS } from '../world/layout';
import type { MapState } from './types';
import { STAR_D } from './icons';

const COS = Math.cos(CAMERA_YAW), SIN = Math.sin(CAMERA_YAW);
/** World units from the map's centre to its rim, and the world point (in map space) at the centre. */
const REACH = 408, CX = -8, CY = 6;
const HEART = new Path2D('M0 7C-9 0-8-7-3.8-7-1.5-7 0-5 0-3.8 0-5 1.5-7 3.8-7 8-7 9 0 0 7Z');
const BOX = new Path2D('M-4.4-2.6H4.4V4.6H-4.4Z'), BOW = new Path2D('M0-2.4C-1-6.4-4.6-6.4-4.2-4-4-2.6-2-2.4 0-2.4 2-2.4 4-2.6 4.2-4 4.6-6.4 1-6.4 0-2.4Z');
const STAR = new Path2D(STAR_D);

/** A bottle-cap sized Austin. True north is up, exactly as the camera sees it. */
export class Minimap {
  private readonly g: CanvasRenderingContext2D;
  private readonly base = document.createElement('canvas');
  private px = 0; private last = -1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.g = canvas.getContext('2d')!;
    new ResizeObserver(() => this.fit()).observe(canvas);
  }
  private fit() {
    const px = Math.round(this.canvas.clientWidth * Math.min(3, devicePixelRatio || 1));
    if (!px || px === this.px) return;
    this.px = this.canvas.width = this.canvas.height = this.base.width = this.base.height = px;
    this.paintBase();
    this.last = -1;
  }
  /** World to map pixels, kept inside the rim. */
  private at(x: number, z: number, rim = 1): [number, number] {
    let u = (x * COS - z * SIN - CX) / REACH, v = (x * SIN + z * COS - CY) / REACH;
    const d = Math.hypot(u, v);
    if (d > rim) { u *= rim / d; v *= rim / d; }
    return [(u + 1) * this.px / 2, (v + 1) * this.px / 2];
  }
  private paintBase() {
    const g = this.base.getContext('2d')!, k = this.px / 2 / REACH;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0f1a33'; g.fillRect(0, 0, this.px, this.px);
    // map space: rotate the street grid by the camera yaw
    g.setTransform(COS * k, SIN * k, -SIN * k, COS * k, this.px / 2 - CX * k, this.px / 2 - CY * k);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const path = (pts: readonly (readonly [number, number])[]) => { g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); };
    const lake = LAKE.map((l) => [l.x, l.z] as const);
    path(lake); g.strokeStyle = '#7f9cba'; g.lineWidth = 58; g.stroke();
    path(lake); g.strokeStyle = '#2f5274'; g.lineWidth = 46; g.stroke();
    for (const r of ROADS) {
      if (r.kind === 'lane') continue;
      path(r.pts);
      if (r.kind === 'highway') { g.strokeStyle = '#0a1226'; g.lineWidth = 27; g.stroke(); g.strokeStyle = '#a9793f'; g.lineWidth = 17; g.stroke(); }
      else { g.strokeStyle = r.kind === 'avenue' ? '#eadcc0' : '#4a5672'; g.lineWidth = r.kind === 'avenue' ? 13 : 8; g.stroke(); }
    }
    path([[0, 108], [0, 172]]); g.strokeStyle = '#eadcc0'; g.lineWidth = 13; g.stroke();
  }

  draw(s: MapState, t: number) {
    if (!this.px || t - this.last < 0.05) return;
    this.last = t;
    const g = this.g, u = this.px / 150;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.base, 0, 0);
    const mark = (x: number, y: number, k: number) => g.setTransform(u * k, 0, 0, u * k, x, y);
    for (const e of s.eggs) if (e.found) {
      mark(...this.at(e.x, e.z, 0.9), 0.5);
      g.translate(-12, -12); g.fillStyle = '#7fd6b0'; g.fill(STAR);
    }
    for (const d of s.stops) {
      const p = this.at(d.x, d.z, 0.9);
      if (d.special) {
        mark(...p, d.current ? 1.3 + 0.18 * Math.sin(t * 5) : 1);
        g.strokeStyle = '#0a1226'; g.lineWidth = 3; g.stroke(HEART);
        g.fillStyle = d.done || d.current ? '#ff5d6c' : d.locked ? '#a8484f' : '#ff5d6c'; g.fill(HEART);
        continue;
      }
      if (d.current) {
        const w = (t * 0.9) % 1;
        mark(...p, 1);
        g.beginPath(); g.arc(0, 0, 5 + w * 9, 0, 7); g.strokeStyle = `rgba(255,192,72,${1 - w})`; g.lineWidth = 2; g.stroke();
      }
      mark(...p, d.current ? 1.3 : 1);
      if (d.done) {
        g.beginPath(); g.arc(0, 0, 2.4, 0, 7); g.fillStyle = '#9aa0dc'; g.fill();
        continue;
      }
      // a wrapped box with a bow
      const paper = d.current ? '#d8323c' : '#eadcc0', ribbon = d.current ? '#ffd58a' : '#d8323c';
      g.lineJoin = 'round'; g.strokeStyle = '#0a1226'; g.lineWidth = 3; g.stroke(BOX); g.stroke(BOW);
      if (d.current) { g.strokeStyle = '#ffd58a'; g.lineWidth = 1.4; g.stroke(BOX); }
      g.fillStyle = paper; g.fill(BOX);
      g.fillStyle = ribbon; g.fillRect(-1.1, -2.6, 2.2, 7.2); g.fill(BOW);
    }
    // Santa
    mark(...this.at(s.x, s.z, 0.92), 1);
    g.rotate(CAMERA_YAW - s.heading);
    g.beginPath(); g.moveTo(0, -9.5); g.lineTo(6.5, 7); g.lineTo(0, 3.6); g.lineTo(-6.5, 7); g.closePath();
    g.lineJoin = 'round'; g.strokeStyle = '#0a1226'; g.lineWidth = 4.5; g.stroke();
    g.strokeStyle = '#eadcc0'; g.lineWidth = 2; g.stroke();
    g.fillStyle = '#d8323c'; g.fill();
  }
}
