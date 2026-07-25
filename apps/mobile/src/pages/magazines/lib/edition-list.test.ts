import { describe, expect, it } from "vitest";
import type { MagazineSummary } from "@/entities/magazine";
import { filterEditions, sortEditionsByRecent } from "./edition-list";

describe("edition list", () => {
  it("puts the most recently created edition first by its fixed sequence", () => {
    const issues = [
      edition({ id: "first", issueLabel: "에디션 01", updatedAt: "2026-07-14T12:00:00Z" }),
      edition({ id: "third", issueLabel: "에디션 03", updatedAt: "2026-07-12T12:00:00Z" }),
      edition({ id: "second", issueLabel: "에디션 02", updatedAt: "2026-07-13T12:00:00Z" })
    ];

    expect(sortEditionsByRecent(issues).map((issue) => issue.id)).toEqual([
      "third",
      "second",
      "first"
    ]);
  });

  it("falls back to updated time when an edition has no sequence", () => {
    const issues = [
      edition({ id: "older", issueLabel: "여름호", updatedAt: "2026-07-13T12:00:00Z" }),
      edition({ id: "newer", issueLabel: "취향호", updatedAt: "2026-07-14T12:00:00Z" })
    ];

    expect(sortEditionsByRecent(issues).map((issue) => issue.id)).toEqual(["newer", "older"]);
  });

  it("searches the title, content, and edition label with multi-word matching", () => {
    const issues = [
      edition({
        id: "match",
        issueLabel: "에디션 04",
        coverTitle: "여름의 데일리 룩",
        coverSubtitle: "가벼운 리넨 셔츠 매거진"
      }),
      edition({
        id: "other",
        issueLabel: "에디션 03",
        coverTitle: "홈 카페",
        coverSubtitle: "유리잔과 원두"
      })
    ];

    expect(filterEditions(issues, "여름 셔츠").map((issue) => issue.id)).toEqual(["match"]);
    expect(filterEditions(issues, "에디션 03").map((issue) => issue.id)).toEqual(["other"]);
  });
});

function edition(overrides: Partial<MagazineSummary>): MagazineSummary {
  return {
    id: "edition",
    issueType: "custom",
    cadence: "monthly",
    issueLabel: "에디션 01",
    status: "draft",
    visibility: "private",
    baseLayout: "edit",
    personalizationConfidence: 0,
    itemCount: 0,
    owner: {
      userId: "user-id",
      nickname: "shoply_user",
      profileImageUrl: null,
      trustBadgeLevel: null
    },
    isOwner: true,
    isSubscribed: false,
    publishedAt: null,
    updatedAt: "2026-07-14T12:00:00Z",
    ...overrides
  };
}
