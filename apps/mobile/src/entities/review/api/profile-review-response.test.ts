import { describe, expect, it } from "vitest";
import type { ReviewSummary as ApiReviewSummary } from "@/shared/api/generated/shoply";
import {
  MY_PROFILE_REVIEWS_PATH,
  reviewSummaryRowsFromResponse,
  sortMyReviewRowsNewestFirst
} from "./profile-review-response";

describe("profile review response", () => {
  it("uses the authenticated endpoint for all of my review states", () => {
    expect(MY_PROFILE_REVIEWS_PATH).toBe("/users/me/reviews?limit=100");
  });

  it("unwraps both the page envelope and the API envelope", () => {
    const draft = review("draft");
    const published = review("published");

    expect(reviewSummaryRowsFromResponse({ data: [draft] })).toEqual([draft]);
    expect(reviewSummaryRowsFromResponse({ data: { data: [published], page: {} } })).toEqual([
      published
    ]);
  });

  it("keeps a newly updated draft ahead of older published reviews", () => {
    const olderPublished = review("published", {
      publishedAt: "2026-07-20T10:00:00.000Z"
    });
    const newerDraft = review("draft", {
      createdAt: "2026-07-25T10:00:00.000Z",
      updatedAt: "2026-07-25T11:00:00.000Z"
    });

    expect(
      sortMyReviewRowsNewestFirst([olderPublished, newerDraft]).map((item) => item.id)
    ).toEqual(["draft", "published"]);
  });
});

function review(
  id: string,
  dates: { createdAt?: string; publishedAt?: string; updatedAt?: string } = {}
) {
  return { id, ...dates } as ApiReviewSummary;
}
