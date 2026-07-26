import { Image as ExpoImage } from "expo-image";
import { ExternalLink, Image as ImageIcon, Play, ShoppingBag } from "lucide-react-native";
import { type GestureResponderEvent, Pressable, StyleSheet, View } from "react-native";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { getReviewStickerDisplaySize } from "../lib/sticker-display-size";
import { type StickerArtworkVariant } from "../model/sticker-artwork";
import { isReviewStickerArtwork, isReviewStickerBakedDecoration } from "../model/sticker-visual";
import { ReviewLinkSticker } from "../model/types";
import { ReviewStickerArtwork } from "./review-sticker-artwork";

interface LinkStickerProps {
  sticker: ReviewLinkSticker;
  revealed: boolean;
  frameWidth: number;
  frameHeight: number;
  visualAuthoredIntoMedia?: boolean;
  onPress: () => void;
}

export function LinkSticker({
  sticker,
  revealed,
  frameWidth,
  frameHeight,
  visualAuthoredIntoMedia = false,
  onPress
}: LinkStickerProps) {
  const theme = useShoplyTheme();

  const press = (event: GestureResponderEvent) => {
    event.stopPropagation();
    onPress();
  };

  if (!revealed) return null;

  const stickerDisplaySize = getReviewStickerDisplaySize({
    frameWidth,
    frameHeight,
    widthRatio: sticker.widthRatio,
    heightRatio: sticker.heightRatio,
    label: sticker.label,
    stickerType: sticker.type,
    visualVariant: sticker.visualVariant,
    emoji: sticker.emoji
  });
  const placementStyle = {
    left: stickerOriginPixels(sticker.xRatio, frameWidth, stickerDisplaySize.width),
    top: stickerOriginPixels(sticker.yRatio, frameHeight, stickerDisplaySize.height),
    width: stickerDisplaySize.width,
    height: stickerDisplaySize.height
  };

  if (sticker.type === "hotspot_dot") {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${sticker.merchantName} 상품 링크`}
        onPress={press}
        style={[
          styles.hotspot,
          {
            ...placementStyle,
            borderColor: theme.component.sticker.uploadedStroke,
            backgroundColor: theme.component.sticker.hotspot
          }
        ]}
      >
        <ShoppingBag size={15} color="white" />
      </Pressable>
    );
  }

  const isEmoji = sticker.visualVariant === "emoji" || Boolean(sticker.emoji);
  const isText = sticker.type === "text";
  const isArtwork = isReviewStickerArtwork({
    stickerType: sticker.type,
    visualVariant: sticker.visualVariant,
    emoji: sticker.emoji
  });
  const isButtonSticker = sticker.type === "button" && !isArtwork && !isEmoji;
  const buttonContentScale = isButtonSticker ? Math.min(1, stickerDisplaySize.height / 44) : 1;
  const emojiFontSize = Math.max(
    1,
    Math.min(stickerDisplaySize.width, stickerDisplaySize.height) * 0.82
  );
  const StickerIcon =
    sticker.type === "uploaded_video"
      ? Play
      : sticker.type === "uploaded_image"
        ? ImageIcon
        : sticker.type === "asset_cutout"
          ? ShoppingBag
          : ExternalLink;
  const isAssetImage = sticker.type === "uploaded_image" && Boolean(sticker.assetUrl);

  // Text and emoji are authored into the canonical 4:5 image at publish time. Keep
  // one transparent link target here instead of drawing a second, drifting visual.
  if (
    visualAuthoredIntoMedia &&
    isReviewStickerBakedDecoration({
      stickerType: sticker.type,
      visualVariant: sticker.visualVariant,
      emoji: sticker.emoji
    })
  ) {
    return (
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${sticker.label || sticker.merchantName} 상품 링크 열기`}
        hitSlop={10}
        onPress={press}
        style={[styles.bakedDecorationTarget, placementStyle]}
      />
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${sticker.merchantName} 상품 링크 열기`}
      hitSlop={10}
      onPress={press}
      style={[
        styles.buttonSticker,
        {
          ...placementStyle,
          backgroundColor:
            isArtwork || isEmoji || isAssetImage
              ? "transparent"
              : isText
                ? "rgba(255, 255, 255, 0.92)"
                : isButtonSticker
                  ? theme.semantic.color.primary
                  : theme.component.sticker.buttonBackground,
          borderColor: isArtwork || isEmoji ? "transparent" : theme.component.sticker.uploadedStroke
        },
        isAssetImage || isText ? theme.semantic.shadow.overlay : null,
        isArtwork ? styles.artSticker : null,
        isAssetImage ? styles.imageSticker : null,
        isAssetImage ? styles.imageStickerClean : null
      ]}
    >
      <View
        style={[
          styles.buttonInner,
          isButtonSticker
            ? {
                gap: 7 * buttonContentScale,
                paddingHorizontal: 8 * buttonContentScale
              }
            : null,
          isAssetImage || isArtwork || isEmoji ? styles.visualButtonInner : null,
          isText ? styles.textButtonInner : null
        ]}
      >
        {isAssetImage ? (
          <>
            <ExpoImage
              source={{ uri: sticker.assetUrl ?? "" }}
              style={StyleSheet.absoluteFill}
              contentFit="contain"
            />
            {sticker.label.trim() ? (
              <View pointerEvents="none" style={styles.stickerLabelOverlay}>
                <ShoplyText
                  variant="labelMd"
                  adjustsFontSizeToFit
                  minimumFontScale={0.56}
                  numberOfLines={1}
                  style={styles.imageStickerLabel}
                >
                  {sticker.label.trim()}
                </ShoplyText>
              </View>
            ) : null}
          </>
        ) : isEmoji ? (
          <ShoplyText
            variant="titleLg"
            numberOfLines={1}
            style={{ fontSize: emojiFontSize, lineHeight: emojiFontSize * 1.08 }}
          >
            {sticker.emoji ?? sticker.label}
          </ShoplyText>
        ) : isArtwork && sticker.visualVariant ? (
          <ReviewStickerArtwork
            variant={sticker.visualVariant as StickerArtworkVariant}
            label={sticker.label}
          />
        ) : isText ? (
          <ShoplyText variant="labelMd" style={styles.textStickerLabel} numberOfLines={1}>
            {sticker.label}
          </ShoplyText>
        ) : (
          <>
            <StickerIcon
              size={16 * buttonContentScale}
              color={
                isButtonSticker
                  ? theme.semantic.color.textInverse
                  : theme.component.sticker.buttonText
              }
            />
            <ShoplyText
              variant="labelMd"
              adjustsFontSizeToFit
              minimumFontScale={0.4}
              style={[
                {
                  color: isButtonSticker
                    ? theme.semantic.color.textInverse
                    : theme.component.sticker.buttonText
                },
                isButtonSticker
                  ? {
                      fontSize: 14 * buttonContentScale,
                      lineHeight: 20 * buttonContentScale
                    }
                  : null
              ]}
              numberOfLines={1}
            >
              {sticker.label}
            </ShoplyText>
          </>
        )}
      </View>
    </Pressable>
  );
}

function stickerOriginPixels(centerRatio: number, frameLength: number, stickerLength: number) {
  const safeFrameLength = Number.isFinite(frameLength) && frameLength > 0 ? frameLength : 1;
  const safeCenterRatio = Number.isFinite(centerRatio) ? centerRatio : 0.5;
  return Math.min(
    Math.max(0, safeFrameLength - stickerLength),
    Math.max(0, safeCenterRatio * safeFrameLength - stickerLength / 2)
  );
}

const styles = StyleSheet.create({
  buttonSticker: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 0,
    justifyContent: "center",
    position: "absolute"
  },
  buttonInner: {
    alignItems: "center",
    bottom: 0,
    flexDirection: "row",
    gap: 7,
    justifyContent: "center",
    left: 0,
    paddingHorizontal: 8,
    position: "absolute",
    right: 0,
    top: 0
  },
  visualButtonInner: {
    paddingHorizontal: 0
  },
  textButtonInner: {
    paddingHorizontal: 8
  },
  bakedDecorationTarget: {
    backgroundColor: "transparent",
    position: "absolute"
  },
  artSticker: {
    borderRadius: 0,
    borderWidth: 0,
    overflow: "visible",
    paddingHorizontal: 0
  },
  stickerLabelOverlay: {
    alignItems: "center",
    bottom: 0,
    justifyContent: "center",
    left: 0,
    paddingHorizontal: 6,
    position: "absolute",
    right: 0,
    top: 0,
    zIndex: 2
  },
  imageSticker: {
    borderRadius: 10,
    overflow: "hidden",
    paddingHorizontal: 0
  },
  imageStickerClean: {
    borderColor: "transparent",
    borderWidth: 0
  },
  imageStickerLabel: {
    backgroundColor: "rgba(5, 5, 7, 0.46)",
    borderRadius: 999,
    color: "#FFFFFF",
    fontWeight: "800",
    maxWidth: "86%",
    minWidth: 32,
    overflow: "hidden",
    paddingHorizontal: 7,
    paddingVertical: 3,
    textAlign: "center",
    textAlignVertical: "center",
    textShadowColor: "rgba(0, 0, 0, 0.34)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2
  },
  textStickerLabel: {
    color: "#111722",
    textAlign: "center",
    textAlignVertical: "center",
    width: "100%"
  },
  hotspot: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 2,
    justifyContent: "center",
    position: "absolute"
  }
});
