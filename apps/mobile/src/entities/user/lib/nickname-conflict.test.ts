import { describe, expect, it } from "vitest";
import { isNicknameConflictError } from "./nickname-conflict";

describe("isNicknameConflictError", () => {
  it("recognizes a profile update conflict", () => {
    expect(isNicknameConflictError(httpError(409))).toBe(true);
  });

  it("does not treat validation errors as nickname conflicts", () => {
    expect(isNicknameConflictError(httpError(422))).toBe(false);
  });
});

function httpError(status: number) {
  return Object.assign(new Error("request failed"), { status });
}
