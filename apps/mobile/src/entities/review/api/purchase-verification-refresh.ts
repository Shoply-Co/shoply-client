import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { purchaseVerificationLabel } from "../model/purchase-verification";
import type { ReviewSummary } from "../model/types";

export const PURCHASE_VERIFICATION_POLL_INTERVAL_MS = 2_000;
export const PURCHASE_VERIFICATION_SLOW_POLL_INTERVAL_MS = 5_000;
export const PURCHASE_VERIFICATION_FAST_POLL_WINDOW_MS = 60_000;
export const PURCHASE_VERIFICATION_MAX_POLL_WINDOW_MS = 5 * 60_000;

type PurchaseVerificationReview = Pick<
  ReviewSummary,
  "creatorBadge" | "id" | "purchaseVerifiedStatus"
>;

export function pendingPurchaseVerificationRefetchInterval(
  review: Pick<ReviewSummary, "purchaseVerifiedStatus"> | null | undefined,
  pendingElapsedMs: number
) {
  if (review?.purchaseVerifiedStatus !== "pending") return false;
  if (pendingElapsedMs >= PURCHASE_VERIFICATION_MAX_POLL_WINDOW_MS) return false;
  return pendingElapsedMs < PURCHASE_VERIFICATION_FAST_POLL_WINDOW_MS
    ? PURCHASE_VERIFICATION_POLL_INTERVAL_MS
    : PURCHASE_VERIFICATION_SLOW_POLL_INTERVAL_MS;
}

export function syncReviewPurchaseVerificationQueries(
  client: QueryClient,
  review: Pick<PurchaseVerificationReview, "id" | "purchaseVerifiedStatus"> &
    Partial<Pick<PurchaseVerificationReview, "creatorBadge">>
) {
  const status = review.purchaseVerifiedStatus;
  if (!status) return Promise.resolve();

  const projection: PurchaseVerificationReview = {
    id: review.id,
    purchaseVerifiedStatus: status,
    creatorBadge: review.creatorBadge ?? purchaseVerificationLabel(status)
  };
  const queryKeys: QueryKey[] = [
    ["review", "detail", review.id],
    ["home"],
    ["search"],
    ["profile", "reviews"],
    ["users", "me", "activity", "reviews"]
  ];

  for (const queryKey of queryKeys) {
    client.setQueriesData<unknown>({ queryKey }, (data: unknown) =>
      patchPurchaseVerification(data, projection)
    );
  }

  return Promise.all(
    queryKeys.map((queryKey) =>
      client.invalidateQueries({
        queryKey,
        refetchType: "none"
      })
    )
  ).then(() => undefined);
}

function patchPurchaseVerification(
  value: unknown,
  projection: PurchaseVerificationReview
): unknown {
  if (Array.isArray(value)) {
    let changed = false;
    const items = value.map((item) => {
      const next = patchPurchaseVerification(item, projection);
      if (next !== item) changed = true;
      return next;
    });
    return changed ? items : value;
  }
  if (!isRecord(value)) return value;

  let changed = false;
  let nextValue = value;
  for (const [key, child] of Object.entries(value)) {
    const nextChild = patchPurchaseVerification(child, projection);
    if (nextChild === child) continue;
    if (!changed) nextValue = { ...value };
    nextValue[key] = nextChild;
    changed = true;
  }

  if (
    value["id"] === projection.id &&
    Object.prototype.hasOwnProperty.call(value, "purchaseVerifiedStatus")
  ) {
    const creatorBadgeChanged =
      Object.prototype.hasOwnProperty.call(value, "creatorBadge") &&
      value["creatorBadge"] !== projection.creatorBadge;
    if (
      value["purchaseVerifiedStatus"] !== projection.purchaseVerifiedStatus ||
      creatorBadgeChanged
    ) {
      if (!changed) nextValue = { ...value };
      nextValue["purchaseVerifiedStatus"] = projection.purchaseVerifiedStatus;
      if (Object.prototype.hasOwnProperty.call(value, "creatorBadge")) {
        nextValue["creatorBadge"] = projection.creatorBadge;
      }
      changed = true;
    }
  }

  return changed ? nextValue : value;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}
