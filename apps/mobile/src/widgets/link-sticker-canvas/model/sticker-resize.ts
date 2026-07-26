export const STICKER_MINIMUM_SCALE = 0.5;
export const STICKER_DRAG_TARGET_MIN_SIZE = 48;
export const STICKER_RESIZE_TARGET_SIZE = 44;

const stickerMaximumGestureScale = 5.5;

export interface StickerCanvasSize {
  width: number;
  height: number;
}

interface StickerInteractionGeometryInput {
  canvasSize: StickerCanvasSize;
  visualX: number;
  visualY: number;
  visualWidth: number;
  visualHeight: number;
}

interface StickerResizeScaleRangeInput {
  currentWidthRatio: number;
  currentHeightRatio: number;
  initialWidthRatio: number;
  initialHeightRatio: number;
  maxWidthRatio: number;
  maxHeightRatio: number;
}

interface StickerResizeTargetOriginInput {
  canvasSize: StickerCanvasSize;
  cornerX: number;
  cornerY: number;
  targetWidth: number;
  targetHeight: number;
}

interface NextStickerSizeInput {
  canvasSize: StickerCanvasSize;
  resizeScale: number;
  currentWidthRatio: number;
  currentHeightRatio: number;
  minWidthRatio: number;
  minHeightRatio: number;
  maxWidthRatio: number;
  maxHeightRatio: number;
  currentX: number;
  currentY: number;
  currentWidth: number;
  currentHeight: number;
}

export function getStickerResizeScaleRange({
  currentWidthRatio,
  currentHeightRatio,
  initialWidthRatio,
  initialHeightRatio,
  maxWidthRatio,
  maxHeightRatio
}: StickerResizeScaleRangeInput) {
  "worklet";
  const safeCurrentWidthRatio = positiveOr(currentWidthRatio, 0.001);
  const safeCurrentHeightRatio = positiveOr(currentHeightRatio, 0.001);
  const safeInitialWidthRatio = positiveOr(initialWidthRatio, safeCurrentWidthRatio);
  const safeInitialHeightRatio = positiveOr(initialHeightRatio, safeCurrentHeightRatio);
  const minWidthRatio = safeInitialWidthRatio * STICKER_MINIMUM_SCALE;
  const minHeightRatio = safeInitialHeightRatio * STICKER_MINIMUM_SCALE;
  const minScale = Math.max(
    minWidthRatio / safeCurrentWidthRatio,
    minHeightRatio / safeCurrentHeightRatio
  );
  const maxScale = Math.max(
    minScale,
    Math.min(
      stickerMaximumGestureScale,
      positiveOr(maxWidthRatio, safeCurrentWidthRatio) / safeCurrentWidthRatio,
      positiveOr(maxHeightRatio, safeCurrentHeightRatio) / safeCurrentHeightRatio
    )
  );

  return {
    minWidthRatio,
    minHeightRatio,
    minScale,
    maxScale
  };
}

export function nextStickerSize({
  canvasSize,
  resizeScale,
  currentWidthRatio,
  currentHeightRatio,
  minWidthRatio,
  minHeightRatio,
  maxWidthRatio,
  maxHeightRatio,
  currentX,
  currentY,
  currentWidth,
  currentHeight
}: NextStickerSizeInput) {
  "worklet";
  const safeCanvasWidth = positiveOr(canvasSize.width, 1);
  const safeCanvasHeight = positiveOr(canvasSize.height, 1);
  const safeCurrentWidthRatio = positiveOr(currentWidthRatio, currentWidth / safeCanvasWidth);
  const safeCurrentHeightRatio = positiveOr(currentHeightRatio, currentHeight / safeCanvasHeight);
  const minimumScale = Math.max(
    positiveOr(minWidthRatio, 0.001) / safeCurrentWidthRatio,
    positiveOr(minHeightRatio, 0.001) / safeCurrentHeightRatio
  );
  const maximumScale = Math.max(
    minimumScale,
    Math.min(
      positiveOr(maxWidthRatio, safeCurrentWidthRatio) / safeCurrentWidthRatio,
      positiveOr(maxHeightRatio, safeCurrentHeightRatio) / safeCurrentHeightRatio
    )
  );
  const boundedScale = clamp(resizeScale, minimumScale, maximumScale);
  const widthRatio = safeCurrentWidthRatio * boundedScale;
  const heightRatio = safeCurrentHeightRatio * boundedScale;
  const nextWidth = currentWidth * boundedScale;
  const nextHeight = currentHeight * boundedScale;
  const centerX = currentX + currentWidth / 2;
  const centerY = currentY + currentHeight / 2;
  const maxX = Math.max(0, safeCanvasWidth - nextWidth);
  const maxY = Math.max(0, safeCanvasHeight - nextHeight);

  return {
    x: clamp(centerX - nextWidth / 2, 0, maxX),
    y: clamp(centerY - nextHeight / 2, 0, maxY),
    width: nextWidth,
    height: nextHeight,
    widthRatio,
    heightRatio
  };
}

