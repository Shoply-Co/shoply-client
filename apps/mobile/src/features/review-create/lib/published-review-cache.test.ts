import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import {
  invalidatePublishedReviewQueries,
  publishedReviewQueryKeys
} from "./published-review-cache";

vi.mock("@/entities/review", () => ({
  reviewKeys: {
    detail: (reviewId?: string) => ["review", "detail", reviewId],
    profile: (userId?: string) => ["profile", "reviews", userId],
    myProfile: (userId?: string) => ["profile", "reviews", userId, "mine"],
    home: () => ["home", "reviews"],
    search: () => ["search", "reviews"]
  }
}));

vi.mock("@/entities/user", () => ({
  accountOverviewQueryKey: ["account", "overview"],
  myProfileQueryKey: ["account", "profile"],
  userKeys: {
    publicProfile: (userId?: string) => ["profile", "public", userId]
  }
}));

describe("published review cache", () => {
  it("invalidates detail, profile, discovery, and account projections without blocking publish UI", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    const keys = publishedReviewQueryKeys("user-1", "review-1");
    keys.forEach((queryKey) => client.setQueryData(queryKey, { cached: true }));

    await invalidatePublishedReviewQueries(client, "user-1", "review-1");

    expect(keys).toEqual([
      ["review", "detail", "review-1"],
      ["profile", "reviews", "user-1"],
      ["profile", "reviews", "user-1", "mine"],
      ["home", "reviews"],
      ["search", "reviews"],
      ["profile", "public", "user-1"],
      ["account", "profile"],
      ["account", "overview"]
    ]);
    expect(
      keys.every((queryKey) => client.getQueryState(queryKey)?.isInvalidated)
    ).toBe(true);
  });
});
