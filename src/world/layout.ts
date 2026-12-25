/**
 * The compressed map of Austin.
 *
 * World axes follow the downtown street grid: +x = "grid east", -z = "grid north". The real grid is tilted
 * clockwise from true north, and the camera is yawed by CAMERA_YAW so true north is up on screen, just as on a map.
 * Origin = Congress Avenue at 6th Street. Roughly 1 unit = 6 m between landmarks; buildings are drawn oversized.
 */
export const CAMERA_YAW = 0.42;

/** Rotation (ry) that makes a south-facing facade look straight at the camera. Cotton Street runs at this angle. */
export const FACE_CAMERA = CAMERA_YAW;

export type V2 = [number, number];

export const BOUNDS = { minX: -390, maxX: 430, minZ: -350, maxZ: 340 };
/** Built scenery extends a little past the flyable area so the edge of the world is never visible. */
export const EDGE = 130;

/* ------------ landmark anchor points (x, z) and reserved footprints ------------ */
export interface Site { x: number; z: number; w: number; d: number; label: string }
export const SITES = {
  capitol: { x: 0, z: -165, w: 104, d: 92, label: 'Texas State Capitol' },
  utTower: { x: -22, z: -300, w: 70, d: 56, label: 'UT Tower' },
  frost: { x: 24, z: 44, w: 28, d: 28, label: 'Frost Bank Tower' },
  independent: { x: -138, z: 28, w: 34, d: 34, label: 'The Independent' },
  library: { x: -148, z: 77, w: 48, d: 34, label: 'Austin Central Library' },
  driskill: { x: 24, z: -14, w: 26, d: 18, label: 'The Driskill' },
  sixth: { x: 88, z: 0, w: 96, d: 46, label: 'East Sixth Street' },
  tacos: { x: 250, z: 22, w: 58, d: 34, label: 'East Side Taco Park' },
  soco: { x: 0, z: 262, w: 66, d: 128, label: 'South Congress' },
  greetings: { x: -92, z: 250, w: 40, d: 32, label: 'Greetings Mural' },
  zilker: { x: -300, z: 236, w: 120, d: 100, label: 'Zilker Holiday Tree' },
  carver: { x: 268, z: -92, w: 58, d: 42, label: 'Carver Branch Library' },
  cotton: { x: 252, z: -166, w: 54, d: 46, label: 'Cotton Street' },
  rainey: { x: 104, z: 92, w: 40, d: 40, label: 'Rainey Street' },
} as const satisfies Record<string, Site>;
export type SiteId = keyof typeof SITES;

/* ------------ Lady Bird Lake ------------ */
/** Centre line west -> east with half-width. */
export const LAKE: { x: number; z: number; r: number }[] = [
  { x: -540, z: 168, r: 22 }, { x: -430, z: 172, r: 22 }, { x: -330, z: 160, r: 23 }, { x: -250, z: 142, r: 24 },
  { x: -170, z: 134, r: 24 }, { x: -90, z: 132, r: 25 }, { x: 0, z: 140, r: 26 }, { x: 80, z: 158, r: 26 },
  { x: 150, z: 176, r: 25 }, { x: 230, z: 176, r: 27 }, { x: 330, z: 188, r: 30 }, { x: 440, z: 182, r: 30 }, { x: 570, z: 200, r: 30 },
];
/** Lake centre z and half-width at a given x (smoothly interpolated). */
export function lakeAt(x: number): { z: number; r: number } {
  const L = LAKE;
  if (x <= L[0].x) return L[0];
  for (let i = 0; i < L.length - 1; i++) {
    const a = L[i], b = L[i + 1];
    if (x <= b.x) {
      const p = L[Math.max(0, i - 1)], n = L[Math.min(L.length - 1, i + 2)], t = (x - a.x) / (b.x - a.x);
      const cr = (k0: number, k1: number, k2: number, k3: number) => 0.5 * (2 * k1 + (k2 - k0) * t + (2 * k0 - 5 * k1 + 4 * k2 - k3) * t * t + (3 * k1 - k0 - 3 * k2 + k3) * t * t * t);
      return { z: cr(p.z, a.z, b.z, n.z), r: a.r + (b.r - a.r) * t };
    }
  }
  return L[L.length - 1];
}
/** >0 = metres outside the shoreline, <0 = in the water. */
export function shoreDist(x: number, z: number): number { const l = lakeAt(x); return Math.abs(z - l.z) - l.r; }

