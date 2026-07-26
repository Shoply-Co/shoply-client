import { describe, expect, it } from "vitest";
import {
  resolveDirectionalViewportResidency,
  resolveViewportDirection,
  resolveVisiblePageIndexes
} from "./video-viewport";

describe("review detail video viewport", () => {
  it("keeps every 1%-visible horizontal page active", () => {
    expect([...resolveVisiblePageIndexes(0, 100, 3)]).toEqual([0]);
    expect([...resolveVisiblePageIndexes(1, 100, 3)]).toEqual([0, 1]);
    expect([...resolveVisiblePageIndexes(99, 100, 3)]).toEqual([0, 1]);
    expect([...resolveVisiblePageIndexes(99.5, 100, 3)]).toEqual([1]);
  });

  it("prewarms exactly one adjacent item in the current direction", () => {
    const forward = resolveDirectionalViewportResidency({
      itemIds: ["a", "b", "c", "d"],
      visibleItemIds: new Set(["b", "c"]),
      direction: "forward"
    });
    const backward = resolveDirectionalViewportResidency({
      itemIds: ["a", "b", "c", "d"],
      visibleItemIds: new Set(["b", "c"]),
      direction: "backward"
    });

    expect([...forward.visibleIds]).toEqual(["b", "c"]);
    expect([...forward.mountedIds]).toEqual(["b", "c", "d"]);
    expect([...backward.mountedIds]).toEqual(["b", "c", "a"]);
  });

  it("drops stale visible ids after a recycled detail item changes", () => {
    const residency = resolveDirectionalViewportResidency({
      itemIds: ["next-a", "next-b"],
      visibleItemIds: new Set(["previous"]),
      direction: "forward"
    });

    expect(residency.visibleIds.size).toBe(0);
    expect(residency.mountedIds.size).toBe(0);
  });

  it("ignores sub-pixel jitter when resolving prewarm direction", () => {
    expect(resolveViewportDirection(100, 100.2, "backward")).toBe("backward");
    expect(resolveViewportDirection(100, 101, "backward")).toBe("forward");
    expect(resolveViewportDirection(100, 99, "forward")).toBe("backward");
  });
});
