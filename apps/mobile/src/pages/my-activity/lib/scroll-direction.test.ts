import { describe, expect, it } from "vitest";
import { resolveActivityScrollDirection } from "./scroll-direction";

describe("resolveActivityScrollDirection", () => {
  it("reports a changed scroll direction once", () => {
    expect(resolveActivityScrollDirection(0, 24, null)).toBe("forward");
    expect(resolveActivityScrollDirection(24, 48, "forward")).toBeNull();
    expect(resolveActivityScrollDirection(48, 20, "forward")).toBe("backward");
    expect(resolveActivityScrollDirection(20, 8, "backward")).toBeNull();
  });

  it("ignores stationary and negative overscroll offsets", () => {
    expect(resolveActivityScrollDirection(12, 12, null)).toBeNull();
    expect(resolveActivityScrollDirection(0, -18, null)).toBeNull();
  });
});
