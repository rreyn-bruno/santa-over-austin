import * as THREE from 'three';
import { makeSignMaterial } from './materials';

/**
 * Every painted sign and mural in Austin is drawn with the 2D canvas API at
 * startup and packed into a few atlas pages, so no image files are needed.
 */
export type SignDraw = (g: CanvasRenderingContext2D, w: number, h: number) => void;
export interface SignSlot { page: number; u0: number; v0: number; u1: number; v1: number }

const SIZE = 2048;
interface Page { g: CanvasRenderingContext2D; tex: THREE.CanvasTexture; mat: THREE.Material; x: number; y: number; row: number }
const pages: Page[] = [];
const cache = new Map<string, SignSlot>();

function newPage(): Page {
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const g = cv.getContext('2d')!;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const p: Page = { g, tex, mat: makeSignMaterial(tex), x: 4, y: 4, row: 0 };
  pages.push(p);
  return p;
}

/** Draw (or reuse, if `key` was seen before) a sign of pw x ph pixels. */
export function allocSign(key: string, pw: number, ph: number, draw: SignDraw): SignSlot {
  const hit = cache.get(key);
  if (hit) return hit;
  pw = Math.min(SIZE - 8, Math.ceil(pw)); ph = Math.min(SIZE - 8, Math.ceil(ph));
  let p = pages[pages.length - 1] ?? newPage();
  if (p.x + pw + 4 > SIZE) { p.x = 4; p.y += p.row + 6; p.row = 0; }
  if (p.y + ph + 4 > SIZE) p = newPage();
  const { g } = p;
  g.save();
  g.beginPath(); g.rect(p.x, p.y, pw, ph); g.clip();
  g.translate(p.x, p.y);
  draw(g, pw, ph);
  g.restore();
  const slot: SignSlot = {
    page: pages.length - 1,
    u0: (p.x + 0.5) / SIZE, u1: (p.x + pw - 0.5) / SIZE,
    v0: 1 - (p.y + ph - 0.5) / SIZE, v1: 1 - (p.y + 0.5) / SIZE,
  };
  p.x += pw + 6; p.row = Math.max(p.row, ph);
  p.tex.needsUpdate = true;
  cache.set(key, slot);
  return slot;
}
export const signMaterial = (page: number) => pages[page].mat;

export const FONT_DISPLAY = 'Shrikhand';
export const FONT_SIGN = 'Barlow Condensed';
/** Fit a line of text into a width by shrinking the font. */
export function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, px: number, font = FONT_DISPLAY, weight = '400') {
  let size = px;
  do { g.font = `${weight} ${size}px "${font}", sans-serif`; size -= 2; } while (g.measureText(text).width > maxW && size > 6);
  g.fillText(text, x, y);
}
