import { describe, expect, it } from "vitest";
import type { MagazineIssue } from "@/entities/magazine";
import { magazineReviewSummaries } from "./magazine-review-summaries";

describe("magazineReviewSummaries", () => {
  it("keeps issue order, deduplicates reviews, and uses issue facts as an immediate preview", () => {
    const issue = {
      sections: [
        {
          items: [
            {
              reviewId: "review-1",
              facts: {
                reviewId: "review-1",
                authorUserId: "author-1",
                authorNickname: "쇼플리",
                productName: "첫 상품",
                brandName: "브랜드",
                merchantName: "상점",
                purchasePrice: 12_000,
                currency: "KRW",
                disclosureState: "direct_purchase",
                purchaseVerifiedStatus: "verified",
                mediaId: "media-1",
                mediaUrl: "https://cdn.example.com/review.mp4",
                mediaWidth: 1080,
                mediaHeight: 1920
              }
            },
            {
              reviewId: "review-1",
              facts: { reviewId: "review-1" }
            },
            {
              reviewId: "review-2",
              facts: {
                reviewId: "review-2",
                disclosureState: "unexpected"
              }
            }
          ]
        }
      ]
    } as unknown as MagazineIssue;

    expect(magazineReviewSummaries(issue)).toEqual([
      expect.objectContaining({
        id: "review-1",
        productName: "첫 상품",
        creatorNickname: "쇼플리",
        mediaType: "video",
        disclosureState: "direct_purchase",
        media: [
          expect.objectContaining({
            id: "media-1",
            mediaType: "video",
            url: "https://cdn.example.com/review.mp4"
          })
        ]
      }),
      expect.objectContaining({
        id: "review-2",
        productName: "매거진 리뷰",
        disclosureState: "none",
        media: []
      })
    ]);
  });

  it("returns no previews before an issue is available", () => {
    expect(magazineReviewSummaries(undefined)).toEqual([]);
  });
});
