import { describe, expect, it } from "vitest";
import { centeredControlLeft } from "./centered-controls";

describe("review editor centered controls", () => {
  it.each([320, 375, 390, 430])(
    "keeps the shutter center on the viewport center at %ipx",
    (viewportWidth) => {
      const overlayInset = 10;
      const shutterWidth = 60;
      const controlsWidth = viewportWidth - overlayInset * 2;
      const shutterLeft = centeredControlLeft(controlsWidth, shutterWidth);
      const shutterCenterX = overlayInset + shutterLeft + shutterWidth / 2;

      expect(shutterCenterX).toBe(viewportWidth / 2);
    }
  );

  it("does not return a negative position when the container is unusually narrow", () => {
    expect(centeredControlLeft(40, 60)).toBe(0);
  });
});
