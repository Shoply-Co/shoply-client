export interface LinkRevealTarget {
  reviewId: string;
  mediaId: string;
}

export type LinkRevealAvailability = "available" | "pending" | "unavailable";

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

export function requestLinkRevealForMedia(
  target: LinkRevealTarget | null,
  reviewId: string,
  mediaId: string,
  placementsPending: boolean
) {
  if (!placementsPending) return toggleLinksForMedia(target, reviewId, mediaId);
  return areLinksRevealedForMedia(target, reviewId, mediaId)
    ? target
    : revealLinksForMedia(reviewId, mediaId);
}

export function areLinksRevealedForMedia(
  target: LinkRevealTarget | null,
  reviewId: string,
  mediaId?: string
) {
  return Boolean(target && mediaId && target.reviewId === reviewId && target.mediaId === mediaId);
}

export function linkRevealHintLabel(revealed: boolean, placementsPending = false) {
  if (revealed && placementsPending) return "링크 준비 중…";
  return revealed ? "한 번 더 클릭하면 링크가 숨겨져요" : "클릭하면 링크가 보여요";
}

export function getLinkRevealAvailability({
  hasReviewLinks,
  resolvedStickerCount,
  visibleStickerCount
}: {
  hasReviewLinks: boolean;
  resolvedStickerCount: number;
  visibleStickerCount: number;
}): LinkRevealAvailability {
  if (visibleStickerCount > 0) return "available";
  if (hasReviewLinks && resolvedStickerCount === 0) return "pending";
  return "unavailable";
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
  return (
    getLinkRevealAvailability({
      hasReviewLinks,
      resolvedStickerCount,
      visibleStickerCount
    }) !== "unavailable"
  );
}
