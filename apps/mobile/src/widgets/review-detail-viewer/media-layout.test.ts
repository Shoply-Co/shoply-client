import { describe, expect, it } from "vitest";
import {
  createStableMediaFrameResolver,
  getImmersiveMediaFrame,
  getMediaDisplayDimensions,
  getVideoBackdropUrl
} from "./media-layout";

const viewport = { width: 390, height: 844 };

describe("getImmersiveMediaFrame", () => {
  it("fits a phone portrait capture to the viewport width and leaves vertical letterbox space", () => {
    const frame = getImmersiveMediaFrame({ width: 1080, height: 1920 }, viewport);

    expect(frame.width).toBe(390);
    expect(frame.height).toBeCloseTo(693.3333);
    expect(frame.left).toBe(0);
    expect(frame.top).toBeCloseTo(75.3333);
  });

  it("fits landscape media to the viewport width without cropping", () => {
    const frame = getImmersiveMediaFrame({ width: 1920, height: 1080 }, viewport);

    expect(frame.width).toBe(390);
    expect(frame.height).toBeCloseTo(219.375);
    expect(frame.left).toBe(0);
    expect(frame.top).toBeCloseTo(312.3125);
  });

  it("fits square media to the viewport width and centers it vertically", () => {
    const frame = getImmersiveMediaFrame({ width: 1080, height: 1080 }, viewport);

    expect(frame.height).toBe(390);
    expect(frame.width).toBe(390);
    expect(frame.left).toBe(0);
    expect(frame.top).toBe(227);
  });

  it("preserves the full vertical image when media is taller than the viewport ratio", () => {
    expect(getImmersiveMediaFrame({ width: 900, height: 2400 }, viewport)).toEqual({
      width: 316.5,
      height: 844,
      left: 36.75,
      top: 0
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

  it("keeps a video full-bleed when delayed source dimensions arrive", () => {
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

  it("does not shrink a newly displayed landscape video", () => {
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
    expect(frame.width).toBeLessThanOrEqual(deviceViewport.width);
    expect(frame.height).toBeLessThanOrEqual(deviceViewport.height);
    expect(frame.left).toBeGreaterThanOrEqual(0);
    expect(frame.top).toBeGreaterThanOrEqual(0);
  });
});

describe("getVideoBackdropUrl", () => {
  it("prefers the generated video thumbnail", () => {
    expect(
      getVideoBackdropUrl({
        url: "https://cdn.example.com/review.mp4",
        previewUrl: "https://cdn.example.com/preview.jpg",
        thumbnailUrl: "https://cdn.example.com/thumbnail.jpg"
      })
    ).toBe("https://cdn.example.com/thumbnail.jpg");
  });

  it("falls back to a distinct preview image", () => {
    expect(
      getVideoBackdropUrl({
        url: "https://cdn.example.com/review.mp4",
        previewUrl: "https://cdn.example.com/preview.jpg"
      })
    ).toBe("https://cdn.example.com/preview.jpg");
  });

  it("does not pass the video source itself to the image backdrop", () => {
    expect(
      getVideoBackdropUrl({
        url: "https://cdn.example.com/review.mp4",
        previewUrl: "https://cdn.example.com/review.mp4"
      })
    ).toBeUndefined();
  });

  it("does not pass a distinct transcoded video preview to the image backdrop", () => {
    expect(
      getVideoBackdropUrl({
        url: "https://cdn.example.com/review-original.mp4",
        previewUrl: "https://cdn.example.com/review-1080p.mp4?token=signed"
      })
    ).toBeUndefined();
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

  it("does not let video measurements change an image frame", () => {
    expect(
      getMediaDisplayDimensions(
        { mediaType: "image", width: 1200, height: 1600 },
        { width: 1920, height: 1080 }
      )
    ).toEqual({ width: 1200, height: 1600 });
  });
});

describe("createStableMediaFrameResolver", () => {
  it("contains images while videos stay full-bleed", () => {
    const resolveFrame = createStableMediaFrameResolver(viewport);

    expect(
      resolveFrame({
        id: "tall-image",
        mediaType: "image",
        width: 900,
        height: 2400
      })
    ).toEqual({ width: 316.5, height: 844, left: 36.75, top: 0 });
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

    resolveFrame({
      cacheKey: "review-1:media-1",
      id: "media-1",
      mediaType: "image",
      width: 900,
      height: 2400
    });

    expect(
      resolveFrame({
        cacheKey: "review-1:media-1",
        id: "media-1",
        mediaType: "video",
        width: 900,
        height: 2400
      })
    ).toEqual({ width: 390, height: 844, left: 0, top: 0 });
  });
});
