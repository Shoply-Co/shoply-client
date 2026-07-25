import { describe, expect, it } from "vitest";
import type { ReviewSummary } from "@/entities/review";
import {
  applyReviewOwnerEditValues,
  buildReviewOwnerUpdateRequest,
  ownerEditValuesFromReview,
  reviewCanBeEdited,
  reviewOwnedByUser
} from "./review-owner-actions";

describe("review owner actions", () => {
  it("shows owner actions only to the review author", () => {
    const review = summary();
    expect(reviewOwnedByUser(review, "author-1")).toBe(true);
    expect(reviewOwnedByUser(review, "other-user")).toBe(false);
    expect(reviewOwnedByUser(review, null)).toBe(false);
  });

  it("allows edits only in server-supported lifecycle states", () => {
    expect(reviewCanBeEdited(summary({ status: "published" }))).toBe(true);
    expect(reviewCanBeEdited(summary({ status: "draft" }))).toBe(true);
    expect(reviewCanBeEdited(summary({ status: "pending_review" }))).toBe(true);
    expect(reviewCanBeEdited(summary({ status: "hidden" }))).toBe(false);
  });

  it("normalizes owner edit values into the review update contract", () => {
    expect(
      buildReviewOwnerUpdateRequest({
        body: "  실제 사용 후기예요.  ",
        purchasePrice: "39,900원",
        disclosureState: "sponsored"
      })
    ).toEqual({
      body: "실제 사용 후기예요.",
      purchasePrice: 39900,
      disclosureState: "paid_sponsorship"
    });
  });

  it.each([
    ["none", "none"],
    ["direct_purchase", "direct_purchase"],
    ["affiliate", "affiliate"],
    ["sponsored", "sponsored"],
    ["ad", "sponsored"],
    ["provided", "provided"]
  ] as const)("maps displayed disclosure %s into the text option %s", (input, expected) => {
    expect(ownerEditValuesFromReview(summary({ disclosureState: input }))).toEqual({
      body: "본문",
      purchasePrice: "12000",
      disclosureState: expected
    });
  });

  it.each(["none", "direct_purchase"] as const)(
    "preserves the %s disclosure value in the PATCH request",
    (disclosureState) => {
      expect(
        buildReviewOwnerUpdateRequest({
          body: "직접 구매 여부를 구분하는 후기예요.",
          purchasePrice: "12,000",
          disclosureState
        })
      ).toMatchObject({ disclosureState });
    }
  );

  it("updates the cached review with the normalized edit values", () => {
    expect(
      applyReviewOwnerEditValues(summary(), {
        body: "  수정한 본문  ",
        purchasePrice: "24,900원",
        disclosureState: "sponsored"
      })
    ).toMatchObject({
      body: "수정한 본문",
      price: 24900,
      disclosureState: "sponsored"
    });
  });
});

function summary(overrides: Partial<ReviewSummary> = {}): ReviewSummary {
  return {
    id: "review-1",
    status: "published",
    authorId: "author-1",
    productName: "상품",
    brandName: "브랜드",
    brandNames: ["브랜드"],
    merchantSiteNames: ["구매처"],
    creatorNickname: "작성자",
    mediaUrl: "https://example.com/media.jpg",
    mediaType: "image",
    media: [],
    category: "생활",
    price: 12000,
    body: "본문",
    disclosureState: "none",
    likes: 0,
    saves: 0,
    hasLinks: false,
    stickers: [],
    ...overrides
  };
}
