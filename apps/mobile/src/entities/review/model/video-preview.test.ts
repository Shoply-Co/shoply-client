import { describe, expect, it, vi } from "vitest";
import type { ReviewSummary } from "./types";
import {
  resolveActiveReviewVideoIds,
  resolveInitialMountedReviewVideoIds,
  resolveMountedReviewVideoIds,
  resolveReviewVideoPlaybackCommand,
  resolveReviewVideoPlayerResidency,
  reviewVideoSourceUris,
  REVIEW_VIDEO_EXIT_FRAME_RETENTION_MS,
  reviewTileVideoPreviewViewabilityConfig,
  reviewTileDatasetKeepsExistingPrefix,
  shouldMountReviewTileVideoPlayer,
  viewableReviewItemRange,
  viewableVideoReviewIds
} from "./video-preview";

vi.mock("react-native", () => ({
  AppState: {
    currentState: "active",
    addEventListener: () => ({ remove: () => undefined })
  }
}));

describe("viewableVideoReviewIds", () => {
  it("selects every visible playable video in list order", () => {
    const selectedIds = viewableVideoReviewIds([
      { item: review("video-2", "video"), index: 4, isViewable: true },
      { item: review("image-1", "image"), index: 0, isViewable: true },
      { item: review("video-1", "video"), index: 1, isViewable: true }
    ]);

    expect([...selectedIds]).toEqual(["video-1", "video-2"]);
  });

  it("returns an empty set when no playable video is viewable", () => {
    const selectedIds = viewableVideoReviewIds([
      { item: review("video-1", "video"), index: 0, isViewable: false },
      { item: review("image-1", "image"), index: 1, isViewable: true }
    ]);

    expect(selectedIds.size).toBe(0);
  });
});

describe("resolveActiveReviewVideoIds", () => {
  it("activates every visible video without a concurrency cap", () => {
    const visible = new Set(["video-1", "video-2", "video-3", "video-4", "video-5"]);

    expect([...resolveActiveReviewVideoIds(visible, true)]).toEqual([...visible]);
  });

  it("keeps only the latest viewport set active as items enter and leave", () => {
    const nextVisible = new Set(["video-2", "video-3", "video-4"]);

    expect([...resolveActiveReviewVideoIds(nextVisible, true)]).toEqual([
      "video-2",
      "video-3",
      "video-4"
    ]);
  });

  it("pauses every video when the surface is disabled", () => {
    expect(resolveActiveReviewVideoIds(new Set(["video-1", "video-2"]), false).size).toBe(0);
  });
});

describe("review tile autoplay viewability", () => {
  it("starts as soon as a tile enters the viewport", () => {
    expect(reviewTileVideoPreviewViewabilityConfig).toMatchObject({
      itemVisiblePercentThreshold: 1,
      minimumViewTime: 0
    });
  });

  it("tracks the complete visible range for adjacent first-frame prewarming", () => {
    expect(
      viewableReviewItemRange([
        { index: 7, isViewable: true },
        { index: 4, isViewable: true },
        { index: 3, isViewable: false }
      ])
    ).toEqual({ first: 4, last: 7 });
  });
});

describe("resolveMountedReviewVideoIds", () => {
  it("mounts every native video in the first viewport before the initial viewability callback", () => {
    const reviews = [
      review("video-one", "video"),
      review("image", "image"),
      review("video-two", "video"),
      review("outside-cohort", "video")
    ];

    expect([...resolveInitialMountedReviewVideoIds(reviews, 3, true)]).toEqual([
      "video-one",
      "video-two"
    ]);
  });

  it("does not bootstrap native players while the surface is inactive", () => {
    expect(resolveInitialMountedReviewVideoIds([review("video", "video")], 1, false).size).toBe(0);
  });

  it("keeps all active videos mounted and prewarms only nearby native videos", () => {
    const reviews = [
      review("video-before", "video"),
      review("image", "image"),
      review("active-video", "video"),
      review("video-after", "video"),
      review("video-too-far", "video")
    ];

    expect([
      ...resolveMountedReviewVideoIds(
        reviews,
        new Set(["active-video"]),
        { first: 1, last: 2 },
        1,
        "forward",
        true
      )
    ]).toEqual(["active-video", "video-after"]);
  });

  it("prewarms the adjacent items behind the viewport while scrolling backward", () => {
    const reviews = [
      review("video-before", "video"),
      review("image", "image"),
      review("active-video", "video")
    ];

    expect([
      ...resolveMountedReviewVideoIds(
        reviews,
        new Set(["active-video"]),
        { first: 1, last: 2 },
        1,
        "backward",
        true
      )
    ]).toEqual(["active-video", "video-before"]);
  });

  it("unmounts every list player when the surface cannot play", () => {
    expect(
      resolveMountedReviewVideoIds(
        [review("video", "video")],
        new Set(["video"]),
        { first: 0, last: 0 },
        1,
        "forward",
        false
      ).size
    ).toBe(0);
  });
});

