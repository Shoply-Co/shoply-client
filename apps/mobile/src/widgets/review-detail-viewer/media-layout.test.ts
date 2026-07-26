import { describe, expect, it } from "vitest";
import {
  createStableMediaFrameResolver,
  fitMediaFrameToStickerBounds,
  fitMediaFrameToRenderedStickerBounds,
  getImmersiveMediaFrame,
  getMediaDisplayDimensions
} from "./media-layout";

const viewport = { width: 390, height: 844 };

describe("getImmersiveMediaFrame", () => {
  it("uses an immersive portrait frame within the documented 78–92vh range", () => {
    const frame = getImmersiveMediaFrame({ width: 1080, height: 1920 }, viewport);

    expect(frame.width).toBeCloseTo(398.79);
    expect(frame.height).toBeCloseTo(708.96);
    expect(frame.left).toBeCloseTo(-4.395);
    expect(frame.top).toBeCloseTo(67.52);
  });

  it("crops landscape media instead of shrinking it into a short letterbox", () => {
    const frame = getImmersiveMediaFrame({ width: 1920, height: 1080 }, viewport);

    expect(frame.width).toBeCloseTo(840.2489);
    expect(frame.height).toBeCloseTo(472.64);
    expect(frame.left).toBeCloseTo(-225.1244);
    expect(frame.top).toBeCloseTo(185.68);
  });

  it("gives square media a 78vh full-width crop", () => {
    const frame = getImmersiveMediaFrame({ width: 1080, height: 1080 }, viewport);

    expect(frame.height).toBeCloseTo(658.32);
    expect(frame.width).toBeCloseTo(658.32);
    expect(frame.left).toBeCloseTo(-134.16);
    expect(frame.top).toBeCloseTo(92.84);
  });

  it("keeps very tall media full-width and clips only outside the viewport", () => {
    expect(getImmersiveMediaFrame({ width: 900, height: 2400 }, viewport)).toEqual({
      width: 390,
      height: 1040,
      left: 0,
      top: -98
    });
  });

  it("uses the viewport until missing source dimensions are resolved", () => {
    expect(getImmersiveMediaFrame({ width: null, height: null }, viewport)).toEqual({
      width: 390,
      height: 844,
      left: 0,
      top: 0
    });
  });

  it("keeps video in the full-screen editor coordinate space when dimensions arrive", () => {
    const resolveFrame = createStableMediaFrameResolver(viewport);
    const initialFrame = resolveFrame({
      id: "video-1",
      mediaType: "video",
      width: null,
      height: null
    });
    const frameAfterMetadata = resolveFrame({
      id: "video-1",
      mediaType: "video",
      width: 900,
      height: 2400
    });

    expect(initialFrame.width).toBe(390);
    expect(initialFrame.height).toBe(844);
    expect(initialFrame.left).toBe(0);
    expect(initialFrame.top).toBe(0);
    expect(frameAfterMetadata).toBe(initialFrame);
  });

  it("keeps the last known frame if dimensions are temporarily omitted", () => {
    const resolveFrame = createStableMediaFrameResolver(viewport);
    const knownFrame = resolveFrame({
      id: "image-1",
      mediaType: "image",
      width: 1080,
      height: 1080
    });

    expect(
      resolveFrame({
        id: "image-1",
        mediaType: "image",
        width: null,
        height: null
      })
    ).toBe(knownFrame);
  });

  it("does not apply image crop geometry to a newly displayed landscape video", () => {
    const resolveFrame = createStableMediaFrameResolver(viewport);

    expect(
      resolveFrame({
        id: "video-2",
        mediaType: "video",
        width: 1920,
        height: 1080
      })
    ).toEqual({ width: 390, height: 844, left: 0, top: 0 });
  });

  it.each([
    { width: 360, height: 780 },
    { width: 430, height: 932 }
  ])("preserves the source aspect ratio on a $width x $height device", (deviceViewport) => {
    const frame = getImmersiveMediaFrame({ width: 1920, height: 1080 }, deviceViewport);

    expect(frame.width / frame.height).toBeCloseTo(1920 / 1080);
    expect(frame.width).toBeGreaterThanOrEqual(deviceViewport.width);
    expect(frame.height).toBeGreaterThanOrEqual(deviceViewport.height * 0.56);
    expect(frame.height).toBeLessThanOrEqual(deviceViewport.height);
    expect(frame.top).toBeGreaterThanOrEqual(0);
  });
});

describe("getMediaDisplayDimensions", () => {
  it("uses rotation-aware video thumbnail dimensions ahead of stored raw dimensions", () => {
    expect(
      getMediaDisplayDimensions(
        { mediaType: "video", width: 1920, height: 1080 },
        { width: 1080, height: 1920 }
      )
    ).toEqual({ width: 1080, height: 1920 });
  });

  it("falls back to stored video dimensions until measured display dimensions are ready", () => {
    expect(
      getMediaDisplayDimensions(
        { mediaType: "video", width: 1920, height: 1080 },
        { width: null, height: null }
      )
    ).toEqual({ width: 1920, height: 1080 });
  });

  it("uses loaded image dimensions when stored metadata has the wrong orientation", () => {
    expect(
      getMediaDisplayDimensions(
        { mediaType: "image", width: 1200, height: 1600 },
        { width: 1920, height: 1080 }
      )
    ).toEqual({ width: 1920, height: 1080 });
  });

  it("keeps stable stored dimensions when loaded media has the same aspect ratio", () => {
    expect(
      getMediaDisplayDimensions(
        { mediaType: "image", width: 1080, height: 1350 },
        { width: 864, height: 1080 }
      )
    ).toEqual({ width: 1080, height: 1350 });
  });
});

