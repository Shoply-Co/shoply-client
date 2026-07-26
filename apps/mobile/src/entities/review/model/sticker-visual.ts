export function isReviewStickerArtwork(input: {
  stickerType: string;
  visualVariant?: string | null;
  emoji?: string | null;
}) {
  return (
    (input.stickerType === "button" || input.stickerType === "asset_cutout") &&
    !input.emoji &&
    Boolean(input.visualVariant) &&
    input.visualVariant !== "pill" &&
    input.visualVariant !== "emoji"
  );
}

export function isReviewStickerBakedDecoration(input: {
  stickerType: string;
  visualVariant?: string | null;
  emoji?: string | null;
}) {
  return input.stickerType === "text" || input.visualVariant === "emoji" || Boolean(input.emoji);
}
