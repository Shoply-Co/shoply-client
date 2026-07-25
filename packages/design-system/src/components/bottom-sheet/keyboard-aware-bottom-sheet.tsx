import type { PropsWithChildren } from "react";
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
  const close = () => {
    Keyboard.dismiss();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType={animationType}
      presentationStyle="overFullScreen"
      onRequestClose={dismissible ? close : () => undefined}
    >
      <View style={styles.root}>
        <Pressable
          accessible={dismissible}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          disabled={!dismissible}
          style={[styles.backdrop, backdropStyle]}
          onPress={dismissible ? close : undefined}
        />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={keyboardVerticalOffset}
          pointerEvents="box-none"
          style={styles.keyboardAvoider}
        >
          <View accessibilityViewIsModal style={contentStyle}>
            {children}
          </View>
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
