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
});
