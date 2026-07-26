import { describe, expect, it } from "vitest";
import { getReviewDetailBackNavigation } from "./back-navigation";

describe("review detail back navigation", () => {
  it("replaces a post-publish detail with home instead of relying on stack history", () => {
    expect(
      getReviewDetailBackNavigation({
        entrySource: "review_create",
        feedSource: "search"
      })
    ).toEqual({
      behavior: "replace",
      destination: "/(tabs)/home"
    });
  });

  it("normalizes an array entry source from route params", () => {
    expect(
      getReviewDetailBackNavigation({
        entrySource: ["review_create"]
      })
    ).toEqual({
      behavior: "replace",
      destination: "/(tabs)/home"
    });
  });

  it("uses the originating discovery surface as the fallback", () => {
    expect(getReviewDetailBackNavigation({ feedSource: "home" })).toEqual({
      behavior: "back-or-replace",
      destination: "/(tabs)/home"
    });
    expect(getReviewDetailBackNavigation({ feedSource: "search" })).toEqual({
      behavior: "back-or-replace",
      destination: "/(tabs)/search"
    });
  });

  it("returns to the originating profile when its user id is available", () => {
    expect(
      getReviewDetailBackNavigation({
        feedSource: "profile",
        profileUserId: "user-1"
      })
    ).toEqual({
      behavior: "back-or-replace",
      destination: {
        pathname: "/profile/[userId]",
        params: { userId: "user-1" }
      }
    });
  });

  it("falls back to my tab for a profile context without a user id", () => {
    expect(getReviewDetailBackNavigation({ feedSource: "profile" })).toEqual({
      behavior: "back-or-replace",
      destination: "/(tabs)/my"
    });
  });
});
