import { describe, expect, it } from "vitest";
import type { ApiEnvelope } from "@/shared/api/client";
import type {
  SearchFallbackMeta,
  SearchReviewListEnvelope
} from "@/shared/api/generated/shoply";
import { unwrapSearchReviewList } from "./search-review-response";

const fallback: SearchFallbackMeta = {
  planVersion: "category-chain-v1",
  applied: true,
  selectedLevel: "related_category",
  selectedLevelIndex: 2,
  reason: "stricter_levels_empty",
  attemptedLevels: [
    { id: "exact_entity", index: 0, candidateCount: 0 },
    { id: "related_category", index: 2, candidateCount: 7 }
  ],
  preservedConstraints: ["attribute:warmth"],
  relaxedConstraints: ["entity:padding"],
  selectedCategoryIds: ["00000000-0000-4000-8000-000000000102"],
  displayLabel: "따뜻한 상의"
};

describe("unwrapSearchReviewList", () => {
  it("keeps category-chain metadata on a direct search response", () => {
    const result = unwrapSearchReviewList({
      data: [],
      searchMeta: { fallback }
    });

    expect(result.searchMeta?.fallback).toEqual(fallback);
  });

  it("keeps category-chain metadata inside the shared API envelope", () => {
    const response = {
      data: {
        data: [],
        searchMeta: { fallback }
      },
      meta: {}
    } as ApiEnvelope<SearchReviewListEnvelope>;

    expect(unwrapSearchReviewList(response).searchMeta?.fallback).toEqual(fallback);
  });
});
