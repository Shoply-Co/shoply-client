import { describe, expect, it } from "vitest";
import type { HomeSection } from "@/shared/api/generated/shoply";
import { homeSectionFeedItems } from "./home-section-feed-items";

describe("homeSectionFeedItems", () => {
  it.each(["hot-reviews", "monthly-category"] as const)(
    "keeps the %s heading and playable cards in one atomic content item",
    (key) => {
      const items = homeSectionFeedItems({
        id: `${key}:6`,
        section: section(key)
      });

      expect(items.map((item) => item.type)).toEqual([
        "home-section",
        "home-section-warm-sentinel"
      ]);
      expect(items[0]).toMatchObject({
        id: `${key}:6`
      });
      expect(items[1]).toMatchObject({
        id: `${key}:6:trailing-warm`,
        sectionId: `${key}:6`
      });
    }
  );

  it("keeps non-review sections as one content item", () => {
    expect(
      homeSectionFeedItems({
        id: "sponsor-slot:12",
        section: section("sponsor-slot")
      }).map((item) => item.type)
    ).toEqual(["home-section"]);
  });
});

function section(key: HomeSection["key"]): HomeSection {
  return {
    key,
    title: key,
    source: "fallback",
    layout: "horizontal",
    insertAfterReviewCount: 6,
    state: "fallback",
    items: []
  };
}
