/**
 * One palette for the whole game. Austin is nicknamed the "City of the Violet
 * Crown" for the band of violet light over the hills at dusk, so the night here
 * is indigo-violet with a rose horizon, and everything man-made glows warm.
 */
export const C = {
  // sky
  night: 0x0b0e2e,
  indigo: 0x1d2160,
  violet: 0x5b3f94,
  rose: 0xd6779a,
  // snow and ground
  snow: 0xdfe6ff,
  snowShade: 0xa9b4e6,
  road: 0x4a4c7d,
  roadLine: 0xe9c46a,
  sidewalk: 0x9aa0cf,
  water: 0x1a2a66,
  // light
  amber: 0xffb648,
  candle: 0xffd58a,
  cream: 0xfff1d6,
  // christmas
  red: 0xd8323c,
  berry: 0x9e1b32,
  pine: 0x1f6b4a,
  pineDark: 0x174c3c,
  mint: 0x7fd6b0,
  gold: 0xf6c453,
  ice: 0x9fd8ff,
  // austin
  granite: 0xd9997f, // Capitol sunset-red granite
  graniteDark: 0xb87560,
  limestone: 0xe6d6b8,
  brick: 0xa3503f,
  burntOrange: 0xbf5700,
  glass: 0x35508f,
  glassLight: 0x6f93cf,
  wood: 0x8a5a3c,
  bark: 0x5a4048,
  oak: 0x3f6b4c,
  teal: 0x2f9c95,
  pink: 0xf08aa8,
  ink: 0x1a1838,
} as const;

/** Classic big-bulb string light colours. */
export const BULBS = [0xff3b3b, 0x35d36b, 0x3f8bff, 0xffc02e, 0xff6fc0] as const;
export const WARM_BULBS = [0xffd27a, 0xffe2a6, 0xffc25a] as const;
/** Painted-bungalow colours seen around East Austin. */
export const BUNGALOW = [0x6fb7a8, 0xe9b44c, 0xd97b66, 0x7fa3d1, 0xf0e2c4, 0x9c86c4, 0x86b06b, 0xe38fa3, 0xc9d6df] as const;
/** Lit window colours; mostly amber with a few cooler TV-lit rooms. */
export const WINDOWS = [0xffb65c, 0xffa246, 0xffcb82, 0xff963e, 0xffdcaa, 0xffae50, 0x9fd0ff] as const;
