import { describe, expect, it } from "vitest";
import { formatPlaybackTime } from "./format-playback-time";

describe("formatPlaybackTime", () => {
  it.each([
    [-1, "0:00"],
    [0, "0:00"],
    [9.9, "0:09"],
    [65, "1:05"]
  ])("formats %s seconds", (value, expected) => {
    expect(formatPlaybackTime(value)).toBe(expected);
  });
});
