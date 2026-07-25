import { describe, expect, it } from "vitest";
import { isValidProfileNickname, normalizeProfileNickname } from "./nickname-value";

describe("profile nickname value", () => {
  it("matches the server's NFKC and whitespace normalization", () => {
    expect(normalizeProfileNickname("  Ｓｈｏｐｌｙ　   팬  ")).toBe("Shoply 팬");
  });

  it("counts Unicode characters after normalization", () => {
    expect(isValidProfileNickname("🙂")).toBe(false);
    expect(isValidProfileNickname("🙂🙂")).toBe(true);
    expect(isValidProfileNickname("ﬃ".repeat(30))).toBe(false);
  });
});
