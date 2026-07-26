import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo } from "react";
import { getReviewDetailFeedContext } from "@/entities/review";
import { goBackOrReplace } from "@/shared/lib/navigation";
import { ReviewDetailViewer } from "@/widgets/review-detail-viewer";
import { getReviewDetailBackNavigation } from "./model/back-navigation";

export function ReviewDetailPage() {
  const { reviewId, feedKey, entrySource } = useLocalSearchParams<{
    reviewId?: string;
    feedKey?: string;
    entrySource?: string;
  }>();
  const feedContext = useMemo(() => getReviewDetailFeedContext(feedKey), [feedKey]);
  const backNavigation = useMemo(
    () =>
      getReviewDetailBackNavigation({
        entrySource,
        feedSource: feedContext?.source,
        profileUserId: feedContext?.profile?.userId
      }),
    [entrySource, feedContext]
  );
  const handleBack = useCallback(() => {
    if (backNavigation.behavior === "replace") {
      router.replace(backNavigation.destination);
      return;
    }

    goBackOrReplace(backNavigation.destination);
  }, [backNavigation]);

  return <ReviewDetailViewer reviewId={reviewId} feedKey={feedKey} onBack={handleBack} />;
}
