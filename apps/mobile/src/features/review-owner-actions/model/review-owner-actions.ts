import type { ReviewSummary } from "@/entities/review";
import type { ReviewUpdateRequest } from "@/shared/api/generated/shoply";

export type ReviewOwnerEditDisclosure =
  "none" | "direct_purchase" | "affiliate" | "sponsored" | "provided";

export interface ReviewOwnerEditValues {
  body: string;
  purchasePrice: string;
  disclosureState: ReviewOwnerEditDisclosure;
}

export function reviewOwnedByUser(
  review: ReviewSummary | null | undefined,
  userId?: string | null
) {
  return Boolean(review?.authorId && userId && review.authorId === userId);
}

export function reviewCanBeEdited(review: ReviewSummary) {
  return (
    !review.status ||
    review.status === "draft" ||
    review.status === "pending_review" ||
    review.status === "published"
  );
}

export function ownerEditValuesFromReview(review: ReviewSummary): ReviewOwnerEditValues {
  return {
    body: review.body,
    purchasePrice: review.price > 0 ? String(review.price) : "",
    disclosureState: editableDisclosureState(review.disclosureState)
  };
}

export function buildReviewOwnerUpdateRequest(values: ReviewOwnerEditValues): ReviewUpdateRequest {
  const body = values.body.trim();
  const purchasePrice = Number(values.purchasePrice.replace(/[^\d]/g, ""));

  if (!body) {
    throw new Error("리뷰 내용을 입력해주세요.");
  }
  if (!Number.isFinite(purchasePrice) || purchasePrice <= 0) {
    throw new Error("구매금액을 확인해주세요.");
  }

  return {
    body,
    purchasePrice,
    disclosureState:
      values.disclosureState === "sponsored"
        ? "paid_sponsorship"
        : values.disclosureState === "provided"
          ? "gifted"
          : values.disclosureState
  };
}

export function applyReviewOwnerEditValues(
  review: ReviewSummary,
  values: ReviewOwnerEditValues
): ReviewSummary {
  const input = buildReviewOwnerUpdateRequest(values);

  return {
    ...review,
    body: input.body ?? review.body,
    price: input.purchasePrice ?? review.price,
    disclosureState: values.disclosureState
  };
}

function editableDisclosureState(
  state: ReviewSummary["disclosureState"]
): ReviewOwnerEditDisclosure {
  if (state === "affiliate") return "affiliate";
  if (state === "direct_purchase") return "direct_purchase";
  if (state === "sponsored" || state === "ad") return "sponsored";
  if (state === "provided") return "provided";
  return "none";
}