describe("reviewTileDatasetKeepsExistingPrefix", () => {
  it("preserves viewport state for pagination append", () => {
    const previous = JSON.stringify([
      ["video-1", "media-1"],
      ["video-2", "media-2"]
    ]);
    const appended = JSON.stringify([
      ["video-1", "media-1"],
      ["video-2", "media-2"],
      ["video-3", "media-3"]
    ]);

    expect(reviewTileDatasetKeepsExistingPrefix(previous, appended)).toBe(true);
  });

  it("requires a reset when visible positions are replaced or reordered", () => {
    const previous = JSON.stringify([["video-1"], ["video-2"]]);
    const replaced = JSON.stringify([["video-3"], ["video-2"]]);
    const reordered = JSON.stringify([["video-2"], ["video-1"]]);

    expect(reviewTileDatasetKeepsExistingPrefix(previous, replaced)).toBe(false);
    expect(reviewTileDatasetKeepsExistingPrefix(previous, reordered)).toBe(false);
  });
});

describe("shouldMountReviewTileVideoPlayer", () => {
  it("mounts every visible healthy video", () => {
    expect(shouldMountReviewTileVideoPlayer(true, false)).toBe(true);
  });

  it("does not create an unwarmed offscreen player", () => {
    expect(shouldMountReviewTileVideoPlayer(false, false)).toBe(false);
  });

  it("stops retrying a failed player", () => {
    expect(shouldMountReviewTileVideoPlayer(true, true)).toBe(false);
  });
});

describe("resolveReviewVideoPlayerResidency", () => {
  it("mounts immediately on viewport entry without waiting for retained state", () => {
    expect(resolveReviewVideoPlayerResidency(true, false)).toEqual({
      shouldMount: true,
      shouldScheduleRelease: false
    });
  });

  it("keeps the native frame resident briefly after viewport exit", () => {
    expect(resolveReviewVideoPlayerResidency(false, true)).toEqual({
      shouldMount: true,
      shouldScheduleRelease: true
    });
    expect(REVIEW_VIDEO_EXIT_FRAME_RETENTION_MS).toBe(200);
  });

  it("releases the player after the exit-frame retention expires", () => {
    expect(resolveReviewVideoPlayerResidency(false, false)).toEqual({
      shouldMount: false,
      shouldScheduleRelease: false
    });
  });
});

describe("resolveReviewVideoPlaybackCommand", () => {
  it("holds an active video paused until its native first frame is visible", () => {
    expect(resolveReviewVideoPlaybackCommand(true, false, "loading")).toBe("pause");
    expect(resolveReviewVideoPlaybackCommand(true, false, "readyToPlay")).toBe("pause");
  });

  it("plays only after both the native first frame and player are ready", () => {
    expect(resolveReviewVideoPlaybackCommand(true, true, "readyToPlay")).toBe("play");
  });

  it("pauses immediately after leaving the viewport regardless of player status", () => {
    expect(resolveReviewVideoPlaybackCommand(false, true, "loading")).toBe("pause");
    expect(resolveReviewVideoPlaybackCommand(false, true, "readyToPlay")).toBe("pause");
  });

  it("keeps the existing play intent while an already-rendered frame rebuffers", () => {
    expect(resolveReviewVideoPlaybackCommand(true, true, "loading")).toBe("keep");
  });
});

describe("reviewVideoSourceUris", () => {
  it("tries the lighter list rendition before the detail source", () => {
    expect(
      reviewVideoSourceUris(
        "https://cdn.example.com/review-720.mp4",
        "https://cdn.example.com/review-1080.mp4"
      )
    ).toEqual([
      "https://cdn.example.com/review-720.mp4",
      "https://cdn.example.com/review-1080.mp4"
    ]);
  });

  it("does not retry the same source when no distinct fallback exists", () => {
    expect(
      reviewVideoSourceUris(
        "https://cdn.example.com/review.mp4",
        "https://cdn.example.com/review.mp4"
      )
    ).toEqual(["https://cdn.example.com/review.mp4"]);
  });
});

function review(id: string, mediaType: ReviewSummary["mediaType"]): ReviewSummary {
  const url = `https://cdn.example.com/${id}.${mediaType === "video" ? "mp4" : "jpg"}`;
  return {
    id,
    productName: id,
    brandName: "",
    brandNames: [],
    merchantSiteNames: [],
    creatorNickname: "shoply",
    mediaUrl: url,
    mediaType,
    media: [
      {
        id: `${id}-media`,
        mediaType,
        url,
        previewUrl: url
      }
    ],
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
