import { useQueryClient } from "@tanstack/react-query";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { Button, Chip, ShoplyText, useShoplyTheme } from "@shoply/design-system";
import { reviewKeys, type ReviewSummary } from "@/entities/review";
import { userFacingErrorMessage } from "@/shared/api/errors";
import { updateOwnedReview } from "../api/review-owner-actions";
import {
  applyReviewOwnerEditValues,
  buildReviewOwnerUpdateRequest,
  ownerEditValuesFromReview,
  type ReviewOwnerEditDisclosure,
  type ReviewOwnerEditValues
} from "../model/review-owner-actions";

interface ReviewOwnerEditFormProps {
  review: ReviewSummary;
  onCancel: () => void;
  onSaved: () => void;
}

const disclosureOptions: Array<{ label: string; value: ReviewOwnerEditDisclosure }> = [
  { label: "해당 없음", value: "none" },
  { label: "직접 구매", value: "direct_purchase" },
  { label: "제휴 링크", value: "affiliate" },
  { label: "협찬·광고", value: "sponsored" },
  { label: "제품 제공", value: "provided" }
];

export function ReviewOwnerEditForm({ review, onCancel, onSaved }: ReviewOwnerEditFormProps) {
  const theme = useShoplyTheme();
  const queryClient = useQueryClient();
  const [values, setValues] = useState<ReviewOwnerEditValues>(() =>
    ownerEditValuesFromReview(review)
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setValues(ownerEditValuesFromReview(review));
  }, [review.id]);

  const save = async () => {
    if (submitting) return;

    let input;
    let cachedReview;
    try {
      input = buildReviewOwnerUpdateRequest(values);
      cachedReview = applyReviewOwnerEditValues(review, values);
    } catch (error) {
      Alert.alert(
        "입력 내용을 확인해주세요",
        error instanceof Error ? error.message : "리뷰 내용을 다시 확인해주세요."
      );
      return;
    }

    setSubmitting(true);
    try {
      await updateOwnedReview(review.id, input);
      queryClient.setQueryData(reviewKeys.detail(review.id), cachedReview);
      revalidateReviewSurfaces(queryClient, review.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onSaved();
    } catch (error) {
      Alert.alert("리뷰 수정 실패", userFacingErrorMessage(error, "잠시 후 다시 시도해주세요."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={[
            styles.reviewSummary,
            {
              backgroundColor: theme.semantic.color.surfaceMuted,
              borderColor: theme.semantic.color.border
            }
          ]}
        >
          <ShoplyText variant="labelLg" numberOfLines={1}>
            {review.productName}
          </ShoplyText>
          <ShoplyText variant="caption" color="textMuted" numberOfLines={1}>
            {[review.brandName, review.category].filter(Boolean).join(" · ")}
          </ShoplyText>
        </View>

        <View style={styles.field}>
          <ShoplyText variant="labelMd">리뷰 내용</ShoplyText>
          <TextInput
            accessibilityLabel="리뷰 내용"
            multiline
            maxLength={20_000}
            value={values.body}
            onChangeText={(body) => setValues((current) => ({ ...current, body }))}
            placeholder="상품을 사용한 경험을 적어주세요."
            placeholderTextColor={theme.semantic.color.textMuted}
            style={[
              styles.bodyInput,
              {
                backgroundColor: theme.semantic.color.surface,
                borderColor: theme.semantic.color.border,
                color: theme.semantic.color.text
              }
            ]}
          />
        </View>

        <View style={styles.field}>
          <ShoplyText variant="labelMd">구매금액</ShoplyText>
          <TextInput
            accessibilityLabel="구매금액"
            keyboardType="number-pad"
            value={values.purchasePrice}
            onChangeText={(purchasePrice) =>
              setValues((current) => ({
                ...current,
                purchasePrice: purchasePrice.replace(/[^\d]/g, "")
              }))
            }
            placeholder="예: 39900"
            placeholderTextColor={theme.semantic.color.textMuted}
            style={[
              styles.priceInput,
              {
                backgroundColor: theme.semantic.color.surface,
                borderColor: theme.semantic.color.border,
                color: theme.semantic.color.text
              }
            ]}
          />
        </View>

        <View style={styles.field}>
          <ShoplyText variant="labelMd">광고·협찬 여부</ShoplyText>
          <View style={styles.disclosureOptions}>
            {disclosureOptions.map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={values.disclosureState === option.value}
                onPress={() =>
                  setValues((current) => ({
                    ...current,
                    disclosureState: option.value
                  }))
                }
              />
            ))}
          </View>
          <ShoplyText variant="caption" color="textMuted">
            선택한 표기는 수정한 리뷰에도 명확하게 표시돼요.
          </ShoplyText>
        </View>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            backgroundColor: theme.semantic.color.background,
            borderTopColor: theme.semantic.color.border
          }
        ]}
      >
        <Button
          label="취소"
          variant="secondary"
          disabled={submitting}
          onPress={onCancel}
          style={styles.footerButton}
        />
        <Button
          label="저장"
          loading={submitting}
          onPress={() => void save()}
          style={styles.footerButton}
        />
      </View>
    </View>
  );
}

function revalidateReviewSurfaces(
  queryClient: ReturnType<typeof useQueryClient>,
  reviewId: string
) {
  void Promise.allSettled([
    queryClient.invalidateQueries({ queryKey: reviewKeys.detail(reviewId) }),
    queryClient.invalidateQueries({ queryKey: reviewKeys.all }),
    queryClient.invalidateQueries({ queryKey: reviewKeys.home() }),
    queryClient.invalidateQueries({ queryKey: reviewKeys.search() }),
    queryClient.invalidateQueries({ queryKey: ["profile", "reviews"] })
  ]);
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  content: {
    gap: 22,
    padding: 16,
    paddingBottom: 28
  },
  reviewSummary: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
    padding: 14
  },
  field: {
    gap: 9
  },
  bodyInput: {
    borderRadius: 14,
    borderWidth: 1,
    fontSize: 15,
    lineHeight: 22,
    minHeight: 180,
    padding: 14,
    textAlignVertical: "top"
  },
  priceInput: {
    borderRadius: 14,
    borderWidth: 1,
    fontSize: 16,
    minHeight: 50,
    paddingHorizontal: 14,
    paddingVertical: 11
  },
  disclosureOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 10,
    padding: 16,
    paddingTop: 12
  },
  footerButton: {
    flex: 1
  }
});
