import { describe, expect, it } from "vitest";
import {
  type HomeReviewRailItemLayout,
  visibleHomeReviewRailIds
} from "./home-review-rail-visibility";

describe("visibleHomeReviewRailIds", () => {
  it("excludes a zero-pixel edge touch and includes exactly one percent", () => {
    const layouts = new Map<number, HomeReviewRailItemLayout>([
      [0, { y: 100, height: 100 }],
      [1, { y: 99, height: 100 }]
    ]);

    expect(
      visibleHomeReviewRailIds({
        entries: [
          { id: "edge-touch", index: 0, mediaHeight: 100 },
          { id: "one-percent", index: 1, mediaHeight: 100 }
        ],
        getLayout: (index) => layouts.get(index),
        absoluteScrollOffset: 0,
        firstItemOffset: 0,
        viewportHeight: 100
      })
    ).toEqual(new Set(["one-percent"]));
  });

  it("returns every rail whose media band intersects the viewport", () => {
    const layouts = new Map<number, HomeReviewRailItemLayout>([
      [2, { y: 60, height: 120 }],
      [5, { y: 140, height: 120 }],
      [8, { y: 260, height: 120 }]
    ]);

    expect(
      visibleHomeReviewRailIds({
        entries: [
          { id: "hot-reviews", index: 2, mediaHeight: 120 },
          { id: "monthly-category", index: 5, mediaHeight: 120 },
          { id: "offscreen-rail", index: 8, mediaHeight: 120 }
        ],
        getLayout: (index) => layouts.get(index),
        absoluteScrollOffset: 100,
        firstItemOffset: 0,
        viewportHeight: 100
      })
    ).toEqual(new Set(["hot-reviews", "monthly-category"]));
  });

  it("uses the FlashList-adjusted offset when a header shifts the first item", () => {
    expect(
      visibleHomeReviewRailIds({
        entries: [{ id: "header-offset-rail", index: 3, mediaHeight: 100 }],
        getLayout: () => ({ y: 60, height: 100 }),
        absoluteScrollOffset: 260,
        firstItemOffset: 200,
        viewportHeight: 100
      })
    ).toEqual(new Set(["header-offset-rail"]));
  });

  it("skips entries whose FlashList layout is unavailable", () => {
    expect(
      visibleHomeReviewRailIds({
        entries: [
          { id: "measured", index: 0, mediaHeight: 100 },
          { id: "unmeasured", index: 1, mediaHeight: 100 }
        ],
        getLayout: (index) => (index === 0 ? { y: 0, height: 100 } : undefined),
        absoluteScrollOffset: 0,
        firstItemOffset: 0,
        viewportHeight: 100
      })
    ).toEqual(new Set(["measured"]));
  });

  it("includes an exact custom visibility threshold", () => {
    const layouts = new Map<number, HomeReviewRailItemLayout>([
      [0, { y: 75, height: 100 }],
      [1, { y: 76, height: 100 }]
    ]);

    expect(
      visibleHomeReviewRailIds({
        entries: [
          { id: "exactly-25-percent", index: 0, mediaHeight: 100 },
          { id: "below-25-percent", index: 1, mediaHeight: 100 }
        ],
        getLayout: (index) => layouts.get(index),
        absoluteScrollOffset: 0,
        firstItemOffset: 0,
        viewportHeight: 100,
        itemVisiblePercentThreshold: 25
      })
    ).toEqual(new Set(["exactly-25-percent"]));
  });

  it("starts the playable band below an inline rail heading", () => {
    expect(
      visibleHomeReviewRailIds({
        entries: [{ id: "headed-rail", index: 0, mediaHeight: 100, mediaOffset: 50 }],
        getLayout: () => ({ y: 50, height: 150 }),
        absoluteScrollOffset: 0,
        firstItemOffset: 0,
        viewportHeight: 100
      })
    ).toEqual(new Set());
  });
});
