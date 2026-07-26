import { describe, expect, it } from "vitest";
import { getStickerAccessibilityLabel } from "./sticker-accessibility";

describe("getStickerAccessibilityLabel", () => {
  it("uses a meaningful fallback for a blank decorative sticker", () => {
    expect(
      getStickerAccessibilityLabel({
        label: "",
        kind: "art",
        selected: false
      })
    ).toBe("장식 스티커");
  });

  it("announces emoji and selection state", () => {
    expect(
      getStickerAccessibilityLabel({
        emoji: "✨",
        kind: "art",
        selected: true
      })
    ).toBe("✨ 스티커, 선택됨");
  });
});
