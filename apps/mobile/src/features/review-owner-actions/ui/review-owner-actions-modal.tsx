import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackdropProps
} from "@gorhom/bottom-sheet";
import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { ChevronRight, Pencil, Trash2, X } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, Pressable, StyleSheet, View } from "react-native";
import { ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { reviewKeys, type ReviewSummary } from "@/entities/review";
import { deleteOwnedReview } from "../api/review-owner-actions";

interface ReviewOwnerActionsModalProps {
  review: ReviewSummary | null;
  visible: boolean;
  onClose: () => void;
  onEdit: (reviewId: string) => void;
  onDeleted: () => void;
}

export function ReviewOwnerActionsModal({
  review,
  visible,
  onClose,
  onEdit,
  onDeleted
}: ReviewOwnerActionsModalProps) {
  const theme = useShoplyTheme();
  const queryClient = useQueryClient();
  const sheetRef = useRef<BottomSheetModal>(null);
  const afterDismissRef = useRef<(() => void) | null>(null);
  const presentedRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const reviewId = review?.id;

  useEffect(() => {
    if (!visible || !review) return;
    setSubmitting(false);
  }, [review, visible]);

  useEffect(() => {
    if (visible && reviewId) {
      presentedRef.current = true;
      sheetRef.current?.present();
      return;
    }
    if (presentedRef.current) {
      sheetRef.current?.dismiss();
    }
  }, [reviewId, visible]);

  const dismissWith = useCallback((afterDismiss: () => void) => {
    afterDismissRef.current = afterDismiss;
    sheetRef.current?.dismiss();
  }, []);

  const close = useCallback(() => {
    if (submitting) return;
    dismissWith(onClose);
  }, [dismissWith, onClose, submitting]);

  useEffect(() => {
    if (!visible || !reviewId) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      close();
      return true;
    });
    return () => subscription.remove();
  }, [close, reviewId, visible]);

  const handleDismiss = useCallback(() => {
    presentedRef.current = false;
    const afterDismiss = afterDismissRef.current;
    afterDismissRef.current = null;
    if (afterDismiss) {
      afterDismiss();
      return;
    }
    onClose();
  }, [onClose]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        accessible={!submitting}
        accessibilityLabel="리뷰 관리 닫기"
        accessibilityHint="리뷰 관리 메뉴를 닫습니다"
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.52}
        pressBehavior={submitting ? "none" : "close"}
        style={styles.backdrop}
      />
    ),
    [submitting]
  );

  const invalidateReviewSurfaces = () => {
    void Promise.allSettled([
      queryClient.invalidateQueries({ queryKey: reviewKeys.all }),
      queryClient.invalidateQueries({ queryKey: reviewKeys.home() }),
      queryClient.invalidateQueries({ queryKey: reviewKeys.search() }),
      queryClient.invalidateQueries({ queryKey: ["profile", "reviews"] })
    ]);
  };

  const startEditing = () => {
    if (!review) return;
    void Haptics.selectionAsync();
    dismissWith(() => onEdit(review.id));
  };

  const confirmDelete = () => {
    if (!review || submitting) return;
    Alert.alert("리뷰를 삭제할까요?", "삭제한 리뷰는 다시 볼 수 없어요.", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: () => {
          setSubmitting(true);
          void deleteOwnedReview(review.id)
            .then(() => {
              queryClient.removeQueries({ queryKey: reviewKeys.detail(review.id) });
              invalidateReviewSurfaces();
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              setSubmitting(false);
              dismissWith(onDeleted);
            })
            .catch((error) => {
              setSubmitting(false);
              Alert.alert(
                "리뷰 삭제 실패",
                error instanceof Error ? error.message : "잠시 후 다시 시도해주세요."
              );
            });
        }
      }
    ]);
  };

  return (
    <BottomSheetModal
      ref={sheetRef}
      backdropComponent={renderBackdrop}
      backgroundStyle={[styles.sheetBackground, { backgroundColor: theme.semantic.color.surface }]}
      enablePanDownToClose={!submitting}
      handleComponent={null}
      onDismiss={handleDismiss}
      style={theme.semantic.shadow.overlay}
    >
      <BottomSheetView accessibilityViewIsModal style={styles.sheet}>
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <ShoplyText variant="titleMd">내 리뷰 관리</ShoplyText>
            <ShoplyText variant="caption" color="textMuted" numberOfLines={1}>
              {review?.productName}
            </ShoplyText>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="리뷰 관리 닫기"
            disabled={submitting}
            onPress={close}
            style={({ pressed }) => [styles.closeButton, { opacity: pressed ? 0.68 : 1 }]}
          >
            <X size={20} color={theme.semantic.color.text} />
          </Pressable>
        </View>

        <View style={styles.actionList}>
          <OwnerActionRow
            icon={<Pencil size={20} color={theme.semantic.color.text} />}
            label="수정"
            description="리뷰 내용, 구매금액과 광고·협찬 여부를 바꿔요."
            onPress={startEditing}
          />
          <OwnerActionRow
            destructive
            icon={<Trash2 size={20} color={theme.semantic.color.danger} />}
            label="삭제"
            description="이 리뷰를 내 피드와 상세에서 삭제해요."
            onPress={confirmDelete}
          />
        </View>
      </BottomSheetView>
    </BottomSheetModal>
  );
}

function OwnerActionRow({
  icon,
  label,
  description,
  destructive = false,
  onPress
}: {
  icon: React.ReactNode;
  label: string;
  description: string;
  destructive?: boolean;
  onPress: () => void;
}) {
  const theme = useShoplyTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionRow,
        { backgroundColor: pressed ? theme.semantic.color.surfaceMuted : "transparent" }
      ]}
    >
      <View style={styles.actionIcon}>{icon}</View>
      <View style={styles.actionCopy}>
        <ShoplyText
          variant="labelLg"
          style={destructive ? { color: theme.semantic.color.danger } : undefined}
        >
          {label}
        </ShoplyText>
        <ShoplyText variant="caption" color="textMuted">
          {description}
        </ShoplyText>
      </View>
      <ChevronRight
        size={19}
        color={destructive ? theme.semantic.color.danger : theme.semantic.color.textMuted}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    backgroundColor: "rgb(5, 5, 7)"
  },
  sheetBackground: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22
  },
  sheet: {
    padding: 18,
    paddingBottom: 34
  },
  header: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  headerCopy: {
    flex: 1,
    gap: 3,
    minWidth: 0
  },
  closeButton: {
    alignItems: "center",
    height: 44,
    justifyContent: "center",
    width: 44
  },
  actionList: {
    gap: 2,
    marginTop: 14
  },
  actionRow: {
    alignItems: "center",
    borderRadius: 14,
    flexDirection: "row",
    gap: 12,
    minHeight: 72,
    paddingHorizontal: 10,
    paddingVertical: 11
  },
  actionIcon: {
    alignItems: "center",
    height: 36,
    justifyContent: "center",
    width: 36
  },
  actionCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0
  }
});
