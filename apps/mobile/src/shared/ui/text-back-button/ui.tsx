import { ArrowLeft } from "lucide-react-native";
import { Pressable, StyleSheet } from "react-native";
import { useShoplyTheme } from "@shoply/design-system";
import { goBackOrReplace } from "@/shared/lib/navigation";

export function TextBackButton() {
  const theme = useShoplyTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="뒤로 가기"
      hitSlop={10}
      onPress={() => goBackOrReplace()}
      style={({ pressed }) => [styles.button, { opacity: pressed ? 0.68 : 1 }]}
    >
      <ArrowLeft size={22} color={theme.semantic.color.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44
  }
});
