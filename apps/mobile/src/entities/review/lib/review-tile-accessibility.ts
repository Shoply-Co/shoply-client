import type { ReviewSummary } from "../model/types";

export function reviewTileAccessibilityLabel(
  review: Pick<ReviewSummary, "productName">,
  recentlyViewed = false
) {
  const parts = [`${review.productName} 리뷰 보기`];
  if (recentlyViewed) {
    parts.push("방금 본 리뷰");
  }
  return parts.join(", ");
}
