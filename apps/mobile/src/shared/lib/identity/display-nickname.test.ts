import { describe, expect, it } from "vitest";
import { displayNickname } from "./display-nickname";

describe("displayNickname", () => {
  it("shows only the nickname even when legacy data contains an account-style prefix", () => {
    expect(displayNickname("@@shoply")).toBe("shoply");
    expect(displayNickname(" 취향수집가 ")).toBe("취향수집가");
  });

  it("uses the provided fallback for an empty nickname", () => {
    expect(displayNickname(" @ ", "작성자")).toBe("작성자");
  });
});
