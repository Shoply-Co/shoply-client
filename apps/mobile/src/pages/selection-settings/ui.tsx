import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { ReactNode, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View
} from "react-native";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { useSession } from "@/app/providers/session-provider";
import { AccountOverviewSuspenseBoundary, useSuspenseAccountOverview } from "@/entities/user";
import { useSelectionVisibilitySettings } from "@/features/selection-visibility-settings";
import { AdaptiveStickyHeader } from "@/shared/ui/adaptive-sticky-header";
import { TextBackButton } from "@/shared/ui/text-back-button";
import type { SelectionVisibilitySettings } from "@/shared/api/generated/shoply";

const rows: Array<{
  key: keyof SelectionVisibilitySettings;
  title: string;
  body: string;
}> = [
  { key: "weekly", title: "주간 매거진", body: "이번 주 활동으로 만든 매거진을 프로필에 보여요." },
  { key: "monthly", title: "월간 매거진", body: "이번 달 취향을 정리한 매거진을 프로필에 보여요." },
  { key: "editions", title: "에디션", body: "직접 만든 에디션을 프로필에 보여요." }
];

const defaultSettings: SelectionVisibilitySettings = {
  weekly: true,
  monthly: true,
  editions: true
};

export function SelectionSettingsPage() {
  const { user } = useSession();
  if (!user) {
    return (
      <SettingsFrame>
        <View style={styles.state}>
          <ShoplyText color="textMuted">로그인 후 매거진 설정을 변경할 수 있어요.</ShoplyText>
          <Pressable accessibilityRole="button" onPress={() => router.push("/login")}>
            <ShoplyText variant="labelLg" color="primary">
              로그인
            </ShoplyText>
          </Pressable>
        </View>
      </SettingsFrame>
    );
  }

  return (
    <AccountOverviewSuspenseBoundary
      fallback={
        <SettingsFrame>
          <View style={styles.state} accessibilityLabel="매거진 설정 불러오는 중">
            <ActivityIndicator />
          </View>
        </SettingsFrame>
      }
      errorFallback={(retry) => (
        <SettingsFrame>
          <View style={styles.state}>
            <ShoplyText color="textMuted">매거진 설정을 불러오지 못했어요.</ShoplyText>
            <Pressable accessibilityRole="button" onPress={retry}>
              <ShoplyText variant="labelLg" color="primary">
                다시 시도
              </ShoplyText>
            </Pressable>
          </View>
        </SettingsFrame>
      )}
    >
      <SelectionSettingsForm />
    </AccountOverviewSuspenseBoundary>
  );
}

function SelectionSettingsForm() {
  const theme = useShoplyTheme();
  const { user } = useSession();
  const { data: account } = useSuspenseAccountOverview();
  const [settings, setSettings] = useState<SelectionVisibilitySettings>(
    () => account.profile?.selectionVisibility ?? defaultSettings
  );
  const update = useSelectionVisibilitySettings(user?.id);
  const allHidden = !settings.weekly && !settings.monthly && !settings.editions;

  const toggle = async (key: keyof SelectionVisibilitySettings) => {
    const previous = settings;
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    void Haptics.selectionAsync();
    try {
      await update.mutateAsync(next);
    } catch (error) {
      setSettings(previous);
      Alert.alert(
        "설정을 저장하지 못했어요",
        error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
      );
    }
  };

  return (
    <SettingsFrame>
      <View style={styles.intro}>
        <ShoplyText variant="caption" color="primary" style={styles.pageEyebrow}>
          MAGAZINE 03
        </ShoplyText>
        <ShoplyText variant="titleMd">프로필에 보일 매거진</ShoplyText>
        <ShoplyText variant="bodyMd" color="textMuted">
          개별 매거진의 “나만 보기” 설정이 우선 적용됩니다.
        </ShoplyText>
      </View>
      <View style={styles.rows}>
        {rows.map((row) => (
          <View
            key={row.key}
            style={[styles.row, { borderBottomColor: theme.semantic.color.border }]}
          >
            <View style={styles.rowCopy}>
              <ShoplyText variant="labelLg">{row.title}</ShoplyText>
              <ShoplyText variant="caption" color="textMuted">
                {row.body}
              </ShoplyText>
            </View>
            <Switch
              accessibilityLabel={`${row.title} 프로필에 보이기`}
              accessibilityState={{ checked: settings[row.key], disabled: update.isPending }}
              disabled={update.isPending}
              onValueChange={() => void toggle(row.key)}
              thumbColor="#FFFFFF"
              trackColor={{
                false: theme.semantic.color.borderStrong,
                true: theme.semantic.color.primary
              }}
              value={settings[row.key]}
            />
          </View>
        ))}
      </View>
      {allHidden ? (
        <View
          style={[
            styles.notice,
            {
              backgroundColor: theme.semantic.color.surfaceMuted,
              borderLeftColor: theme.semantic.color.primary
            }
          ]}
        >
          <ShoplyText variant="labelMd">프로필에서 매거진 탭이 숨겨집니다.</ShoplyText>
          <ShoplyText variant="caption" color="textMuted">
            내 매거진 화면에서는 계속 확인하고 다시 켤 수 있어요.
          </ShoplyText>
        </View>
      ) : null}
    </SettingsFrame>
  );
}

function SettingsFrame({ children }: { children: ReactNode }) {
  const theme = useShoplyTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.semantic.color.background }}>
      <AdaptiveStickyHeader includeTopInset>
        <View style={styles.header}>
          <TextBackButton />
          <ShoplyText variant="titleLg">매거진 설정</ShoplyText>
        </View>
      </AdaptiveStickyHeader>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, gap: 24, padding: 18, paddingBottom: 48 },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    minHeight: 56,
    paddingHorizontal: 8
  },
  intro: { gap: 7 },
  notice: { borderLeftWidth: 4, borderRadius: 12, gap: 5, padding: 14 },
  pageEyebrow: { letterSpacing: 1 },
  row: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 16,
    minHeight: 82,
    paddingVertical: 12
  },
  rowCopy: { flex: 1, gap: 4 },
  rows: { gap: 0 },
  state: { alignItems: "center", flex: 1, gap: 14, justifyContent: "center", minHeight: 320 }
});
