import { postReviewsReviewIdViews } from "@/shared/api/generated/shoply";

export async function recordReviewView(reviewId: string, sourceSurface: string) {
  await postReviewsReviewIdViews(reviewId, { sourceSurface });
}
