import { StyleSheet, View } from "react-native";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { ShoplyMonolithMark } from "@/shared/ui/brand";
import type { ShoplyStickerArtworkVariant } from "../model/sticker-artwork";

const SHOPLY_STICKER_INK = "#111722";

interface ShoplyStickerArtworkProps {
  variant: ShoplyStickerArtworkVariant;
  label: string;
}

export function ShoplyStickerArtwork({ variant, label }: ShoplyStickerArtworkProps) {
  const theme = useShoplyTheme();
  const displayLabel = label.trim() || "SHOPLY";

  if (variant === "shoply_stamp") {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.frame}
      >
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
      </View>
    );
  }

  if (variant === "shoply_ticket") {
    return (
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.frame}
      >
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
      </View>
    );
  }

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.frame}
    >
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
        <View
          style={[
            styles.tagNotch,
            {
              backgroundColor: theme.semantic.color.background,
              borderColor: theme.semantic.color.text
            }
          ]}
        />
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
    height: 34,
    justifyContent: "center",
    width: 34
  },
  tagNotch: {
    borderRadius: 999,
    borderWidth: 2,
    height: 14,
    marginRight: -16,
    width: 14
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
    width: 34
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
