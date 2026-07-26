export interface LinkRevealTarget {
  reviewId: string;
  mediaId: string;
}

export function revealLinksForMedia(reviewId: string, mediaId: string): LinkRevealTarget {
  return { reviewId, mediaId };
}

export function toggleLinksForMedia(
  target: LinkRevealTarget | null,
  reviewId: string,
  mediaId: string
): LinkRevealTarget | null {
  return areLinksRevealedForMedia(target, reviewId, mediaId)
    ? null
    : revealLinksForMedia(reviewId, mediaId);
}

export function areLinksRevealedForMedia(
  target: LinkRevealTarget | null,
  reviewId: string,
  mediaId?: string
) {
  return Boolean(target && mediaId && target.reviewId === reviewId && target.mediaId === mediaId);
}

export function linkRevealHintLabel(revealed: boolean) {
  return revealed ? "한 번 더 클릭하면 링크가 숨겨져요" : "클릭하면 링크가 보여요";
}

export function shouldShowLinkRevealHint({
  hasActiveMedia,
  hasReviewLinks,
  resolvedStickerCount,
  visibleStickerCount
}: {
  hasActiveMedia: boolean;
  hasReviewLinks: boolean;
  resolvedStickerCount: number;
  visibleStickerCount: number;
}) {
  if (!hasActiveMedia) return false;
  if (visibleStickerCount > 0) return true;
  return hasReviewLinks && resolvedStickerCount === 0;
}
