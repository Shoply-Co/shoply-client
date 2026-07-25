import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReviewDetail } from "@/shared/api/generated/shoply";
import { fetchReviewDetail } from "./review-queries";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn()
}));

vi.mock("@/shared/api/client", () => ({
  apiRequest: mocks.apiRequest
}));

describe("review detail request", () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset();
  });

  it("uses the default optional-auth request so a signed-in owner sends their token", async () => {
    mocks.apiRequest.mockResolvedValue({
      id: "review-1",
      author: {
        userId: "user-1",
        nickname: "shoply",
        publicReviewCount: 1,
        pickedUserCount: 0,
        pickedByCount: 0,
        selectionVisibility: {
          weekly: true,
          monthly: true,
          editions: true
        }
      },
      categoryId: "category-1",
      body: "상세 리뷰",
      bodyPreview: "상세 리뷰",
      purchasePrice: 10000,
      disclosureState: "none",
      status: "published",
      metrics: {},
      media: [],
      links: []
    } satisfies Partial<ReviewDetail>);

    await fetchReviewDetail("review-1");

    expect(mocks.apiRequest).toHaveBeenCalledWith("/reviews/review-1");
  });
});
