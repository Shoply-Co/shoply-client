import { describe, expect, it } from "vitest";
import type { HomeSection } from "@/shared/api/generated/shoply";
import type { CategoryOption } from "@/entities/catalog";
import type { ReviewSummary } from "@/entities/review";
import {
  createHomeReviewRailExclusions,
  createHomeSectionPlacements,
  createMonthlyCategoryRails,
  eligibleHomeReviewRailReviews,
  homeSectionCategoryId
} from "./home-section-placements";

const sections = [
  section("hot-reviews", 6),
  section("sponsor-slot", 12),
  section("monthly-category", 20),
  section("shoply-discovery", 28)
];

describe("createHomeSectionPlacements", () => {
  it("keeps sections at their server positions without stacking unavailable sections at the end", () => {
    expect(createHomeSectionPlacements(sections, 18).map(positionOf)).toEqual([
      ["hot-reviews", 6],
      ["sponsor-slot", 12]
    ]);
  });

  it("repeats the sponsor once per newly loaded review page after the initial sections", () => {
    expect(createHomeSectionPlacements(sections, 90).map(positionOf)).toEqual([
      ["hot-reviews", 6],
      ["sponsor-slot", 12],
      ["monthly-category", 20],
      ["shoply-discovery", 28],
      ["sponsor-slot", 48],
      ["sponsor-slot", 84]
    ]);
  });

  it("moves a repeated sponsor past a nearby editorial section", () => {
    const nextSections = [...sections, section("monthly-category", 46)];

    expect(createHomeSectionPlacements(nextSections, 90).map(positionOf)).toContainEqual([
      "sponsor-slot",
      54
    ]);
  });

  it("keeps repeating sponsors while later category rails wait for more reviews", () => {
    const nextSections = [
      ...sections,
      section("monthly-category", 56),
      section("monthly-category", 92)
    ];

    expect(createHomeSectionPlacements(nextSections, 90).map(positionOf)).toContainEqual([
      "sponsor-slot",
      48
    ]);
  });
});

describe("createMonthlyCategoryRails", () => {
  const categories: CategoryOption[] = [
    {
      id: "fashion",
      name: "패션",
      slug: "fashion",
      children: [
        { id: "tops", name: "상의", slug: "tops", parentId: "fashion" },
        { id: "bottoms", name: "하의", slug: "bottoms", parentId: "fashion" }
      ]
    },
    {
      id: "beauty",
      name: "뷰티",
      slug: "beauty",
      children: [{ id: "skincare", name: "스킨케어", slug: "skincare", parentId: "beauty" }]
    }
  ];

  it("keeps canonical category-tree order when preferences are empty", () => {
    const rails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [review("bottom-1", "bottoms")],
      preferredSubcategoryIds: []
    });

    expect(rails.map((rail) => rail.section.context?.categoryName)).toEqual([
      "상의",
      "하의",
      "스킨케어"
    ]);
    expect(rails.map((rail) => rail.section.insertAfterReviewCount)).toEqual([20, 56, 92]);
  });

  it("orders eligible categories by preference and keeps the remaining canonical order", () => {
    const rails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [],
      preferredSubcategoryIds: ["skincare", "tops"]
    });

    expect(rails.map((rail) => rail.section.context?.categoryId)).toEqual([
      "skincare",
      "tops",
      "bottoms"
    ]);
  });

  it("ignores empty, unknown, and duplicate preference ids", () => {
    const rails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [],
      preferredSubcategoryIds: ["", "unknown", "bottoms", "bottoms", "tops"]
    });

    expect(rails.map((rail) => rail.section.context?.categoryId)).toEqual([
      "bottoms",
      "tops",
      "skincare"
    ]);
  });

  it("limits preferences to the selected parent's children", () => {
    const rails = createMonthlyCategoryRails({
      categories,
      selectedCategoryId: "fashion",
      loadedReviews: [review("top-1", "tops"), review("skin-1", "skincare")],
      preferredSubcategoryIds: ["skincare", "bottoms"]
    });

    expect(rails.map((rail) => rail.section.context?.categoryId)).toEqual(["bottoms", "tops"]);
    expect(rails.map((rail) => rail.reviews.map((item) => item.id))).toEqual([[], ["top-1"]]);
  });

  it("collects available reviews without changing stable category-tree order", () => {
    const rails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [review("top-1", "tops")],
      serverSection: {
        ...section("monthly-category", 20),
        context: { categoryId: "bottoms", categoryName: "하의" }
      },
      serverSectionReviews: [review("bottom-1", "bottoms")]
    });

    expect(rails.map((rail) => rail.section.context?.categoryId)).toEqual([
      "tops",
      "bottoms",
      "skincare"
    ]);
    expect(rails.map((rail) => rail.reviews.map((item) => item.id))).toEqual([
      ["top-1"],
      ["bottom-1"],
      []
    ]);
  });

  it("keeps every slot stable as more feed reviews load", () => {
    const initialRails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [review("bottom-1", "bottoms")],
      preferredSubcategoryIds: ["bottoms"]
    });
    const nextRails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [review("bottom-1", "bottoms"), review("top-1", "tops")],
      preferredSubcategoryIds: ["bottoms"]
    });

    const slots = (rails: typeof initialRails) =>
      rails.map((rail) => [rail.section.context?.categoryId, rail.section.insertAfterReviewCount]);

    expect(slots(initialRails)).toEqual([
      ["bottoms", 20],
      ["tops", 56],
      ["skincare", 92]
    ]);
    expect(slots(nextRails)).toEqual(slots(initialRails));
  });

  it("uses a slot-based placement id when the placeholder category changes", () => {
    const topsPlacement = createHomeSectionPlacements(
      [
        {
          ...section("monthly-category", 20),
          context: { categoryId: "tops", categoryName: "상의" }
        }
      ],
      20
    )[0];
    const bottomsPlacement = createHomeSectionPlacements(
      [
        {
          ...section("monthly-category", 20),
          context: { categoryId: "bottoms", categoryName: "하의" }
        }
      ],
      20
    )[0];

    expect(topsPlacement?.id).toBe("home-section-monthly-category-slot-20");
    expect(bottomsPlacement?.id).toBe(topsPlacement?.id);
  });
});

