import { describe, expect, it } from "vitest";
import { isLikelyImageUrl, isLikelyVideoUrl } from "./media-url";

describe("review media URL classification", () => {
  it("lets a concrete image extension override a video storage directory", () => {
    const firstFrame =
      "https://cdn.example.com/review-media/video/user-1/review-thumbnail.jpg?version=2";

    expect(isLikelyImageUrl(firstFrame)).toBe(true);
    expect(isLikelyVideoUrl(firstFrame)).toBe(false);
  });

  it("lets a concrete video extension override an image storage directory", () => {
    const playback = "https://cdn.example.com/review-media/image/user-1/review.mp4?version=2";

    expect(isLikelyVideoUrl(playback)).toBe(true);
    expect(isLikelyImageUrl(playback)).toBe(false);
  });

  it("uses storage directory hints only when the URL has no known extension", () => {
    expect(isLikelyVideoUrl("https://cdn.example.com/review-media/video/opaque-id")).toBe(true);
    expect(isLikelyImageUrl("https://cdn.example.com/review-media/image/opaque-id")).toBe(true);
  });

  it("recognizes legacy image URLs that append parameters with an ampersand", () => {
    const legacyImage = "https://dummyimage.com/900x600/f7f3ec/111111.png&text=Wool+Jacket+Review";

    expect(isLikelyImageUrl(legacyImage)).toBe(true);
    expect(isLikelyVideoUrl(legacyImage)).toBe(false);
  });

  it("never sends an inline image payload to a native video player", () => {
    const inlineImage = "data:image/png;base64,aW1hZ2U=";

    expect(isLikelyImageUrl(inlineImage)).toBe(true);
    expect(isLikelyVideoUrl(inlineImage)).toBe(false);
  });
});
