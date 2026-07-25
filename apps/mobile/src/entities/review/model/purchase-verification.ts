export function purchaseVerificationLabel(status?: string | null) {
  if (status === "verified") return "구매 인증";
  if (status === "pending") return "인증 대기";
  if (status === "review_required") return "인증 검토";
  if (status === "rejected") return "인증 반려";
  return undefined;
}

export function purchaseVerificationCardLabel(status?: string | null, viewerIsAuthor = false) {
  if (status === "verified") return purchaseVerificationLabel(status);
  if (!viewerIsAuthor) return undefined;
  return purchaseVerificationLabel(status);
}

export function isTerminalPurchaseVerificationStatus(status?: string | null) {
  return status === "verified" || status === "review_required" || status === "rejected";
}
