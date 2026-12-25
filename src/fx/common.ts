import * as THREE from 'three';
import { C } from '../core/palette';

/**
 * All effects share one blend mode: colours are premultiplied, so alpha 0 is pure added light and alpha 1 is
 * solid paint. That lets glows, sparks and powder snow live in the same draw call.
 */
export const BLEND = {
  transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
} as const;

/** Clock shared by every effect; only advances in Fx.update so pausing the game pauses the magic. */
export interface Clock { value: number }

/** Linear colour with a brightness gain, stored flat so emitting never allocates. */
export type Tint = readonly [number, number, number];
const col = new THREE.Color();
export const tint = (hex: number, gain = 1): Tint => { col.setHex(hex); return [col.r * gain, col.g * gain, col.b * gain]; };

/** Firelight and frost: every spark in the game is one of these. */
export const T = {
  gold: tint(0xffb04a, 1.05), amber: tint(0xff8a2a, 1.05), cream: tint(C.cream, 0.85), red: tint(0xe0301f, 1.1), green: tint(0x3f9a58, 0.9),
  ice: tint(0xb4cbe8, 0.62), snow: tint(0xd6d8dc, 0.34), orange: tint(0xf26a12, 1.15),
};
export const EMBERS = [T.gold, T.gold, T.amber, T.cream] as const, HEARTH = [T.gold, T.amber, T.red, T.cream] as const, POWDER = [T.snow, T.snow, T.ice] as const;

export const rand = (a: number, b: number) => a + (b - a) * Math.random();
export const pick = <V>(l: readonly V[]): V => l[(Math.random() * l.length) | 0];

/** Signed distance shapes, y up, roughly filling the unit circle. */
export const SDF = /* glsl */ `
float dot2(vec2 v){ return dot(v, v); }
float sdStar5(vec2 p, float r, float rf){
  const vec2 k1 = vec2(0.809016994, -0.587785252); const vec2 k2 = vec2(-0.809016994, -0.587785252);
  p.x = abs(p.x); p -= 2.0 * max(dot(k1, p), 0.0) * k1; p -= 2.0 * max(dot(k2, p), 0.0) * k2;
  p.x = abs(p.x); p.y -= r;
  vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
  float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
  return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
}
float sdHeart(vec2 p){
  p = p * 0.72 + vec2(0.0, 0.56); p.x = abs(p.x);
  float d = p.y + p.x > 1.0 ? sqrt(dot2(p - vec2(0.25, 0.75))) - 0.35355
    : sqrt(min(dot2(p - vec2(0.0, 1.0)), dot2(p - 0.5 * max(p.x + p.y, 0.0)))) * sign(p.x - p.y);
  return d / 0.72;
}`;
