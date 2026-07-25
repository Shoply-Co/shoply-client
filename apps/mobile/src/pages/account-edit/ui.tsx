import { Image as ExpoImage } from "expo-image";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { ReactNode, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View
} from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { Button, ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { useSession } from "@/app/providers/session-provider";
import {
  AccountOverviewSuspenseBoundary,
  accountOverviewQueryKey,
  isValidProfileNickname,
  isNicknameConflictError,
  NICKNAME_CONFLICT_MESSAGE,
  normalizeProfileNickname,
  updateMyProfile,
  userKeys,
  useSuspenseAccountOverview
} from "@/entities/user";
import { reviewKeys } from "@/entities/review";
import { uploadProfileImage, type ProfileImageUploadInput } from "@/features/profile-image-upload";
import { goBackOrReplace } from "@/shared/lib/navigation";
import { AdaptiveStickyHeader } from "@/shared/ui/adaptive-sticky-header";
import { ProfileAvatarFallback } from "@/shared/ui/profile-avatar-fallback";
import { TextBackButton } from "@/shared/ui/text-back-button";

export function AccountEditPage() {
  const { user } = useSession();

  return (
    <AccountEditFrame>
      {!user ? (
        <StatePanel
          title="로그인이 필요해요"
          body="로그인 후 계정정보를 수정할 수 있습니다."
          actionLabel="로그인"
          onAction={() => router.push("/login")}
        />
      ) : (
        <AccountOverviewSuspenseBoundary
          fallback={<LoadingPanel />}
          errorFallback={(retry) => (
            <StatePanel
              title="계정정보를 불러오지 못했어요"
              body="잠시 후 다시 시도해주세요."
              actionLabel="다시 시도"
              onAction={retry}
            />
          )}
        >
          <AccountEditForm />
        </AccountOverviewSuspenseBoundary>
      )}
    </AccountEditFrame>
  );
}

function AccountEditForm() {
  const theme = useShoplyTheme();
  const queryClient = useQueryClient();
  const { user } = useSession();
  const { data: account } = useSuspenseAccountOverview();
  const [nickname, setNickname] = useState(() => account.profile?.nickname ?? "");
  const [profileImageUrl, setProfileImageUrl] = useState(
    () => account.profile?.profileImageUrl ?? ""
  );
  const [selectedImage, setSelectedImage] = useState<ProfileImageUploadInput | null>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const [nicknameConflict, setNicknameConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const normalizedNickname = normalizeProfileNickname(nickname);
  const nicknameLengthReady = isValidProfileNickname(nickname);
  const nicknameReady = nicknameLengthReady && !nicknameConflict;

  const pickProfileImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("사진 접근 권한 필요", "프로필 이미지를 선택하려면 사진 접근 권한이 필요합니다.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.9
    });

    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset?.uri) return;

    setSelectedImage({
      file: asset.file ?? null,
      uri: asset.uri,
      fileName: asset.fileName,
      mimeType: asset.mimeType
    });
    setProfileImageUrl(asset.uri);
    void Haptics.selectionAsync();
  };

  const removeProfileImage = () => {
    Alert.alert("프로필 이미지 삭제", "저장하면 현재 프로필 이미지가 삭제됩니다.", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: () => {
          setSelectedImage(null);
          setProfileImageUrl("");
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }
      }
    ]);
  };

  const saveProfile = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (nicknameConflict) {
      Alert.alert("닉네임 중복", NICKNAME_CONFLICT_MESSAGE);
      return;
    }
    if (!nicknameLengthReady) {
      Alert.alert("닉네임 확인", "닉네임은 2~30자로 입력해주세요.");
      return;
    }

    setSaving(true);
    try {
      const uploadedImage = selectedImage ? await uploadProfileImage(selectedImage) : null;
      if (selectedImage && !uploadedImage?.publicUrl) {
        throw new Error("프로필 이미지 업로드 주소를 받지 못했어요.");
      }
      const updatedProfile = await updateMyProfile({
        nickname: normalizedNickname,
        profileImageUrl: uploadedImage?.publicUrl ?? (profileImageUrl.trim() || null)
      });
      queryClient.setQueryData(accountOverviewQueryKey, (current: unknown) => {
        if (!current || typeof current !== "object") return current;
        return { ...current, profile: updatedProfile };
      });
      await queryClient.invalidateQueries({ queryKey: accountOverviewQueryKey });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: userKeys.publicProfile(user.id) }),
        queryClient.invalidateQueries({ queryKey: reviewKeys.profile(user.id) }),
        queryClient.invalidateQueries({ queryKey: reviewKeys.home() }),
        queryClient.invalidateQueries({ queryKey: reviewKeys.search() })
      ]);
      Alert.alert("저장 완료", "계정정보가 저장됐어요.");
      goBackOrReplace();
    } catch (error) {
      if (isNicknameConflictError(error)) {
        setNicknameConflict(true);
        Alert.alert("닉네임 중복", NICKNAME_CONFLICT_MESSAGE);
      } else {
        Alert.alert(
          "저장 실패",
          error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <View style={styles.profileLead}>
        <View style={styles.profileLeadCopy}>
          <ShoplyText variant="titleMd">보이는 프로필</ShoplyText>
          <ShoplyText variant="caption" color="textMuted">
            닉네임과 사진은 리뷰와 공개 프로필에 함께 표시돼요.
          </ShoplyText>
        </View>
      </View>

      <View style={styles.avatarSection}>
        <View style={[styles.avatarStage, { backgroundColor: theme.semantic.color.primarySoft }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={profileImageUrl ? "프로필 이미지 변경" : "프로필 이미지 선택"}
            disabled={saving}
            onPress={pickProfileImage}
            style={({ pressed }) => [
              styles.avatarButton,
              {
                backgroundColor: theme.semantic.color.surface,
                borderColor: theme.semantic.color.border,
                opacity: pressed ? 0.86 : 1,
                transform: [{ scale: pressed ? 0.985 : 1 }]
              }
            ]}
          >
            {profileImageUrl ? (
              <ExpoImage
                source={{ uri: profileImageUrl }}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : (
              <ProfileAvatarFallback size={40} />
            )}
          </Pressable>
        </View>
        <View style={styles.avatarActions}>
          <Button
            label={profileImageUrl ? "프로필 이미지 변경" : "프로필 이미지 등록"}
            size="sm"
            variant="secondary"
            disabled={saving}
            onPress={pickProfileImage}
          />
          {profileImageUrl ? (
            <Button
              label="프로필 이미지 삭제"
              size="sm"
              variant="danger"
              disabled={saving}
              onPress={removeProfileImage}
            />
          ) : null}
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <View style={styles.fieldHeader}>
          <ShoplyText variant="labelMd">닉네임</ShoplyText>
          <ShoplyText variant="caption" color="textMuted">
            {nickname.length}/30
          </ShoplyText>
        </View>
        <TextInput
          accessibilityLabel="닉네임"
          value={nickname}
          onChangeText={(value) => {
            setNickname(value);
            setNicknameConflict(false);
          }}
          onBlur={() => setInputFocused(false)}
          onFocus={() => setInputFocused(true)}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={30}
          placeholder="2~30자로 입력해주세요"
          placeholderTextColor={theme.component.input.placeholder}
          selectionColor={theme.semantic.color.primary}
          style={[
            styles.input,
            {
              backgroundColor: theme.component.input.background,
              borderColor: nicknameConflict
                ? theme.semantic.color.dangerFill
                : inputFocused
                  ? theme.component.input.focusedBorder
                  : theme.component.input.border,
              color: theme.component.input.text
            }
          ]}
        />
        <ShoplyText
          variant="caption"
          color={
            nicknameConflict || (nickname.length > 0 && !nicknameLengthReady)
              ? "danger"
              : "textMuted"
          }
        >
          {nicknameConflict
            ? NICKNAME_CONFLICT_MESSAGE
            : nickname.length > 0 && !nicknameLengthReady
              ? "닉네임은 2~30자여야 해요."
              : "닉네임은 계정마다 하나만 사용할 수 있어요."}
        </ShoplyText>
      </View>

      <Button
        label="변경사항 저장"
        size="lg"
        loading={saving}
        disabled={!nicknameReady || saving}
        onPress={saveProfile}
      />
    </>
  );
}

function AccountEditFrame({ children }: { children: ReactNode }) {
  const theme = useShoplyTheme();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  return (
    <View style={{ flex: 1, backgroundColor: theme.semantic.color.background }}>
      <AdaptiveStickyHeader includeTopInset scrollY={scrollY} style={styles.stickyHeader}>
        <View style={styles.topBar}>
          <TextBackButton />
          <ShoplyText variant="titleLg">계정정보</ShoplyText>
        </View>
      </AdaptiveStickyHeader>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Animated.ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </Animated.ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function LoadingPanel() {
  const theme = useShoplyTheme();
  return (
    <View style={styles.loadingPanel} accessibilityLabel="계정 정보 불러오는 중">
      <ActivityIndicator color={theme.semantic.color.primary} />
    </View>
  );
}

function StatePanel({
  title,
  body,
  actionLabel,
  onAction
}: {
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const theme = useShoplyTheme();
  return (
    <View style={[styles.statePanel, { backgroundColor: theme.semantic.color.surfaceMuted }]}>
      <ShoplyText variant="titleMd" align="center">
        {title}
      </ShoplyText>
      <ShoplyText variant="bodyMd" color="textMuted" align="center">
        {body}
      </ShoplyText>
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="secondary" onPress={onAction} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  avatarButton: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    height: 112,
    justifyContent: "center",
    overflow: "hidden",
    width: 112
  },
  avatarStage: {
    alignItems: "center",
    borderRadius: 22,
    height: 144,
    justifyContent: "center",
    width: 144
  },
  avatarActions: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "center"
  },
  avatarSection: {
    alignItems: "center",
    gap: 10,
    paddingVertical: 14
  },
  loadingPanel: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: 220
  },
  content: {
    flexGrow: 1,
    gap: 20,
    padding: 16,
    paddingBottom: 40
  },
  fieldGroup: {
    gap: 8
  },
  fieldHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    fontSize: 16,
    minHeight: 56,
    paddingHorizontal: 14
  },
  profileLead: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingBottom: 2
  },
  profileLeadCopy: {
    flex: 1,
    gap: 2
  },
  statePanel: {
    alignItems: "center",
    borderRadius: 8,
    gap: 10,
    padding: 18
  },
  topBar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6
  },
  stickyHeader: {
    paddingHorizontal: 8,
    paddingVertical: 4
  }
});
