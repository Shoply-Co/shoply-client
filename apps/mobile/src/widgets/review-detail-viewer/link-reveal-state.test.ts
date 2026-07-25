import { describe, expect, it } from "vitest";
import {
  areLinksRevealedForMedia,
  revealLinksForMedia
} from "./link-reveal-state";

describe("review detail link reveal state", () => {
  it("reveals the tapped media on the first tap and keeps the state idempotent", () => {
    const firstTap = revealLinksForMedia("review-1", "media-1");
    const repeatedTap = revealLinksForMedia("review-1", "media-1");

    expect(areLinksRevealedForMedia(firstTap, "review-1", "media-1")).toBe(true);
    expect(repeatedTap).toEqual(firstTap);
  });

  it("does not leak a reveal to another media or review", () => {
    const target = revealLinksForMedia("review-1", "media-1");

    expect(areLinksRevealedForMedia(target, "review-1", "media-2")).toBe(false);
    expect(areLinksRevealedForMedia(target, "review-2", "media-1")).toBe(false);
    expect(areLinksRevealedForMedia(target, "review-1")).toBe(false);
  });
});
