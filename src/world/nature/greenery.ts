import { Builder } from '../../kit/Builder';
import { BULBS, C, WARM_BULBS } from '../../core/palette';
import { makeRng } from '../../core/rng';
import { CAMERA_YAW, ROADS, inSite, isFree, lakeAt, roadDist, shoreDist, type V2 } from '../layout';
import { candyCane, garland, gift, lamp, snowman, wreath } from '../props/street';
import { cedar, cypress, oak, xmasTree } from '../props/trees';
import { BRIDGES, glowCard } from './bridges';
import type { WorldCtx } from '../types';

const STATUE: V2 = [-40, 176], GAZEBO: V2 = [-130, 173];
const SOFT = [0xfff0d8, 0xffe4bc] as const;
/** Kept clear of planting: [x, z, radius]. */
const CLEAR: [number, number, number][] = [[...STATUE, 9], [...GAZEBO, 10], [21, 172, 13], [46, 176, 9], [-190, 166, 6]];

/** One Builder per map square so off-screen planting is culled. */
class Patches {
  private map = new Map<string, Builder>();
  at(x: number, z: number): Builder {
    const k = `${Math.floor(x / 130)},${Math.floor(z / 130)}`;
    let b = this.map.get(k); if (!b) this.map.set(k, (b = new Builder()));
    return b;
  }
  build(ctx: WorldCtx) { for (const b of this.map.values()) ctx.add(b); }
}
const onBridge = (x: number, z: number, m: number) => Object.values(BRIDGES).some((b) => Math.abs(x - b.x) < b.w / 2 + m && z > b.z0 - 2 && z < b.z1 + 2);
const plantable = (x: number, z: number, r: number) => isFree(x, z, r) && !onBridge(x, z, r + 2.5) && !CLEAR.some(([a, b, c]) => Math.hypot(x - a, z - b) < c + r);

/** Lamps down both kerbs, staggered. [road, spacing] */
const LAMPED: [string, number][] = [
  ['congress', 25], ['congress-s', 26], ['e6', 26], ['w6', 32], ['cesar', 26], ['riverside', 28], ['barton', 32], ['e11', 28], ['cotton', 17], ['angelina', 24], ['guad', 32], ['lamar', 38], ['navasota', 32], ['comal', 38], ['mlk', 38], ['e12', 38], ['chicon', 44],
];
function streetLamps(p: Patches) {
  const placed: V2[] = [];
  for (const [id, gap] of LAMPED) {
    const r = ROADS.find((q) => q.id === id)!;
    let side = 1, carry = gap * 0.45;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
      for (; carry < len; carry += gap) {
        side = -side;
        for (const nudge of [0, 4, -4]) {
          const o = side * (r.w / 2 + 1.35), s = carry + nudge, x = ax + dx * s - dz * o, z = az + dz * s + dx * o;
          if (x < -440 || x > 490 || z < -400 || z > 400 || inSite(x, z) || roadDist(x, z) < 1 || shoreDist(x, z) < 2.6 || onBridge(x, z, 5) || Math.hypot(x - STATUE[0], z - STATUE[1]) < 11) continue;
          if (placed.some(([a, b]) => Math.hypot(a - x, b - z) < 9)) continue;
          placed.push([x, z]); lamp(p.at(x, z), x, z);
          break;
        }
      }
      carry -= len;
    }
  }
}

