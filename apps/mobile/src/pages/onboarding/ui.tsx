import { Image as ExpoImage } from "expo-image";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { Redirect, router } from "expo-router";
import { Plus } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { useSession } from "@/app/providers/session-provider";
import {
  accountOverviewQueryKey,
  isValidProfileNickname,
  isNicknameConflictError,
  myProfileQueryKey,
  NICKNAME_CONFLICT_MESSAGE,
  normalizeProfileNickname,
  useMyProfile
} from "@/entities/user";
import { saveOnboarding } from "@/features/onboarding-update";
import { uploadProfileImage, type ProfileImageUploadInput } from "@/features/profile-image-upload";
import { userFacingErrorMessage } from "@/shared/api/errors";
import { queryClient } from "@/shared/api/query-client";
import { ProfileAvatarFallback } from "@/shared/ui/profile-avatar-fallback";

export function OnboardingPage() {
  const theme = useShoplyTheme();
  const { user, hasRequiredConsents, onboardingCompleted, markOnboardingCompleted } = useSession();
  const { data: profile } = useMyProfile(
    Boolean(user) && hasRequiredConsents && !onboardingCompleted
  );
  const [nickname, setNickname] = useState("");
  const [profileImageUrl, setProfileImageUrl] = useState("");
  const [selectedImage, setSelectedImage] = useState<ProfileImageUploadInput | null>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const [nicknameConflict, setNicknameConflict] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const profileHydratedRef = useRef(false);
  const nicknameEditedRef = useRef(false);
  const profileImageEditedRef = useRef(false);
  const normalizedNickname = normalizeProfileNickname(nickname);
  const nicknameLengthReady = isValidProfileNickname(nickname);
  const nicknameReady = nicknameLengthReady && !nicknameConflict;

  useEffect(() => {
    if (!profile || profileHydratedRef.current) return;
    profileHydratedRef.current = true;

    if (!nicknameEditedRef.current) setNickname(profile.nickname ?? "");
    if (!profileImageEditedRef.current) setProfileImageUrl(profile.profileImageUrl ?? "");
  }, [profile]);

  const pickProfileImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert("사진 접근 권한 필요", "프로필 사진을 선택하려면 사진 접근 권한이 필요해요.");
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
    profileImageEditedRef.current = true;
    setProfileImageUrl(asset.uri);
    void Haptics.selectionAsync();
  };

  const complete = async () => {
    if (!hasRequiredConsents) return;
    if (nicknameConflict) {
      Alert.alert("닉네임 중복", NICKNAME_CONFLICT_MESSAGE);
      return;
    }
    if (!nicknameLengthReady) {
      Alert.alert("닉네임 확인", "2~30자 닉네임을 입력해주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const uploadedImage = selectedImage ? await uploadProfileImage(selectedImage) : null;
      const savedProfileImageUrl = uploadedImage?.publicUrl ?? (profileImageUrl || null);
      await saveOnboarding({
        nickname: normalizedNickname,
        profileImageUrl: savedProfileImageUrl
      });

      queryClient.setQueryData(myProfileQueryKey, (current: typeof profile) =>
        current
          ? {
              ...current,
              nickname: normalizedNickname,
              profileImageUrl: savedProfileImageUrl
            }
          : current
      );
      void queryClient.invalidateQueries({ queryKey: accountOverviewQueryKey });
      markOnboardingCompleted();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.replace("/(tabs)/home");
    } catch (error) {
      if (isNicknameConflictError(error)) {
        setNicknameConflict(true);
        Alert.alert("닉네임 중복", NICKNAME_CONFLICT_MESSAGE);
      } else {
        Alert.alert("저장 실패", userFacingErrorMessage(error, "잠시 후 다시 시도해주세요."));
      }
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
          <ShoplyText variant="bodyMd" color="textMuted" align="center">
            로그인한 뒤 프로필을 설정할 수 있어요.
          </ShoplyText>
          <Button label="로그인으로 이동" size="lg" onPress={() => router.replace("/login")} />
        </View>
      </SafeAreaView>
    );
  }

  if (!hasRequiredConsents) return <Redirect href="/policies/consents" />;
  if (onboardingCompleted) return <Redirect href="/(tabs)/home" />;

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.semantic.color.background }}
      edges={["top", "bottom"]}
    >
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.select({ ios: "padding", android: undefined })}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <ShoplyText variant="displaySm">내 Shoply를 완성해요</ShoplyText>
              <ShoplyText variant="bodyMd" color="textMuted">
                리뷰에 보일 닉네임과 사진을 정해주세요. 나중에 언제든 바꿀 수 있어요.
              </ShoplyText>
            </View>
          </View>

          <View style={styles.photoSection}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="프로필 사진 선택"
              onPress={pickProfileImage}
              style={({ pressed }) => [
                styles.photoAction,
                { opacity: pressed ? 0.72 : 1, transform: [{ scale: pressed ? 0.985 : 1 }] }
              ]}
            >
              <View
                style={[styles.avatarStage, { backgroundColor: theme.semantic.color.primarySoft }]}
              >
                <View
                  style={[
                    styles.avatarButton,
                    {
                      backgroundColor: theme.semantic.color.surface,
                      borderColor: theme.semantic.color.border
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
                    <ProfileAvatarFallback size={36} />
                  )}
                </View>
                <View
                  style={[styles.photoAddBadge, { backgroundColor: theme.semantic.color.primary }]}
                >
                  <Plus size={16} strokeWidth={2.4} color={theme.semantic.color.textInverse} />
                </View>
              </View>
              <View style={styles.photoCopy}>
                <ShoplyText variant="labelMd">
                  {profileImageUrl ? "프로필 사진 변경" : "프로필 사진 추가"}
                </ShoplyText>
                <ShoplyText variant="caption" color="textMuted">
                  선택 사항
                </ShoplyText>
              </View>
            </Pressable>
          </View>

          <View style={styles.form}>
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
                nicknameEditedRef.current = true;
                setNickname(value);
                setNicknameConflict(false);
              }}
              onFocus={() => setInputFocused(true)}
              onBlur={() => setInputFocused(false)}
              onSubmitEditing={() => {
                if (nicknameReady && !submitting) void complete();
              }}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={30}
              returnKeyType="done"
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
        </ScrollView>

        <View
          style={[
            styles.actions,
            {
              backgroundColor: theme.semantic.color.background,
              borderTopColor: theme.semantic.color.border
            }
          ]}
        >
          <Button
            label="Shoply 시작하기"
            size="lg"
            loading={submitting}
            disabled={!hasRequiredConsents || !nicknameReady || submitting}
            onPress={() => {
              void complete();
            }}
            style={styles.primaryAction}
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  actions: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingBottom: 8,
    paddingHorizontal: 20,
    paddingTop: 12
  },
  avatarButton: {
    alignItems: "center",
    borderRadius: 999,
    borderWidth: 1,
    height: 92,
    justifyContent: "center",
    overflow: "hidden",
    width: 92
  },
  avatarStage: {
    alignItems: "center",
    borderRadius: 22,
    height: 124,
    justifyContent: "center",
    width: 124
  },
  centerPanel: {
    alignItems: "center",
    flex: 1,
    gap: 12,
    justifyContent: "center",
    padding: 24
  },
  content: {
    flexGrow: 1,
    gap: 30,
    paddingBottom: 28,
    paddingHorizontal: 20,
    paddingTop: 20
  },
  fieldHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  form: {
    gap: 9
  },
  header: {
    gap: 18,
    maxWidth: 360
  },
  headerCopy: {
    gap: 7
  },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    fontSize: 16,
    fontWeight: "500",
    minHeight: 58,
    paddingHorizontal: 16
  },
  keyboardView: {
    flex: 1
  },
  photoAction: {
    alignItems: "center",
    alignSelf: "center",
    gap: 10
  },
  photoAddBadge: {
    alignItems: "center",
    borderRadius: 10,
    bottom: 8,
    height: 30,
    justifyContent: "center",
    position: "absolute",
    right: 8,
    width: 30
  },
  photoCopy: {
    alignItems: "center",
    gap: 3
  },
  photoSection: {
    paddingVertical: 2
  },
  primaryAction: {
    width: "100%"
  }
});
