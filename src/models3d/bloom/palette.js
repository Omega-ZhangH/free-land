// Keep the sample's light-to-dark petal tones when applying an editor custom color.
export function bloomPalette(T, palettes, color, anchor, shades) {
  if (Object.hasOwn(palettes, color)) return palettes[color];
  if (!/^#[0-9a-f]{6}$/i.test(color)) return palettes.pink;
  const base = palettes.pink;
  const reference = new T.Color(base[anchor]).getHSL({});
  const target = new T.Color(color).getHSL({});
  const tone = new T.Color();
  const palette = { ...base };
  for (const key of shades) {
    const hsl = tone.setHex(base[key]).getHSL({});
    palette[key] = tone.setHSL(
      target.h + hsl.h - reference.h,
      target.s * hsl.s / reference.s,
      target.l + hsl.l - reference.l,
    ).getHex();
  }
  return palette;
}
