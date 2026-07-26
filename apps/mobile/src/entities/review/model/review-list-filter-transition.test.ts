import { describe, expect, it } from "vitest";
import {
  isReviewListFilterTransitionPending,
  REVIEW_LIST_FILTER_SKELETON_MINIMUM_MS,
  reviewListFilterTransitionRevealDelay
} from "./review-list-filter-transition";

describe("isReviewListFilterTransitionPending", () => {
  it("keeps the current list visible when the applied filter identity is unchanged", () => {
    expect(isReviewListFilterTransitionPending("all|recent", "all|recent")).toBe(false);
  });

  it("requests a skeleton frame when a review-list filter identity changes", () => {
    expect(isReviewListFilterTransitionPending("all|recent", "fashion|likes")).toBe(true);
  });
});

describe("reviewListFilterTransitionRevealDelay", () => {
  it("waits until the replacement list has committed and its media cohort is ready", () => {
    expect(
      reviewListFilterTransitionRevealDelay({
        elapsedMs: 500,
        framesCommitted: false,
        ready: true
      })
    ).toBeNull();
    expect(
      reviewListFilterTransitionRevealDelay({
        elapsedMs: 500,
        framesCommitted: true,
        ready: false
      })
    ).toBeNull();
  });

  it("keeps cached transitions perceptible for the configured minimum", () => {
    expect(
      reviewListFilterTransitionRevealDelay({
        elapsedMs: 40,
        framesCommitted: true,
        ready: true
      })
    ).toBe(REVIEW_LIST_FILTER_SKELETON_MINIMUM_MS - 40);
    expect(
      reviewListFilterTransitionRevealDelay({
        elapsedMs: REVIEW_LIST_FILTER_SKELETON_MINIMUM_MS,
        framesCommitted: true,
        ready: true
      })
    ).toBe(0);
  });

  it("normalizes negative timing inputs instead of extending the transition", () => {
    expect(
      reviewListFilterTransitionRevealDelay({
        elapsedMs: -10,
        framesCommitted: true,
        minimumDurationMs: -1,
        ready: true
      })
    ).toBe(0);
  });
});
