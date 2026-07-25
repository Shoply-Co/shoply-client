import { Image as ExpoImage } from "expo-image";
import { ReactNode, useState } from "react";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { ChevronRight, X } from "lucide-react-native";
import {
  Alert,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View
} from "react-native";
import {
  Button,
  KeyboardAwareBottomSheet,
  ShoplyText,
  useShoplyTheme
} from "@shoply/design-system";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/app/providers/session-provider";
import { requestAccountSupport, useAccountOverview } from "@/entities/user";
import {
  ACCOUNT_DELETION_CONFIRMATION,
  deactivateAccount,
  deleteAccount,
  type AccountDeactivationDuration
} from "@/features/account-lifecycle";
import { ProfileAvatarFallback } from "@/shared/ui/profile-avatar-fallback";
import { useScrollResponsiveChrome } from "@/shared/ui/scroll-responsive-chrome";

type AccountMenuAction = "profile" | "support" | "deactivate" | "delete" | "logout";

interface AccountMenuItem {
  title: string;
  route?: string;
  action?: AccountMenuAction;
  tone?: "danger";
}

interface AccountMenuSection {
  title: string;
  items: AccountMenuItem[];
}

const accountMenuSections: AccountMenuSection[] = [
  {
    title: "내 설정",
    items: [
      {
        title: "공개 프로필",
        action: "profile"
      },
      {
        title: "매거진 설정",
        route: "/account/selections"
      },
      {
        title: "맞춤 필터 설정",
        route: "/account/filters"
      }
    ]
  },
  {
    title: "내 활동",
    items: [
      {
        title: "방문한 게시글",
        route: "/activity?type=viewed"
      },
      {
        title: "보관한 게시글",
        route: "/activity?type=saved"
      },
      {
        title: "좋아요한 게시글",
        route: "/activity?type=liked"
      },
      {
        title: "리워드 내역",
        route: "/rewards"
      },
      {
        title: "지급정보",
        route: "/payout/profile"
      }
    ]
  },
  {
    title: "안심 설정",
    items: [
      {
        title: "약관 및 개인정보 동의",
        route: "/policies/consents"
      },
      {
        title: "문의 및 계정 지원",
        action: "support"
      }
    ]
  },
  {
    title: "계정 관리",
    items: [
      {
        title: "계정 비활성화",
        action: "deactivate"
      },
      {
        title: "회원 탈퇴",
        action: "delete",
        tone: "danger"
      },
      {
        title: "로그아웃",
        action: "logout",
        tone: "danger"
      }
    ]
  }
];

const deactivationOptions: Array<{
  value: AccountDeactivationDuration;
  label: string;
  description: string;
}> = [
  { value: "7_days", label: "7일", description: "7일 동안 계정을 비활성화합니다." },
  { value: "15_days", label: "15일", description: "15일 동안 계정을 비활성화합니다." },
  { value: "30_days", label: "30일", description: "30일 동안 계정을 비활성화합니다." },
  { value: "permanent", label: "영구", description: "직접 해제하기 전까지 계정을 비활성화합니다." }
];

export function MyProfilePage() {
  const { user } = useSession();
  const accountQuery = useAccountOverview(Boolean(user));

  if (!user) {
    return (
      <MyProfileFrame>
        <View style={styles.empty}>
          <ShoplyText variant="bodyMd" color="textMuted" align="center">
            로그인 후 메뉴를 사용할 수 있어요.
          </ShoplyText>
          <Button label="로그인" size="lg" onPress={() => router.push("/login")} />
        </View>
      </MyProfileFrame>
    );
  }

  if (accountQuery.isPending || !accountQuery.data) {
    if (accountQuery.isError) {
      return (
        <MyProfileFrame>
          <AccountErrorPanel onRetry={() => void accountQuery.refetch()} />
        </MyProfileFrame>
      );
    }

    return (
      <MyProfileFrame>
        <AccountLoadingPanel />
      </MyProfileFrame>
    );
  }

  return <MyProfileAuthenticated account={accountQuery.data} />;
}

