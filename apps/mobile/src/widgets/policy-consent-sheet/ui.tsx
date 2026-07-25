import { Alert, Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Button,
  KeyboardAwareBottomSheet,
  ShoplyText,
  Skeleton,
  useShoplyTheme
} from "@shoply/design-system";
import { Check } from "lucide-react-native";
import { isPolicyRequired, policyScopeLabel } from "@/entities/policy";
import type { PolicyVersion } from "@/shared/api/generated/shoply";

interface PolicyConsentSheetProps {
  visible: boolean;
  policies: PolicyVersion[];
  selected: Record<string, boolean>;
  isFetching: boolean;
  isError: boolean;
  submitting: boolean;
  requiredAccepted: boolean;
  onRetry: () => void;
  onToggle: (policyId: string) => void;
  onSubmit: () => void;
}

export function PolicyConsentSheet({
  visible,
  policies,
  selected,
  isFetching,
  isError,
  submitting,
  requiredAccepted,
  onRetry,
  onToggle,
  onSubmit
}: PolicyConsentSheetProps) {
  const theme = useShoplyTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAwareBottomSheet
      visible={visible}
      animationType="slide"
      accessibilityLabel="필수 약관 동의"
      dismissible={false}
      onClose={() => undefined}
      backdropStyle={{ backgroundColor: theme.semantic.color.mediaScrimStrong }}
      contentStyle={[
        styles.sheet,
        {
          backgroundColor: theme.semantic.color.surfaceElevated,
          paddingBottom: Math.max(insets.bottom, 16)
        }
      ]}
    >
      <View style={styles.handleWrap}>
        <View style={[styles.handle, { backgroundColor: theme.semantic.color.borderStrong }]} />
      </View>

      <View style={styles.header}>
        <ShoplyText variant="titleLg">서비스 이용 동의</ShoplyText>
        <ShoplyText variant="bodyMd" color="textMuted">
          닉네임을 설정하기 전에 필수 내용을 확인하고 동의해주세요.
        </ShoplyText>
      </View>

      <ScrollView
        style={styles.policyScroll}
        contentContainerStyle={styles.policyList}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {isFetching && !policies.length ? (
          <PolicyListSkeleton />
        ) : (
          policies.map((policy) => (
            <PolicyRow
              key={policy.id}
              policy={policy}
              selected={Boolean(selected[policy.id])}
              onToggle={() => onToggle(policy.id)}
            />
          ))
        )}

        {!policies.length && !isFetching ? (
          <StatePanel
            title={isError ? "약관을 불러오지 못했어요" : "약관 목록이 비어 있어요"}
            actionLabel={isError ? "다시 시도" : undefined}
            onAction={onRetry}
          />
        ) : null}
      </ScrollView>

      <View style={[styles.footer, { borderTopColor: theme.semantic.color.border }]}>
        <Button
          label="동의하기"
          size="lg"
          loading={submitting}
          disabled={!requiredAccepted || submitting || isFetching}
          onPress={onSubmit}
        />
      </View>
    </KeyboardAwareBottomSheet>
  );
}

function PolicyRow({
  policy,
  selected,
  onToggle
}: {
  policy: PolicyVersion;
  selected: boolean;
  onToggle: () => void;
}) {
  const theme = useShoplyTheme();
  const required = isPolicyRequired(policy);
  const title = policy.title || policyScopeLabel[policy.policyType];

  return (
    <View style={[styles.policyRow, { borderBottomColor: theme.semantic.color.border }]}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={`${title} ${required ? "필수" : "선택"} 동의`}
        accessibilityState={{ checked: selected }}
        onPress={onToggle}
        style={({ pressed }) => [styles.policyToggle, { opacity: pressed ? 0.68 : 1 }]}
      >
        <View
          style={[
            styles.checkbox,
            {
              backgroundColor: selected ? theme.semantic.color.primary : "transparent",
              borderColor: selected
                ? theme.semantic.color.primary
                : theme.semantic.color.borderStrong
            }
          ]}
        >
          {selected ? <Check size={15} color="white" strokeWidth={3} /> : null}
        </View>
        <View style={styles.policyCopy}>
          <ShoplyText variant="labelLg" numberOfLines={2}>
            {title}
          </ShoplyText>
          <ShoplyText variant="caption" color={required ? "primary" : "textMuted"}>
            {required ? "필수" : "선택"}
          </ShoplyText>
        </View>
      </Pressable>

      <Pressable
        accessibilityRole="link"
        accessibilityLabel={`${title} 상세보기`}
        hitSlop={8}
        onPress={() => openPolicyDetails(policy)}
        style={({ pressed }) => [styles.detailButton, { opacity: pressed ? 0.58 : 1 }]}
      >
        <ShoplyText variant="caption" color="textMuted">
          상세보기
        </ShoplyText>
      </Pressable>
    </View>
  );
}

function PolicyListSkeleton() {
  return (
    <View accessibilityLabel="약관 불러오는 중">
      {[0, 1, 2].map((item) => (
        <View key={item} style={styles.skeletonRow}>
          <Skeleton width={22} height={22} radius={5} />
          <View style={styles.skeletonCopy}>
            <Skeleton width={item % 2 ? "52%" : "66%"} height={16} radius={6} />
            <Skeleton width="16%" height={12} radius={5} />
          </View>
          <Skeleton width={44} height={12} radius={5} />
        </View>
      ))}
    </View>
  );
}

function StatePanel({
  title,
  actionLabel,
  onAction
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.statePanel}>
      <ShoplyText variant="bodyMd" color="textMuted" align="center">
        {title}
      </ShoplyText>
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="secondary" onPress={onAction} />
      ) : null}
    </View>
  );
}

function openPolicyDetails(policy: PolicyVersion) {
  if (/^https?:\/\//i.test(policy.bodyUrl)) {
    void Linking.openURL(policy.bodyUrl);
    return;
  }
  Alert.alert("상세보기 준비 중", "약관 상세 링크가 연결되면 여기에서 열 수 있어요.");
}

const styles = StyleSheet.create({
  checkbox: {
    alignItems: "center",
    borderRadius: 5,
    borderWidth: 1.5,
    height: 22,
    justifyContent: "center",
    width: 22
  },
  detailButton: {
    alignItems: "flex-end",
    justifyContent: "center",
    minHeight: 44,
    paddingLeft: 8
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 12
  },
  handle: {
    borderRadius: 2,
    height: 4,
    width: 36
  },
  handleWrap: {
    alignItems: "center",
    height: 22,
    justifyContent: "center"
  },
  header: {
    gap: 5,
    paddingBottom: 10,
    paddingHorizontal: 18,
    paddingTop: 4
  },
  policyCopy: {
    flex: 1,
    gap: 2,
    justifyContent: "center",
    minHeight: 44
  },
  policyList: {
    paddingHorizontal: 18
  },
  policyRow: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 8,
    minHeight: 68,
    paddingVertical: 8
  },
  policyScroll: {
    flexShrink: 1
  },
  policyToggle: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 44
  },
  sheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: "78%"
  },
  skeletonCopy: {
    flex: 1,
    gap: 7
  },
  skeletonRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    minHeight: 68,
    paddingVertical: 8
  },
  statePanel: {
    alignItems: "center",
    gap: 12,
    justifyContent: "center",
    minHeight: 140,
    paddingHorizontal: 20
  }
});
