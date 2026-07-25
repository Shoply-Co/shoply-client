import { describe, expect, it } from "vitest";
import type { HomeSection } from "@/shared/api/generated/shoply";
import type { CategoryOption } from "@/entities/catalog";
import type { ReviewSummary } from "@/entities/review";
import { createHomeSectionPlacements, createMonthlyCategoryRails } from "./home-section-placements";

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

  it("uses every loaded subcategory for the all-category feed", () => {
    const rails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [
        review("top-1", "tops"),
        review("bottom-1", "bottoms"),
        review("skin-1", "skincare")
      ]
    });

    expect(rails.map((rail) => rail.section.context?.categoryName)).toEqual([
      "상의",
      "하의",
      "스킨케어"
    ]);
    expect(rails.map((rail) => rail.section.insertAfterReviewCount)).toEqual([20, 56, 92]);
  });

  it("limits a selected parent category to its own children", () => {
    const rails = createMonthlyCategoryRails({
      categories,
      selectedCategoryId: "fashion",
      loadedReviews: [review("top-1", "tops"), review("skin-1", "skincare")]
    });

    expect(rails).toHaveLength(1);
    expect(rails[0]?.section.context?.categoryId).toBe("tops");
  });

  it("does not render subcategories without reviews and prioritizes the server category", () => {
    const rails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [review("top-1", "tops")],
      serverSection: {
        ...section("monthly-category", 20),
        context: { categoryId: "bottoms", categoryName: "하의" }
      },
      serverSectionReviews: [review("bottom-1", "bottoms")]
    });

    expect(rails.map((rail) => rail.section.context?.categoryId)).toEqual(["bottoms", "tops"]);
    expect(rails.flatMap((rail) => rail.reviews.map((item) => item.id))).toEqual([
      "bottom-1",
      "top-1"
    ]);
  });

  it("appends newly loaded categories without moving an existing rail", () => {
    const initialRails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [review("bottom-1", "bottoms")]
    });
    const nextRails = createMonthlyCategoryRails({
      categories,
      loadedReviews: [review("bottom-1", "bottoms"), review("top-1", "tops")]
    });

    expect(initialRails.map((rail) => rail.section.context?.categoryId)).toEqual(["bottoms"]);
    expect(nextRails.map((rail) => rail.section.context?.categoryId)).toEqual(["bottoms", "tops"]);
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
