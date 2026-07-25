export interface LinkRevealTarget {
  reviewId: string;
  mediaId: string;
}

export function revealLinksForMedia(reviewId: string, mediaId: string): LinkRevealTarget {
  return { reviewId, mediaId };
}

export function areLinksRevealedForMedia(
  target: LinkRevealTarget | null,
  reviewId: string,
  mediaId?: string
) {
  return Boolean(
    target &&
      mediaId &&
      target.reviewId === reviewId &&
      target.mediaId === mediaId
  );
}
