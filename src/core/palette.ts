/**
 * One palette for the whole game: a clear, cold Christmas Eve. The night is deep blue and quiet, snow is blue-white,
 * and all the warmth comes from windows, lamps and string lights.
 */
export const C = {
  // sky
  night: 0x0b0e2e,
  indigo: 0x1d2160,
  violet: 0x5b3f94,
  rose: 0xd6779a,
  // snow and ground
  snow: 0xdde4ee,
  snowShade: 0xa3afc4,
  road: 0x3a3d48,
  roadLine: 0xc9a24e,
  sidewalk: 0x868c98,
  water: 0x101c34,
  // light
  amber: 0xffb648,
  candle: 0xffd58a,
  cream: 0xfff1d6,
  // christmas
  red: 0xb3242c,
  berry: 0x7d1626,
  pine: 0x1f5539,
  pineDark: 0x163c2e,
  mint: 0x86b8a0,
  gold: 0xd9a441,
  ice: 0x9fd8ff,
  // austin
  granite: 0xc4886f, // Capitol sunset-red granite
  graniteDark: 0x9c6352,
  limestone: 0xd2c3a6,
  brick: 0x8a4334,
  burntOrange: 0xbf5700,
  glass: 0x35508f,
  glassLight: 0x6f93cf,
  wood: 0x8a5a3c,
  bark: 0x5a4048,
  oak: 0x3a5a3e,
  teal: 0x2f706d,
  pink: 0xb86a78,
  ink: 0x17191f,
} as const;

/** Classic big-bulb string light colours. */
export const BULBS = [0xff3526, 0x2fae4e, 0xffd08a, 0xff9a2e, 0x3f78ff] as const;
export const WARM_BULBS = [0xffd27a, 0xffe2a6, 0xffc25a] as const;
/** Painted-bungalow colours seen around East Austin. */
export const BUNGALOW = [0x5f8f86, 0xb9924f, 0x9c5a4a, 0x5f7c9c, 0xd8ccb2, 0x6f6a80, 0x70855c, 0xa8716c, 0xb4bfc6] as const;
/** Lit window colours; mostly amber with a few cooler TV-lit rooms. */
export const WINDOWS = [0xffb65c, 0xffa246, 0xffcb82, 0xff963e, 0xffdcaa, 0xffae50, 0x9fd0ff] as const;
