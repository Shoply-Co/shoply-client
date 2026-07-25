import type { ReviewSummary } from "./types";
import { isLikelyVideoUrl } from "../lib/media-url";

export type ReviewTileMediaKind = "image" | "video";

export interface ReviewTileMediaDescriptor {
  identity: string;
  kind: ReviewTileMediaKind;
  imageUrl?: string;
}

export function getReviewTileMediaDescriptor(review: ReviewSummary): ReviewTileMediaDescriptor {
  const primaryMedia = review.media[0];
  const kind = primaryMedia?.mediaType ?? review.mediaType;
  const mediaIdentity = primaryMedia?.id ?? primaryMedia?.url ?? review.mediaUrl ?? "missing";
  const imageCandidate =
    kind === "image"
      ? (primaryMedia?.thumbnailUrl ?? primaryMedia?.previewUrl ?? review.mediaUrl)
      : undefined;
  const imageUrl = imageCandidate && !isLikelyVideoUrl(imageCandidate) ? imageCandidate : undefined;

  return {
    identity: `${review.id}:${mediaIdentity}:${kind}:${imageUrl ?? "native-video"}`,
    kind,
    imageUrl
  };
}

export function getReviewTileItemType(review: ReviewSummary) {
  return `review-tile-${getReviewTileMediaDescriptor(review).kind}` as const;
}

export function getReviewTileDatasetIdentity(reviews: readonly ReviewSummary[]) {
  return JSON.stringify(
    reviews.map((review) => [
      getReviewTileMediaDescriptor(review).identity,
      review.media[0]?.previewVideoUrl ?? review.media[0]?.url ?? review.mediaUrl
    ])
  );
}
