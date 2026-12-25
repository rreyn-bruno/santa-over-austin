import type { TouchInput } from '../ui/types';

const MOVE: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Keyboard + touch merged into one steering vector (x right, y up, in screen space). */
export class Input {
  private keys = new Set<string>();
  x = 0; y = 0; boost = false;
  enabled = false;
  onDeliver: () => void = () => undefined;
  onEscape: () => void = () => undefined;

  constructor(private touch: TouchInput) {
    addEventListener('keydown', (e) => {
      if (e.code === 'Escape') { if (!e.repeat) this.onEscape(); return; }
      if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code in MOVE || e.code === 'Space' || e.code.startsWith('Shift')) e.preventDefault();
      if (e.code === 'Space' && !e.repeat) this.onDeliver();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }
  clear() { this.keys.clear(); this.touch.x = this.touch.y = 0; this.touch.boost = false; this.x = this.y = 0; this.boost = false; }
  poll() {
    let x = this.touch.x, y = this.touch.y;
    for (const k of this.keys) { const m = MOVE[k]; if (m) { x += m[0]; y += m[1]; } }
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    this.x = x; this.y = y;
    this.boost = this.touch.boost || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }
}
