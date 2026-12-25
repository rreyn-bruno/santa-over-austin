/** Build one element from an HTML string. */
export function el<T extends HTMLElement = HTMLElement>(html: string): T {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild as T;
}
/** Query that must succeed. */
export const $ = <T extends Element = HTMLElement>(root: ParentNode, sel: string): T => root.querySelector<T>(sel)!;

export const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
/** Soft round glows for SVG bulbs, one gradient per colour, ids prefixed so several drawings can share a page. */
export const glows = (id: string, colours: readonly number[]) => `<defs>${colours.map((c, i) => `<radialGradient id="${id}${i}"><stop offset="0" stop-color="${hex(c)}" stop-opacity=".9"/><stop offset=".45" stop-color="${hex(c)}" stop-opacity=".35"/><stop offset="1" stop-color="${hex(c)}" stop-opacity="0"/></radialGradient>`).join('')}</defs>`;
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Restart a CSS animation by re-adding its class. */
export function replay(e: Element, cls: string) {
  e.classList.remove(cls);
  void (e as HTMLElement).offsetWidth;
  e.classList.add(cls);
}