/** Swags of lights with a hanging ornament, strung over Congress Avenue. */
function avenueSwags(p: Patches) {
  [-88, -62, -36, 32, 58, 84].forEach((z, i) => {
    const b = p.at(0, z), h = 9.2, X = 9;
    for (const s of [-1, 1]) {
      b.cyl(0.12, 0.2, h, 8, C.ink, { x: s * X, z, snow: 0, smooth: true, mat: 'metal' }).cyl(0.3, 0.36, 0.5, 8, C.ink, { x: s * X, z, snow: 0.6, mat: 'metal' }).sphere(0.22, C.gold, { x: s * X, y: h + 0.15, z, mat: 'metal', smooth: true, detail: 0 });
      for (let k = 0; k < 16; k++) b.bulb(s * X + Math.cos(k * 1.9) * 0.24, 1 + k * 0.48, z + Math.sin(k * 1.9) * 0.24, WARM_BULBS[k % 3], 0.42, 0.25);
      garland(b, [s * X, h, z], [0, h - 1.1, z], 0.75);
    }
    b.push(0, h - 2.5, z);
    if (i % 2) {
      const pts: [number, number][] = [];
      for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 0.55 : 1.35; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
      b.extrude(pts, 0.16, 0x8a6a30, { mat: 'metal', snow: 0.8 });
      for (let k = 0; k < 10; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[(k + 1) % 10]; b.lights([x0, y0, 0.12], [x1, y1, 0.12], WARM_BULBS, { gap: 0.3, size: 0.4, twinkle: 0.2 }); }
      glowCard(b, 0, 0, 0, 3, C.amber, 0.24);
    } else {
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3, c = Math.cos(a), q = Math.sin(a);
        b.rod([0, 0, 0], [c * 1.35, q * 1.35, 0], 0.05, 0x9aa2aa, { sides: 4, mat: 'metal', snow: 0.8 }).lights([c * 0.25, q * 0.25, 0.1], [c * 1.35, q * 1.35, 0.1], SOFT, { gap: 0.27, size: 0.42, twinkle: 0.2 });
        for (const t of [-1, 1]) b.lights([c * 0.8, q * 0.8, 0.1], [Math.cos(a + t * 0.38) * 1.2, Math.sin(a + t * 0.38) * 1.2, 0.1], SOFT, { gap: 0.27, size: 0.36, twinkle: 0.2 });
      }
      glowCard(b, 0, 0, 0, 3, 0xffe6c4, 0.2);
    }
    b.pop();
  });
}

function shoreTrees(p: Patches) {
  const rng = makeRng(404);
  for (const side of [-1, 1] as const) for (let x = -455; x < 500; x += rng.range(8, 14)) {
    const l = lakeAt(x), open = side > 0 && x > -56 && x < 70; // keep the view of the bridge clear
    // cypress with their feet by the water, oaks behind the trail
    let z = l.z + side * (l.r + rng.range(5, 5.8));
    if (rng() < (open ? 0.2 : side < 0 ? 0.4 : 0.6) && plantable(x, z, 1.4)) cypress(p.at(x, z), x, z, rng.range(0.75, 1.15), rng);
    if (side < 0) continue; // the north side belongs to Cesar Chavez and the buildings
    const x2 = x + rng.range(-3, 3);
    z = l.z + side * (l.r + rng.range(12, 21));
    if (rng() < (open ? 0.15 : 0.6) && plantable(x2, z, 3.2)) { const wrapped = rng.chance(0.3); oak(p.at(x2, z), x2, z, rng.range(0.7, 1.05), rng, { wrapped, far: true }); }
  }
}

function parks(p: Patches) {
  const rng = makeRng(1846), spots: V2[] = [];
  const scatter = (x0: number, x1: number, z0: number, z1: number, n: number, gap: number, plant: (x: number, z: number) => void) => {
    for (let i = 0, tries = 0; i < n && tries < n * 12; tries++) {
      const x = rng.range(x0, x1), z = rng.range(z0, z1);
      if (!plantable(x, z, 3) || spots.some(([a, b]) => Math.hypot(a - x, b - z) < gap)) continue;
      spots.push([x, z]); plant(x, z); i++;
    }
  };
  const mixed = (x: number, z: number) => {
    const k = rng();
    if (k < 0.5) oak(p.at(x, z), x, z, rng.range(0.75, 1.2), rng, { wrapped: rng.chance(0.22) });
    else if (k < 0.88) cedar(p.at(x, z), x, z, rng.range(0.8, 1.35), rng);
    else { const h = rng.range(5, 7.5); xmasTree(p.at(x, z), x, 0, z, h, { bulbs: rng.chance(0.5) && h > 6.5 ? BULBS : undefined }); p.at(x, z).pool(x, z, h * 0.55, C.amber, 0.28); }
  };
  // Zilker Park frames the holiday tree without crowding it
  scatter(-440, -364, 186, 296, 24, 9, mixed); scatter(-236, -226, 214, 296, 5, 9, mixed); scatter(-362, -228, 288, 296, 9, 9, mixed); scatter(-420, -236, 164, 184, 12, 9, mixed);
  // Auditorium Shores: open lawn, a few big oaks
  scatter(-208, -14, 163, 181, 9, 14, (x, z) => oak(p.at(x, z), x, z, rng.range(0.9, 1.25), rng, { wrapped: rng.chance(0.5) }));
  // evergreens dressed for the season at the spots people stop
  for (const [x, z, h] of [[-119, 180, 8], [-141, 166, 7], [-29, 180, 7.5], [-52, 170.5, 6], [57, 187, 8], [34, 185, 6]] as const) {
    xmasTree(p.at(x, z), x, 0, z, h, { bulbs: h === 7.5 ? BULBS : undefined });
    const b = p.at(x, z); b.pool(x, z, h * 0.6, C.amber, 0.32);
    for (let i = 0; i < 4; i++) { const a = i * 1.5 + x; gift(b, x + Math.cos(a) * h * 0.36, 0, z + Math.sin(a) * h * 0.36, rng.range(0.7, 1.15), rng.pick([C.red, 0x24504c, 0x8a6a38, C.berry]), i % 2 ? C.cream : C.gold, a); }
  }
}