export function getStickerInteractionGeometry({
  canvasSize,
  visualX,
  visualY,
  visualWidth,
  visualHeight
}: StickerInteractionGeometryInput) {
  const canvasWidth = positiveOr(canvasSize.width, 1);
  const canvasHeight = positiveOr(canvasSize.height, 1);
  const safeVisualWidth = Math.min(canvasWidth, positiveOr(visualWidth, 1));
  const safeVisualHeight = Math.min(canvasHeight, positiveOr(visualHeight, 1));
  const safeVisualX = clamp(finiteOr(visualX, 0), 0, canvasWidth - safeVisualWidth);
  const safeVisualY = clamp(finiteOr(visualY, 0), 0, canvasHeight - safeVisualHeight);
  const width = Math.min(canvasWidth, Math.max(STICKER_DRAG_TARGET_MIN_SIZE, safeVisualWidth));
  const height = Math.min(canvasHeight, Math.max(STICKER_DRAG_TARGET_MIN_SIZE, safeVisualHeight));
  const x = containedTargetOrigin(safeVisualX, safeVisualWidth, width, canvasWidth);
  const y = containedTargetOrigin(safeVisualY, safeVisualHeight, height, canvasHeight);
  const resizeTargetWidth = Math.min(STICKER_RESIZE_TARGET_SIZE, canvasWidth);
  const resizeTargetHeight = Math.min(STICKER_RESIZE_TARGET_SIZE, canvasHeight);
  const resizeTarget = getStickerResizeTargetOrigin({
    canvasSize: { width: canvasWidth, height: canvasHeight },
    cornerX: safeVisualX + safeVisualWidth,
    cornerY: safeVisualY + safeVisualHeight,
    targetWidth: resizeTargetWidth,
    targetHeight: resizeTargetHeight
  });

  return {
    x,
    y,
    width,
    height,
    visualOffsetX: safeVisualX - x,
    visualOffsetY: safeVisualY - y,
    resizeTargetX: resizeTarget.x,
    resizeTargetY: resizeTarget.y,
    resizeTargetWidth,
    resizeTargetHeight
  };
}

export function getStickerResizeTargetOrigin({
  canvasSize,
  cornerX,
  cornerY,
  targetWidth,
  targetHeight
}: StickerResizeTargetOriginInput) {
  "worklet";
  const canvasWidth = positiveOr(canvasSize.width, 1);
  const canvasHeight = positiveOr(canvasSize.height, 1);
  const safeTargetWidth = Math.min(canvasWidth, positiveOr(targetWidth, 1));
  const safeTargetHeight = Math.min(canvasHeight, positiveOr(targetHeight, 1));

  return {
    x: clamp(finiteOr(cornerX, 0) - safeTargetWidth / 2, 0, canvasWidth - safeTargetWidth),
    y: clamp(finiteOr(cornerY, 0) - safeTargetHeight / 2, 0, canvasHeight - safeTargetHeight)
  };
}

function containedTargetOrigin(
  visualOrigin: number,
  visualLength: number,
  targetLength: number,
  canvasLength: number
) {
  const minimum = Math.max(0, visualOrigin + visualLength - targetLength);
  const maximum = Math.min(visualOrigin, canvasLength - targetLength);
  return clamp(visualOrigin + visualLength / 2 - targetLength / 2, minimum, maximum);
}

function positiveOr(value: number, fallback: number) {
  "worklet";
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function finiteOr(value: number, fallback: number) {
  "worklet";
  return Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, minimum: number, maximum: number) {
  "worklet";
  return Math.min(maximum, Math.max(minimum, value));
}
