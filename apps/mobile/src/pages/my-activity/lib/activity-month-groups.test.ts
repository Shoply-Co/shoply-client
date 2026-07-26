import { describe, expect, it } from "vitest";
import type { ReviewSummary } from "@/entities/review";
import { buildActivityMonthGridItems } from "./activity-month-groups";

function review(id: string, activityAt?: string): ReviewSummary {
  return {
    id,
    productName: "상품",
    brandName: "브랜드",
    brandNames: ["브랜드"],
    merchantSiteNames: [],
    creatorNickname: "작성자",
    mediaUrl: "https://cdn.example.com/review.jpg",
    mediaType: "image",
    media: [],
    category: "기타",
    price: 0,
    body: "리뷰",
    disclosureState: "none",
    likes: 0,
    saves: 0,
    hasLinks: false,
    stickers: [],
    activityAt
  };
}

describe("buildActivityMonthGridItems", () => {
  it("uses the device time zone month and emits one full month heading per group", () => {
    const items = buildActivityMonthGridItems(
      [
        review("july-utc-aug-seoul", "2026-07-31T15:30:00.000Z"),
        review("july-seoul", "2026-07-15T03:00:00.000Z")
      ],
      { locale: "ko-KR", timeZone: "Asia/Seoul" }
    );

    expect(items.map((item) => (item.kind === "month" ? item.label : item.review.id))).toEqual([
      "2026년 8월",
      "july-utc-aug-seoul",
      "2026년 7월",
      "july-seoul"
    ]);
  });

  it("orders month groups newest first while preserving review order inside each month", () => {
    const items = buildActivityMonthGridItems(
      [
        review("older-in-august", "2026-08-03T00:00:00.000Z"),
        review("newer-in-july", "2026-07-28T00:00:00.000Z"),
        review("first-in-august", "2026-08-25T00:00:00.000Z")
      ],
      { locale: "ko-KR", timeZone: "UTC" }
    );

    expect(items.map((item) => item.id)).toEqual([
      "month:2026-08",
      "review:older-in-august",
      "review:first-in-august",
      "month:2026-07",
      "review:newer-in-july"
    ]);
  });
});
