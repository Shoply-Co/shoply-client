import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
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

interface ReviewActionGroupProps {
  children: ReactNode;
  entranceActive: boolean;
  onEntranceStart: () => void;
}

export const REVIEW_ACTION_GROUP_TOP = 112;

function nativeLiquidGlassAvailable() {
  try {
    return isGlassEffectAPIAvailable() && isLiquidGlassAvailable();
  } catch {
    return false;
  }
}

export function ReviewActionGroup({
  children,
  entranceActive,
  onEntranceStart
}: ReviewActionGroupProps) {
  const reduceMotion = useReducedMotion();
  const hasAnimatedRef = useRef(false);
  const scale = useSharedValue(1);
  const useNativeLiquidGlass = nativeLiquidGlassAvailable();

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
      <Animated.View style={[styles.frame, animatedStyle]}>
        {useNativeLiquidGlass ? (
          <GlassView
            colorScheme="dark"
            glassEffectStyle="clear"
            isInteractive
            style={styles.glass}
            tintColor="rgba(5, 5, 7, 0.26)"
          >
            {children}
          </GlassView>
        ) : (
          <View style={[styles.glass, styles.fallbackGlass]}>{children}</View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: "absolute",
    right: 12,
    top: REVIEW_ACTION_GROUP_TOP,
    zIndex: 6
  },
  frame: {
    borderRadius: 28
  },
  glass: {
    alignItems: "center",
    borderRadius: 28,
    gap: 2,
    overflow: "hidden",
    paddingHorizontal: 4,
    paddingVertical: 5
  },
  fallbackGlass: {
    backgroundColor: "rgba(255, 255, 255, 0.055)",
    borderColor: "rgba(255, 255, 255, 0.28)",
    borderWidth: StyleSheet.hairlineWidth
  }
});
