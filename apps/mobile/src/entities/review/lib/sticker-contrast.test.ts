import { describe, expect, it } from "vitest";
import { textStickerBackdropColor } from "./sticker-contrast";

describe("text sticker contrast", () => {
  it("places light text on a dark contrast plate", () => {
    expect(textStickerBackdropColor("#FFFFFF")).toBe("rgba(5, 5, 7, 0.66)");
    expect(textStickerBackdropColor("#FDE047")).toBe("rgba(5, 5, 7, 0.66)");
    expect(textStickerBackdropColor("#F472B6")).toBe("rgba(5, 5, 7, 0.66)");
  });

  it("places dark text on a light contrast plate", () => {
    expect(textStickerBackdropColor("#111722")).toBe("rgba(255, 255, 255, 0.88)");
    expect(textStickerBackdropColor("#020617")).toBe("rgba(255, 255, 255, 0.88)");
  });

  it("uses the safer dark plate for an unknown color format", () => {
    expect(textStickerBackdropColor("white")).toBe("rgba(5, 5, 7, 0.66)");
  });
});
