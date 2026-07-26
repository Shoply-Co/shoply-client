export type StickerAccessibilityKind = "art" | "hotspot" | "link" | "media" | "text";

export function getStickerAccessibilityLabel(input: {
  label?: string | null;
  emoji?: string | null;
  kind: StickerAccessibilityKind;
  selected: boolean;
}) {
  const name =
    input.label?.trim() ||
    input.emoji?.trim() ||
    {
      art: "장식",
      hotspot: "상품 위치",
      link: "상품 링크",
      media: "미디어",
      text: "텍스트"
    }[input.kind];

  return `${name} 스티커${input.selected ? ", 선택됨" : ""}`;
}
