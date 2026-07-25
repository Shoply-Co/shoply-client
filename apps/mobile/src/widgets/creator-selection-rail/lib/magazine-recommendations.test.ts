import { describe, expect, it } from "vitest";
import { keepRecommendationsWithMagazine } from "./magazine-recommendations";

describe("creator selection magazine recommendations", () => {
  const recommendations = [
    { id: "public-magazine", latestMagazine: { id: "magazine-1" } },
    { id: "reviews-only", latestMagazine: null },
    { id: "missing-magazine" }
  ];

  it("keeps only real magazine targets on the Shoply discovery surface", () => {
    expect(
      keepRecommendationsWithMagazine(recommendations, true).map((item) => item.id)
    ).toEqual(["public-magazine"]);
  });

  it("keeps review-only creator recommendations on non-magazine surfaces", () => {
    expect(
      keepRecommendationsWithMagazine(recommendations, false).map((item) => item.id)
    ).toEqual(["public-magazine", "reviews-only", "missing-magazine"]);
  });
});