/** Snowmen, benches and candy canes along the trail. */
function trailLife(p: Patches) {
  const rng = makeRng(88);
  const bench = (x: number, z: number, ry: number) => {
    const b = p.at(x, z); b.push(x, 0, z, ry);
    for (let i = 0; i < 3; i++) b.box(2.4, 0.07, 0.19, 0x7a5a42, { y: 0.6, z: -0.22 + i * 0.23, mat: 'wood', snow: 0.9 });
    for (let i = 0; i < 2; i++) b.box(2.4, 0.2, 0.06, 0x7a5a42, { y: 0.88 + i * 0.27, z: -0.38 - i * 0.05, rx: -0.15, mat: 'wood', snow: 1 });
    for (const s of [-0.95, 0.95]) b.box(0.08, 0.6, 0.6, C.ink, { x: s, snow: 0, mat: 'metal' }).box(0.08, 0.75, 0.08, C.ink, { x: s, y: 0.6, z: -0.4, rx: -0.15, snow: 0, mat: 'metal' });
    b.pop();
  };
  for (let x = -350, i = 0; x < 420; x += 31, i++) {
    const l = lakeAt(x), z = l.z + l.r + 9.4;
    if (!plantable(x, z, 1)) continue;
    if (i % 3 === 2) snowman(p.at(x, z), x, z, rng.range(0.9, 1.15), { hat: i % 2 ? 'cowboy' : 'top', ry: CAMERA_YAW + rng.range(-0.3, 0.3) });
    else { bench(x, z, Math.PI); lamp(p.at(x, z), x + 2.6, z, { h: 4.2 }); }
  }
  snowman(p.at(-31, 172), -31.5, 171.5, 1.1, { hat: 'cowboy', ry: 0.2 });
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; if (Math.abs(Math.sin(a - Math.PI / 2)) > 0.25 || Math.cos(a - Math.PI / 2) < 0) candyCane(p.at(...GAZEBO), GAZEBO[0] + Math.cos(a) * 8, GAZEBO[1] + Math.sin(a) * 8, 1.7, -a); }
}

