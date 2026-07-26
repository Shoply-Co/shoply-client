import { ExternalLink, ShieldAlert, X } from "lucide-react-native";
import { useEffect } from "react";
import { BackHandler, Platform, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, ShoplyText, useShoplyTheme } from "@shoply/design-system";

interface OutboundLinkConfirmationSheetProps {
  title: string;
  description?: string;
  productName?: string;
  merchantName?: string;
  hostname?: string;
  disclosureLabel?: string;
  errorMessage?: string;
  canOpen: boolean;
  opening: boolean;
  onClose: () => void;
  onOpen: () => void;
}

export function OutboundLinkConfirmationSheet({
  title,
  description,
  productName,
  merchantName,
  hostname,
  disclosureLabel,
  errorMessage,
  canOpen,
  opening,
  onClose,
  onOpen
}: OutboundLinkConfirmationSheetProps) {
  const theme = useShoplyTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!opening) onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose, opening]);

  return (
    <View
      accessibilityViewIsModal
      importantForAccessibility="yes"
      onAccessibilityEscape={() => {
        if (!opening) onClose();
      }}
      style={styles.root}
      testID="outbound-link-confirmation-sheet"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="외부 링크 안내 닫기"
        disabled={opening}
        onPress={onClose}
        style={styles.backdrop}
      />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: theme.semantic.color.surface,
            borderColor: theme.semantic.color.border,
            paddingBottom: Math.max(insets.bottom, 18)
          },
          theme.semantic.shadow.overlay
        ]}
      >
        <View style={[styles.handle, { backgroundColor: theme.semantic.color.borderStrong }]} />
        <View style={styles.header}>
          <View
            accessible
            accessibilityLabel={title}
            accessibilityRole="header"
            style={styles.titleRow}
          >
            <View style={[styles.iconBadge, { backgroundColor: theme.semantic.color.primarySoft }]}>
              <ExternalLink size={19} color={theme.semantic.color.primary} />
            </View>
            <ShoplyText variant="titleMd" style={styles.title}>
              {title}
            </ShoplyText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="외부 링크 안내 닫기"
            disabled={opening}
            hitSlop={10}
            onPress={onClose}
            style={({ pressed }) => [
              styles.closeButton,
              { opacity: opening ? 0.42 : pressed ? 0.68 : 1 }
            ]}
          >
            <X size={21} color={theme.semantic.color.text} />
          </Pressable>
        </View>

        {description ? (
          <ShoplyText variant="bodyMd" color="textMuted" style={styles.description}>
            {description}
          </ShoplyText>
        ) : null}

        {canOpen ? (
          <View
            style={[
              styles.destinationCard,
              {
                backgroundColor: theme.semantic.color.surfaceMuted,
                borderColor: theme.semantic.color.border
              }
            ]}
          >
            <DestinationRow label="상품" value={productName || "상품 정보 없음"} />
            <DestinationRow label="구매처" value={merchantName || "확인되지 않음"} />
            <DestinationRow label="주소" value={hostname || "확인되지 않음"} />
            <DestinationRow label="고지" value={disclosureLabel || "해당 없음"} />
          </View>
        ) : null}

        {canOpen ? (
          <View
            style={[styles.safetyNotice, { backgroundColor: theme.semantic.color.surfaceMuted }]}
          >
            <ShieldAlert size={18} color={theme.semantic.color.warning} />
            <ShoplyText variant="caption" color="textMuted" style={styles.safetyCopy}>
              사기·허위광고에 주의하세요. 쇼플리는 외부 구매 책임을 지지 않아요.
            </ShoplyText>
          </View>
        ) : null}

        {errorMessage ? (
          <View
            accessibilityLiveRegion="assertive"
            style={[
              styles.errorNotice,
              {
                backgroundColor: theme.semantic.color.surfaceMuted,
                borderColor: theme.semantic.color.danger
              }
            ]}
          >
            <ShoplyText variant="caption" color="danger" style={styles.errorCopy}>
              {errorMessage}
            </ShoplyText>
          </View>
        ) : null}

        <View style={styles.actions}>
          {canOpen ? (
            <>
              <Button
                label="취소"
                variant="secondary"
                disabled={opening}
                onPress={onClose}
                style={styles.actionButton}
              />
              <Button
                label={errorMessage ? "다시 이동" : "이동"}
                loading={opening}
                onPress={onOpen}
                style={styles.actionButton}
              />
            </>
          ) : (
            <Button label="확인" onPress={onClose} style={styles.actionButton} />
          )}
        </View>
      </View>
    </View>
  );
}

function DestinationRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.destinationRow}>
      <ShoplyText variant="caption" color="textMuted" style={styles.destinationLabel}>
        {label}
      </ShoplyText>
      <ShoplyText variant="labelMd" numberOfLines={2} style={styles.destinationValue}>
        {value}
      </ShoplyText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    bottom: 0,
    elevation: 40,
    justifyContent: "flex-end",
    left: 0,
    position: "absolute",
    right: 0,
    top: 0,
    zIndex: 100
  },
  backdrop: {
    backgroundColor: "rgba(5, 5, 7, 0.58)",
    bottom: 0,
    left: 0,
    position: "absolute",
    right: 0,
    top: 0
  },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: 10
  },
  handle: {
    alignSelf: "center",
    borderRadius: 999,
    height: 4,
    opacity: 0.72,
    width: 38
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  titleRow: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minWidth: 0
  },
  iconBadge: {
    alignItems: "center",
    borderRadius: 12,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  title: {
    flex: 1,
    minWidth: 0
  },
  closeButton: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44
  },
  description: {
    lineHeight: 21
  },
  destinationCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 10,
    padding: 14
  },
  destinationRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    minWidth: 0
  },
  destinationLabel: {
    paddingTop: 2,
    width: 46
  },
  destinationValue: {
    flex: 1,
    minWidth: 0
  },
  safetyNotice: {
    alignItems: "flex-start",
    borderRadius: 12,
    flexDirection: "row",
    gap: 9,
    padding: 12
  },
  safetyCopy: {
    flex: 1,
    lineHeight: 18,
    minWidth: 0
  },
  errorNotice: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12
  },
  errorCopy: {
    lineHeight: 18
  },
  actions: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 2
  },
  actionButton: {
    flex: 1
  }
});
