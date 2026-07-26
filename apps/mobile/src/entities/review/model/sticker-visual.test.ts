import { describe, expect, it } from "vitest";
import { isReviewStickerArtwork, isReviewStickerBakedDecoration } from "./sticker-visual";

describe("isReviewStickerArtwork", () => {
  it("keeps visual button presets as artwork after publishing", () => {
    const artworkVariants = [
      "arrow",
      "burst",
      "bag",
      "chrome",
      "cart",
      "ribbon",
      "badge",
      "pointer",
      "spark",
      "shoply_stamp",
      "shoply_ticket",
      "shoply_tag"
    ];

    for (const visualVariant of artworkVariants) {
      expect(isReviewStickerArtwork({ stickerType: "button", visualVariant })).toBe(true);
    }
  });

  it("keeps plain pills, emoji, and text out of the artwork renderer", () => {
    expect(isReviewStickerArtwork({ stickerType: "button", visualVariant: "pill" })).toBe(false);
    expect(
      isReviewStickerArtwork({
        stickerType: "asset_cutout",
        visualVariant: "emoji",
        emoji: "✨"
      })
    ).toBe(false);
    expect(isReviewStickerArtwork({ stickerType: "text" })).toBe(false);
  });

  it("recognizes cutout artwork", () => {
    expect(
      isReviewStickerArtwork({ stickerType: "asset_cutout", visualVariant: "shoply_ticket" })
    ).toBe(true);
  });
});

describe("isReviewStickerBakedDecoration", () => {
  it("identifies the photo-authored text and emoji visuals", () => {
    expect(isReviewStickerBakedDecoration({ stickerType: "text" })).toBe(true);
    expect(
      isReviewStickerBakedDecoration({
        stickerType: "asset_cutout",
        visualVariant: "emoji",
        emoji: "✨"
      })
    ).toBe(true);
  });

  it("keeps live buttons and artwork out of the captured decoration layer", () => {
    expect(isReviewStickerBakedDecoration({ stickerType: "button", visualVariant: "pill" })).toBe(
      false
    );
    expect(isReviewStickerBakedDecoration({ stickerType: "button", visualVariant: "chrome" })).toBe(
      false
    );
  });
});