/** Bronze guitar player in a flat-brimmed hat, looking out over the water; someone has lent him a scarf. */
function guitarist(ctx: WorldCtx) {
  const b = new Builder(), [x, z] = STATUE, br = 0x9a6e46, dk = 0x6a4a34, hi = 0xc09058, g = { snow: 0.5, mat: 'metal', smooth: true } as const, hard = { snow: 0.5, mat: 'metal' } as const;
  b.push(x, 0, z, CAMERA_YAW * 0.7);
  b.cyl(3.2, 3.4, 0.35, 8, 0x9a948c, { mat: 'stone' }).cyl(2.5, 2.7, 0.35, 8, 0xaaa398, { y: 0.35, mat: 'stone' }).cyl(1.55, 1.8, 1.3, 8, C.graniteDark, { y: 0.7 }).cyl(1.75, 1.75, 0.22, 8, C.granite, { y: 2.0 });
  b.push(0, 2.22, 0, 0, 1.18);
  // boots and legs, weight on one hip
  for (const [s, lean] of [[-1, 0.1], [1, 0.2]] as const) {
    b.box(0.42, 0.24, 0.8, dk, { x: s * 0.42, z: 0.1, ry: s * 0.25, ...hard }).rod([s * 0.42, 0.2, 0], [s * 0.36, 1.25, 0.05], 0.2, br, { r2: 0.23, sides: 7, ...g }).rod([s * 0.36, 1.25, 0.05], [s * lean * 1.2, 2.25, 0], 0.23, br, { r2: 0.29, sides: 7, ...g });
  }
  // long coat / serape with folds
  b.loft([[-0.95, 1.35, 0.5], [0, 1.2, 0.72], [0.95, 1.35, 0.5], [1.0, 1.45, -0.45], [0, 1.25, -0.66], [-1.0, 1.45, -0.45]], [[-0.62, 3.55, 0.3], [0, 3.6, 0.38], [0.62, 3.55, 0.3], [0.6, 3.6, -0.3], [0, 3.66, -0.34], [-0.6, 3.6, -0.3]], br, hard);
  for (const s of [-0.5, 0, 0.5]) b.rod([s * 1.25, 1.35, 0.66], [s, 3.3, 0.38], 0.06, hi, { sides: 4, ...g });
  // arms: one to the neck of the guitar, one to the strings
  b.rod([-0.62, 3.4, 0.05], [-1.12, 2.65, 0.45], 0.22, br, { r2: 0.18, sides: 6, ...g }).rod([-1.12, 2.65, 0.45], [-0.2, 2.25, 0.85], 0.18, br, { r2: 0.14, sides: 6, ...g }).sphere(0.18, hi, { x: -0.12, y: 2.24, z: 0.9, ...g });
  b.rod([0.62, 3.4, 0.05], [1.25, 2.8, 0.45], 0.22, br, { r2: 0.18, sides: 6, ...g }).rod([1.25, 2.8, 0.45], [1.28, 3.0, 1.0], 0.17, br, { r2: 0.14, sides: 6, ...g }).sphere(0.18, hi, { x: 1.24, y: 3.04, z: 1.04, ...g });
  // guitar slung across the body
  b.pushR(-0.25, 2.2, 0.78, -0.05, 0, 0.5);
  b.extrude([[-1.15, -0.2], [-1.05, -0.58], [-0.6, -0.66], [-0.2, -0.42], [0.12, -0.5], [0.42, -0.62], [0.34, -0.2], [0.4, 0.16], [0.52, 0.58], [0.16, 0.46], [-0.2, 0.38], [-0.62, 0.62], [-1.02, 0.5]], 0.24, 0xc89a60, hard);
  b.box(2.1, 0.17, 0.12, dk, { x: 1.35, y: -0.09, z: 0.12, ...hard }).box(0.55, 0.3, 0.12, hi, { x: 2.55, y: -0.13, z: 0.1, rz: 0.12, ...hard }).box(0.62, 0.42, 0.06, dk, { x: -0.35, y: -0.2, z: 0.14, snow: 0 });
  for (let i = 0; i < 3; i++) b.box(0.07, 0.1, 0.1, C.gold, { x: 2.38 + i * 0.17, y: 0.18, z: 0.12, snow: 0 });
  b.pop();
  // head, hair and the hat
  b.cyl(0.17, 0.2, 0.3, 7, br, { y: 3.6, ...g }).sphere(0.36, br, { y: 4.14, sy: 1.18, detail: 0, ...g }).box(0.5, 0.6, 0.3, dk, { y: 3.7, z: -0.24, ...hard });
  b.push(0, 4.46, -0.06).cyl(0.96, 1.0, 0.09, 14, dk, { rx: -0.2, snow: 0.8, mat: 'metal' }).cyl(0.42, 0.46, 0.42, 12, br, { y: 0.06, rx: -0.2, snow: 0.9, mat: 'metal' }).cyl(0.475, 0.485, 0.12, 12, hi, { y: 0.1, rx: -0.2, mat: 'metal', snow: 0 }).pop();
  for (const s of [-1, 1]) b.box(0.12, 0.05, 0.05, dk, { x: s * 0.14, y: 4.2, z: 0.34, snow: 0 });
  b.box(0.1, 0.16, 0.12, hi, { y: 4.04, z: 0.36, snow: 0 });
  // scarf, the only thing up here that is not bronze
  b.torus(0.33, 0.13, C.red, { y: 3.64, rx: Math.PI / 2, segs: 12, snow: 0.3, mat: 'cloth', smooth: true }).box(0.3, 1.15, 0.12, C.red, { x: 0.3, y: 2.62, z: 0.52, rz: 0.12, snow: 0, mat: 'cloth' }).box(0.3, 0.9, 0.12, C.red, { x: -0.02, y: 2.85, z: 0.56, rz: -0.14, snow: 0, mat: 'cloth' });
  for (const [sx, sy, r] of [[0.38, 2.82, 0.12], [0.35, 3.12, 0.12], [-0.05, 3.1, -0.14]] as const) b.box(0.31, 0.12, 0.13, C.cream, { x: sx, y: sy, z: 0.535, rz: r, snow: 0, mat: 'cloth' });
  b.pop();
  wreath(b, 0, 1.35, 1.8, 0.62);
  // footlights, candles and presents left by admirers
  for (let i = 0; i < 6; i++) { const a = 0.35 + i * 0.49; b.push(Math.cos(a) * 2.95, 0.35, Math.sin(a) * 2.95).cyl(0.1, 0.1, 0.3, 6, C.cream, { snow: 0 }).bulb(0, 0.45, 0, C.amber, 0.9, 0.5).pop(); }
  gift(b, -1.9, 0.7, 1.5, 0.75, 0x24504c, C.gold, 0.4); gift(b, 1.95, 0.7, 1.35, 0.6, C.red, C.cream, 0.8);
  glowCard(b, 0, 4.2, 1.2, 4.4, C.amber, 0.14);
  b.pool(0, 1.8, 5.5, C.amber, 0.46);
  b.pop();
  lamp(b, x - 5.4, z + 3); lamp(b, x + 5.6, z + 2);
  ctx.add(b); ctx.solid(x, z, 4, 4, 7.6);
}

