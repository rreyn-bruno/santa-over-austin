import { AUSTIN, SANTA } from './lettering';

/**
 * The title sign: enamel channel letters full of bulbs, and a South Congress style arrow that sweeps over "Austin" and
 * points back at the Start button. Only the bulb layers animate, each on its own compositor layer, so the sign costs
 * nothing to repaint over the running game.
 */
const VB = '-6 14 924 520';
type P = [number, number];

/** Arrow centre line as cubic segments, tail to head. */
const ARROW: [P, P, P, P][] = [
  [[92, 238], [300, 212], [560, 206], [716, 216]],
  [[716, 216], [842, 224], [892, 300], [866, 384]],
  [[866, 384], [844, 452], [770, 474], [640, 476]],
];
const D = `M${ARROW[0][0]} ` + ARROW.map(([, b, c, d]) => `C${b} ${c} ${d}`).join(' ');

/** Evenly spaced points along the arrow. */
function along(step: number): P[] {
  const out: P[] = [];
  let last: P = ARROW[0][0], carry = 0;
  for (const [a, b, c, d] of ARROW) for (let i = 1; i <= 200; i++) {
    const t = i / 200, u = 1 - t, k = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    const p: P = [0, 1].map((n) => a[n] * k[0] + b[n] * k[1] + c[n] * k[2] + d[n] * k[3]) as P;
    carry += Math.hypot(p[0] - last[0], p[1] - last[1]);
    last = p;
    if (carry >= step) { carry -= step; out.push(p); }
  }
  return out;
}
const pairs = (f: number[], s: number, x: number, y: number): P[] => Array.from({ length: f.length / 2 }, (_, i) => [f[i * 2] * s + x, f[i * 2 + 1] * s + y]);
const dots = (pts: P[], r: number, fill: string) => pts.map(([x, y]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${fill}"/>`).join('');
const layer = (cls: string, body: string) => `<svg class="${cls}" viewBox="${VB}" aria-hidden="true" focusable="false"><g transform="rotate(-3.5 456 270)">${body}</g></svg>`;

const S = 2.02;
const LETTERS = [{ ...SANTA, text: 'Santa', px: 58, py: 184 }, { ...AUSTIN, text: 'Austin', px: 74, py: 416 }];

export function marqueeHtml(): string {
  const text = (l: (typeof LETTERS)[0], attrs: string) => `<text transform="translate(${l.px} ${l.py}) scale(${S})" x="${l.x}" font-size="100" ${attrs}>${l.text}</text>`;
  const words = LETTERS.map((l) => {
    let depth = '';
    for (let i = 7; i >= 1; i--) depth += `<g transform="translate(${i * 1.7} ${i * 2})">${text(l, `fill="${i > 5 ? '#12102c' : '#5d1024'}" stroke="${i > 5 ? '#12102c' : '#5d1024'}" stroke-width="8"`)}</g>`;
    return depth + text(l, 'fill="#fff1d6" stroke="#fff1d6" stroke-width="7.4"') + text(l, 'fill="#9e1b32" stroke="#9e1b32" stroke-width="1.6"') + text(l, 'fill="url(#mq-face)"');
  });
  const lets = LETTERS.map((l) => pairs(l.bulbs, S, l.px, l.py));
  // bulbs run along both rails of the arrow; leave room for the plaque and the star
  const run = along(23.5).filter(([x, y]) => !(y < 260 && x < 470));
  const band = (w: number, c: string, o = '') => `<path d="${D}" fill="none" stroke="${c}" stroke-width="${w}" ${o}/>`;
  const head = 'M654 432L560 477L654 520Q640 476 654 432Z';
  const drop = '<g transform="translate(8 10)">';
  const star = 'M0-46L12.5-15.5L45-13L20.5 8.5L28 40.5L0 23.5L-28 40.5L-20.5 8.5L-45-13L-12.5-15.5Z'.replace(/00(?=\D)/g, '');
  const statics = `
    <defs>
      <linearGradient id="mq-face" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ee4a4e"/><stop offset=".55" stop-color="#d8323c"/><stop offset="1" stop-color="#b8243a"/></linearGradient>
    </defs>
    ${drop}${band(48, '#12102c')}<path d="${head}" fill="#12102c" stroke="#12102c" stroke-width="16" stroke-linejoin="round"/></g>
    ${band(47, '#fff1d6')}<path d="${head}" fill="#fff1d6" stroke="#fff1d6" stroke-width="15" stroke-linejoin="round"/>
    ${band(37, '#174c3c')}<path d="${head}" fill="#1f6b4a" stroke="#174c3c" stroke-width="5" stroke-linejoin="round"/>
    ${band(27, '#1f6b4a')}
    ${words[0]}${words[1]}
    <g transform="translate(300 224) rotate(-2)">
      <rect x="-128" y="-38" width="272" height="80" rx="40" fill="#12102c" transform="translate(6 7)"/>
      <rect x="-136" y="-40" width="272" height="80" rx="40" fill="#fff1d6"/>
      <rect x="-130" y="-34" width="260" height="68" rx="34" fill="#1f6b4a"/>
      <text y="19" x="6" text-anchor="middle" font-size="62" letter-spacing="3" fill="#174c3c" transform="translate(3 4)">Over</text>
      <text y="19" x="6" text-anchor="middle" font-size="62" letter-spacing="3" fill="#ffe2a6">Over</text>
    </g>
    <g transform="translate(106 236) rotate(-10)">
      <path d="${star}" fill="#12102c" stroke="#12102c" stroke-width="14" stroke-linejoin="round" transform="translate(6 7)"/>
      <path d="${star}" fill="#fff1d6" stroke="#fff1d6" stroke-width="13" stroke-linejoin="round"/>
      <path d="${star}" fill="#f6c453" stroke="#f6c453" stroke-width="2" stroke-linejoin="round"/>
      <path d="M0-46L12.5-15.5L0 0ZM45-13L20.5 8.5L0 0ZM28 40.5L0 23.5L0 0ZM-28 40.5L-20.5 8.5L0 0ZM-45-13L-12.5-15.5L0 0Z" fill="#e09a2c"/>
    </g>
    ${dots(run, 6.2, '#6d4a2a')}
    ${lets.map((p) => dots(p, 6.4, '#5d1024')).join('')}`;
  const glow = '<defs><radialGradient id="mq-ID"><stop offset="0" stop-color="#ffd27a" stop-opacity=".6"/><stop offset="1" stop-color="#ffb648" stop-opacity="0"/></radialGradient></defs>';
  const lit = (pts: P[], r: number, id: string) => glow.replace('ID', id) + dots(pts, r * 2.7, `url(#mq-${id})`) + dots(pts, r, '#ffd58a') + dots(pts, r * 0.55, '#fffaf0');
  const chase = [0, 1, 2].map((k) => layer(`mq-chase mq-c${k}`, lit(run.filter((_, i) => i % 3 === k), 5.4, `c${k}`)));
  return `<div class="marquee">${layer('mq-base', statics)}${layer('mq-word mq-w0', lit(lets[0], 5.3, 'a'))}${layer('mq-word mq-w1', lit(lets[1], 5.3, 'b'))}${chase.join('')}</div>`;
}
