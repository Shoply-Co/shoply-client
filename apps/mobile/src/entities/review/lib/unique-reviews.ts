import type { ReviewSummary } from "../model/types";

export function uniqueReviewsById(reviews: ReviewSummary[]) {
  const seen = new Set<string>();
  return reviews.filter((review) => {
    if (seen.has(review.id)) return false;
    seen.add(review.id);
    return true;
  });
}
