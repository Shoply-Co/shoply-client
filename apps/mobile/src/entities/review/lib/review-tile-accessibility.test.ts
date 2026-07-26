import { describe, expect, it } from "vitest";
import { reviewTileAccessibilityLabel } from "./review-tile-accessibility";

describe("review tile accessibility label", () => {
  it("announces when a review was recently viewed", () => {
    expect(reviewTileAccessibilityLabel({ productName: "니트" }, true)).toBe(
      "니트 리뷰 보기, 방금 본 리뷰"
    );
  });

  it("keeps the default review action label otherwise", () => {
    expect(reviewTileAccessibilityLabel({ productName: "램프" })).toBe("램프 리뷰 보기");
  });
});