/** Bandstand on the lawn, strung with lights. */
function gazebo(ctx: WorldCtx) {
  const b = new Builder(), [x, z] = GAZEBO, R = 4.3, n = 8, w = 0xd6d0c2, roof = 0x3c4a4a, P = (i: number, r: number, y: number): [number, number, number] => { const a = ((i + 0.5) / n) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  b.push(x, 0, z);
  const oct = Math.PI / 8;
  b.cyl(R + 0.75, R + 0.9, 0.9, 8, C.limestone, { ry: oct }).cyl(R + 0.45, R + 0.45, 0.14, 8, 0x7a5a42, { y: 0.9, ry: oct, snow: 0.12, mat: 'wood' });
  for (let i = 0; i < 3; i++) b.box(2.8, 0.3 * (3 - i), 0.55, 0xa8a094, { mat: 'stone', snow: 0.6, z: R + 0.7 + i * 0.5, x: 0 });
  for (let i = 0; i < n; i++) {
    const p = P(i, R, 1), q = P(i + 1, R, 1);
    b.cyl(0.15, 0.18, 4.1, 7, w, { x: p[0], y: 1, z: p[2], snow: 0 }).cyl(0.3, 0.3, 0.18, 7, w, { x: p[0], y: 4.95, z: p[2], snow: 0 });
    for (let k = 0; k < 6; k++) b.bulb(p[0] + Math.cos(k * 2) * 0.2, 1.4 + k * 0.6, p[2] + Math.sin(k * 2) * 0.2, WARM_BULBS[k % 3], 0.42, 0.2);
    if (i !== 1) { // open toward the steps
      b.rod([p[0], 2.0, p[2]], [q[0], 2.0, q[2]], 0.09, w, { snow: 0.8 }).rod([p[0], 1.3, p[2]], [q[0], 1.3, q[2]], 0.07, w, { snow: 0.3 });
      for (let k = 1; k < 5; k++) { const t = k / 5, u = p[0] + (q[0] - p[0]) * t, v = p[2] + (q[2] - p[2]) * t; b.rod([u, 1.3, v], [u, 2, v], 0.05, w, { snow: 0, sides: 4 }); }
      garland(b, [p[0] * 1.03, 2.0, p[2] * 1.03], [q[0] * 1.03, 2.0, q[2] * 1.03], 0.25, WARM_BULBS);
    }
    b.rod([p[0], 5.1, p[2]], [q[0], 5.1, q[2]], 0.17, w, { snow: 0.6 });
    b.lights(P(i, R + 0.75, 5.0), P(i + 1, R + 0.75, 5.0), WARM_BULBS, { gap: 0.5, size: 0.5, sag: 0.18, twinkle: 0.2 });
    b.lights(P(i, R + 0.7, 5.35), P(i, 1.25, 7.6), WARM_BULBS, { gap: 0.6, size: 0.42, twinkle: 0.2 });
  }
  b.cyl(1.3, R + 0.85, 2.3, 8, roof, { y: 5.2, ry: oct, snow: 0.95, mat: 'shingle' }).cyl(1.05, 1.05, 0.9, 8, w, { y: 7.5, ry: oct, snow: 0 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.pane(0.55, 0.6, C.amber, { x: Math.sin(a) * 0.99, y: 7.62, z: Math.cos(a) * 0.99, ry: a, glow: 0.36 }); }
  b.cone(1.5, 1.7, 8, roof, { y: 8.35, ry: oct, snow: 0.95, mat: 'shingle' }).sphere(0.2, C.gold, { y: 10.1, mat: 'metal', smooth: true, detail: 0 }).rod([0, 10.1, 0], [0, 10.9, 0], 0.05, C.gold, { mat: 'metal', snow: 0, sides: 4 });
  // the tree everyone gathers round
  xmasTree(b, 0, 1.04, 0, 3.6, { size: 0.5 });
  gift(b, 1.3, 1.04, 0.9, 0.7, C.red, C.gold, 0.3); gift(b, -1.2, 1.04, 1.1, 0.6, 0x24504c, C.cream, 0.9);
  b.pool(0, 0, 4.6, C.amber, 0.5, 1.2).pool(0, 5.5, 4.5, C.amber, 0.24);
  b.pop();
  ctx.add(b); ctx.solid(x, z, 10, 10, 9);
}

/** Tall twin-arm masts down the middle of I-35. */
function highwayMasts(p: Patches) {
  for (let z = -390; z < 400; z += 44) {
    const x = 152;
    if (onBridge(x, z, 0) || shoreDist(x, z) < 6 || ROADS.some((r) => r.id !== 'i35' && Math.abs(crossZ(r.pts, x) - z) < 12)) continue;
    const b = p.at(x, z); b.push(x, 0, z);
    b.cyl(0.14, 0.26, 10, 7, 0x5a5f64, { y: 0.8, snow: 0, smooth: true, mat: 'metal' }).rod([-3.6, 10.9, 0], [0, 10.5, 0], 0.1, 0x5a5f64, { snow: 0.7 }).rod([3.6, 10.9, 0], [0, 10.5, 0], 0.1, 0x5a5f64, { snow: 0.7 });
    for (const s of [-3.8, 3.8]) { b.box(1.2, 0.2, 0.5, 0x5a5f64, { x: s, y: 10.8 }).box(1, 0.1, 0.4, 0xffe2b0, { x: s, y: 10.68, glow: 0.9 }).pool(s * 1.6, 0, 9, 0xffc98a, 0.3); glowCard(b, s, 10.6, 0, 2.6, 0xffc98a, 0.3); }
    wreath(b, 0, 8.6, 0.3, 0.95); b.pop();
  }
}
/** z where a road crosses the given x (far away if it does not). */
function crossZ(pts: V2[], x: number): number {
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    if (ax !== bx && x >= Math.min(ax, bx) && x <= Math.max(ax, bx)) return az + ((bz - az) * (x - ax)) / (bx - ax);
  }
  return 1e9;
}

export default function greenery(ctx: WorldCtx) {
  const p = new Patches();
  streetLamps(p); avenueSwags(p); highwayMasts(p); shoreTrees(p); parks(p); trailLife(p);
  p.build(ctx);
  guitarist(ctx); gazebo(ctx);
}
