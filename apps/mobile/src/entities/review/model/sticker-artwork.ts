import type { ReviewLinkSticker } from "./types";

export type StickerArtworkVariant = Exclude<
  NonNullable<ReviewLinkSticker["visualVariant"]>,
  "pill" | "emoji"
>;

export type ShoplyStickerArtworkVariant = "shoply_stamp" | "shoply_ticket" | "shoply_tag";

interface StickerArtworkGeometry {
  viewBox: string;
  labelMaxWidth: number;
}

const stickerArtworkGeometryByVariant: Record<StickerArtworkVariant, StickerArtworkGeometry> = {
  spark: { viewBox: "24 2 90 85", labelMaxWidth: 0 },
  cart: { viewBox: "31 7 78 78", labelMaxWidth: 70 },
  bag: { viewBox: "24 13 92 70", labelMaxWidth: 84 },
  arrow: { viewBox: "10 16 110 58", labelMaxWidth: 82 },
  chrome: { viewBox: "12 20 116 52", labelMaxWidth: 108 },
  ribbon: { viewBox: "17 25 106 42", labelMaxWidth: 96 },
  badge: { viewBox: "32 8 76 76", labelMaxWidth: 68 },
  pointer: { viewBox: "18 23 94 44", labelMaxWidth: 82 },
  burst: { viewBox: "5 6 131 82", labelMaxWidth: 108 },
  shoply_stamp: { viewBox: "18 4 104 84", labelMaxWidth: 84 },
  shoply_ticket: { viewBox: "8 18 124 56", labelMaxWidth: 84 },
  shoply_tag: { viewBox: "8 18 124 56", labelMaxWidth: 84 }
};

export function getStickerArtworkGeometry(variant: StickerArtworkVariant) {
  return stickerArtworkGeometryByVariant[variant];
}

export function isShoplyStickerArtworkVariant(
  variant: StickerArtworkVariant
): variant is ShoplyStickerArtworkVariant {
  return variant === "shoply_stamp" || variant === "shoply_ticket" || variant === "shoply_tag";
}
