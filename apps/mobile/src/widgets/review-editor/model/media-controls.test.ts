import { describe, expect, it } from "vitest";
import { shouldShowCameraControls } from "./media-controls";

describe("review editor media controls", () => {
  it("keeps controls visible after selected media is cleared on tab blur", () => {
    expect(
      shouldShowCameraControls({
        stickerToolsOpen: false,
        hasMedia: false,
        cameraReady: false
      })
    ).toBe(true);
  });

  it("hides camera controls only while sticker tools are open", () => {
    expect(
      shouldShowCameraControls({
        stickerToolsOpen: true,
        hasMedia: true,
        cameraReady: true
      })
    ).toBe(false);
  });
});
