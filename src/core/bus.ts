import type { DeliveryId, EggId } from '../world/layout';

export interface GameEvents {
  /** Present released from the sleigh. */
  drop: { id: DeliveryId };
  /** Present landed. x/y/z is the landing point. */
  delivered: { id: DeliveryId; x: number; y: number; z: number; points: number; special: boolean };
  /** An optional Austin easter egg was discovered. */
  egg: { id: EggId; x: number; y: number; z: number; points: number };
  /** A floating star was collected. */
  star: { x: number; y: number; z: number; points: number; streak: number };
  boost: { on: boolean };
  start: undefined;
  finale: undefined;
  reset: undefined;
}
type Fn<T> = (e: T) => void;

/** Tiny typed event bus so scenery, effects and audio can react without knowing about the game loop. */
class Bus {
  private map = new Map<keyof GameEvents, Set<Fn<never>>>();
  on<K extends keyof GameEvents>(k: K, fn: Fn<GameEvents[K]>): () => void {
    let s = this.map.get(k);
    if (!s) this.map.set(k, (s = new Set()));
    s.add(fn as Fn<never>);
    return () => s.delete(fn as Fn<never>);
  }
  emit<K extends keyof GameEvents>(k: K, e: GameEvents[K]) { this.map.get(k)?.forEach((fn) => (fn as Fn<GameEvents[K]>)(e)); }
}
export const bus = new Bus();