/* ------------ roads ------------ */
export interface Road { id: string; pts: V2[]; w: number; label?: string; kind: 'avenue' | 'street' | 'highway' | 'lane' }
export const BRIDGE_DECK_Y = 7;
export const CONGRESS_BRIDGE = { x: 0, z0: 108, z1: 172, w: 16 };
export const ROADS: Road[] = [
  { id: 'congress', kind: 'avenue', w: 15, label: 'Congress Ave', pts: [[0, -112], [0, 108]] },
  { id: 'congress-s', kind: 'avenue', w: 15, label: 'South Congress', pts: [[0, 172], [0, 470]] },
  { id: 'i35', kind: 'highway', w: 24, label: 'I-35', pts: [[152, -480], [152, 470]] },
  { id: 'e6', kind: 'street', w: 10, label: 'E 6th St', pts: [[7, 0], [560, 0]] },
  { id: 'w6', kind: 'street', w: 10, label: 'W 6th St', pts: [[-520, 0], [-7, 0]] },
  { id: 'cesar', kind: 'street', w: 10, label: 'Cesar Chavez St', pts: [[-520, 118], [-330, 112], [-250, 104], [-205, 104], [-90, 98], [0, 100], [70, 118], [152, 134], [240, 134], [560, 134]] },
  { id: 'e11', kind: 'street', w: 10, label: 'E 11th St', pts: [[-520, -108], [-60, -108], [60, -108], [178, -52], [560, -52]] },
  { id: 'mlk', kind: 'street', w: 10, label: 'MLK Blvd', pts: [[-520, -232], [152, -232]] },
  { id: 'e12', kind: 'street', w: 9, label: 'E 12th St', pts: [[152, -208], [560, -208]] },
  { id: 'navasota', kind: 'street', w: 8, label: 'Navasota St', pts: [[178, -480], [178, 134]] },
  // Cotton Street really is tilted against the downtown grid; three short blocks, ending at Comal.
  { id: 'cotton', kind: 'lane', w: 8, label: 'Cotton St', pts: [[178, -117.6], [300, -172]] },
  { id: 'angelina', kind: 'lane', w: 7, label: 'Angelina St', pts: [[232, -141.6], [232, -52]] },
  { id: 'lamar', kind: 'street', w: 10, label: 'Lamar Blvd', pts: [[-218, -480], [-218, 470]] },
  { id: 'guad', kind: 'street', w: 10, label: 'Guadalupe St', pts: [[-66, -480], [-66, 470]] },
  { id: 'riverside', kind: 'street', w: 10, label: 'Riverside Dr', pts: [[-218, 192], [-90, 186], [0, 192], [90, 208], [152, 222], [330, 238], [560, 246]] },
  { id: 'barton', kind: 'street', w: 10, label: 'Barton Springs Rd', pts: [[-520, 206], [-218, 206]] },
  { id: 'chicon', kind: 'street', w: 9, label: 'Chicon St', pts: [[372, -480], [372, 134]] },
  { id: 'comal', kind: 'street', w: 8, label: 'Comal St', pts: [[300, -480], [300, 134]] },
];

