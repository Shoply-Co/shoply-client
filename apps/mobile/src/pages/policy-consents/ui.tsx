import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, ShoplyText, Skeleton, useShoplyTheme } from "@shoply/design-system";
import { useSession } from "@/app/providers/session-provider";
import {
  getCurrentConsent,
  isPolicyRequired,
  policyKeys,
  policyScopeLabel,
  recordPolicyConsent,
  usePolicyConsentState
} from "@/entities/policy";
import { queryClient } from "@/shared/api/query-client";
import { AdaptiveStickyHeader } from "@/shared/ui/adaptive-sticky-header";
import { TextBackButton } from "@/shared/ui/text-back-button";
import { PolicyConsentSheet } from "@/widgets/policy-consent-sheet";
import type { PolicyVersion } from "@/shared/api/generated/shoply";

export function PolicyConsentsPage() {
  const theme = useShoplyTheme();
  const { user, hasRequiredConsents, onboardingCompleted, refreshSessionState } = useSession();
  const { data, isFetching, isError, refetch } = usePolicyConsentState(Boolean(user));
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [onboardingConsentFlow] = useState(() => !hasRequiredConsents);

  const policies = useMemo(
    () =>
      [...(data?.policies ?? [])].sort((left, right) => {
        const requiredOrder = Number(isPolicyRequired(right)) - Number(isPolicyRequired(left));
        return requiredOrder || left.policyType.localeCompare(right.policyType);
      }),
    [data?.policies]
  );

  useEffect(() => {
    if (!policies.length) return;
    setSelected(() => {
      const next: Record<string, boolean> = {};
      for (const policy of policies) {
        const consent = getCurrentConsent(policy, data?.consents ?? []);
        next[policy.id] = Boolean(consent?.consented && !consent.withdrawnAt);
      }
      return next;
    });
  }, [data?.consents, policies]);

  const requiredPolicies = policies.filter(isPolicyRequired);
  const consentMode =
    onboardingConsentFlow || Boolean(data && data.missingRequiredPolicies.length > 0);
  const visiblePolicies = consentMode ? requiredPolicies : policies;
  const requiredAccepted =
    requiredPolicies.length > 0 && requiredPolicies.every((policy) => selected[policy.id]);

  const togglePolicy = (policyId: string) => {
    if (!consentMode) return;
    void Haptics.selectionAsync();
    setSelected((current) => ({
      ...current,
      [policyId]: !current[policyId]
    }));
  };

  const submit = async () => {
    if (!requiredAccepted) {
      Alert.alert("필수 약관 동의 필요", "서비스 이용을 위해 필수 약관에 모두 동의해주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const consents = data?.consents ?? [];
      const pendingPolicies = requiredPolicies.filter((policy) => {
        const consent = getCurrentConsent(policy, consents);
        return !consent?.consented || Boolean(consent.withdrawnAt);
      });
      await Promise.all(pendingPolicies.map((policy) => recordPolicyConsent(policy, true)));
      await queryClient.invalidateQueries({ queryKey: policyKeys.consentState });
      await refreshSessionState();
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      router.replace(onboardingCompleted ? "/(tabs)/home" : "/onboarding");
    } catch (error) {
      Alert.alert(
        "동의 저장 실패",
        error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: theme.semantic.color.background }}
        edges={["top", "bottom"]}
      >
        <View style={styles.centerPanel}>
          <ShoplyText variant="titleLg" align="center">
            로그인이 필요해요
          </ShoplyText>
          <Button label="로그인" size="lg" onPress={() => router.replace("/login")} />
        </View>
      </SafeAreaView>
    );
  }

  if (consentMode) {
    return (
      <>
        {onboardingCompleted ? (
          <AccountPolicyPage
            policies={visiblePolicies}
            isFetching={isFetching}
            isError={isError}
            onRetry={() => {
              void refetch();
            }}
          />
        ) : (
          <OnboardingConsentBackdrop />
        )}
        <PolicyConsentSheet
          visible
          policies={visiblePolicies}
          selected={selected}
          isFetching={isFetching}
          isError={isError}
          submitting={submitting}
          requiredAccepted={requiredAccepted}
          onRetry={() => {
            void refetch();
          }}
          onToggle={togglePolicy}
          onSubmit={() => {
            void submit();
          }}
        />
      </>
    );
  }

  return (
    <AccountPolicyPage
      policies={visiblePolicies}
      isFetching={isFetching}
      isError={isError}
      onRetry={() => {
        void refetch();
      }}
    />
  );
}

function OnboardingConsentBackdrop() {
  const theme = useShoplyTheme();

  return (
    <SafeAreaView
      style={[styles.onboardingBackdrop, { backgroundColor: theme.semantic.color.background }]}
      edges={["top", "bottom"]}
    >
      <View style={styles.onboardingBrand}>
        <ShoplyText variant="caption" color="primary" style={styles.onboardingEyebrow}>
          WELCOME 00
        </ShoplyText>
      </View>
      <View style={styles.onboardingBackdropCopy}>
        <ShoplyText variant="displaySm">Shoply에 오신 걸 환영해요</ShoplyText>
        <ShoplyText variant="bodyMd" color="textMuted">
          필수 약관을 확인한 다음 닉네임과 프로필을 설정할 수 있어요.
        </ShoplyText>
      </View>
    </SafeAreaView>
  );
}

