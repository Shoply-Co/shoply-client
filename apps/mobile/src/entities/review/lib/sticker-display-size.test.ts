import { describe, expect, it } from "vitest";
import {
  getReviewButtonStickerDisplaySize,
  getReviewStickerDisplaySize
} from "./sticker-display-size";

describe("getReviewButtonStickerDisplaySize", () => {
  it("keeps legacy button geometry on its authored frame ratios", () => {
    const size = getReviewButtonStickerDisplaySize({
      frameWidth: 390,
      frameHeight: 844,
      widthRatio: 0.24,
      heightRatio: 0.1,
      label: "가격 비교하기"
    });

    expect(size).toEqual({ width: 93.6, height: 84.4 });
  });

  it("preserves an already well-proportioned image CTA", () => {
    const size = getReviewButtonStickerDisplaySize({
      frameWidth: 567,
      frameHeight: 709,
      widthRatio: 0.27,
      heightRatio: 0.082,
      label: "상품 보기"
    });

    expect(size.width).toBeCloseTo(153.09);
    expect(size.height).toBeCloseTo(58.138);
  });

  it("renders a long-label button at exactly half its authored visual size", () => {
    const defaultSize = getReviewButtonStickerDisplaySize({
      frameWidth: 567,
      frameHeight: 709,
      widthRatio: 0.27,
      heightRatio: 0.078,
      label: "아주 긴 상품 이름을 지금 바로 확인해 보세요"
    });
    const halfSize = getReviewButtonStickerDisplaySize({
      frameWidth: 567,
      frameHeight: 709,
      widthRatio: 0.135,
      heightRatio: 0.039,
      label: "아주 긴 상품 이름을 지금 바로 확인해 보세요"
    });

    expect(halfSize.width).toBeCloseTo(defaultSize.width / 2);
    expect(halfSize.height).toBeCloseTo(defaultSize.height / 2);
  });

  it("does not let a long label override the authored button bounds", () => {
    const shortLabel = getReviewButtonStickerDisplaySize({
      frameWidth: 320,
      frameHeight: 700,
      widthRatio: 0.2,
      heightRatio: 0.1,
      label: "보기"
    });
    const longLabel = getReviewButtonStickerDisplaySize({
      frameWidth: 320,
      frameHeight: 700,
      widthRatio: 0.2,
      heightRatio: 0.1,
      label: "아주 긴 상품 이름을 지금 바로 확인해 보세요"
    });

    expect(longLabel).toEqual(shortLabel);
    expect(longLabel).toEqual({ width: 64, height: 70 });
  });

  it("uses the maximum editor ratios without an additional visual cap", () => {
    const size = getReviewButtonStickerDisplaySize({
      frameWidth: 320,
      frameHeight: 700,
      widthRatio: 0.9,
      heightRatio: 0.18,
      label: "아주 긴 상품 이름을 지금 바로 확인해 보세요"
    });

    expect(size).toEqual({ width: 288, height: 126 });
  });
});

describe("getReviewStickerDisplaySize", () => {
  it("uses a fixed readable target for a hotspot", () => {
    expect(
      getReviewStickerDisplaySize({
        frameWidth: 567,
        frameHeight: 709,
        widthRatio: 0.04,
        heightRatio: 0.04,
        label: "상품",
        stickerType: "hotspot_dot"
      })
    ).toEqual({ width: 42, height: 42 });
  });

  it("keeps artwork on its authored normalized size", () => {
    expect(
      getReviewStickerDisplaySize({
        frameWidth: 500,
        frameHeight: 625,
        widthRatio: 0.32,
        heightRatio: 0.095,
        label: "LINK",
        stickerType: "asset_cutout",
        visualVariant: "shoply_tag"
      })
    ).toEqual({ width: 160, height: 59.375 });
  });

  it("preserves a small positive authored ratio instead of inflating it to four percent", () => {
    expect(
      getReviewStickerDisplaySize({
        frameWidth: 500,
        frameHeight: 625,
        widthRatio: 0.02,
        heightRatio: 0.018,
        label: "작게",
        stickerType: "asset_cutout",
        visualVariant: "shoply_tag"
      })
    ).toEqual({ width: 10, height: 11.25 });
  });

  it("keeps emoji stickers on their authored normalized size", () => {
    expect(
      getReviewStickerDisplaySize({
        frameWidth: 500,
        frameHeight: 625,
        widthRatio: 0.2,
        heightRatio: 0.16,
        label: "좋아요",
        stickerType: "button",
        visualVariant: "emoji",
        emoji: "💜"
      })
    ).toEqual({ width: 100, height: 100 });
  });
});
