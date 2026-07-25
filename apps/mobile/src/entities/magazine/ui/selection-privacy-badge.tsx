import { LockKeyhole } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";

export function SelectionPrivacyBadge({
  visibility,
  inverse = false
}: {
  visibility: "private" | "public";
  inverse?: boolean;
}) {
  const theme = useShoplyTheme();
  if (visibility !== "private") return null;

  const color = inverse ? "#FFFFFF" : theme.semantic.color.text;
  return (
    <View
      accessibilityLabel="나만 보는 매거진"
      style={[
        styles.badge,
        {
          backgroundColor: inverse
            ? theme.semantic.color.mediaScrimStrong
            : theme.semantic.color.surfaceElevated,
          borderColor: inverse ? "rgba(255,255,255,0.5)" : theme.semantic.color.borderStrong
        }
      ]}
    >
      <LockKeyhole size={11} color={color} />
      <ShoplyText variant="caption" style={{ color }}>
        나만 보기
      </ShoplyText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 4
  }
});
