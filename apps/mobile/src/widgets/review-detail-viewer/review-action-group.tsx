import { BlurView } from "expo-blur";
import { type ReactNode, useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming
} from "react-native-reanimated";
import { useShoplyTheme } from "@shoply/design-system";

interface ReviewActionGroupProps {
  children: ReactNode;
  entranceActive: boolean;
  onEntranceStart: () => void;
}

export const REVIEW_ACTION_GROUP_VERTICAL_OFFSET = 16;

export function ReviewActionGroup({
  children,
  entranceActive,
  onEntranceStart
}: ReviewActionGroupProps) {
  const theme = useShoplyTheme();
  const reduceMotion = useReducedMotion();
  const hasAnimatedRef = useRef(false);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!entranceActive || hasAnimatedRef.current) return;
    hasAnimatedRef.current = true;
    onEntranceStart();

    if (reduceMotion) {
      scale.value = 1;
      return;
    }

    scale.value = withSequence(
      withTiming(1.055, {
        duration: 140,
        easing: Easing.out(Easing.cubic)
      }),
      withSpring(1, {
        damping: 18,
        stiffness: 360,
        mass: 0.55
      })
    );
  }, [entranceActive, onEntranceStart, reduceMotion, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }]
  }));

  return (
    <View pointerEvents="box-none" style={styles.anchor}>
      <Animated.View style={[styles.frame, theme.semantic.shadow.subtle, animatedStyle]}>
        <BlurView intensity={32} tint="systemUltraThinMaterialDark" style={styles.glass}>
          {children}
        </BlurView>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    bottom: 0,
    justifyContent: "center",
    position: "absolute",
    right: 12,
    top: 0,
    transform: [{ translateY: REVIEW_ACTION_GROUP_VERTICAL_OFFSET }],
    zIndex: 6
  },
  frame: {
    borderRadius: 28
  },
  glass: {
    alignItems: "center",
    backgroundColor: "rgba(76, 91, 118, 0.24)",
    borderColor: "rgba(255, 255, 255, 0.34)",
    borderRadius: 28,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
    overflow: "hidden",
    paddingHorizontal: 4,
    paddingVertical: 5
  }
});
