import { describe, expect, it } from "vitest";
import { buildHomeReviewPagePath, buildHomeSectionPath } from "./home-request";

describe("home request paths", () => {
  it("loads eight feed reviews without calculating horizontal rails", () => {
    const path = buildHomeReviewPagePath("category-1", "refresh-1", "cursor-1");
    const url = new URL(path, "https://shoply.test");

    expect(url.searchParams.get("limit")).toBe("8");
    expect(url.searchParams.get("includeRails")).toBe("false");
    expect(url.searchParams.get("categoryId")).toBe("category-1");
    expect(url.searchParams.get("cursor")).toBe("cursor-1");
  });

  it("requests one deferred rail and excludes the initial feed", () => {
    const path = buildHomeSectionPath("hot-reviews", "category-1", "refresh-1", [
      "review-1",
      "review-2"
    ]);
    const url = new URL(path, "https://shoply.test");

    expect(url.searchParams.get("includeFeed")).toBe("false");
    expect(url.searchParams.get("sectionKey")).toBe("hot-reviews");
    expect(url.searchParams.getAll("excludeItemIds")).toEqual(["review-1", "review-2"]);
  });
});
