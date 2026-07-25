import { describe, expect, it } from "vitest";
import { purchaseVerificationCardLabel } from "./purchase-verification";

describe("purchase verification card visibility", () => {
  it("shows a verified purchase label to every viewer", () => {
    expect(purchaseVerificationCardLabel("verified", false)).toBe("구매 인증");
    expect(purchaseVerificationCardLabel("verified", true)).toBe("구매 인증");
  });

  it.each([
    ["pending", "인증 대기"],
    ["review_required", "인증 검토"],
    ["rejected", "인증 반려"]
  ] as const)("shows %s only to the review author", (status, expectedLabel) => {
    expect(purchaseVerificationCardLabel(status, false)).toBeUndefined();
    expect(purchaseVerificationCardLabel(status, true)).toBe(expectedLabel);
  });

  it.each([undefined, null, "none", "unknown"])("hides an unsupported status: %s", (status) => {
    expect(purchaseVerificationCardLabel(status, true)).toBeUndefined();
  });
});
