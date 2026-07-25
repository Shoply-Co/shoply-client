import { z } from "zod";

const reviewDisclosureValues = [
  "none",
  "direct_purchase",
  "affiliate",
  "paid_sponsorship",
  "gifted"
] as const;
export type ReviewDisclosureValue = (typeof reviewDisclosureValues)[number];

export const disclosureOptions: Array<{ label: string; value: ReviewDisclosureValue }> = [
  { label: "해당 없음", value: "none" },
  { label: "직접 구매", value: "direct_purchase" },
  { label: "제휴 링크", value: "affiliate" },
  { label: "협찬/광고", value: "paid_sponsorship" },
  { label: "제공받은 상품", value: "gifted" }
];

export const reviewDetailsFormSchema = z.object({
  brandIds: z.array(z.string().trim().min(1)).min(1, "브랜드를 하나 이상 선택해주세요."),
  merchantSiteIds: z.array(z.string().trim().min(1)).min(1, "구매처를 하나 이상 선택해주세요."),
  productName: z
    .string()
    .trim()
    .min(1, "상품명을 입력해주세요.")
    .max(255, "상품명은 255자 이하로 입력해주세요."),
  purchasePrice: z
    .string()
    .trim()
    .min(1, "구매금액을 입력해주세요.")
    .refine((value) => parsePurchasePrice(value) > 0, "구매금액은 0원보다 큰 숫자로 입력해주세요."),
  categoryId: z.string().trim().min(1, "카테고리를 선택해주세요."),
  body: z
    .string()
    .trim()
    .min(10, "사용 경험을 10자 이상 적어주세요.")
    .max(20_000, "상세 내용은 20,000자 이하로 입력해주세요."),
  disclosure: z.enum(reviewDisclosureValues),
  disclosureConfirmed: z.boolean().refine((value) => value, "광고·협찬 여부를 선택해주세요.")
});

export type ReviewDetailsFormValues = z.infer<typeof reviewDetailsFormSchema>;

export const initialReviewDetailsFormValues: ReviewDetailsFormValues = {
  brandIds: [],
  merchantSiteIds: [],
  productName: "",
  purchasePrice: "",
  categoryId: "",
  body: "",
  disclosure: "none",
  disclosureConfirmed: false
};

export function parsePurchasePrice(value?: string) {
  return Number((value ?? "").replace(/[^\d]/g, "")) || 0;
}

export function getReviewDetailsProgress({
  productName,
  body,
  purchasePrice
}: Pick<ReviewDetailsFormValues, "productName" | "body" | "purchasePrice">) {
  const purchasePriceVisible = productName.trim().length > 0 && body.trim().length >= 10;

  return {
    purchasePrice: purchasePriceVisible,
    disclosure: purchasePriceVisible && parsePurchasePrice(purchasePrice) > 0
  };
}

export function getReviewDetailsFieldVisibility({
  categoryId,
  brandIds,
  merchantSiteIds
}: Pick<ReviewDetailsFormValues, "categoryId" | "brandIds" | "merchantSiteIds">) {
  const hasCategory = Boolean(categoryId.trim());
  const hasBrand = brandIds.length > 0;
  const hasMerchant = merchantSiteIds.length > 0;

  return {
    brand: hasCategory,
    merchant: hasCategory && (hasBrand || hasMerchant),
    review: hasCategory && hasBrand && hasMerchant
  };
}
