import type { DeliveryId, EggId } from '../world/layout';

export interface HudState {
  delivered: number; total: number; score: number;
  /** 0..1 boost magic left. */
  magic: number;
  dest: { id: DeliveryId; name: string; blurb: string } | null;
  /** Distance to the destination in "blocks" (friendly unit) and screen-space direction in radians (0 = up, clockwise). */
  blocks: number; dir: number;
  /** Destination's position on screen in CSS px, or null when off-screen (then show an edge arrow using dir). */
  screen: { x: number; y: number } | null;
  /** Close enough to deliver now. */
  ready: boolean;
  eggs: number; eggsTotal: number;
}
export interface MapState {
  x: number; z: number;
  /** Heading in radians, 0 = grid north (-z), counter-clockwise positive. */
  heading: number;
  stops: { id: DeliveryId; x: number; z: number; done: boolean; current: boolean; special: boolean; locked: boolean }[];
  eggs: { id: EggId; x: number; z: number; found: boolean }[];
}
export interface EndStats {
  score: number; best: number; isBest: boolean; delivered: number; total: number;
  seconds: number; eggs: EggId[]; eggsTotal: number; stars: number; starsTotal: number;
}
export interface UiHooks {
  start(): void; pause(): void; resume(): void; restart(): void;
  toggleSound(): void; deliver(): void;
}
/** What the on-screen controls are currently asking for. The game reads this every frame. */
export interface TouchInput { x: number; y: number; boost: boolean }
