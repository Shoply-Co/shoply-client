import { describe, expect, it } from "vitest";
import { getReviewBodyGuideContent } from "./review-body-guide";

describe("review body guide", () => {
  it("returns category-specific guidance from a nested category slug", () => {
    const guide = getReviewBodyGuideContent({ slug: "beauty-skin-care" });

    expect(guide.placeholder).toContain("피부·헤어 타입");
    expect(guide.keywords).toContain("자극 여부");
    expect(guide.prompts).toHaveLength(3);
  });

  it("falls back to general review guidance for an unknown category", () => {
    const guide = getReviewBodyGuideContent({ slug: "unknown-category" });

    expect(guide.placeholder).toContain("직접 사용한 기간");
    expect(guide.keywords).toEqual(["사용 기간", "사용 환경", "장점", "아쉬운 점"]);
  });
});