describe("home review rail resolution", () => {
  it("uses a generated section category before the selected home category", () => {
    expect(
      homeSectionCategoryId(
        {
          ...section("monthly-category", 56),
          context: { categoryId: "skincare", categoryName: "스킨케어" }
        },
        "fashion"
      )
    ).toBe("skincare");
  });

  it("removes feed duplicates and hides a rail without enough unique reviews", () => {
    const reviews = [
      review("feed-review", "tops"),
      review("rail-review", "tops"),
      review("rail-review", "tops")
    ];

    expect(eligibleHomeReviewRailReviews(reviews, ["feed-review"], 2)).toEqual([]);
    expect(
      eligibleHomeReviewRailReviews(reviews, ["feed-review"], 1).map((item) => item.id)
    ).toEqual(["rail-review"]);
  });

  it("uses each rail's feed prefix and only carries cross-category exclusions when requested", () => {
    expect(
      createHomeReviewRailExclusions(
        ["feed-1", "feed-2", "feed-3", "feed-4"],
        [
          {
            sectionId: "hot",
            feedPrefixReviewCount: 1,
            carryResolvedReviewIdsForward: true
          },
          { sectionId: "monthly-tops", feedPrefixReviewCount: 2 },
          { sectionId: "monthly-bottoms", feedPrefixReviewCount: 4 }
        ],
        {
          hot: ["hot-1", "shared"],
          "monthly-tops": ["tops-1", "shared"]
        }
      )
    ).toEqual({
      hot: ["feed-1"],
      "monthly-tops": ["feed-1", "feed-2", "hot-1", "shared"],
      "monthly-bottoms": ["feed-1", "feed-2", "feed-3", "feed-4", "hot-1", "shared"]
    });
  });
});

function section(key: HomeSection["key"], insertAfterReviewCount: number): HomeSection {
  return {
    key,
    title: key,
    source: key === "sponsor-slot" ? "editorial" : "global",
    layout: key === "sponsor-slot" ? "single" : "horizontal",
    insertAfterReviewCount,
    state: key === "sponsor-slot" ? "empty" : "ready",
    items: []
  };
}

function positionOf(placement: ReturnType<typeof createHomeSectionPlacements>[number]) {
  return [placement.section.key, placement.insertAfterReviewCount];
}

function review(id: string, categoryId: string): ReviewSummary {
  return {
    id,
    authorId: "author",
    productId: null,
    brandId: null,
    productName: id,
    brandName: "",
    brandNames: [],
    merchantSiteNames: [],
    creatorNickname: "creator",
    purchaseVerifiedStatus: "none",
    mediaUrl: `https://example.com/${id}.jpg`,
    mediaType: "image",
    media: [],
    categoryId,
    category: categoryId,
    price: 0,
    body: "review",
    disclosureState: "none",
    likes: 0,
    saves: 0,
    linkClicks: 0,
    hasLinks: false,
    stickers: []
  };
}
