import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { reviewKeys } from "@/entities/review";
import {
  accountOverviewQueryKey,
  myProfileQueryKey,
  userKeys
} from "@/entities/user";

export function publishedReviewQueryKeys(userId: string, reviewId: string): QueryKey[] {
  return [
    reviewKeys.detail(reviewId),
    reviewKeys.profile(userId),
    reviewKeys.myProfile(userId),
    reviewKeys.home(),
    reviewKeys.search(),
    userKeys.publicProfile(userId),
    myProfileQueryKey,
    accountOverviewQueryKey
  ];
}

export function invalidatePublishedReviewQueries(
  client: QueryClient,
  userId: string,
  reviewId: string
) {
  return Promise.all(
    publishedReviewQueryKeys(userId, reviewId).map((queryKey) =>
      client.invalidateQueries({ queryKey })
    )
  ).then(() => undefined);
}
