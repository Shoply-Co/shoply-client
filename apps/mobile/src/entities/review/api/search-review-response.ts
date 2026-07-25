import type { ApiEnvelope } from "@/shared/api/client";
import type { SearchReviewListEnvelope } from "@/shared/api/generated/shoply";

export function unwrapSearchReviewList(
  value: SearchReviewListEnvelope | ApiEnvelope<SearchReviewListEnvelope>
): SearchReviewListEnvelope {
  if (Array.isArray(value)) {
    return { data: value };
  }
  if (value && typeof value === "object" && "meta" in value && "data" in value) {
    const record = value as unknown as Record<string, unknown>;
    if ("page" in record || "searchMeta" in record) {
      return {
        data: Array.isArray(record["data"])
          ? (record["data"] as SearchReviewListEnvelope["data"])
          : [],
        page: record["page"] as SearchReviewListEnvelope["page"],
        searchMeta: record["searchMeta"] as SearchReviewListEnvelope["searchMeta"]
      };
    }
    return (value as ApiEnvelope<SearchReviewListEnvelope>).data;
  }
  return value as SearchReviewListEnvelope;
}
