import { describe, expect, it } from "vitest";
import { profileReviewStatusLabel } from "./profile-review-status";

describe("profile review status label", () => {
  it.each(["draft", "pending_review", "published"] as const)(
    "does not show the internal %s lifecycle state on a review card",
    (status) => {
      expect(profileReviewStatusLabel(status)).toBeNull();
    }
  );

  it.each([
    ["limited", "노출 제한"],
    ["hidden", "숨김"],
    ["rejected", "반려"],
    ["deleted_by_user", "삭제됨"]
  ] as const)("keeps the owner-facing moderation state %s", (status, label) => {
    expect(profileReviewStatusLabel(status)).toBe(label);
  });
});
