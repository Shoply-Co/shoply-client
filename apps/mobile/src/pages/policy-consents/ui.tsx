import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Switch, View } from "react-native";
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
import { reviewKeys } from "@/entities/review";
import { queryClient } from "@/shared/api/query-client";
import { AdaptiveStickyHeader } from "@/shared/ui/adaptive-sticky-header";
import { TextBackButton } from "@/shared/ui/text-back-button";
import { PolicyConsentSheet } from "@/widgets/policy-consent-sheet";
import type { PolicyVersion } from "@/shared/api/generated/shoply";
import {
  currentEffectivePolicyId,
  isAccountPolicyConsentEditable,
  isActiveCurrentPolicyConsent,
  updateOptionalPolicyConsent
} from "./lib/optional-policy-consent";

export function PolicyConsentsPage() {
  const theme = useShoplyTheme();
  const { user, hasRequiredConsents, onboardingCompleted, refreshSessionState } = useSession();
  const { data, isFetching, isError, refetch } = usePolicyConsentState(Boolean(user));
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [savingPolicyId, setSavingPolicyId] = useState<string | null>(null);
  const savingPolicyIdRef = useRef<string | null>(null);
  const [onboardingConsentFlow] = useState(() => !hasRequiredConsents);

  const policies = useMemo(
    () =>
      [...(data?.policies ?? [])].sort((left, right) => {
        const requiredOrder = Number(isPolicyRequired(right)) - Number(isPolicyRequired(left));
        return requiredOrder || left.policyType.localeCompare(right.policyType);
      }),
    [data?.policies]
  );
  const currentPersonalizationPolicyId = currentEffectivePolicyId(
    policies,
    "personalization_optional"
  );

  useEffect(() => {
    if (!policies.length) return;
    setSelected(() => {
      const next: Record<string, boolean> = {};
      for (const policy of policies) {
        next[policy.id] = isActiveCurrentPolicyConsent(
          getCurrentConsent(policy, data?.consents ?? [])
        );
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

  const toggleOptionalPolicy = async (policy: PolicyVersion, nextConsented: boolean) => {
    const previousConsented = Boolean(selected[policy.id]);
    if (
      consentMode ||
      !isAccountPolicyConsentEditable(
        policy,
        currentPersonalizationPolicyId,
        isPolicyRequired(policy)
      ) ||
      savingPolicyIdRef.current ||
      previousConsented === nextConsented
    ) {
      return;
    }

    savingPolicyIdRef.current = policy.id;
    setSavingPolicyId(policy.id);
    void Haptics.selectionAsync();

    try {
      await updateOptionalPolicyConsent({
        policy,
        previousConsented,
        nextConsented,
        setConsented: (consented) => {
          setSelected((current) => ({ ...current, [policy.id]: consented }));
        },
        recordConsent: recordPolicyConsent,
        invalidateConsentState: () =>
          queryClient.invalidateQueries({ queryKey: policyKeys.consentState }),
        invalidateHomeReviews: () => queryClient.invalidateQueries({ queryKey: reviewKeys.home() }),
        resetHomeReviews: () => queryClient.resetQueries({ queryKey: reviewKeys.home() })
      });
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
    } catch (error) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(
        () => undefined
      );
      Alert.alert(
        "동의 설정 저장 실패",
        error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
      );
    } finally {
      if (savingPolicyIdRef.current === policy.id) {
        savingPolicyIdRef.current = null;
      }
      setSavingPolicyId((current) => (current === policy.id ? null : current));
    }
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
            selected={selected}
            currentPersonalizationPolicyId={currentPersonalizationPolicyId}
            savingPolicyId={savingPolicyId}
            isFetching={isFetching}
            isError={isError}
            onRetry={() => {
              void refetch();
            }}
            onOptionalConsentChange={(policy, consented) => {
              void toggleOptionalPolicy(policy, consented);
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
      selected={selected}
      currentPersonalizationPolicyId={currentPersonalizationPolicyId}
      savingPolicyId={savingPolicyId}
      isFetching={isFetching}
      isError={isError}
      onRetry={() => {
        void refetch();
      }}
      onOptionalConsentChange={(policy, consented) => {
        void toggleOptionalPolicy(policy, consented);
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
  selected,
  currentPersonalizationPolicyId,
  savingPolicyId,
  isFetching,
  isError,
  onRetry,
  onOptionalConsentChange
}: {
  policies: PolicyVersion[];
  selected: Readonly<Record<string, boolean>>;
  currentPersonalizationPolicyId: string | null;
  savingPolicyId: string | null;
  isFetching: boolean;
  isError: boolean;
  onRetry: () => void;
  onOptionalConsentChange: (policy: PolicyVersion, consented: boolean) => void;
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
            현재 약관 버전의 동의 상태를 확인하고 개인화 추천 선택 동의를 변경할 수 있어요.
          </ShoplyText>
        </View>

        <View style={styles.accountPolicyList}>
          {isFetching && !policies.length ? (
            <PolicyListSkeleton />
          ) : (
            policies.map((policy) => (
              <AccountPolicyRow
                key={policy.id}
                policy={policy}
                consented={Boolean(selected[policy.id])}
                editable={isAccountPolicyConsentEditable(
                  policy,
                  currentPersonalizationPolicyId,
                  isPolicyRequired(policy)
                )}
                saving={savingPolicyId === policy.id}
                onConsentChange={(consented) => onOptionalConsentChange(policy, consented)}
              />
            ))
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

function AccountPolicyRow({
  policy,
  consented,
  editable,
  saving,
  onConsentChange
}: {
  policy: PolicyVersion;
  consented: boolean;
  editable: boolean;
  saving: boolean;
  onConsentChange: (consented: boolean) => void;
}) {
  const theme = useShoplyTheme();
  const required = isPolicyRequired(policy);
  const title = policy.title || policyScopeLabel[policy.policyType];
  const consentStatusLabel = consented ? "동의함" : "동의하지 않음";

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

      {editable ? (
        <View style={styles.accountPolicyControl}>
          <ShoplyText variant="caption" color="textMuted" numberOfLines={1}>
            {saving ? "저장 중" : consentStatusLabel}
          </ShoplyText>
          <Switch
            accessibilityRole="switch"
            accessibilityLabel={`${title} 선택 동의`}
            accessibilityHint="켜면 개인화 추천에 동의하고, 끄면 동의를 철회합니다."
            accessibilityState={{ checked: consented, disabled: saving, busy: saving }}
            disabled={saving}
            onValueChange={onConsentChange}
            thumbColor="#FFFFFF"
            trackColor={{
              false: theme.semantic.color.borderStrong,
              true: theme.semantic.color.primary
            }}
            value={consented}
          />
        </View>
      ) : (
        <View
          accessible
          accessibilityLabel={`${title} 현재 ${consentStatusLabel}`}
          style={styles.accountPolicyStatus}
        >
          <ShoplyText variant="caption" color="textMuted" numberOfLines={1}>
            {consentStatusLabel}
          </ShoplyText>
        </View>
      )}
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
  accountPolicyControl: {
    alignItems: "flex-end",
    gap: 3,
    justifyContent: "center",
    minWidth: 72
  },
  accountPolicyList: {
    gap: 0
  },
  accountPolicyRow: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 12,
    minHeight: 92,
    paddingVertical: 16
  },
  accountPolicyStatus: {
    alignItems: "flex-end",
    justifyContent: "center",
    minWidth: 72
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
