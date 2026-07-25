export type ReviewSubmissionDependencyStage = "merchant" | "product";

interface ReviewSubmissionDependencyResolvers<TMerchants, TProduct> {
  resolveMerchants: () => Promise<TMerchants>;
  resolveProduct: () => Promise<TProduct>;
}

export class ReviewSubmissionDependencyError extends Error {
  readonly stage: ReviewSubmissionDependencyStage;
  readonly reason: unknown;

  constructor(stage: ReviewSubmissionDependencyStage, reason: unknown) {
    super(
      reason instanceof Error
        ? reason.message
        : `${stage === "merchant" ? "구매처" : "상품"} 정보를 확인하지 못했어요.`
    );
    this.name = "ReviewSubmissionDependencyError";
    this.stage = stage;
    this.reason = reason;
  }
}

export async function resolveReviewSubmissionDependencies<TMerchants, TProduct>({
  resolveMerchants,
  resolveProduct
}: ReviewSubmissionDependencyResolvers<TMerchants, TProduct>) {
  const merchantTask = Promise.resolve().then(resolveMerchants);
  const productTask = Promise.resolve().then(resolveProduct);
  const [merchants, product] = await Promise.allSettled([merchantTask, productTask]);

  if (merchants.status === "rejected") {
    throw new ReviewSubmissionDependencyError("merchant", merchants.reason);
  }
  if (product.status === "rejected") {
    throw new ReviewSubmissionDependencyError("product", product.reason);
  }

  return { merchants: merchants.value, product: product.value };
}
