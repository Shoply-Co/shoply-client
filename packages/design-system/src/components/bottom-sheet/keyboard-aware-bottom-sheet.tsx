import { memo, useCallback, useEffect, useState, type PropsWithChildren } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ModalProps,
  type StyleProp,
  type ViewStyle
} from "react-native";
import Animated, {
  Easing,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming
} from "react-native-reanimated";

export interface KeyboardAwareBottomSheetProps extends PropsWithChildren {
  visible: boolean;
  onClose: () => void;
  accessibilityLabel: string;
  animationType?: ModalProps["animationType"];
  backdropStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  dismissible?: boolean;
  keyboardVerticalOffset?: number;
}

const PresentedSheetContent = memo(
  function PresentedSheetContent({ children }: PropsWithChildren<{ frozen: boolean }>) {
    return <>{children}</>;
  },
  (_previous, next) => next.frozen
);

export function KeyboardAwareBottomSheet({
  visible,
  onClose,
  accessibilityLabel,
  animationType = "slide",
  backdropStyle,
  contentStyle,
  dismissible = true,
  keyboardVerticalOffset = 0,
  children
}: KeyboardAwareBottomSheetProps) {
  const reduceMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const progress = useSharedValue(visible ? 1 : 0);
  const finishClosing = useCallback(() => setMounted(false), []);

  useEffect(() => {
    if (visible) setMounted(true);
  }, [visible]);

  useEffect(() => {
    if (!mounted) return;
    if (!visible) Keyboard.dismiss();

    if (reduceMotion || animationType === "none") {
      progress.value = visible ? 1 : 0;
      if (!visible) finishClosing();
      return;
    }

    progress.value = withTiming(
      visible ? 1 : 0,
      {
        duration: visible ? 200 : 160,
        easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic)
      },
      (finished) => {
        if (finished && !visible) {
          runOnJS(finishClosing)();
        }
      }
    );
  }, [animationType, finishClosing, mounted, progress, reduceMotion, visible]);

  const animatedBackdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value
  }));
  const animatedContentStyle = useAnimatedStyle(() => ({
    opacity:
      animationType === "slide"
        ? interpolate(progress.value, [0, 0.18, 1], [0, 1, 1])
        : progress.value,
    transform:
      animationType === "slide"
        ? [{ translateY: interpolate(progress.value, [0, 1], [56, 0]) }]
        : []
  }));

  const close = () => {
    if (!visible) return;
    Keyboard.dismiss();
    onClose();
  };

  return (
    <Modal
      visible={mounted}
      transparent
      animationType="none"
      presentationStyle="overFullScreen"
      onRequestClose={dismissible ? close : () => undefined}
    >
      <View
        accessibilityElementsHidden={!visible}
        importantForAccessibility={visible ? "auto" : "no-hide-descendants"}
        pointerEvents={visible ? "auto" : "none"}
        style={styles.root}
      >
        <Animated.View
          pointerEvents="box-none"
          style={[styles.backdrop, backdropStyle, animatedBackdropStyle]}
        >
          <Pressable
            accessible={dismissible}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}
            disabled={!dismissible}
            style={StyleSheet.absoluteFill}
            onPress={dismissible ? close : undefined}
          />
        </Animated.View>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={keyboardVerticalOffset}
          pointerEvents="box-none"
          style={styles.keyboardAvoider}
        >
          <Animated.View accessibilityViewIsModal style={[contentStyle, animatedContentStyle]}>
            <PresentedSheetContent frozen={!visible}>{children}</PresentedSheetContent>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  backdrop: {
    backgroundColor: "rgba(5, 5, 7, 0.42)",
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  keyboardAvoider: {
    flex: 1,
    justifyContent: "flex-end"
  }
});
