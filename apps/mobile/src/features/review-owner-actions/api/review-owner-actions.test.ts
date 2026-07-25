import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteOwnedReview, updateOwnedReview } from "./review-owner-actions";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn()
}));

vi.mock("@/shared/api/client", () => ({
  apiRequest: mocks.apiRequest
}));

describe("review owner action requests", () => {
  beforeEach(() => {
    mocks.apiRequest.mockReset();
  });

  it("patches only the editable review fields", async () => {
    mocks.apiRequest.mockResolvedValue(undefined);

    await updateOwnedReview("review-1", {
      body: "수정한 리뷰",
      purchasePrice: 24900,
      disclosureState: "affiliate"
    });

    expect(mocks.apiRequest).toHaveBeenCalledWith("/reviews/review-1", {
      method: "PATCH",
      body: JSON.stringify({
        body: "수정한 리뷰",
        purchasePrice: 24900,
        disclosureState: "affiliate"
      })
    });
  });

  it("keeps direct purchase distinct from no disclosure when patching", async () => {
    mocks.apiRequest.mockResolvedValue({ id: "review-1" });

    await updateOwnedReview("review-1", {
      body: "직접 구매한 리뷰",
      purchasePrice: 24900,
      disclosureState: "direct_purchase"
    });

    expect(mocks.apiRequest).toHaveBeenCalledWith("/reviews/review-1", {
      method: "PATCH",
      body: JSON.stringify({
        body: "직접 구매한 리뷰",
        purchasePrice: 24900,
        disclosureState: "direct_purchase"
      })
    });
  });

  it("uses the owner-only soft-delete endpoint", async () => {
    mocks.apiRequest.mockResolvedValue(undefined);

    await deleteOwnedReview("review-1");

    expect(mocks.apiRequest).toHaveBeenCalledWith("/reviews/review-1", {
      method: "DELETE"
    });
  });
});
