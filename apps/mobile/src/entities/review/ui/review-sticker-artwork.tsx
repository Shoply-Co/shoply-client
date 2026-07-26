import { StyleSheet, View } from "react-native";
import Svg, { Circle, G, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";
import { artworkLabelMetrics } from "../lib/sticker-label";
import {
  getStickerArtworkGeometry,
  isShoplyStickerArtworkVariant,
  type StickerArtworkVariant
} from "../model/sticker-artwork";
import { ShoplyStickerArtwork } from "./shoply-sticker-artwork";

export function ReviewStickerArtwork({
  variant,
  label
}: {
  variant: StickerArtworkVariant;
  label: string;
}) {
  if (isShoplyStickerArtworkVariant(variant)) {
    return <ShoplyStickerArtwork variant={variant} label={label} />;
  }

  const geometry = getStickerArtworkGeometry(variant);
  const textColor = variant === "chrome" ? "#080B12" : "#FFFFFF";
  const labelBackground =
    variant === "chrome" ? "rgba(255, 255, 255, 0.72)" : "rgba(5, 5, 7, 0.44)";

  return (
    <View style={styles.content}>
      <Svg width="100%" height="100%" viewBox={geometry.viewBox} style={StyleSheet.absoluteFill}>
        {variant === "spark" ? (
          <Polygon
            points="70,5 82,31 111,25 91,47 109,73 78,61 55,84 56,54 27,40 57,34"
            fill="#FFD84D"
            stroke="#16171C"
            strokeWidth="6"
            strokeLinejoin="round"
          />
        ) : variant === "cart" ? (
          <G>
            <Circle cx="70" cy="46" r="39" fill="#FFFFFF" />
            <Circle cx="74" cy="50" r="33" fill="#0B0B0F" opacity="0.3" />
            <Circle cx="68" cy="43" r="32" fill="#F8FAFC" />
            <Circle cx="68" cy="43" r="26" fill="#FDE047" />
            <Path
              d="M50 33h7l4 19h23l6-14H62"
              stroke="#101318"
              strokeWidth="7"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Circle cx="65" cy="62" r="4.5" fill="#101318" />
            <Circle cx="82" cy="62" r="4.5" fill="#101318" />
            <Path d="M46 22c14-10 34-9 46 2" stroke="#FFFFFF" strokeWidth="5" opacity="0.72" />
          </G>
        ) : variant === "arrow" ? (
          <G>
            <Path d="M12 39 39 16h47l19 14 15 14-28 30H39L12 58Z" fill="#FFFFFF" />
            <Path d="M20 43 43 22h39l30 22-29 25H43L20 55Z" fill="#0B0B0F" />
            <Path d="M16 37 43 17h37l33 25-32 28H42L16 53Z" fill="#0F7BFF" />
            <Circle cx="41" cy="45" r="9" fill="#FFFFFF" />
            <Circle cx="41" cy="45" r="5" fill="#0B0B0F" />
            <Path d="M25 49c-20 13-12 25 14 4" stroke="#0B0B0F" strokeWidth="6" fill="none" />
            <Path d="M25 49c-13 10-7 16 9 5" stroke="#FFFFFF" strokeWidth="3" fill="none" />
          </G>
        ) : variant === "bag" ? (
          <G>
            <Path
              d="M24 27c0-8 7-14 15-14h60c8 0 15 6 15 14v42c0 8-7 14-15 14H39c-8 0-15-6-15-14V27Z"
              fill="#FFFFFF"
            />
            <Path d="M38 27h68l8 47H29l9-47Z" fill="#0B0B0F" opacity="0.3" />
            <Path d="M34 25h57l-4 50H27l7-50Z" fill="#55E2B2" />
            <Path d="M88 25h19l9 48H86l2-48Z" fill="#7C3AED" />
            <Path d="M52 32c0-17 34-17 34 0" stroke="#0B0B0F" strokeWidth="7" fill="none" />
            <Path d="M43 31h42" stroke="#A7F3D0" strokeWidth="4" opacity="0.8" />
          </G>
        ) : variant === "chrome" ? (
          <G>
            <Rect x="12" y="20" width="116" height="52" rx="26" fill="#FFFFFF" />
            <Rect x="20" y="25" width="100" height="42" rx="21" fill="#0B0B0F" opacity="0.2" />
            <Rect x="18" y="22" width="100" height="42" rx="21" fill="#F8FAFC" />
            <Path d="M22 52c17-18 48-26 90-23" stroke="#B9C4FF" strokeWidth="12" opacity="0.8" />
            <Path d="M28 34c26 6 48 4 78-3" stroke="#111827" strokeWidth="4" opacity="0.18" />
          </G>
        ) : variant === "ribbon" ? (
          <G>
            <Path d="M17 25h94l12 21-12 21H17l14-21Z" fill="#FFFFFF" />
            <Path d="M25 29h81l10 17-10 17H25l12-17Z" fill="#14B8A6" />
            <Path d="M35 36h58" stroke="#9FFFE6" strokeWidth="4" opacity="0.7" />
          </G>
        ) : variant === "badge" ? (
          <G>
            <Circle cx="70" cy="46" r="38" fill="#FFFFFF" />
            <Circle cx="70" cy="46" r="31" fill="#111827" />
            <Path d="M70 16 80 36l22 3-16 16 4 22-20-10-20 10 4-22-16-16 22-3Z" fill="#F97316" />
          </G>
        ) : variant === "pointer" ? (
          <G>
            <Path d="M18 23h72c12 0 22 10 22 22s-10 22-22 22H18l22-22Z" fill="#FFFFFF" />
            <Path d="M28 29h58c9 0 17 7 17 16S95 61 86 61H28l18-16Z" fill="#8B5CF6" />
            <Circle cx="87" cy="45" r="8" fill="#FFFFFF" opacity="0.82" />
          </G>
        ) : (
          <G>
            <Polygon
              points="70,6 83,25 105,15 111,37 132,43 113,58 119,80 94,75 77,88 64,68 40,82 42,58 12,53 36,37 29,18 55,25"
              fill="#FFFFFF"
            />
            <Polygon
              points="70,12 82,29 100,22 105,40 124,46 107,58 112,75 91,70 77,82 65,63 45,75 47,56 20,51 42,38 36,23 57,30"
              fill="#0B0B0F"
              opacity="0.32"
            />
            <Polygon
              points="69,10 81,28 100,20 105,40 124,45 107,58 112,76 90,71 77,84 64,64 43,77 45,57 17,51 41,37 35,20 57,29"
              fill="#FF5F57"
            />
            <Path d="M112 26 127 18" stroke="#FDE047" strokeWidth="7" strokeLinecap="round" />
            <Path d="M22 68 9 80" stroke="#FDE047" strokeWidth="7" strokeLinecap="round" />
            <Path d="M119 66 132 76" stroke="#8B5CF6" strokeWidth="7" strokeLinecap="round" />
          </G>
        )}
        {variant === "spark" ? null : (
          <ArtworkLabel
            label={label}
            backgroundColor={labelBackground}
            textColor={textColor}
            maxWidth={geometry.labelMaxWidth}
          />
        )}
      </Svg>
    </View>
  );
}

function ArtworkLabel({
  label,
  backgroundColor,
  textColor,
  maxWidth
}: {
  label: string;
  backgroundColor: string;
  textColor: string;
  maxWidth: number;
}) {
  const metrics = artworkLabelMetrics(label, 13.5, maxWidth);

  return (
    <G pointerEvents="none">
      <Rect
        x={(140 - metrics.width) / 2}
        y={35}
        width={metrics.width}
        height={22}
        rx={11}
        fill={backgroundColor}
      />
      <SvgText
        x={70}
        y={46 + metrics.fontSize * 0.36}
        fill={textColor}
        fontSize={metrics.fontSize}
        fontWeight="800"
        textAnchor="middle"
      >
        {metrics.text}
      </SvgText>
    </G>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    overflow: "visible"
  }
});
