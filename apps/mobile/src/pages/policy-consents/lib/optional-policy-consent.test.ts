import { describe, expect, it, vi } from "vitest";
import type { PolicyVersion, UserConsent } from "@/shared/api/generated/shoply";
import {
  currentEffectivePolicyId,
  isAccountPolicyConsentEditable,
  isActiveCurrentPolicyConsent,
  updateOptionalPolicyConsent
} from "./optional-policy-consent";

describe("policy consent account controls", () => {
  it("treats missing and withdrawn current-version consent as opted out", () => {
    expect(isActiveCurrentPolicyConsent()).toBe(false);
    expect(
      isActiveCurrentPolicyConsent(
        consent("withdrawn", "current", true, "2026-07-27T00:00:00.000Z")
      )
    ).toBe(false);
    expect(isActiveCurrentPolicyConsent(consent("active", "current", true))).toBe(true);
  });

  it("selects only the latest effective personalization policy", () => {
    const now = Date.parse("2026-07-27T00:00:00.000Z");
    const oldPolicy = policy("old", "personalization_optional", false, "2026-07-20T00:00:00.000Z");
    const currentPolicy = policy(
      "current",
      "personalization_optional",
      false,
      "2026-07-26T00:00:00.000Z"
    );
    const futurePolicy = policy(
      "future",
      "personalization_optional",
      false,
      "2026-07-28T00:00:00.000Z"
    );

    expect(
      currentEffectivePolicyId(
        [oldPolicy, futurePolicy, currentPolicy],
        "personalization_optional",
        now
      )
    ).toBe("current");
    expect(isAccountPolicyConsentEditable(oldPolicy, "current", false)).toBe(false);
    expect(isAccountPolicyConsentEditable(currentPolicy, "current", false)).toBe(true);
    expect(isAccountPolicyConsentEditable(futurePolicy, "current", false)).toBe(false);
  });

  it("uses server-compatible created time and id ties for the same effective date", () => {
    const effectiveAt = "2026-07-26T00:00:00.000Z";
    const now = Date.parse("2026-07-27T00:00:00.000Z");

    expect(
      currentEffectivePolicyId(
        [
          policy("a", "personalization_optional", false, effectiveAt, "2026-07-25T00:00:00.000Z"),
          policy("b", "personalization_optional", false, effectiveAt, "2026-07-26T00:00:00.000Z")
        ],
        "personalization_optional",
        now
      )
    ).toBe("b");
    expect(
      currentEffectivePolicyId(
        [
          policy("a", "personalization_optional", false, effectiveAt, effectiveAt),
          policy("b", "personalization_optional", false, effectiveAt, effectiveAt)
        ],
        "personalization_optional",
        now
      )
    ).toBe("b");
  });

  it("fails closed when effective policies tie without a created time", () => {
    const effectiveAt = "2026-07-26T00:00:00.000Z";

    expect(
      currentEffectivePolicyId(
        [
          policy("a", "personalization_optional", false, effectiveAt),
          policy("b", "personalization_optional", false, effectiveAt)
        ],
        "personalization_optional",
        Date.parse("2026-07-27T00:00:00.000Z")
      )
    ).toBeNull();
  });

  it("only makes the current optional personalization policy editable", () => {
    expect(
      isAccountPolicyConsentEditable(
        policy("personalization", "personalization_optional"),
        "personalization",
        false
      )
    ).toBe(true);
    expect(
      isAccountPolicyConsentEditable(policy("marketing", "marketing_optional"), "marketing", false)
    ).toBe(false);
    expect(
      isAccountPolicyConsentEditable(policy("required", "privacy_required", true), "required", true)
    ).toBe(false);
  });

  it("optimistically opts in, saves, and invalidates policy and home queries", async () => {
    const updates: boolean[] = [];
    const recordConsent = vi.fn().mockResolvedValue(undefined);
    const invalidateConsentState = vi.fn().mockResolvedValue(undefined);
    const invalidateHomeReviews = vi.fn().mockResolvedValue(undefined);
    const resetHomeReviews = vi.fn().mockResolvedValue(undefined);
    const personalization = policy("personalization", "personalization_optional");

    await updateOptionalPolicyConsent({
      policy: personalization,
      previousConsented: false,
      nextConsented: true,
      setConsented: (consented) => updates.push(consented),
      recordConsent,
      invalidateConsentState,
      invalidateHomeReviews,
      resetHomeReviews
    });

    expect(updates).toEqual([true]);
    expect(recordConsent).toHaveBeenCalledWith(personalization, true);
    expect(invalidateConsentState).toHaveBeenCalledOnce();
    expect(invalidateHomeReviews).toHaveBeenCalledOnce();
    expect(resetHomeReviews).not.toHaveBeenCalled();
  });

  it("resets home query data when opting out", async () => {
    const invalidateHomeReviews = vi.fn().mockResolvedValue(undefined);
    const resetHomeReviews = vi.fn().mockResolvedValue(undefined);

    await updateOptionalPolicyConsent({
      policy: policy("personalization", "personalization_optional"),
      previousConsented: true,
      nextConsented: false,
      setConsented: vi.fn(),
      recordConsent: vi.fn().mockResolvedValue(undefined),
      invalidateConsentState: vi.fn().mockResolvedValue(undefined),
      invalidateHomeReviews,
      resetHomeReviews
    });

    expect(invalidateHomeReviews).not.toHaveBeenCalled();
    expect(resetHomeReviews).toHaveBeenCalledOnce();
  });

  it("rolls the optimistic state back and skips invalidation when saving fails", async () => {
    const updates: boolean[] = [];
    const recordConsent = vi.fn().mockRejectedValue(new Error("network error"));
    const invalidateConsentState = vi.fn().mockResolvedValue(undefined);
    const invalidateHomeReviews = vi.fn().mockResolvedValue(undefined);
    const resetHomeReviews = vi.fn().mockResolvedValue(undefined);

    await expect(
      updateOptionalPolicyConsent({
        policy: policy("personalization", "personalization_optional"),
        previousConsented: false,
        nextConsented: true,
        setConsented: (consented) => updates.push(consented),
        recordConsent,
        invalidateConsentState,
        invalidateHomeReviews,
        resetHomeReviews
      })
    ).rejects.toThrow("network error");

    expect(updates).toEqual([true, false]);
    expect(invalidateConsentState).not.toHaveBeenCalled();
    expect(invalidateHomeReviews).not.toHaveBeenCalled();
    expect(resetHomeReviews).not.toHaveBeenCalled();
  });
});

function policy(
  id: string,
  policyType: PolicyVersion["policyType"],
  required = false,
  effectiveAt = "2026-07-27T00:00:00.000Z",
  createdAt?: string
): PolicyVersion & { createdAt?: string } {
  return {
    id,
    policyType,
    required,
    version: "1",
    title: id,
    bodyUrl: `https://example.com/${id}`,
    effectiveAt,
    ...(createdAt ? { createdAt } : {})
  };
}

function consent(
  id: string,
  policyVersionId: string,
  consented: boolean,
  withdrawnAt: string | null = null,
  consentedAt = "2026-07-27T00:00:00.000Z"
): UserConsent {
  return {
    id,
    policyVersionId,
    scope: "personalization_optional",
    consented,
    consentedAt,
    withdrawnAt
  };
}
