const LIGHT_TEXT_BACKDROP = "rgba(5, 5, 7, 0.66)";
const DARK_TEXT_BACKDROP = "rgba(255, 255, 255, 0.88)";

export function textStickerBackdropColor(textColor: string) {
  const rgb = parseHexColor(textColor);
  if (!rgb) return LIGHT_TEXT_BACKDROP;

  const luminance = relativeLuminance(rgb);
  // Around 0.18, WCAG contrast against black and white is equal. Choose the
  // opposite plate on either side so every palette color gets its stronger contrast.
  return luminance >= 0.18 ? LIGHT_TEXT_BACKDROP : DARK_TEXT_BACKDROP;
}

function parseHexColor(value: string): [number, number, number] | null {
  const normalized = value.trim().replace(/^#/, "");
  const expanded =
    normalized.length === 3
      ? normalized
          .split("")
          .map((character) => `${character}${character}`)
          .join("")
      : normalized;
  if (!/^[0-9a-f]{6}$/i.test(expanded)) return null;

  return [
    Number.parseInt(expanded.slice(0, 2), 16),
    Number.parseInt(expanded.slice(2, 4), 16),
    Number.parseInt(expanded.slice(4, 6), 16)
  ];
}

function relativeLuminance([red, green, blue]: [number, number, number]) {
  const [r, g, b] = [red, green, blue].map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
