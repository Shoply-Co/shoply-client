import type { ReviewSummary as ApiReviewSummary } from "@/shared/api/generated/shoply";

export const MY_PROFILE_REVIEWS_PATH = "/users/me/reviews?limit=100";

export function reviewSummaryRowsFromResponse(response: unknown): ApiReviewSummary[] {
  if (!isRecord(response)) return [];

  const data = response.data;
  if (Array.isArray(data)) return data as ApiReviewSummary[];
  if (!isRecord(data) || !Array.isArray(data.data)) return [];

  return data.data as ApiReviewSummary[];
}

export function sortMyReviewRowsNewestFirst(
  reviews: readonly ApiReviewSummary[]
): ApiReviewSummary[] {
  return reviews
    .map((review, index) => ({
      index,
      review,
      timestamp: reviewRecencyTimestamp(review)
    }))
    .sort((left, right) => right.timestamp - left.timestamp || left.index - right.index)
    .map(({ review }) => review);
}

function reviewRecencyTimestamp(review: ApiReviewSummary) {
  const raw = review as ApiReviewSummary & {
    createdAt?: unknown;
    updatedAt?: unknown;
  };

  for (const value of [raw.updatedAt, raw.createdAt, review.publishedAt]) {
    if (typeof value !== "string") continue;
    const timestamp = Date.parse(value);
    if (Number.isFinite(timestamp)) return timestamp;
  }

  return 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
