import { describe, expect, it } from "vitest";
import type { ReviewSummary } from "@/entities/review";
import {
  createRecentlyViewedReviewBuffer,
  type RecentlyViewedReviewEntry,
  upsertRecentlyViewedReview
} from "./recently-viewed-session";

function review(id: string): ReviewSummary {
  return {
    id,
    productName: `상품 ${id}`,
    brandName: "",
    brandNames: [],
    merchantSiteNames: [],
    creatorNickname: "작성자",
    mediaUrl: "",
    mediaType: "image",
    media: [],
    category: "",
    price: 0,
    body: "",
    disclosureState: "none",
    likes: 0,
    saves: 0,
    hasLinks: false,
    stickers: []
  };
}

describe("recently viewed review session", () => {
  it("keeps the latest visit first and removes an older duplicate", () => {
    const initial = [
      { review: review("review-2"), viewedAt: "2026-07-26T02:00:00.000Z" },
      { review: review("review-1"), viewedAt: "2026-07-26T01:00:00.000Z" }
    ];

    const next = upsertRecentlyViewedReview(
      initial,
      review("review-1"),
      "2026-07-26T03:00:00.000Z"
    );

    expect(next.map((entry) => entry.review.id)).toEqual(["review-1", "review-2"]);
    expect(next[0]?.viewedAt).toBe("2026-07-26T03:00:00.000Z");
    expect(next[0]?.review.activityAt).toBe("2026-07-26T03:00:00.000Z");
  });

  it("bounds the in-memory session to one hundred reviews", () => {
    const initial = Array.from({ length: 100 }, (_, index) => ({
      review: review(`review-${index}`),
      viewedAt: new Date(Date.UTC(2026, 6, 26, 0, index)).toISOString()
    }));

    const next = upsertRecentlyViewedReview(
      initial,
      review("review-new"),
      "2026-07-26T04:00:00.000Z"
    );

    expect(next).toHaveLength(100);
    expect(next[0]?.review.id).toBe("review-new");
    expect(next.some((entry) => entry.review.id === "review-99")).toBe(false);
  });

  it("stages vertical detail swipes and publishes them once on return", () => {
    const commits: Array<{
      viewerUserId: string;
      reviewIds: string[];
    }> = [];
    const buffer = createRecentlyViewedReviewBuffer((viewerUserId, entries) => {
      commits.push({
        viewerUserId,
        reviewIds: entries.map((entry) => entry.review.id)
      });
    });

    buffer.stage("user-1", review("review-1"), "2026-07-26T01:00:00.000Z");
    buffer.stage("user-1", review("review-2"), "2026-07-26T02:00:00.000Z");
    buffer.stage("user-1", review("review-3"), "2026-07-26T03:00:00.000Z");

    expect(commits).toEqual([]);

    buffer.flush();
    buffer.flush();

    expect(commits).toEqual([
      {
        viewerUserId: "user-1",
        reviewIds: ["review-3", "review-2", "review-1"]
      }
    ]);
  });

  it("keeps the latest revisit when swiping back to an earlier review", () => {
    const commits: Array<readonly RecentlyViewedReviewEntry[]> = [];
    const buffer = createRecentlyViewedReviewBuffer((_viewerUserId, entries) => {
      commits.push(entries);
    });

    buffer.stage("user-1", review("review-1"), "2026-07-26T01:00:00.000Z");
    buffer.stage("user-1", review("review-2"), "2026-07-26T02:00:00.000Z");
    buffer.stage("user-1", review("review-1"), "2026-07-26T03:00:00.000Z");
    buffer.flush();

    expect(commits[0]?.map((entry) => entry.review.id)).toEqual(["review-1", "review-2"]);
    expect(commits[0]?.[0]?.viewedAt).toBe("2026-07-26T03:00:00.000Z");
  });

  it("does not carry staged reviews across viewer changes", () => {
    const commits: Array<{
      viewerUserId: string;
      reviewIds: string[];
    }> = [];
    const buffer = createRecentlyViewedReviewBuffer((viewerUserId, entries) => {
      commits.push({
        viewerUserId,
        reviewIds: entries.map((entry) => entry.review.id)
      });
    });

    buffer.stage("user-1", review("review-1"), "2026-07-26T01:00:00.000Z");
    buffer.stage("user-2", review("review-2"), "2026-07-26T02:00:00.000Z");
    buffer.flush();

    expect(commits).toEqual([{ viewerUserId: "user-2", reviewIds: ["review-2"] }]);
  });
});
