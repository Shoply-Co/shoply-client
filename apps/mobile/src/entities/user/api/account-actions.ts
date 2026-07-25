import { apiRequest } from "@/shared/api/client";
import type { TaxProfile } from "@/shared/api/generated/shoply";

export function verifyPayoutIdentity() {
  return apiRequest("/users/me/payout-profile/identity-verifications", {
    method: "POST",
    body: JSON.stringify({ provider: "manual", method: "mobile" })
  });
}

export function verifyPayoutPhone(phoneNumber: string) {
  return apiRequest("/users/me/payout-profile/phone-verifications", {
    method: "POST",
    body: JSON.stringify({ phoneNumber, method: "sms" })
  });
}

export function verifyPayoutBank(input: {
  bankCode: string;
  accountNumber: string;
  holderName: string;
}) {
  return apiRequest("/users/me/payout-profile/bank-account-verifications", {
    method: "POST",
    body: JSON.stringify({
      provider: "manual",
      ...input,
      verificationType: "manual",
      holderNameMatchesIdentity: Boolean(input.holderName.trim())
    })
  });
}

export function saveIndividualTaxProfile(legalName: string) {
  return apiRequest<TaxProfile>("/users/me/tax-profile", {
    method: "PUT",
    body: JSON.stringify({
      legalName,
      taxIdentifierType: "none",
      residentType: "resident",
      nationalityType: "korean",
      businessType: "individual_none",
      incomeTypeDefault: "other_income",
      taxReportRequired: false
    })
  });
}

export function requestAccountSupport(input: { userId: string; targetId: string }) {
  return apiRequest("/users/me/events", {
    method: "POST",
    body: JSON.stringify({
      eventType: "account_support_open",
      targetType: "account_settings",
      targetId: input.targetId,
      sessionId: `profile-${input.userId}`,
      clientEventId: `account-support-${Date.now()}`,
      sourceSurface: "my_profile",
      payload: { title: "문의 및 계정 지원" }
    })
  });
}
