export function artworkLabelMetrics(label: string, baseFontSize: number, maxWidth: number) {
  const rawText = label.trim() || "LINK";
  const minWidth = 34;
  const horizontalPadding = 16;
  const minFontSize = 9;
  const text = fitArtworkLabel(rawText, (maxWidth - horizontalPadding) / minFontSize);
  const units = Math.max(1, textWidthUnits(text));
  const maxTextWidth = maxWidth - horizontalPadding;
  const fontSize = Math.max(minFontSize, Math.min(baseFontSize, maxTextWidth / units));
  const width = Math.min(maxWidth, Math.max(minWidth, units * fontSize + horizontalPadding));

  return { text, width, fontSize };
}

export function textStickerLabelWidth(label: string, fontSizePx: number) {
  return Array.from(label.trim() || "Aa").reduce((total, character) => {
    if (character === " ") return total + fontSizePx * 0.36;
    return total + fontSizePx * (character.charCodeAt(0) > 127 ? 0.92 : 0.58);
  }, 0);
}

function fitArtworkLabel(text: string, maxUnits: number) {
  if (textWidthUnits(text) <= maxUnits) return text;

  const suffix = "...";
  let next = "";
  for (const character of Array.from(text)) {
    if (textWidthUnits(`${next}${character}${suffix}`) > maxUnits) break;
    next += character;
  }

  return next ? `${next}${suffix}` : suffix;
}

function textWidthUnits(text: string) {
  return Array.from(text).reduce((total, character) => {
    if (character === " ") return total + 0.42;
    return total + (character.charCodeAt(0) > 127 ? 0.98 : 0.62);
  }, 0);
}
