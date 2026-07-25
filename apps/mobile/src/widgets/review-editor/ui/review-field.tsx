import { useEffect, useState } from "react";
import { StyleSheet, TextInput, View, type TextInputProps } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring
} from "react-native-reanimated";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";

export function ReviewField({
  error,
  focusScale = true,
  ...props
}: TextInputProps & { error?: string; focusScale?: boolean }) {
  const theme = useShoplyTheme();
  const [focused, setFocused] = useState(false);
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.value = withSpring(focused && focusScale ? 1.012 : 1, {
      damping: 14,
      stiffness: 240,
      reduceMotion: ReduceMotion.System
    });
  }, [focusScale, focused, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }]
  }));

  return (
    <View style={styles.fieldBlock}>
      <Animated.View
        style={[
          styles.field,
          {
            backgroundColor: theme.component.input.background,
            borderColor: error
              ? theme.semantic.color.danger
              : focused
                ? theme.semantic.color.primary
                : theme.component.input.border
          },
          animatedStyle
        ]}
      >
        <TextInput
          {...props}
          onBlur={(event) => {
            setFocused(false);
            props.onBlur?.(event);
          }}
          onFocus={(event) => {
            setFocused(true);
            props.onFocus?.(event);
          }}
          placeholderTextColor={theme.component.input.placeholder}
          style={[
            styles.input,
            {
              color: theme.component.input.text,
              minHeight: props.multiline ? 132 : 44
            }
          ]}
        />
      </Animated.View>
      {error ? <ReviewFieldError message={error} /> : null}
    </View>
  );
}

export function ReviewFieldError({ message }: { message: string }) {
  const theme = useShoplyTheme();
  return (
    <ShoplyText
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
      variant="caption"
      style={[styles.fieldError, { color: theme.semantic.color.danger }]}
    >
      {message}
    </ShoplyText>
  );
}

const styles = StyleSheet.create({
  fieldBlock: {
    gap: 5
  },
  fieldError: {
    marginLeft: 4
  },
  field: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
    textAlignVertical: "top"
  }
});
