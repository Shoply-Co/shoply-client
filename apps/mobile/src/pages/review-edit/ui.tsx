import { router, useLocalSearchParams } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { useReviewDetail } from "@/entities/review";
import { ReviewOwnerEditForm, reviewCanBeEdited } from "@/features/review-owner-actions";
import { userFacingErrorMessage } from "@/shared/api/errors";

export function ReviewEditPage() {
  const theme = useShoplyTheme();
  const params = useLocalSearchParams<{ reviewId?: string | string[] }>();
  const reviewId = firstRouteParam(params.reviewId);
  const reviewQuery = useReviewDetail(reviewId);

  const close = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    if (reviewId) {
      router.replace({
        pathname: "/review/[reviewId]",
        params: { reviewId }
      });
      return;
    }
    router.replace("/(tabs)/my");
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.semantic.color.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.semantic.color.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="리뷰 수정에서 뒤로가기"
          hitSlop={8}
          onPress={close}
          style={({ pressed }) => [styles.headerButton, { opacity: pressed ? 0.6 : 1 }]}
        >
          <ChevronLeft size={24} color={theme.semantic.color.text} />
        </Pressable>
        <View pointerEvents="none" style={styles.headerTitle}>
          <ShoplyText variant="titleMd">리뷰 수정</ShoplyText>
        </View>
        <View style={styles.headerButton} />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.content}
      >
        {!reviewId ? (
          <EditState
            title="수정할 리뷰를 찾지 못했어요"
            description="리뷰 식별자가 전달되지 않았습니다."
            actionLabel="돌아가기"
            onAction={close}
          />
        ) : reviewQuery.isPending ? (
          <View style={styles.loadingState}>
            <ActivityIndicator color={theme.semantic.color.primary} />
            <ShoplyText color="textMuted">리뷰 내용을 불러오고 있어요.</ShoplyText>
          </View>
        ) : reviewQuery.isError || !reviewQuery.data ? (
          <EditState
            title="리뷰를 불러오지 못했어요"
            description={userFacingErrorMessage(reviewQuery.error, "잠시 후 다시 시도해주세요.")}
            actionLabel="다시 시도"
            onAction={() => void reviewQuery.refetch()}
            secondaryAction={close}
          />
        ) : !reviewCanBeEdited(reviewQuery.data) ? (
          <EditState
            title="현재는 수정할 수 없는 리뷰예요"
            description="숨김·반려·삭제 상태의 리뷰는 상세 화면에서 상태를 먼저 확인해주세요."
            actionLabel="돌아가기"
            onAction={close}
          />
        ) : (
          <ReviewOwnerEditForm review={reviewQuery.data} onCancel={close} onSaved={close} />
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function EditState({
  title,
  description,
  actionLabel,
  onAction,
  secondaryAction
}: {
  title: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  secondaryAction?: () => void;
}) {
  return (
    <View style={styles.state}>
      <ShoplyText variant="titleMd" align="center">
        {title}
      </ShoplyText>
      <ShoplyText color="textMuted" align="center">
        {description}
      </ShoplyText>
      <View style={styles.stateActions}>
        <Button label={actionLabel} onPress={onAction} style={styles.stateAction} />
        {secondaryAction ? (
          <Button
            label="돌아가기"
            variant="secondary"
            onPress={secondaryAction}
            style={styles.stateAction}
          />
        ) : null}
      </View>
    </View>
  );
}

function firstRouteParam(value?: string | string[]) {
  return Array.isArray(value) ? value[0] : value;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1
  },
  header: {
    alignItems: "center",
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    minHeight: 52,
    paddingHorizontal: 8,
    position: "relative"
  },
  headerButton: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44
  },
  headerTitle: {
    alignItems: "center",
    bottom: 0,
    justifyContent: "center",
    left: 52,
    position: "absolute",
    right: 52,
    top: 0
  },
  content: {
    flex: 1
  },
  loadingState: {
    alignItems: "center",
    flex: 1,
    gap: 12,
    justifyContent: "center",
    padding: 28
  },
  state: {
    alignItems: "center",
    flex: 1,
    gap: 10,
    justifyContent: "center",
    padding: 28
  },
  stateActions: {
    gap: 10,
    marginTop: 10,
    maxWidth: 320,
    width: "100%"
  },
  stateAction: {
    width: "100%"
  }
});
