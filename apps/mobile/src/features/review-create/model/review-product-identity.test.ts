import { describe, expect, it } from "vitest";
import { reviewProductIdentityName } from "./review-product-identity";

describe("reviewProductIdentityName", () => {
  it("prefers the explicit product name over review presentation metadata", () => {
    expect(
      reviewProductIdentityName({
        productName: "에어맥스 90",
        brandName: "Nike",
        categoryName: "스니커즈",
        linkLabel: "상품 보기"
      })
    ).toBe("에어맥스 90");
  });

  it("uses a specific product link label when the product name is absent", () => {
    expect(
      reviewProductIdentityName({
        brandName: "Nike",
        categoryName: "스니커즈",
        linkLabel: "에어맥스 90"
      })
    ).toBe("에어맥스 90");
  });

  it("falls back to brand and category instead of a generic label", () => {
    expect(
      reviewProductIdentityName({
        brandName: "Nike",
        categoryName: "스니커즈",
        linkLabel: "상품 보기"
      })
    ).toBe("Nike 스니커즈");
  });
});
