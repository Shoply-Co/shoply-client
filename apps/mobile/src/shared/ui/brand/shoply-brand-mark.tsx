import { StyleProp, View, ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { useShoplyTheme } from "@shoply/design-system";

type BrandTone = "adaptive" | "brand" | "light";

interface ShoplyWordmarkProps {
  accessibilityLabel?: string;
  width?: number;
  tone?: BrandTone;
  style?: StyleProp<ViewStyle>;
}

interface ShoplyMonolithMarkProps {
  size?: number;
  color?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

type ShoplyMonolithSMarkProps = ShoplyMonolithMarkProps;

export function ShoplyHomeWordmark() {
  return <ShoplyWordmark accessibilityLabel="Shoply" width={96} />;
}

export function ShoplyMonolithSMark({
  size = 24,
  color,
  accessibilityLabel = "쇼플리 매거진",
  style
}: ShoplyMonolithSMarkProps) {
  const theme = useShoplyTheme();
  const fill = color ?? theme.semantic.color.primary;

  return (
    <View style={[{ height: size, width: size }, style]}>
      <Svg
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="image"
        width={size}
        height={size}
        viewBox="0 0 24 24"
      >
        <Path
          d="M18.5 5H8.75a3.5 3.5 0 0 0 0 7h6.5a3.5 3.5 0 0 1 0 7H5.5"
          fill="none"
          stroke={fill}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.9}
        />
      </Svg>
    </View>
  );
}

export function ShoplyMonolithMark({
  size = 24,
  color,
  accessibilityLabel = "쇼플리 매거진",
  style
}: ShoplyMonolithMarkProps) {
  const theme = useShoplyTheme();
  const fill = color ?? theme.semantic.color.primary;

  return (
    <View style={[{ height: size, width: size }, style]}>
      <Svg
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="image"
        width={size}
        height={size}
        viewBox="0 0 1024 1024"
      >
        <Path fill={fill} d="M72 112H334V212H178V254H334V480H72V380H228V338H72Z" />
        <Path fill={fill} d="M358 112H466V250H548V112H656V480H548V350H466V480H358Z" />
        <Path fill={fill} fillRule="evenodd" d="M680 112H952V480H680ZM788 212V380H844V212Z" />
        <Path fill={fill} fillRule="evenodd" d="M72 520H340V748H178V912H72ZM178 620V668H236V620Z" />
        <Path fill={fill} d="M364 520H470V806H652V912H364Z" />
        <Path fill={fill} d="M676 520H788L814 620L840 520H952V624L870 746V912H758V746L676 624Z" />
      </Svg>
    </View>
  );
}

export function ShoplyWordmark({
  accessibilityLabel = "Shoply",
  width = 150,
  tone = "adaptive",
  style
}: ShoplyWordmarkProps) {
  const theme = useShoplyTheme();
  const color =
    tone === "light" || (tone === "adaptive" && theme.semantic.mode === "dark")
      ? "#FFFFFF"
      : theme.semantic.color.primary;
  const height = Math.round((width * 320) / 1440);

  return (
    <View style={[{ height, width }, style]}>
      <Svg
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="image"
        width={width}
        height={height}
        viewBox="0 0 1440 320"
      >
        <Path fill={color} d="M36 40H234V106H114V130H234V280H36V214H156V190H36Z" />
        <Path fill={color} d="M258 40H334V130H380V40H456V280H380V190H334V280H258Z" />
        <Path fill={color} fillRule="evenodd" d="M480 40H690V280H480ZM558 106V214H612V106Z" />
        <Path
          fill={color}
          fillRule="evenodd"
          d="M714 40H924V190H790V280H714ZM790 106V142H848V106Z"
        />
        <Path
          fill={theme.semantic.color.primary}
          stroke="#111722"
          strokeLinejoin="round"
          strokeWidth={6}
          d="M948 40H1024V214H1158V280H948Z"
        />
        <Path
          fill={color}
          d="M1182 40H1268L1293 112L1318 40H1404V114L1332 192V280H1254V192L1182 114Z"
        />
      </Svg>
    </View>
  );
}
