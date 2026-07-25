import { apiRequest } from "@/shared/api/client";
import type { ReviewMutationResult, ReviewUpdateRequest } from "@/shared/api/generated/shoply";

export function updateOwnedReview(reviewId: string, input: ReviewUpdateRequest) {
  return apiRequest<ReviewMutationResult>(`/reviews/${reviewId}`, {
    method: "PATCH",
    body: JSON.stringify(input)
  });
}

export function deleteOwnedReview(reviewId: string) {
  return apiRequest<void>(`/reviews/${reviewId}`, {
    method: "DELETE"
  });
}
