import { describe, expect, it } from "vitest";
import {
  disclosureOptions,
  getReviewDetailsFieldVisibility,
  getReviewDetailsProgress,
  parsePurchasePrice,
  reviewDetailsFormSchema
} from "./review-details-form";

describe("review details form", () => {
  it("keeps no disclosure and direct purchase as separate choices", () => {
    expect(disclosureOptions.slice(0, 2)).toEqual([
      { label: "해당 없음", value: "none" },
      { label: "직접 구매", value: "direct_purchase" }
    ]);
    expect(
      reviewDetailsFormSchema.safeParse({
        brandIds: ["brand-1"],
        merchantSiteIds: ["merchant-1"],
        productName: "에어맥스 90",
        purchasePrice: "12000",
        categoryId: "category-1",
        body: "직접 구매해 사용한 경험을 충분히 작성했습니다.",
        disclosure: "direct_purchase",
        disclosureConfirmed: true
      }).success
    ).toBe(true);
  });

  it("preserves formatted purchase price parsing", () => {
    expect(parsePurchasePrice("₩ 12,345원")).toBe(12_345);
    expect(parsePurchasePrice("invalid")).toBe(0);
  });

  it("reveals purchase price after the review copy and disclosure after a valid price", () => {
    expect(
      getReviewDetailsProgress({
        productName: "에어맥스 90",
        body: "짧아요",
        purchasePrice: ""
      })
    ).toEqual({ purchasePrice: false, disclosure: false });
    expect(
      getReviewDetailsProgress({
        productName: "에어맥스 90",
        body: "직접 신어본 경험을 충분히 적었어요.",
        purchasePrice: ""
      })
    ).toEqual({ purchasePrice: true, disclosure: false });
    expect(
      getReviewDetailsProgress({
        productName: "에어맥스 90",
        body: "직접 신어본 경험을 충분히 적었어요.",
        purchasePrice: "129,000원"
      })
    ).toEqual({ purchasePrice: true, disclosure: true });
  });

  it("accepts the review details only after brand and merchant are selected", () => {
    expect(
      reviewDetailsFormSchema.safeParse({
        brandIds: ["brand-1"],
        merchantSiteIds: ["merchant-1"],
        productName: "에어맥스 90",
        purchasePrice: "12000",
        categoryId: "category-1",
        body: "직접 사용한 경험을 충분히 작성했습니다.",
        disclosure: "none",
        disclosureConfirmed: true
      }).success
    ).toBe(true);
  });

  it("requires the product name without a separate review title", () => {
    const result = reviewDetailsFormSchema.safeParse({
      brandIds: ["brand-1"],
      merchantSiteIds: ["merchant-1"],
      productName: "",
      purchasePrice: "12000",
      categoryId: "category-1",
      body: "직접 사용한 경험을 충분히 작성했습니다.",
      disclosure: "none",
      disclosureConfirmed: true
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.productName).toContain("상품명을 입력해주세요.");
    }
  });

  it.each([
    {
      field: "brandIds",
      brandIds: [],
      merchantSiteIds: ["merchant-1"],
      message: "브랜드를 하나 이상 선택해주세요."
    },
    {
      field: "merchantSiteIds",
      brandIds: ["brand-1"],
      merchantSiteIds: [],
      message: "구매처를 하나 이상 선택해주세요."
    }
  ] as const)("requires $field", ({ field, brandIds, merchantSiteIds, message }) => {
    const result = reviewDetailsFormSchema.safeParse({
      brandIds,
      merchantSiteIds,
      productName: "에어맥스 90",
      purchasePrice: "12000",
      categoryId: "category-1",
      body: "직접 사용한 경험을 충분히 작성했습니다.",
      disclosure: "none",
      disclosureConfirmed: true
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors[field]).toContain(message);
    }
  });

  it("reveals category, brand, merchant, and review fields one stage at a time", () => {
    expect(
      getReviewDetailsFieldVisibility({
        categoryId: "",
        brandIds: [],
        merchantSiteIds: []
      })
    ).toEqual({ brand: false, merchant: false, review: false });
    expect(
      getReviewDetailsFieldVisibility({
        categoryId: "category-1",
        brandIds: [],
        merchantSiteIds: []
      })
    ).toEqual({ brand: true, merchant: false, review: false });
    expect(
      getReviewDetailsFieldVisibility({
        categoryId: "category-1",
        brandIds: ["brand-1"],
        merchantSiteIds: []
      })
    ).toEqual({ brand: true, merchant: true, review: false });
    expect(
      getReviewDetailsFieldVisibility({
        categoryId: "category-1",
        brandIds: ["brand-1"],
        merchantSiteIds: ["merchant-1"]
      })
    ).toEqual({ brand: true, merchant: true, review: true });
    expect(
      getReviewDetailsFieldVisibility({
        categoryId: "category-1",
        brandIds: [],
        merchantSiteIds: ["merchant-1"]
      })
    ).toEqual({ brand: true, merchant: true, review: false });
  });
});
