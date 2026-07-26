import * as Haptics from "expo-haptics";
import { ReactNode, useEffect, useRef } from "react";
import { Pressable, StyleSheet } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming
} from "react-native-reanimated";

interface AnimatedActionButtonProps {
  icon: ReactNode;
  label: string;
  active?: boolean;
  accessibilitySelected?: boolean;
  entranceActive?: boolean;
  entranceDelay?: number;
  onPress?: () => void;
}

export function AnimatedActionButton({
  icon,
  label,
  active = false,
  accessibilitySelected,
  entranceActive = false,
  entranceDelay = 0,
  onPress
}: AnimatedActionButtonProps) {
  const reduceMotion = useReducedMotion();
  const hasAnimatedEntranceRef = useRef(false);
  const scale = useSharedValue(1);
  const rotate = useSharedValue(0);
  const translateX = useSharedValue(0);

  useEffect(() => {
    if (!entranceActive || hasAnimatedEntranceRef.current) return;
    hasAnimatedEntranceRef.current = true;
    if (reduceMotion) return;

    translateX.value = withDelay(
      entranceDelay,
      withSequence(
        withTiming(-2.5, { duration: 45 }),
        withTiming(2.5, { duration: 65 }),
        withTiming(-1.5, { duration: 55 }),
        withSpring(0, { damping: 20, stiffness: 450, mass: 0.45 })
      )
    );
  }, [entranceActive, entranceDelay, reduceMotion, translateX]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { scale: scale.value },
      { rotate: `${rotate.value}deg` }
    ]
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={
        accessibilitySelected === undefined ? undefined : { selected: accessibilitySelected }
      }
      onPressIn={() => {
        if (!reduceMotion) {
          scale.value = withTiming(0.92, { duration: 90 });
        }
      }}
      onPressOut={() => {
        if (!reduceMotion) {
          scale.value = withSpring(1, {
            damping: 14,
            stiffness: 320,
            mass: 0.6
          });
        }
      }}
      onPress={() => {
        if (!reduceMotion) {
          rotate.value = withSequence(
            withTiming(active ? -8 : 8, { duration: 70 }),
            withSpring(0, { damping: 15, stiffness: 320, mass: 0.5 })
          );
        }
        void Haptics.selectionAsync();
        onPress?.();
      }}
      style={styles.wrap}
    >
      <Animated.View style={[styles.iconFrame, animatedStyle]}>{icon}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    minWidth: 44
  },
  iconFrame: {
    alignItems: "center",
    borderRadius: 999,
    height: 42,
    justifyContent: "center",
    width: 42
  }
});
