import { describe, expect, it } from "vitest";
import { normalizeReviewPurchaseUrl } from "./review-purchase-url";

describe("normalizeReviewPurchaseUrl", () => {
  it.each([
    [" https://Example.COM/products/1 ", "https://example.com/products/1"],
    ["http://example.com", "http://example.com/"],
    ["example.com/products/1", "https://example.com/products/1"],
    ["https:example.com/products/1", "https://example.com/products/1"],
    ["https://exa\u200Bmple.com/products/1", "https://example.com/products/1"]
  ])("normalizes a purchase URL before it is sent to the API", (input, expected) => {
    expect(normalizeReviewPurchaseUrl(input)).toBe(expected);
  });

  it.each([
    "",
    "   ",
    "https://",
    "https://exa mple.com/products/1",
    "javascript:alert(1)",
    "ftp://example.com/products/1"
  ])("rejects malformed or unsupported purchase URLs", (input) => {
    expect(normalizeReviewPurchaseUrl(input)).toBeNull();
  });
});
