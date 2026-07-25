import { describe, expect, it } from "vitest";
import {
  resolveReviewSubmissionDependencies,
  ReviewSubmissionDependencyError
} from "./review-submission-dependencies";

describe("resolveReviewSubmissionDependencies", () => {
  it("starts merchant and product resolution before either one completes", async () => {
    const merchant = deferred<string[]>();
    const product = deferred<{ id: string }>();
    const started: string[] = [];

    const result = resolveReviewSubmissionDependencies({
      resolveMerchants: async () => {
        started.push("merchant");
        return merchant.promise;
      },
      resolveProduct: async () => {
        started.push("product");
        return product.promise;
      }
    });

    await Promise.resolve();
    expect(started).toEqual(["merchant", "product"]);

    merchant.resolve(["merchant-1"]);
    product.resolve({ id: "product-1" });

    await expect(result).resolves.toEqual({
      merchants: ["merchant-1"],
      product: { id: "product-1" }
    });
  });

  it.each([
    ["merchant", new Error("merchant failed")],
    ["product", new Error("product failed")]
  ] as const)("preserves the %s failure stage and original reason", async (stage, reason) => {
    const result = resolveReviewSubmissionDependencies({
      resolveMerchants: () =>
        stage === "merchant" ? Promise.reject(reason) : Promise.resolve(["merchant-1"]),
      resolveProduct: () =>
        stage === "product" ? Promise.reject(reason) : Promise.resolve({ id: "product-1" })
    });

    await expect(result).rejects.toBeInstanceOf(ReviewSubmissionDependencyError);
    await expect(result).rejects.toMatchObject({
      stage,
      reason
    });
  });

  it("handles both rejections with deterministic merchant-stage priority", async () => {
    const merchant = deferred<string[]>();
    const product = deferred<{ id: string }>();
    const merchantReason = new Error("merchant failed second");
    const productReason = new Error("product failed first");

    const result = resolveReviewSubmissionDependencies({
      resolveMerchants: () => merchant.promise,
      resolveProduct: () => product.promise
    });
    await Promise.resolve();
    product.reject(productReason);
    merchant.reject(merchantReason);

    await expect(result).rejects.toMatchObject({
      stage: "merchant",
      reason: merchantReason
    });
  });

  it("waits for the sibling task to settle after an early rejection", async () => {
    const product = deferred<{ id: string }>();
    const result = resolveReviewSubmissionDependencies({
      resolveMerchants: () => Promise.reject(new Error("merchant failed")),
      resolveProduct: () => product.promise
    });
    let completed = false;
    void result.then(
      () => {
        completed = true;
      },
      () => {
        completed = true;
      }
    );

    await Promise.resolve();
    await Promise.resolve();
    expect(completed).toBe(false);

    product.resolve({ id: "product-1" });
    await expect(result).rejects.toMatchObject({ stage: "merchant" });
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}
