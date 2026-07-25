import { UserRound } from "lucide-react-native";
import { useShoplyTheme } from "@shoply/design-system";

export function ProfileAvatarFallback({
  size,
  color
}: {
  size: number;
  color?: string;
}) {
  const theme = useShoplyTheme();
  return (
    <UserRound
      accessibilityElementsHidden
      importantForAccessibility="no"
      size={size}
      strokeWidth={1.8}
      color={color ?? theme.semantic.color.textMuted}
    />
  );
}
