/** Unit outlines, as flat [x, y, ...] lists, used to arrange sparks into pictures. */
const trace = (corners: [number, number][], per: number): number[] => {
  const out: number[] = [];
  corners.forEach(([x, y], i) => {
    const [u, v] = corners[(i + 1) % corners.length];
    for (let k = 0; k < per; k++) out.push(x + ((u - x) * k) / per, y + ((v - y) * k) / per);
  });
  return out;
};
const spiky = (points: number, radius: (i: number) => number) =>
  Array.from({ length: points * 2 }, (_, i): [number, number] => { const a = (i / (points * 2)) * Math.PI * 2, r = radius(i); return [Math.sin(a) * r, Math.cos(a) * r]; });

export const STAR5 = trace(spiky(5, (i) => (i % 2 ? 0.42 : 1)), 9);
/** The storybook Christmas star: long points up, down and sideways with short ones between, longest at the foot. */
export const YULE = trace(spiky(8, (i) => (i % 2 ? 0.19 : i % 4 ? 0.46 : i === 8 ? 1.3 : 0.92)), 8);
export const HEART = Array.from({ length: 76 }, (_, i) => {
  const t = (i / 76) * Math.PI * 2;
  return [(16 * Math.sin(t) ** 3) / 16, (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t) + 2) / 16];
}).flat();
export const CIRCLE = Array.from({ length: 64 }, (_, i) => [Math.sin((i / 64) * Math.PI * 2), Math.cos((i / 64) * Math.PI * 2)]).flat();
