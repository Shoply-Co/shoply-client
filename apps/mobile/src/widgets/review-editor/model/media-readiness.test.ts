import { describe, expect, it } from "vitest";
import { isReviewMediaReadyForDetails } from "./media-readiness";

describe("review editor media readiness", () => {
  it("requires at least one photo and one sticker on every selected media item", () => {
    expect(isReviewMediaReadyForDetails([])).toBe(false);
    expect(
      isReviewMediaReadyForDetails([{ mediaType: "video", stickerCount: 1 }])
    ).toBe(false);
    expect(
      isReviewMediaReadyForDetails([{ mediaType: "image", stickerCount: 0 }])
    ).toBe(false);
    expect(
      isReviewMediaReadyForDetails([
        { mediaType: "image", stickerCount: 1 },
        { mediaType: "video", stickerCount: 0 }
      ])
    ).toBe(false);
    expect(
      isReviewMediaReadyForDetails([
        { mediaType: "image", stickerCount: 1 },
        { mediaType: "video", stickerCount: 2 }
      ])
    ).toBe(true);
  });
});