/* ------------ deliveries ------------ */
export type DeliveryId = 'soco' | 'bridge' | 'zilker' | 'library' | 'independent' | 'capitol' | 'ut' | 'frost' | 'sixth' | 'tacos' | 'carver' | 'cotton';
export interface Delivery {
  id: DeliveryId; name: string; blurb: string;
  /** Where the present lands. y is the landing surface height. */
  x: number; y: number; z: number;
  /** Toast shown on delivery. */
  toast: string;
}
/** Suggested route order. Any stop can be done early except Cotton Street, which unlocks last. */
export const DELIVERIES: Delivery[] = [
  { id: 'soco', name: 'South Congress', blurb: 'Boots, neon and one very good guitar', x: 0, y: 0, z: 262, toast: 'Delivered! South Congress, looking merry.' },
  { id: 'bridge', name: 'Congress Avenue Bridge', blurb: 'Mind the bats', x: 0, y: BRIDGE_DECK_Y, z: 140, toast: 'Delivered! 1.5 million bats say thanks.' },
  { id: 'independent', name: 'The Independent', blurb: 'The Jenga Tower. Do not bump it.', x: -138, y: 0, z: 53, toast: 'Delivered! And nothing fell over.' },
  { id: 'zilker', name: 'Zilker Holiday Tree', blurb: 'Spin underneath until you fall over', x: -300, y: 0, z: 254, toast: 'Delivered! Now go spin under the tree.' },
  { id: 'library', name: 'Austin Central Library', blurb: 'Rooftop garden drop. Shhh.', x: -148, y: 17, z: 77, toast: 'Delivered. (Whispered.)' },
  { id: 'ut', name: 'UT Tower', blurb: "Look for the burnt orange glow", x: -22, y: 0, z: -270, toast: "Delivered! Hook 'em, Santa." },
  { id: 'capitol', name: 'Texas State Capitol', blurb: 'Taller than the other one, you know', x: 0, y: 0, z: -124, toast: 'Delivered! The ayes have it.' },
  { id: 'frost', name: 'Frost Bank Tower', blurb: 'Never has the name fit better', x: 24, y: 0, z: 66, toast: 'Delivered! The owl approves.' },
  { id: 'sixth', name: 'East Sixth Street', blurb: 'Follow the music', x: 88, y: 0, z: 0, toast: 'Delivered! The band plays on.' },
  { id: 'tacos', name: 'East Side Taco Park', blurb: 'Santa accepts breakfast tacos', x: 250, y: 0, z: 30, toast: 'Delivered! Paid in queso.' },
  { id: 'carver', name: 'Carver Branch Library', blurb: 'An East Austin treasure', x: 268, y: 0, z: -72, toast: 'Delivered! Story time is saved.' },
  { id: 'cotton', name: 'Cotton Street', blurb: 'The most important stop of the night', x: 257, y: 0, z: -155, toast: 'Special delivery to Cotton Street!' },
];

/* ------------ easter eggs ------------ */
export type EggId = 'keepMerry' | 'tacoTruck' | 'bats' | 'greetings' | 'cowboySanta' | 'northPole';
export interface Egg { id: EggId; name: string; line: string; x: number; z: number; r: number }
/** Found by flying within r. Positions must match the scenery modules. */
export const EGGS: Egg[] = [
  { id: 'keepMerry', name: 'Keep Austin Merry', line: 'Weird is still allowed.', x: 208, z: 15, r: 17 },
  { id: 'tacoTruck', name: 'Feliz Navi-Taco', line: 'Red or green? Tonight, Christmas.', x: 262, z: 14, r: 17 },
  { id: 'bats', name: 'Bats in Tiny Hats', line: 'Mexican free-tailed. Fully festive.', x: 28, z: 142, r: 20 },
  { id: 'greetings', name: 'Greetings from Austin', line: 'Wish you were here. Oh wait.', x: -92, z: 250, r: 20 },
  { id: 'cowboySanta', name: 'Cowboy Santa', line: 'Ho ho howdy.', x: 26, z: 226, r: 17 },
  { id: 'northPole', name: 'Long Way Home', line: 'North Pole: 3,800 miles. Worth it.', x: -100, z: -258, r: 18 },
];

/* ------------ helpers for scattering scenery ------------ */
/** True if (x,z) is inside a landmark's reserved footprint (grown by margin). */
export function inSite(x: number, z: number, margin = 0): boolean {
  for (const s of Object.values(SITES)) if (Math.abs(x - s.x) < s.w / 2 + margin && Math.abs(z - s.z) < s.d / 2 + margin) return true;
  for (const e of EGGS) if (Math.hypot(x - e.x, z - e.z) < 13 + margin) return true;
  return false;
}
/** Distance from the nearest road EDGE (negative = on the road). */
export function roadDist(x: number, z: number): number {
  let best = 1e9;
  for (const r of ROADS) for (let i = 0; i < r.pts.length - 1; i++) {
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], dx = bx - ax, dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - r.w / 2);
  }
  return best;
}
/** Safe to put a building/tree of radius r here? */
export const isFree = (x: number, z: number, r = 0) => !inSite(x, z, r) && roadDist(x, z) > r && shoreDist(x, z) > r + 3;
