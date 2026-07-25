import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { StyleSheet } from "react-native";
import Animated, {
  Extrapolation,
  interpolate,
  type SharedValue,
  useAnimatedStyle
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useShoplyTheme } from "@shoply/design-system";

interface AdaptiveStickyHeaderProps {
  children: ReactNode;
  includeTopInset?: boolean;
  scrollY?: SharedValue<number>;
  style?: StyleProp<ViewStyle>;
}

export function AdaptiveStickyHeader({
  children,
  includeTopInset = false,
  scrollY,
  style
}: AdaptiveStickyHeaderProps) {
  const theme = useShoplyTheme();
  const insets = useSafeAreaInsets();
  const contentStyle = useAnimatedStyle(() => {
    if (!scrollY) return { opacity: 1, transform: [{ scale: 1 }] };
    return {
      opacity: interpolate(scrollY.value, [0, 26, 72], [1, 0.76, 1], Extrapolation.CLAMP),
      transform: [
        {
          scale: interpolate(scrollY.value, [0, 26, 72], [1, 0.985, 1], Extrapolation.CLAMP)
        }
      ]
    };
  }, [scrollY]);

  return (
    <Animated.View
      style={[
        styles.root,
        {
          backgroundColor: theme.semantic.color.background,
          paddingTop: includeTopInset ? insets.top : 0
        },
        style
      ]}
    >
      <Animated.View style={contentStyle}>{children}</Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    zIndex: 20
  }
});