describe("fitMediaFrameToStickerBounds", () => {
  it("keeps the immersive frame unchanged when the image has no stickers", () => {
    const frame = getImmersiveMediaFrame({ width: 1080, height: 1350 }, viewport);

    expect(fitMediaFrameToStickerBounds(frame, viewport, [])).toBe(frame);
  });

  it("pans an edge sticker into view without shrinking a frame that has enough room", () => {
    const frame = getImmersiveMediaFrame({ width: 1080, height: 1350 }, viewport);
    const fitted = fitMediaFrameToStickerBounds(frame, viewport, [
      { xRatio: 0.92, yRatio: 0.5, widthRatio: 0.32, heightRatio: 0.1 }
    ]);

    expect(fitted.width).toBe(frame.width);
    expect(fitted.height).toBe(frame.height);
    expect(fitted.left).toBeLessThan(frame.left);
    expect(fitted.left + fitted.width).toBeCloseTo(viewport.width - 8);
  });

  it("shrinks and pans only enough to keep widely spread stickers visible", () => {
    const frame = getImmersiveMediaFrame({ width: 1080, height: 1350 }, viewport);
    const stickers = [
      { xRatio: 0.24, yRatio: 0.24, widthRatio: 0.24, heightRatio: 0.16 },
      { xRatio: 0.54, yRatio: 0.51, widthRatio: 0.34, heightRatio: 0.095 },
      { xRatio: 0.76, yRatio: 0.79, widthRatio: 0.32, heightRatio: 0.095 }
    ];
    const fitted = fitMediaFrameToStickerBounds(frame, viewport, stickers);

    expect(fitted.width).toBeLessThan(frame.width);
    expect(fitted.width).toBeGreaterThan(viewport.width);
    expect(fitted.width / fitted.height).toBeCloseTo(frame.width / frame.height);
    for (const sticker of stickers) {
      const widthRatio = Math.min(1, Math.max(0.04, sticker.widthRatio));
      const leftRatio = Math.min(
        1 - widthRatio,
        Math.max(0, sticker.xRatio - widthRatio / 2)
      );
      const stickerLeft = fitted.left + leftRatio * fitted.width;
      const stickerRight = stickerLeft + widthRatio * fitted.width;

      expect(stickerLeft).toBeGreaterThanOrEqual(7.999);
      expect(stickerRight).toBeLessThanOrEqual(viewport.width - 7.999);
    }
  });

  it("iterates with final rendered pixel sizes for edge CTAs and hotspots", () => {
    const frame = getImmersiveMediaFrame({ width: 1080, height: 1350 }, viewport);
    const stickers = [
      {
        kind: "hotspot",
        xRatio: 0.08,
        yRatio: 0.3,
        widthRatio: 0.04,
        heightRatio: 0.04
      },
      {
        kind: "button",
        xRatio: 0.92,
        yRatio: 0.72,
        widthRatio: 0.12,
        heightRatio: 0.1
      }
    ] as const;
    const getDisplaySize = (sticker: (typeof stickers)[number]) =>
      sticker.kind === "hotspot" ? { width: 42, height: 42 } : { width: 124, height: 56 };
    const fitted = fitMediaFrameToRenderedStickerBounds(
      frame,
      viewport,
      stickers,
      getDisplaySize
    );

    for (const sticker of stickers) {
      const size = getDisplaySize(sticker);
      const left =
        fitted.left + stickerPixelOrigin(sticker.xRatio, fitted.width, size.width);
      const top =
        fitted.top + stickerPixelOrigin(sticker.yRatio, fitted.height, size.height);

      expect(left).toBeGreaterThanOrEqual(7.99);
      expect(left + size.width).toBeLessThanOrEqual(viewport.width - 7.99);
      expect(top).toBeGreaterThanOrEqual(7.99);
      expect(top + size.height).toBeLessThanOrEqual(viewport.height - 7.99);
    }
  });
});

describe("createStableMediaFrameResolver", () => {
  it("uses immersive source geometry for images and editor viewport geometry for videos", () => {
    const resolveFrame = createStableMediaFrameResolver(viewport);

    expect(
      resolveFrame({
        id: "tall-image",
        mediaType: "image",
        width: 900,
        height: 2400
      })
    ).toEqual({ width: 390, height: 1040, left: 0, top: -98 });
    expect(
      resolveFrame({
        id: "tall-video",
        mediaType: "video",
        width: 900,
        height: 2400
      })
    ).toEqual({ width: 390, height: 844, left: 0, top: 0 });
  });

  it("does not reuse a cached frame if a cache key changes media type", () => {
    const resolveFrame = createStableMediaFrameResolver(viewport);

    const imageFrame = resolveFrame({
      cacheKey: "review-1:media-1",
      id: "media-1",
      mediaType: "image",
      width: 900,
      height: 2400
    });

    const videoFrame = resolveFrame({
      cacheKey: "review-1:media-1",
      id: "media-1",
      mediaType: "video",
      width: 900,
      height: 2400
    });

    expect(videoFrame).not.toBe(imageFrame);
    expect(videoFrame).toEqual({ width: 390, height: 844, left: 0, top: 0 });
  });
});

function stickerPixelOrigin(centerRatio: number, frameLength: number, stickerLength: number) {
  return Math.min(
    Math.max(0, frameLength - stickerLength),
    Math.max(0, centerRatio * frameLength - stickerLength / 2)
  );
}
