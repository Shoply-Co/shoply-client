import { describe, expect, it } from "vitest";
import {
  REVIEW_VIDEO_MAX_DURATION_MS,
  REVIEW_VIDEO_MAX_DURATION_SECONDS,
  REVIEW_VIDEO_SOURCE_MAX_DURATION_MS,
  REVIEW_VIDEO_SOURCE_MAX_DURATION_SECONDS,
  reviewVideoClipDurationSeconds,
  reviewVideoClipStartSeconds,
  reviewVideoSourceDurationAllowed
} from "./review-video";

describe("review video duration", () => {
  it("limits review videos to 30 seconds", () => {
    expect(REVIEW_VIDEO_MAX_DURATION_SECONDS).toBe(30);
    expect(REVIEW_VIDEO_MAX_DURATION_MS).toBe(30_000);
    expect(reviewVideoClipDurationSeconds(74.2)).toBe(30);
  });

  it("keeps videos that are already shorter than the limit", () => {
    expect(reviewVideoClipDurationSeconds(18.4)).toBe(18.4);
  });

  it("uses the upload limit while duration metadata is unavailable", () => {
    expect(reviewVideoClipDurationSeconds(null)).toBe(30);
    expect(reviewVideoClipDurationSeconds(Number.NaN)).toBe(30);
  });

  it("keeps a fixed 30 second window inside a 90 second source", () => {
    expect(REVIEW_VIDEO_SOURCE_MAX_DURATION_SECONDS).toBe(90);
    expect(REVIEW_VIDEO_SOURCE_MAX_DURATION_MS).toBe(90_000);
    expect(reviewVideoClipStartSeconds(20, 74)).toBe(20);
    expect(reviewVideoClipDurationSeconds(74, 20)).toBe(30);
    expect(reviewVideoClipStartSeconds(70, 74)).toBe(44);
    expect(reviewVideoClipDurationSeconds(74, 44)).toBe(30);
  });

  it("rejects known source videos longer than 90 seconds", () => {
    expect(reviewVideoSourceDurationAllowed(90_000)).toBe(true);
    expect(reviewVideoSourceDurationAllowed(90_001)).toBe(false);
    expect(reviewVideoSourceDurationAllowed(null)).toBe(true);
  });
});
