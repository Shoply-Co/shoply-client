import { describe, expect, it } from "vitest";
import { artworkLabelMetrics, textStickerLabelWidth } from "./sticker-label";
import { uniqueReviewsById } from "./unique-reviews";
import type { ReviewSummary } from "../model/types";

describe("review helper behavior", () => {
  it("keeps the first review for each id in source order", () => {
    const first = { id: "review-1" } as ReviewSummary;
    const duplicate = { id: "review-1", productName: "duplicate" } as ReviewSummary;
    const second = { id: "review-2" } as ReviewSummary;

    expect(uniqueReviewsById([first, duplicate, second])).toEqual([first, second]);
  });

  it("preserves sticker label sizing and fallback behavior", () => {
    expect(artworkLabelMetrics("", 13.5, 70)).toEqual({
      text: "LINK",
      width: 49.48,
      fontSize: 13.5
    });
    expect(textStickerLabelWidth("A 한", 20)).toBeCloseTo(37.2);
  });

  it("truncates artwork labels within the requested width", () => {
    const metrics = artworkLabelMetrics("아주 긴 상품 링크 이름", 13.5, 52);
    expect(metrics.text.endsWith("...")).toBe(true);
    expect(metrics.width).toBeLessThanOrEqual(52);
    expect(metrics.fontSize).toBeGreaterThanOrEqual(9);
  });
});
