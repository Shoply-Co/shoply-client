import type { ReviewSummary } from "@/entities/review";

export type MagazineReviewPickerScope = "viewed" | "saved" | "liked" | "mine" | "all";

interface FilterMagazineReviewPickerOptions {
  excludedReviewIds: ReadonlySet<string>;
  query: string;
  categoryIds: ReadonlySet<string>;
}

const eligibleStatuses = new Set(["published", "limited"]);

export function filterMagazineReviewPickerReviews(
  reviews: readonly ReviewSummary[],
  { excludedReviewIds, query, categoryIds }: FilterMagazineReviewPickerOptions
) {
  const normalizedQuery = normalizeSearchText(query);

  return reviews.filter((review) => {
    if (excludedReviewIds.has(review.id)) return false;
    if (review.status && !eligibleStatuses.has(review.status)) return false;
    if (!review.media.length && !review.mediaUrl) return false;
    if (categoryIds.size && (!review.categoryId || !categoryIds.has(review.categoryId)))
      return false;
    if (!normalizedQuery) return true;

    return normalizeSearchText(
      [
        review.productName,
        review.brandName,
        ...review.brandNames,
        review.creatorNickname,
        review.body
      ].join(" ")
    ).includes(normalizedQuery);
  });
}

function normalizeSearchText(value: string) {
  return value.normalize("NFKC").trim().toLocaleLowerCase("ko-KR").replace(/\s+/g, " ");
}
