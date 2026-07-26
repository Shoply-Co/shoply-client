import { type ReactNode, useState } from "react";
import { type LayoutChangeEvent, StyleSheet, View } from "react-native";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { ShoplyMonolithMark } from "@/shared/ui/brand";
import type { ShoplyStickerArtworkVariant } from "../model/sticker-artwork";

const SHOPLY_STICKER_INK = "#111722";

interface ShoplyStickerArtworkProps {
  variant: ShoplyStickerArtworkVariant;
  label: string;
}

const referenceSizeByVariant: Record<
  ShoplyStickerArtworkVariant,
  { width: number; height: number }
> = {
  shoply_stamp: { width: 86.4, height: 72 },
  shoply_ticket: { width: 122.4, height: 42.75 },
  shoply_tag: { width: 115.2, height: 42.75 }
};

export function ShoplyStickerArtwork({ variant, label }: ShoplyStickerArtworkProps) {
  const theme = useShoplyTheme();
  const displayLabel = label.trim() || "SHOPLY";

  if (variant === "shoply_stamp") {
    return (
      <ScaledArtworkFrame variant={variant}>
        <View style={[styles.stampOffset, { backgroundColor: SHOPLY_STICKER_INK }]} />
        <View
          style={[
            styles.stamp,
            {
              backgroundColor: theme.semantic.color.primary,
              borderColor: theme.semantic.color.whiteStroke
            }
          ]}
        >
          <ShoplyMonolithMark size={31} color="#FFFFFF" />
        </View>
        <View style={[styles.stampLabel, { backgroundColor: SHOPLY_STICKER_INK }]}>
          <ShoplyText
            adjustsFontSizeToFit
            minimumFontScale={0.58}
            numberOfLines={1}
            style={styles.inverseLabel}
            variant="caption"
          >
            {displayLabel}
          </ShoplyText>
        </View>
      </ScaledArtworkFrame>
    );
  }

  if (variant === "shoply_ticket") {
    return (
      <ScaledArtworkFrame variant={variant}>
        <View style={[styles.ticketOffset, { backgroundColor: SHOPLY_STICKER_INK }]} />
        <View
          style={[
            styles.ticket,
            {
              backgroundColor: theme.semantic.color.primary,
              borderColor: theme.semantic.color.whiteStroke
            }
          ]}
        >
          <View style={styles.ticketMark}>
            <ShoplyMonolithMark size={26} color="#FFFFFF" />
          </View>
          <View style={styles.ticketRule} />
          <ShoplyText
            adjustsFontSizeToFit
            minimumFontScale={0.54}
            numberOfLines={1}
            style={styles.ticketLabel}
            variant="labelMd"
          >
            {displayLabel}
          </ShoplyText>
        </View>
      </ScaledArtworkFrame>
    );
  }

  return (
    <ScaledArtworkFrame variant={variant}>
      <View
        style={[
          styles.tag,
          {
            backgroundColor: theme.semantic.color.surface,
            borderColor: theme.semantic.color.text
          }
        ]}
      >
        <View style={[styles.tagMark, { backgroundColor: theme.semantic.color.primarySoft }]}>
          <ShoplyMonolithMark size={24} color={theme.semantic.color.primary} />
        </View>
        <View style={styles.tagCopy}>
          <ShoplyText
            adjustsFontSizeToFit
            minimumFontScale={0.54}
            numberOfLines={1}
            style={{ color: theme.semantic.color.text }}
            variant="labelMd"
          >
            {displayLabel}
          </ShoplyText>
          <View style={[styles.tagRule, { backgroundColor: theme.semantic.color.primary }]} />
        </View>
      </View>
    </ScaledArtworkFrame>
  );
}

function ScaledArtworkFrame({
  variant,
  children
}: {
  variant: ShoplyStickerArtworkVariant;
  children: ReactNode;
}) {
  const referenceSize = referenceSizeByVariant[variant];
  const [layoutSize, setLayoutSize] = useState<{ width: number; height: number } | null>(null);
  const scale = layoutSize
    ? Math.min(layoutSize.width / referenceSize.width, layoutSize.height / referenceSize.height)
    : 1;
  const recordLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setLayoutSize((current) =>
      current?.width === width && current.height === height ? current : { width, height }
    );
  };

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={recordLayout}
      style={styles.frame}
    >
      <View
        style={[
          styles.referenceFrame,
          {
            height: referenceSize.height,
            opacity: layoutSize ? 1 : 0,
            transform: [{ scale }],
            width: referenceSize.width
          }
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    overflow: "visible",
    width: "100%"
  },
  referenceFrame: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "visible"
  },
  inverseLabel: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.35,
    lineHeight: 11,
    maxWidth: 82
  },
  stamp: {
    alignItems: "center",
    aspectRatio: 1,
    borderRadius: 999,
    borderWidth: 3,
    height: "78%",
    justifyContent: "center"
  },
  stampLabel: {
    alignItems: "center",
    borderRadius: 999,
    bottom: 1,
    justifyContent: "center",
    maxWidth: "94%",
    minHeight: 20,
    paddingHorizontal: 9,
    position: "absolute"
  },
  stampOffset: {
    aspectRatio: 1,
    borderRadius: 999,
    height: "78%",
    position: "absolute",
    transform: [{ translateX: 3 }, { translateY: 4 }]
  },
  tag: {
    alignItems: "center",
    borderRadius: 11,
    borderWidth: 2.5,
    flexDirection: "row",
    height: "74%",
    overflow: "hidden",
    paddingHorizontal: 8,
    width: "96%"
  },
  tagCopy: {
    flex: 1,
    gap: 3,
    minWidth: 0,
    paddingHorizontal: 6
  },
  tagMark: {
    alignItems: "center",
    borderRadius: 7,
    height: 24,
    justifyContent: "center",
    width: 24
  },
  tagRule: {
    height: 2,
    width: "46%"
  },
  ticket: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 2.5,
    flexDirection: "row",
    height: "72%",
    paddingHorizontal: 9,
    width: "96%"
  },
  ticketLabel: {
    color: "#FFFFFF",
    flex: 1,
    fontWeight: "800",
    minWidth: 0
  },
  ticketMark: {
    alignItems: "center",
    justifyContent: "center",
    width: 28
  },
  ticketOffset: {
    borderRadius: 12,
    height: "72%",
    position: "absolute",
    transform: [{ translateX: 3 }, { translateY: 4 }],
    width: "96%"
  },
  ticketRule: {
    borderLeftColor: "rgba(255,255,255,0.58)",
    borderLeftWidth: 1,
    height: "62%",
    marginHorizontal: 8
  }
});
