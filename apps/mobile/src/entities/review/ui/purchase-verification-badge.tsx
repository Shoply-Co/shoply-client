import { BadgeCheck } from "lucide-react-native";
import { StyleSheet, type StyleProp, View, type ViewStyle } from "react-native";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { purchaseVerificationCardLabel } from "../model/purchase-verification";

interface PurchaseVerificationBadgeProps {
  status?: string | null;
  viewerIsAuthor?: boolean;
  inverse?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function PurchaseVerificationBadge({
  status,
  viewerIsAuthor = false,
  inverse = false,
  style
}: PurchaseVerificationBadgeProps) {
  const theme = useShoplyTheme();
  const label = purchaseVerificationCardLabel(status, viewerIsAuthor);

  if (!label) return null;

  const verified = status === "verified";
  const rejected = status === "rejected";
  const textColor = inverse
    ? theme.semantic.color.textInverse
    : verified
      ? theme.semantic.color.success
      : rejected
        ? theme.semantic.color.danger
        : theme.semantic.color.warning;
  const statusFill = verified
    ? theme.semantic.color.successFill
    : rejected
      ? theme.semantic.color.dangerFill
      : theme.semantic.color.warningFill;

  return (
    <View
      accessibilityRole="text"
      accessibilityLabel={`구매 인증 상태: ${label}`}
      style={[
        styles.badge,
        {
          backgroundColor: inverse
            ? verified
              ? theme.semantic.color.successFill
              : rejected
                ? theme.semantic.color.dangerFill
                : theme.semantic.color.mediaScrimStrong
            : `${statusFill}1F`,
          borderColor: inverse ? "transparent" : statusFill,
          borderWidth: inverse ? 0 : 1
        },
        style
      ]}
    >
      {verified ? <BadgeCheck size={12} color={textColor} /> : null}
      <ShoplyText variant="caption" style={{ color: textColor }} numberOfLines={1}>
        {label}
      </ShoplyText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderRadius: 999,
    flexDirection: "row",
    gap: 3,
    justifyContent: "center",
    minHeight: 22,
    paddingHorizontal: 7
  }
});
