import { beforeEach, describe, expect, it, vi } from "vitest";

const { postReviewView } = vi.hoisted(() => ({
  postReviewView: vi.fn()
}));

vi.mock("@/shared/api/generated/shoply", () => ({
  postReviewsReviewIdViews: postReviewView
}));

import { recordReviewView } from "./review-view";

describe("recordReviewView", () => {
  beforeEach(() => {
    postReviewView.mockReset();
    postReviewView.mockResolvedValue({ data: undefined, status: 202 });
  });

  it("records the visible review without putting a user id in the request body", async () => {
    await recordReviewView("review-id", "review_detail");

    expect(postReviewView).toHaveBeenCalledWith("review-id", {
      sourceSurface: "review_detail"
    });
  });
});
