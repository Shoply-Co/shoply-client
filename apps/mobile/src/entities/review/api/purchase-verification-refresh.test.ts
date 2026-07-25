import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  pendingPurchaseVerificationRefetchInterval,
  PURCHASE_VERIFICATION_FAST_POLL_WINDOW_MS,
  PURCHASE_VERIFICATION_MAX_POLL_WINDOW_MS,
  PURCHASE_VERIFICATION_POLL_INTERVAL_MS,
  PURCHASE_VERIFICATION_SLOW_POLL_INTERVAL_MS,
  syncReviewPurchaseVerificationQueries
} from "./purchase-verification-refresh";

describe("purchase verification query refresh", () => {
  it("polls only a pending detail, slows down, and stops at the time bound", () => {
    expect(
      pendingPurchaseVerificationRefetchInterval(
        { purchaseVerifiedStatus: "pending" },
        PURCHASE_VERIFICATION_FAST_POLL_WINDOW_MS - 1
      )
    ).toBe(PURCHASE_VERIFICATION_POLL_INTERVAL_MS);
    expect(
      pendingPurchaseVerificationRefetchInterval(
        { purchaseVerifiedStatus: "pending" },
        PURCHASE_VERIFICATION_FAST_POLL_WINDOW_MS
      )
    ).toBe(PURCHASE_VERIFICATION_SLOW_POLL_INTERVAL_MS);
    expect(
      pendingPurchaseVerificationRefetchInterval(
        { purchaseVerifiedStatus: "pending" },
        PURCHASE_VERIFICATION_MAX_POLL_WINDOW_MS
      )
    ).toBe(false);
    expect(
      pendingPurchaseVerificationRefetchInterval(
        { purchaseVerifiedStatus: "verified" },
        1
      )
    ).toBe(false);
  });

  it("patches cached detail and list summaries before marking them stale", async () => {
    const client = new QueryClient();
    client.setQueryData(["review", "detail", "review-1"], {
      id: "review-1",
      purchaseVerifiedStatus: "pending",
      creatorBadge: "인증 대기"
    });
    client.setQueryData(["home", "reviews", "all"], {
      pages: [
        {
          reviews: [
            {
              id: "review-1",
              purchaseVerifiedStatus: "pending",
              creatorBadge: "인증 대기"
            }
          ]
        }
      ]
    });

    await syncReviewPurchaseVerificationQueries(client, {
      id: "review-1",
      purchaseVerifiedStatus: "verified"
    });

    expect(client.getQueryData(["review", "detail", "review-1"])).toMatchObject({
      purchaseVerifiedStatus: "verified",
      creatorBadge: "구매 인증"
    });
    expect(client.getQueryData(["home", "reviews", "all"])).toMatchObject({
      pages: [
        {
          reviews: [
            {
              purchaseVerifiedStatus: "verified",
              creatorBadge: "구매 인증"
            }
          ]
        }
      ]
    });
    expect(client.getQueryState(["home", "reviews", "all"])?.isInvalidated).toBe(true);
  });
});