function MyProfileAuthenticated({
  account
}: {
  account: NonNullable<ReturnType<typeof useAccountOverview>["data"]>;
}) {
  const theme = useShoplyTheme();
  const { user, logout } = useSession();
  const publicProfileRoute = account.me.id;
  const [deactivationOpen, setDeactivationOpen] = useState(false);
  const [deactivationDuration, setDeactivationDuration] =
    useState<AccountDeactivationDuration>("7_days");
  const [deletionOpen, setDeletionOpen] = useState(false);
  const [deletionText, setDeletionText] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const openSupport = async () => {
    if (!user) {
      router.push("/login");
      return;
    }

    try {
      await requestAccountSupport({
        userId: user.id,
        targetId: account?.me.id ?? user.id
      });
      Alert.alert("문의 및 계정 지원", "요청을 접수했어요.");
    } catch (error) {
      Alert.alert(
        "요청 실패",
        error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
      );
    }
  };

  const submitDeactivation = async () => {
    if (!user) return;

    try {
      setSubmitting(true);
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
      const result = await deactivateAccount(deactivationDuration);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      setDeactivationOpen(false);
      await logout();
      Alert.alert("계정 비활성화 완료", deactivationCompleteMessage(result.deactivationEndsAt));
    } catch (error) {
      Alert.alert(
        "비활성화 실패",
        error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const submitDeletion = async () => {
    if (!user) return;
    const confirmation = deletionText.trim();

    if (confirmation !== ACCOUNT_DELETION_CONFIRMATION) {
      Alert.alert("입력 확인", `"${ACCOUNT_DELETION_CONFIRMATION}"를 정확히 입력해주세요.`);
      return;
    }

    try {
      setSubmitting(true);
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => undefined);
      await deleteAccount(confirmation);
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => undefined
      );
      setDeletionOpen(false);
      setDeletionText("");
      await logout();
      Alert.alert("회원 탈퇴 완료", "계정이 탈퇴 처리됐어요.");
    } catch (error) {
      Alert.alert(
        "탈퇴 실패",
        error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openMenuItem = (item: AccountMenuItem) => {
    if (item.route) {
      router.push(item.route as Parameters<typeof router.push>[0]);
      return;
    }

    switch (item.action) {
      case "profile":
        router.push({
          pathname: "/profile/[userId]",
          params: { userId: publicProfileRoute }
        });
        break;
      case "support":
        void openSupport();
        break;
      case "deactivate":
        setDeactivationOpen(true);
        break;
      case "delete":
        setDeletionOpen(true);
        break;
      case "logout":
        void logout();
        break;
    }
  };

  return (
    <>
      <MyProfileFrame>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="계정 정보 수정"
          onPress={() => router.push("/account/edit")}
          style={({ pressed }) => [
            styles.accountSummary,
            {
              backgroundColor: theme.semantic.color.surfaceMuted,
              borderColor: theme.semantic.color.border,
              opacity: pressed ? 0.72 : 1
            }
          ]}
        >
          <View style={[styles.profileAvatar, { backgroundColor: theme.semantic.color.surface }]}>
            {account.profile?.profileImageUrl ? (
              <ExpoImage
                source={{ uri: account.profile.profileImageUrl }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : (
              <ProfileAvatarFallback size={32} />
            )}
          </View>
          <View style={styles.accountSummaryCopy}>
            <ShoplyText variant="labelLg">계정 정보</ShoplyText>
          </View>
          <ChevronRight size={19} color={theme.semantic.color.textMuted} />
        </Pressable>

        {accountMenuSections.map((section) => (
          <MenuSection key={section.title} section={section} onPressItem={openMenuItem} />
        ))}
      </MyProfileFrame>
      <AccountDeactivationModal
        visible={deactivationOpen}
        selectedDuration={deactivationDuration}
        submitting={submitting}
        onClose={() => {
          if (!submitting) setDeactivationOpen(false);
        }}
        onSelect={setDeactivationDuration}
        onSubmit={() => void submitDeactivation()}
      />
      <AccountDeletionModal
        visible={deletionOpen}
        confirmationText={deletionText}
        submitting={submitting}
        onChangeConfirmation={setDeletionText}
        onClose={() => {
          if (!submitting) {
            setDeletionOpen(false);
            setDeletionText("");
          }
        }}
        onSubmit={() => void submitDeletion()}
      />
    </>
  );
}

function MyProfileFrame({ children }: { children: ReactNode }) {
  const theme = useShoplyTheme();
  const scrollMotion = useScrollResponsiveChrome();

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.semantic.color.background }}
      edges={["top"]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        onScroll={(event) => {
          scrollMotion?.reportScrollOffset(event.nativeEvent.contentOffset.y);
        }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <ShoplyText variant="displaySm">내 계정</ShoplyText>
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

function AccountLoadingPanel() {
  const theme = useShoplyTheme();
  return (
    <View style={styles.accountLoading} accessibilityLabel="계정 정보 불러오는 중">
      <ActivityIndicator color={theme.semantic.color.primary} />
    </View>
  );
}

function AccountErrorPanel({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.empty}>
      <ShoplyText variant="bodyMd" color="textMuted" align="center">
        계정 정보를 불러오지 못했어요.
      </ShoplyText>
      <Button label="다시 시도" variant="secondary" onPress={onRetry} />
    </View>
  );
}

function AccountDeactivationModal({
  visible,
  selectedDuration,
  submitting,
  onClose,
  onSelect,
  onSubmit
}: {
  visible: boolean;
  selectedDuration: AccountDeactivationDuration;
  submitting: boolean;
  onClose: () => void;
  onSelect: (duration: AccountDeactivationDuration) => void;
  onSubmit: () => void;
}) {
  const theme = useShoplyTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAwareBottomSheet
      visible={visible}
      animationType="slide"
      accessibilityLabel="계정 비활성화 닫기"
      onClose={onClose}
      backdropStyle={{ backgroundColor: theme.semantic.color.mediaScrimStrong }}
      contentStyle={[
        styles.modalPanel,
        {
          backgroundColor: theme.semantic.color.surfaceElevated,
          paddingBottom: Math.max(insets.bottom, 20)
        }
      ]}
    >
      <SheetHandle />
      <AccountActionSheetHeader
        title="잠시 쉬어갈까요?"
        body="선택한 기간 동안 로그인과 계정 활동을 멈춰둘 수 있어요."
        disabled={submitting}
        onClose={onClose}
      />

      <View style={[styles.sheetNotice, { backgroundColor: theme.semantic.color.surfaceMuted }]}>
        <ShoplyText variant="caption" color="textMuted" style={styles.noticeCopy}>
          기간이 끝나기 전에도 다시 로그인하면 계정을 재활성화할 수 있어요.
        </ShoplyText>
      </View>

      <View style={styles.optionList}>
        <ShoplyText variant="labelMd" color="textMuted" style={styles.fieldLabel}>
          쉬어갈 기간
        </ShoplyText>
        {deactivationOptions.map((option) => {
          const selected = option.value === selectedDuration;

          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={`${option.label}, ${option.description}`}
              accessibilityState={{ checked: selected }}
              disabled={submitting}
              onPress={() => {
                void Haptics.selectionAsync();
                onSelect(option.value);
              }}
              style={({ pressed }) => [
                styles.durationOption,
                {
                  backgroundColor: selected
                    ? theme.semantic.color.primarySoft
                    : theme.semantic.color.surfaceMuted,
                  borderColor: selected ? theme.semantic.color.primary : "transparent",
                  opacity: submitting ? 0.56 : pressed ? 0.72 : 1
                }
              ]}
            >
              <View
                style={[
                  styles.radioDot,
                  {
                    borderColor: selected
                      ? theme.semantic.color.primary
                      : theme.semantic.color.borderStrong
                  }
                ]}
              >
                {selected ? (
                  <View
                    style={[
                      styles.radioDotInner,
                      { backgroundColor: theme.semantic.color.primary }
                    ]}
                  />
                ) : null}
              </View>
              <View style={styles.optionCopy}>
                <ShoplyText variant="labelLg">{option.label}</ShoplyText>
                <ShoplyText variant="caption" color="textMuted">
                  {option.description}
                </ShoplyText>
              </View>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.modalActions}>
        <Button
          label="계속 이용하기"
          variant="tertiary"
          style={styles.modalActionButton}
          disabled={submitting}
          onPress={onClose}
        />
        <Button
          label="비활성화"
          variant="danger"
          style={styles.modalActionButton}
          loading={submitting}
          onPress={onSubmit}
        />
      </View>
    </KeyboardAwareBottomSheet>
  );
}

function AccountDeletionModal({
  visible,
  confirmationText,
  submitting,
  onChangeConfirmation,
  onClose,
  onSubmit
}: {
  visible: boolean;
  confirmationText: string;
  submitting: boolean;
  onChangeConfirmation: (value: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const theme = useShoplyTheme();
  const insets = useSafeAreaInsets();
  const [inputFocused, setInputFocused] = useState(false);
  const ready = confirmationText.trim() === ACCOUNT_DELETION_CONFIRMATION;

  return (
    <KeyboardAwareBottomSheet
      visible={visible}
      animationType="slide"
      accessibilityLabel="회원 탈퇴 닫기"
      onClose={onClose}
      backdropStyle={{ backgroundColor: theme.semantic.color.mediaScrimStrong }}
      contentStyle={[
        styles.modalPanel,
        {
          backgroundColor: theme.semantic.color.surfaceElevated,
          paddingBottom: Math.max(insets.bottom, 20)
        }
      ]}
    >
      <SheetHandle />
      <AccountActionSheetHeader
        title="회원 탈퇴"
        body="탈퇴 처리는 즉시 적용되며 현재 로그인 세션이 종료돼요. 작성한 콘텐츠는 운영 정책에 따라 처리돼요."
        disabled={submitting}
        onClose={onClose}
      />

      <View style={styles.confirmBlock}>
        <ShoplyText variant="labelMd">확인 문구</ShoplyText>
        <ShoplyText variant="bodyMd" color="textMuted">
          탈퇴하려면 “{ACCOUNT_DELETION_CONFIRMATION}”를 입력해주세요.
        </ShoplyText>
        <TextInput
          accessibilityLabel="회원 탈퇴 확인 문구"
          accessibilityHint={`“${ACCOUNT_DELETION_CONFIRMATION}”를 입력하세요.`}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!submitting}
          onBlur={() => setInputFocused(false)}
          onChangeText={onChangeConfirmation}
          onFocus={() => setInputFocused(true)}
          placeholder="확인 문구 입력"
          placeholderTextColor={theme.semantic.color.textMuted}
          returnKeyType="done"
          selectionColor={theme.semantic.color.primary}
          style={[
            styles.confirmInput,
            {
              backgroundColor: theme.component.input.background,
              borderColor: inputFocused
                ? theme.component.input.focusedBorder
                : theme.component.input.border,
              color: theme.semantic.color.text
            }
          ]}
          value={confirmationText}
        />
      </View>

      <View style={styles.modalActions}>
        <Button
          label="취소"
          variant="tertiary"
          style={styles.modalActionButton}
          disabled={submitting}
          onPress={onClose}
        />
        <Button
          label="회원 탈퇴"
          variant="danger"
          style={styles.modalActionButton}
          disabled={!ready}
          loading={submitting}
          onPress={onSubmit}
        />
      </View>
    </KeyboardAwareBottomSheet>
  );
}

function AccountActionSheetHeader({
  title,
  body,
  disabled,
  onClose
}: {
  title: string;
  body: string;
  disabled: boolean;
  onClose: () => void;
}) {
  const theme = useShoplyTheme();
  return (
    <View style={styles.sheetHeader}>
      <View style={styles.sheetHeaderCopy}>
        <ShoplyText variant="titleLg">{title}</ShoplyText>
        <ShoplyText variant="bodyMd" color="textMuted">
          {body}
        </ShoplyText>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="닫기"
        disabled={disabled}
        hitSlop={6}
        onPress={onClose}
        style={({ pressed }) => [
          styles.sheetCloseButton,
          {
            backgroundColor: theme.semantic.color.surfaceMuted,
            opacity: disabled ? 0.45 : pressed ? 0.62 : 1
          }
        ]}
      >
        <X size={19} color={theme.semantic.color.textMuted} />
      </Pressable>
    </View>
  );
}

function SheetHandle() {
  const theme = useShoplyTheme();
  return (
    <View style={styles.sheetHandleWrap}>
      <View style={[styles.sheetHandle, { backgroundColor: theme.semantic.color.borderStrong }]} />
    </View>
  );
}

function MenuSection({
  section,
  onPressItem
}: {
  section: AccountMenuSection;
  onPressItem: (item: AccountMenuItem) => void;
}) {
  return (
    <View style={styles.menuSection}>
      <View style={styles.sectionHeader}>
        <ShoplyText variant="labelMd" color="textMuted">
          {section.title}
        </ShoplyText>
      </View>
      <View style={styles.menuList}>
        {section.items.map((item, index) => (
          <MenuRow
            key={item.title}
            item={item}
            last={index === section.items.length - 1}
            onPress={() => onPressItem(item)}
          />
        ))}
      </View>
    </View>
  );
}

function MenuRow({
  item,
  last,
  onPress
}: {
  item: AccountMenuItem;
  last: boolean;
  onPress: () => void;
}) {
  const theme = useShoplyTheme();
  const textColor =
    item.tone === "danger" ? theme.semantic.color.dangerFill : theme.semantic.color.primary;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={item.title}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.menuRow,
        {
          backgroundColor: pressed ? theme.semantic.color.surfaceMuted : "transparent",
          borderBottomColor: last ? "transparent" : theme.semantic.color.border
        }
      ]}
    >
      <ShoplyText
        variant="labelLg"
        style={{
          color: item.tone === "danger" ? textColor : theme.semantic.color.text,
          flex: 1
        }}
      >
        {item.title}
      </ShoplyText>
      <ChevronRight
        size={18}
        color={item.tone === "danger" ? textColor : theme.semantic.color.textMuted}
      />
    </Pressable>
  );
}

function deactivationCompleteMessage(deactivationEndsAt?: string | null) {
  if (!deactivationEndsAt) return "계정이 영구 비활성화됐어요.";

  return `${new Date(deactivationEndsAt).toLocaleDateString("ko-KR")}까지 계정이 비활성화됐어요.`;
}

const styles = StyleSheet.create({
  accountSummary: {
    alignItems: "center",
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    overflow: "hidden",
    paddingHorizontal: 14,
    paddingVertical: 14
  },
  accountSummaryCopy: {
    flex: 1,
    gap: 2
  },
  content: {
    flexGrow: 1,
    gap: 24,
    padding: 18,
    paddingBottom: 122
  },
  accountLoading: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 280
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingBottom: 6,
    paddingTop: 8
  },
  menuList: {
    overflow: "hidden"
  },
  menuRow: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    minHeight: 54,
    paddingHorizontal: 4,
    paddingVertical: 12
  },
  menuSection: {
    gap: 6
  },
  profileAvatar: {
    alignItems: "center",
    borderRadius: 999,
    height: 54,
    justifyContent: "center",
    overflow: "hidden",
    width: 54
  },
  confirmBlock: {
    gap: 8
  },
  confirmInput: {
    borderRadius: 12,
    borderWidth: 1,
    fontSize: 16,
    fontWeight: "500",
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  durationOption: {
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: 11
  },
  empty: {
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 24,
    paddingVertical: 64
  },
  modalActionButton: {
    flex: 1
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    paddingTop: 2
  },
  modalPanel: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 18,
    maxHeight: "94%",
    paddingHorizontal: 20,
    paddingTop: 0
  },
  noticeCopy: {
    flex: 1
  },
  optionCopy: {
    flex: 1,
    gap: 4
  },
  optionList: {
    gap: 8
  },
  fieldLabel: {
    paddingHorizontal: 4
  },
  radioDot: {
    alignItems: "center",
    borderRadius: 10,
    borderWidth: 2,
    height: 20,
    justifyContent: "center",
    width: 20
  },
  radioDotInner: {
    borderRadius: 5,
    height: 10,
    width: 10
  },
  sectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    minHeight: 24,
    paddingHorizontal: 4
  },
  sheetCloseButton: {
    alignItems: "center",
    borderRadius: 999,
    height: 44,
    justifyContent: "center",
    width: 44
  },
  sheetHandle: {
    borderRadius: 2,
    height: 4,
    width: 38
  },
  sheetHandleWrap: {
    alignItems: "center",
    height: 22,
    justifyContent: "center"
  },
  sheetHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12
  },
  sheetHeaderCopy: {
    flex: 1,
    gap: 3,
    paddingTop: 2
  },
  sheetNotice: {
    alignItems: "center",
    borderRadius: 14,
    flexDirection: "row",
    gap: 11,
    padding: 12
  }
});