function AccountPolicyPage({
  policies,
  isFetching,
  isError,
  onRetry
}: {
  policies: PolicyVersion[];
  isFetching: boolean;
  isError: boolean;
  onRetry: () => void;
}) {
  const theme = useShoplyTheme();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  return (
    <View style={{ flex: 1, backgroundColor: theme.semantic.color.background }}>
      <AdaptiveStickyHeader includeTopInset scrollY={scrollY} style={styles.accountStickyHeader}>
        <View style={styles.accountHeader}>
          <TextBackButton />
          <ShoplyText variant="titleLg">약관 및 개인정보 동의</ShoplyText>
        </View>
      </AdaptiveStickyHeader>
      <Animated.ScrollView
        contentContainerStyle={styles.accountPageContent}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.accountHeaderCopy}>
          <ShoplyText variant="caption" color="primary" style={styles.accountEyebrow}>
            POLICY 05
          </ShoplyText>
          <ShoplyText variant="titleMd">현재 적용 중인 약관</ShoplyText>
          <ShoplyText variant="bodyMd" color="textMuted">
            동의한 약관의 시행일과 상세 내용을 언제든 확인할 수 있어요.
          </ShoplyText>
        </View>

        <View style={styles.accountPolicyList}>
          {isFetching && !policies.length ? (
            <PolicyListSkeleton />
          ) : (
            policies.map((policy) => <AccountPolicyRow key={policy.id} policy={policy} />)
          )}
        </View>

        {!policies.length && !isFetching ? (
          <StatePanel
            title={isError ? "약관을 불러오지 못했어요" : "약관 목록이 비어 있어요"}
            actionLabel={isError ? "다시 시도" : undefined}
            onAction={onRetry}
          />
        ) : null}
      </Animated.ScrollView>
    </View>
  );
}

function PolicyListSkeleton() {
  return (
    <View accessibilityLabel="약관 불러오는 중">
      {[0, 1, 2].map((item) => (
        <View key={item} style={styles.policySkeletonRow}>
          <View style={styles.policySkeletonCopy}>
            <Skeleton width={item % 2 ? "52%" : "66%"} height={16} radius={6} />
            <Skeleton width="34%" height={12} radius={5} />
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

function AccountPolicyRow({ policy }: { policy: PolicyVersion }) {
  const theme = useShoplyTheme();
  const required = isPolicyRequired(policy);
  const title = policy.title || policyScopeLabel[policy.policyType];

  return (
    <View style={[styles.accountPolicyRow, { borderBottomColor: theme.semantic.color.border }]}>
      <View style={styles.accountPolicyBody}>
        <View style={styles.accountPolicyTitleRow}>
          <ShoplyText variant="labelLg" numberOfLines={2} style={styles.accountPolicyTitle}>
            {title}
          </ShoplyText>
          <View
            style={[
              styles.policyTypeBadge,
              {
                backgroundColor: required
                  ? theme.semantic.color.primarySoft
                  : theme.semantic.color.surfaceMuted
              }
            ]}
          >
            <ShoplyText variant="caption" color={required ? "primary" : "textMuted"}>
              {required ? "필수" : "선택"}
            </ShoplyText>
          </View>
        </View>
        <ShoplyText variant="caption" color="textMuted">
          {formatDate(policy.effectiveAt)} 시행
        </ShoplyText>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${title} 상세보기`}
          onPress={() => openPolicyDetails(policy)}
          style={({ pressed }) => [styles.accountDetailLink, { opacity: pressed ? 0.58 : 1 }]}
        >
          <ShoplyText variant="caption" color="primary">
            상세보기
          </ShoplyText>
        </Pressable>
      </View>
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

function formatDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
}

const styles = StyleSheet.create({
  accountDetailLink: {
    alignSelf: "flex-start",
    justifyContent: "center",
    minHeight: 28
  },
  accountHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    minHeight: 52
  },
  accountHeaderCopy: {
    gap: 5,
    paddingBottom: 2
  },
  accountEyebrow: {
    letterSpacing: 1
  },
  accountPageContent: {
    gap: 18,
    padding: 18,
    paddingBottom: 40
  },
  accountPolicyBody: {
    flex: 1,
    gap: 6
  },
  accountPolicyList: {
    gap: 0
  },
  accountPolicyRow: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    minHeight: 92,
    paddingVertical: 16
  },
  accountPolicyTitle: {
    flex: 1
  },
  accountPolicyTitleRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10
  },
  accountStickyHeader: {
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  centerPanel: {
    alignItems: "center",
    flex: 1,
    gap: 14,
    justifyContent: "center",
    padding: 24
  },
  onboardingBackdrop: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 28
  },
  onboardingBrand: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginBottom: 20
  },
  onboardingBackdropCopy: {
    gap: 8,
    maxWidth: 360
  },
  onboardingEyebrow: {
    letterSpacing: 1.1
  },
  policyTypeBadge: {
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  policySkeletonCopy: {
    flex: 1,
    gap: 7
  },
  policySkeletonRow: {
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
