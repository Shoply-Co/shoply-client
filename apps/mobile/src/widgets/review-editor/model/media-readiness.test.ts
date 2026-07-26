import { describe, expect, it } from "vitest";
import { isReviewMediaReadyForDetails } from "./media-readiness";

describe("review editor media readiness", () => {
  it("accepts an image-only review when its link sticker is ready", () => {
    expect(
      isReviewMediaReadyForDetails([{ mediaType: "image", stickerCount: 1 }])
    ).toBe(true);
  });

  it("accepts video-only reviews when one selected media item has a sticker", () => {
    expect(isReviewMediaReadyForDetails([])).toBe(false);
    expect(
      isReviewMediaReadyForDetails([{ mediaType: "video", stickerCount: 1 }])
    ).toBe(true);
  });

  it("requires one sticker across the review instead of one on every media item", () => {
    expect(
      isReviewMediaReadyForDetails([{ mediaType: "image", stickerCount: 0 }])
    ).toBe(false);
    expect(
      isReviewMediaReadyForDetails([
        { mediaType: "image", stickerCount: 1 },
        { mediaType: "video", stickerCount: 0 }
      ])
    ).toBe(true);
    expect(
      isReviewMediaReadyForDetails([
        { mediaType: "image", stickerCount: 0 },
        { mediaType: "video", stickerCount: 2 }
      ])
    ).toBe(true);
  });
});
