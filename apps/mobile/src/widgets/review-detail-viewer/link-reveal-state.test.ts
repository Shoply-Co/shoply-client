import { describe, expect, it } from "vitest";
import {
  areLinksRevealedForMedia,
  getLinkRevealAvailability,
  linkRevealHintLabel,
  requestLinkRevealForMedia,
  revealLinksForMedia,
  shouldShowLinkRevealHint,
  toggleLinksForMedia
} from "./link-reveal-state";

describe("review detail link reveal state", () => {
  it("reveals on the first media tap and hides on the second tap", () => {
    const firstTap = toggleLinksForMedia(null, "review-1", "media-1");
    const secondTap = toggleLinksForMedia(firstTap, "review-1", "media-1");

    expect(areLinksRevealedForMedia(firstTap, "review-1", "media-1")).toBe(true);
    expect(secondTap).toBeNull();
  });

  it("moves the reveal target when another media is tapped", () => {
    const firstMedia = revealLinksForMedia("review-1", "media-1");
    const secondMedia = toggleLinksForMedia(firstMedia, "review-1", "media-2");

    expect(areLinksRevealedForMedia(secondMedia, "review-1", "media-1")).toBe(false);
    expect(areLinksRevealedForMedia(secondMedia, "review-1", "media-2")).toBe(true);
  });

  it("does not leak a reveal to another media or review", () => {
    const target = revealLinksForMedia("review-1", "media-1");

    expect(areLinksRevealedForMedia(target, "review-1", "media-2")).toBe(false);
    expect(areLinksRevealedForMedia(target, "review-2", "media-1")).toBe(false);
    expect(areLinksRevealedForMedia(target, "review-1")).toBe(false);
  });

  it("describes the next media tap for hidden and revealed links", () => {
    expect(linkRevealHintLabel(false)).toBe("클릭하면 링크가 보여요");
    expect(linkRevealHintLabel(true)).toBe("한 번 더 클릭하면 링크가 숨겨져요");
    expect(linkRevealHintLabel(true, true)).toBe("링크 준비 중…");
  });

  it("keeps a reveal request active while link placements are loading", () => {
    const firstTap = requestLinkRevealForMedia(null, "review-1", "media-1", true);
    const repeatedTap = requestLinkRevealForMedia(firstTap, "review-1", "media-1", true);

    expect(areLinksRevealedForMedia(firstTap, "review-1", "media-1")).toBe(true);
    expect(repeatedTap).toBe(firstTap);
  });

  it("distinguishes pending placements from media with and without resolved links", () => {
    expect(
      getLinkRevealAvailability({
        hasReviewLinks: true,
        resolvedStickerCount: 0,
        visibleStickerCount: 0
      })
    ).toBe("pending");
    expect(
      getLinkRevealAvailability({
        hasReviewLinks: true,
        resolvedStickerCount: 2,
        visibleStickerCount: 1
      })
    ).toBe("available");
    expect(
      getLinkRevealAvailability({
        hasReviewLinks: true,
        resolvedStickerCount: 2,
        visibleStickerCount: 0
      })
    ).toBe("unavailable");
  });

  it("shows the link hint immediately while summary link placements are loading", () => {
    expect(
      shouldShowLinkRevealHint({
        hasActiveMedia: true,
        hasReviewLinks: true,
        resolvedStickerCount: 0,
        visibleStickerCount: 0
      })
    ).toBe(true);
  });

  it("narrows the hint to media with stickers after placements resolve", () => {
    expect(
      shouldShowLinkRevealHint({
        hasActiveMedia: true,
        hasReviewLinks: true,
        resolvedStickerCount: 2,
        visibleStickerCount: 0
      })
    ).toBe(false);
    expect(
      shouldShowLinkRevealHint({
        hasActiveMedia: true,
        hasReviewLinks: true,
        resolvedStickerCount: 2,
        visibleStickerCount: 1
      })
    ).toBe(true);
  });
});
