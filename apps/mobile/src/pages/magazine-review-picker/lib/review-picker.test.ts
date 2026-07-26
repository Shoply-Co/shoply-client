import { describe, expect, it } from "vitest";
import type { ReviewSummary } from "@/entities/review";
import { filterMagazineReviewPickerReviews } from "./review-picker";

function review(overrides: Partial<ReviewSummary> = {}): ReviewSummary {
  return {
    id: "review-1",
    status: "published",
    authorId: "creator-2",
    productName: "여름 재킷",
    brandName: "브랜드",
    brandNames: ["브랜드"],
    merchantSiteNames: [],
    creatorNickname: "다른 작성자",
    mediaUrl: "https://cdn.example.com/review.jpg",
    mediaType: "image",
    media: [],
    categoryId: "fashion",
    category: "패션",
    price: 0,
    body: "가볍게 입기 좋아요",
    disclosureState: "none",
    likes: 0,
    saves: 0,
    hasLinks: false,
    stickers: [],
    ...overrides
  };
}

describe("magazine review picker filter", () => {
  it("allows another creator's public review and matches normalized search text", () => {
    expect(
      filterMagazineReviewPickerReviews([review()], {
        excludedReviewIds: new Set(),
        query: "  여름   재킷 ",
        categoryIds: new Set(["fashion"])
      })
    ).toHaveLength(1);
  });

  it("removes reviews already used by the issue and non-public owner drafts", () => {
    const reviews = [
      review({ id: "used-review" }),
      review({ id: "draft-review", status: "draft" }),
      review({ id: "available-review" })
    ];

    expect(
      filterMagazineReviewPickerReviews(reviews, {
        excludedReviewIds: new Set(["used-review"]),
        query: "",
        categoryIds: new Set()
      }).map((item) => item.id)
    ).toEqual(["available-review"]);
  });
});
