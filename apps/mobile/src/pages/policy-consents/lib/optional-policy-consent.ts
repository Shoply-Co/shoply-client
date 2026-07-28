import type { PolicyVersion, UserConsent } from "@/shared/api/generated/shoply";

export function isActiveCurrentPolicyConsent(consent?: UserConsent) {
  return Boolean(consent?.consented && !consent.withdrawnAt);
}

export function currentEffectivePolicyId(
  policies: readonly PolicyVersion[],
  policyType: PolicyVersion["policyType"],
  now = Date.now()
) {
  const effectivePolicies = policies
    .filter((policy) => policy.policyType === policyType)
    .map((policy) => ({
      policy: policy as PolicyVersion & { createdAt?: string | null },
      effectiveAt: Date.parse(policy.effectiveAt)
    }))
    .filter(({ effectiveAt }) => Number.isFinite(effectiveAt) && effectiveAt <= now)
    .sort((left, right) => right.effectiveAt - left.effectiveAt);
  const latestEffectiveAt = effectivePolicies[0]?.effectiveAt;
  if (latestEffectiveAt === undefined) return null;

  const latestPolicies = effectivePolicies.filter(
    ({ effectiveAt }) => effectiveAt === latestEffectiveAt
  );
  if (latestPolicies.length === 1) return latestPolicies[0]?.policy.id ?? null;

  const policiesWithCreatedAt = latestPolicies.map(({ policy }) => ({
    policy,
    createdAt: policy.createdAt ? Date.parse(policy.createdAt) : Number.NaN
  }));
  if (policiesWithCreatedAt.some(({ createdAt }) => !Number.isFinite(createdAt))) {
    return null;
  }

  return (
    policiesWithCreatedAt.sort(
      (left, right) =>
        right.createdAt - left.createdAt ||
        (right.policy.id === left.policy.id ? 0 : right.policy.id > left.policy.id ? 1 : -1)
    )[0]?.policy.id ?? null
  );
}

export function isAccountPolicyConsentEditable(
  policy: PolicyVersion,
  currentPersonalizationPolicyId: string | null,
  required: boolean
) {
  return (
    !required &&
    policy.policyType === "personalization_optional" &&
    policy.id === currentPersonalizationPolicyId
  );
}

export async function updateOptionalPolicyConsent({
  policy,
  previousConsented,
  nextConsented,
  setConsented,
  recordConsent,
  invalidateConsentState,
  invalidateHomeReviews,
  resetHomeReviews
}: {
  policy: PolicyVersion;
  previousConsented: boolean;
  nextConsented: boolean;
  setConsented: (consented: boolean) => void;
  recordConsent: (policy: PolicyVersion, consented: boolean) => Promise<unknown>;
  invalidateConsentState: () => Promise<unknown>;
  invalidateHomeReviews: () => Promise<unknown>;
  resetHomeReviews: () => Promise<unknown>;
}) {
  setConsented(nextConsented);

  try {
    await recordConsent(policy, nextConsented);
    await Promise.all([
      invalidateConsentState(),
      nextConsented ? invalidateHomeReviews() : resetHomeReviews()
    ]);
  } catch (error) {
    setConsented(previousConsented);
    throw error;
  }
}
