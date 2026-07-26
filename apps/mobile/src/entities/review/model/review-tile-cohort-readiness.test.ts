import { describe, expect, it, vi } from "vitest";
import type { ReviewSummary } from "./types";
import {
  createReviewTileCohort,
  createReviewTileCohortReadinessState,
  isReviewTileCohortTerminal,
  markReviewTileCohortItemTerminal,
  markReviewTileCohortTimedOut,
  remainingReviewTileCohortTimeout
} from "./review-tile-cohort-readiness";

vi.mock("react-native", () => ({
  AppState: {
    currentState: "active",
    addEventListener: () => ({ remove: () => undefined })
  }
}));

describe("review tile initial cohort readiness", () => {
  it("tracks only the requested first viewport cohort and includes media identity in its key", () => {
    const reviews = [
      review("one", "https://example.com/one.jpg"),
      review("two", "https://example.com/two.jpg"),
      review("three", "https://example.com/three.jpg")
    ];

    const cohort = createReviewTileCohort(reviews, 2);
    const changedMediaCohort = createReviewTileCohort(
      [review("one", "https://example.com/one-updated.jpg"), reviews[1]!],
      2
    );

    expect(cohort.reviewIds).toEqual(["one", "two"]);
    expect(changedMediaCohort.key).not.toBe(cohort.key);
  });

  it("keeps the gate stable for pagination append and resets it for a reordered viewport", () => {
    const first = review("one", "https://example.com/one.jpg");
    const second = review("two", "https://example.com/two.jpg");
    const base = createReviewTileCohort([first, second], 2);

    expect(createReviewTileCohort([first, second, review("three", "three.jpg")], 2).key).toBe(
      base.key
    );
    expect(createReviewTileCohort([second, first], 2).key).not.toBe(base.key);
  });

  it("reveals atomically only after every cohort item reaches a terminal media state", () => {
    const cohort = createReviewTileCohort(
      [
        review("one", "https://example.com/one.jpg"),
        review("two", "https://example.com/two.mp4", "video")
      ],
      2
    );
    const initial = createReviewTileCohortReadinessState(cohort);
    const firstReady = markReviewTileCohortItemTerminal(initial, "one");
    const ignored = markReviewTileCohortItemTerminal(firstReady, "outside-cohort");
    const allReady = markReviewTileCohortItemTerminal(ignored, "two");

    expect(isReviewTileCohortTerminal(initial)).toBe(false);
    expect(isReviewTileCohortTerminal(firstReady)).toBe(false);
    expect(ignored).toBe(firstReady);
    expect(isReviewTileCohortTerminal(allReady)).toBe(true);
  });

  it("treats a short timeout as terminal so a failed asset cannot block the feed", () => {
    const state = createReviewTileCohortReadinessState(
      createReviewTileCohort([review("one", "https://example.com/one.jpg")], 1)
    );

    expect(isReviewTileCohortTerminal(markReviewTileCohortTimedOut(state))).toBe(true);
  });

  it("treats an empty result as ready without starting a media gate", () => {
    expect(
      isReviewTileCohortTerminal(
        createReviewTileCohortReadinessState(createReviewTileCohort([], 6))
      )
    ).toBe(true);
  });

  it("preserves only the unused timeout budget while the app is inactive", () => {
    expect(remainingReviewTileCohortTimeout(1_800, 650)).toBe(1_150);
    expect(remainingReviewTileCohortTimeout(1_800, 2_000)).toBe(0);
  });
});

function review(
  id: string,
  mediaUrl: string,
  mediaType: ReviewSummary["mediaType"] = "image"
): ReviewSummary {
  return {
    id,
    productName: id,
    brandName: "",
    brandNames: [],
    merchantSiteNames: [],
    creatorNickname: "creator",
    mediaUrl,
    mediaType,
    media: [
      {
        id: `${id}-media`,
        mediaType,
        url: mediaUrl,
        previewUrl: mediaUrl
      }
    ],
    category: "category",
    price: 0,
    body: "",
    disclosureState: "none",
    likes: 0,
    saves: 0,
    hasLinks: false,
    stickers: []
  };
}
