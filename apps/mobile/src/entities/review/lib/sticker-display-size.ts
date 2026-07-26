interface ReviewButtonStickerDisplaySizeInput {
  frameWidth: number;
  frameHeight: number;
  widthRatio: number;
  heightRatio: number;
  label: string;
}

interface ReviewStickerDisplaySizeInput extends ReviewButtonStickerDisplaySizeInput {
  stickerType: string;
  visualVariant?: string | null;
  emoji?: string | null;
}

export interface ReviewButtonStickerDisplaySize {
  width: number;
  height: number;
}

export function getReviewButtonStickerDisplaySize({
  frameWidth,
  frameHeight,
  widthRatio,
  heightRatio
}: ReviewButtonStickerDisplaySizeInput): ReviewButtonStickerDisplaySize {
  const safeFrameWidth = positiveOr(frameWidth, 1);
  const safeFrameHeight = positiveOr(frameHeight, 1);
  const safeWidthRatio = positiveDisplayRatio(widthRatio);
  const safeHeightRatio = positiveDisplayRatio(heightRatio);

  return {
    width: safeFrameWidth * safeWidthRatio,
    height: safeFrameHeight * safeHeightRatio
  };
}

export function getReviewStickerDisplaySize({
  frameWidth,
  frameHeight,
  widthRatio,
  heightRatio,
  label,
  stickerType,
  visualVariant,
  emoji
}: ReviewStickerDisplaySizeInput): ReviewButtonStickerDisplaySize {
  if (stickerType === "hotspot_dot") {
    return { width: 42, height: 42 };
  }

  const isPlainButton =
    stickerType === "button" && !emoji && (!visualVariant || visualVariant === "pill");
  if (isPlainButton) {
    return getReviewButtonStickerDisplaySize({
      frameWidth,
      frameHeight,
      widthRatio,
      heightRatio,
      label
    });
  }

  return {
    width: positiveOr(frameWidth, 1) * positiveDisplayRatio(widthRatio),
    height: positiveOr(frameHeight, 1) * positiveDisplayRatio(heightRatio)
  };
}

function positiveDisplayRatio(value: number) {
  if (!Number.isFinite(value)) return 0.04;
  if (value <= 0) return 0.04;
  return Math.min(1, value);
}

function positiveOr(value: number, fallback: number) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}
