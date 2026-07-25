const GENERIC_LINK_LABELS = new Set([
  "구매하기",
  "링크",
  "상품",
  "상품 구매",
  "상품 보기",
  "자세히 보기"
]);

export function reviewProductIdentityName(input: {
  productName?: string | null;
  brandName?: string | null;
  categoryName?: string | null;
  linkLabel?: string | null;
}) {
  const productName = input.productName?.trim();
  if (productName) return productName;

  const linkLabel = input.linkLabel?.trim();
  if (linkLabel && !GENERIC_LINK_LABELS.has(linkLabel)) return linkLabel;

  return (
    [input.brandName?.trim(), input.categoryName?.trim()].filter(Boolean).join(" ") || "리뷰 상품"
  );
}
