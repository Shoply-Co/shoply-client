import { describe, expect, it } from "vitest";
import {
  getStickerInteractionGeometry,
  getStickerResizeScaleRange,
  getStickerResizeTargetOrigin,
  nextStickerSize,
  STICKER_DRAG_TARGET_MIN_SIZE,
  STICKER_RESIZE_TARGET_SIZE
} from "./sticker-resize";

describe("sticker resize limits", () => {
  it("lets a newly added sticker shrink to exactly half of its initial ratios", () => {
    expect(
      getStickerResizeScaleRange({
        currentWidthRatio: 0.32,
        currentHeightRatio: 0.095,
        initialWidthRatio: 0.32,
        initialHeightRatio: 0.095,
        maxWidthRatio: 0.86,
        maxHeightRatio: 0.52
      })
    ).toMatchObject({
      minWidthRatio: 0.16,
      minHeightRatio: 0.0475,
      minScale: 0.5
    });
  });

  it("returns an enlarged sticker to half of the original size, not half of the enlarged size", () => {
    const range = getStickerResizeScaleRange({
      currentWidthRatio: 0.64,
      currentHeightRatio: 0.19,
      initialWidthRatio: 0.32,
      initialHeightRatio: 0.095,
      maxWidthRatio: 0.86,
      maxHeightRatio: 0.52
    });
    const next = nextStickerSize({
      canvasSize: { width: 360, height: 450 },
      resizeScale: range.minScale,
      currentWidthRatio: 0.64,
      currentHeightRatio: 0.19,
      minWidthRatio: range.minWidthRatio,
      minHeightRatio: range.minHeightRatio,
      maxWidthRatio: 0.86,
      maxHeightRatio: 0.52,
      currentX: 64.8,
      currentY: 182.25,
      currentWidth: 230.4,
      currentHeight: 85.5
    });

    expect(range.minScale).toBe(0.25);
    expect(next.widthRatio).toBe(0.16);
    expect(next.heightRatio).toBe(0.0475);
  });

  it("keeps aspect ratio while clamping the resized sticker around its center", () => {
    const next = nextStickerSize({
      canvasSize: { width: 360, height: 450 },
      resizeScale: 0.1,
      currentWidthRatio: 0.24,
      currentHeightRatio: 0.16,
      minWidthRatio: 0.12,
      minHeightRatio: 0.08,
      maxWidthRatio: 0.95,
      maxHeightRatio: 0.82,
      currentX: 0,
      currentY: 0,
      currentWidth: 86.4,
      currentHeight: 72
    });

    expect(next.widthRatio).toBe(0.12);
    expect(next.heightRatio).toBe(0.08);
    expect(next.width / next.height).toBeCloseTo(86.4 / 72);
    expect(next.x).toBe(21.6);
    expect(next.y).toBe(18);
  });

  it("keeps an enlarged edge sticker inside the normalized canvas", () => {
    const next = nextStickerSize({
      canvasSize: { width: 360, height: 450 },
      resizeScale: 2,
      currentWidthRatio: 0.24,
      currentHeightRatio: 0.16,
      minWidthRatio: 0.12,
      minHeightRatio: 0.08,
      maxWidthRatio: 0.95,
      maxHeightRatio: 0.82,
      currentX: 273.6,
      currentY: 378,
      currentWidth: 86.4,
      currentHeight: 72
    });

    expect(next.x).toBe(187.2);
    expect(next.y).toBe(306);
    expect(next.x + next.width).toBeLessThanOrEqual(360);
    expect(next.y + next.height).toBeLessThanOrEqual(450);
  });
});

describe("sticker interaction geometry", () => {
  it("keeps the drag target at least 48 by 48 without inflating the visual", () => {
    const geometry = getStickerInteractionGeometry({
      canvasSize: { width: 360, height: 450 },
      visualX: 100,
      visualY: 100,
      visualWidth: 20,
      visualHeight: 18
    });

    expect(geometry.width).toBe(STICKER_DRAG_TARGET_MIN_SIZE);
    expect(geometry.height).toBe(STICKER_DRAG_TARGET_MIN_SIZE);
    expect(geometry.visualOffsetX).toBe(14);
    expect(geometry.visualOffsetY).toBe(15);
  });

  it("does not expand a drag wrapper that is already larger than the minimum target", () => {
    const geometry = getStickerInteractionGeometry({
      canvasSize: { width: 360, height: 450 },
      visualX: 90,
      visualY: 120,
      visualWidth: 160,
      visualHeight: 72
    });

    expect(geometry).toMatchObject({
      x: 90,
      y: 120,
      width: 160,
      height: 72,
      visualOffsetX: 0,
      visualOffsetY: 0
    });
  });

  it("keeps the minimum drag and resize targets inside the top-left canvas edge", () => {
    const geometry = getStickerInteractionGeometry({
      canvasSize: { width: 360, height: 450 },
      visualX: 0,
      visualY: 0,
      visualWidth: 20,
      visualHeight: 18
    });

    expect(geometry).toMatchObject({
      x: 0,
      y: 0,
      width: STICKER_DRAG_TARGET_MIN_SIZE,
      height: STICKER_DRAG_TARGET_MIN_SIZE,
      visualOffsetX: 0,
      visualOffsetY: 0,
      resizeTargetX: 0,
      resizeTargetY: 0,
      resizeTargetWidth: STICKER_RESIZE_TARGET_SIZE,
      resizeTargetHeight: STICKER_RESIZE_TARGET_SIZE
    });
  });

  it("keeps the minimum drag and resize targets inside the bottom-right canvas edge", () => {
    const geometry = getStickerInteractionGeometry({
      canvasSize: { width: 360, height: 450 },
      visualX: 340,
      visualY: 432,
      visualWidth: 20,
      visualHeight: 18
    });

    expect(geometry).toMatchObject({
      x: 312,
      y: 402,
      width: STICKER_DRAG_TARGET_MIN_SIZE,
      height: STICKER_DRAG_TARGET_MIN_SIZE,
      visualOffsetX: 28,
      visualOffsetY: 30,
      resizeTargetX: 316,
      resizeTargetY: 406,
      resizeTargetWidth: STICKER_RESIZE_TARGET_SIZE,
      resizeTargetHeight: STICKER_RESIZE_TARGET_SIZE
    });
    expect(geometry.x + geometry.width).toBeLessThanOrEqual(360);
    expect(geometry.y + geometry.height).toBeLessThanOrEqual(450);
    expect(geometry.resizeTargetX + geometry.resizeTargetWidth).toBeLessThanOrEqual(360);
    expect(geometry.resizeTargetY + geometry.resizeTargetHeight).toBeLessThanOrEqual(450);
  });

  it("keeps an active resize target usable when the scaled corner extends past the canvas", () => {
    expect(
      getStickerResizeTargetOrigin({
        canvasSize: { width: 360, height: 450 },
        cornerX: 420,
        cornerY: 510,
        targetWidth: STICKER_RESIZE_TARGET_SIZE,
        targetHeight: STICKER_RESIZE_TARGET_SIZE
      })
    ).toEqual({ x: 316, y: 406 });
  });
});
