import type { Href } from "expo-router";
import type { ReviewDetailFeedSurface } from "@/entities/review";

export type ReviewDetailBackNavigation =
  | {
      behavior: "replace";
      destination: Href;
    }
  | {
      behavior: "back-or-replace";
      destination: Href;
    };

interface ReviewDetailBackNavigationInput {
  entrySource?: string | string[];
  feedSource?: ReviewDetailFeedSurface;
  profileUserId?: string | null;
}

export function getReviewDetailBackNavigation({
  entrySource,
  feedSource,
  profileUserId
}: ReviewDetailBackNavigationInput): ReviewDetailBackNavigation {
  const normalizedEntrySource = Array.isArray(entrySource) ? entrySource[0] : entrySource;

  if (normalizedEntrySource === "review_create") {
    return {
      behavior: "replace",
      destination: "/(tabs)/home"
    };
  }

  if (feedSource === "search") {
    return {
      behavior: "back-or-replace",
      destination: "/(tabs)/search"
    };
  }

  if (feedSource === "profile") {
    return {
      behavior: "back-or-replace",
      destination: profileUserId
        ? {
            pathname: "/profile/[userId]",
            params: { userId: profileUserId }
          }
        : "/(tabs)/my"
    };
  }

  return {
    behavior: "back-or-replace",
    destination: "/(tabs)/home"
  };
}
