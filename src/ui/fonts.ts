/** Canvas signs need the bundled fonts to be ready before they are painted. */
export async function loadFonts() {
  const want = ['400 40px "Shrikhand"', '500 40px "Barlow Condensed"', '600 40px "Barlow Condensed"', '700 40px "Barlow Condensed"'];
  await Promise.race([
    Promise.all(want.map((f) => document.fonts.load(f, 'Austin 0123456789'))),
    new Promise((r) => setTimeout(r, 4000)),
  ]).catch(() => undefined);
}
