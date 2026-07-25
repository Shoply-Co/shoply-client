import type { ReviewSummary } from "@/entities/review";

export function profileReviewStatusLabel(status?: ReviewSummary["status"]) {
  if (status === "limited") return "노출 제한";
  if (status === "hidden") return "숨김";
  if (status === "rejected") return "반려";
  if (status === "deleted_by_user") return "삭제됨";
  return null;
}
