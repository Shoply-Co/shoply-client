import { X } from "lucide-react-native";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Button,
  KeyboardAwareBottomSheet,
  ShoplyText,
  useShoplyTheme
} from "@shoply/design-system";
import type { ReviewBodyGuideContent } from "../model/review-body-guide";

interface ReviewBodyGuideSheetProps {
  visible: boolean;
  categoryName: string;
  content: ReviewBodyGuideContent;
  onClose: () => void;
}

export function ReviewBodyGuideSheet({
  visible,
  categoryName,
  content,
  onClose
}: ReviewBodyGuideSheetProps) {
  const theme = useShoplyTheme();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAwareBottomSheet
      visible={visible}
      accessibilityLabel="리뷰 입력 가이드 닫기"
      onClose={onClose}
      contentStyle={[
        styles.sheet,
        {
          backgroundColor: theme.semantic.color.surface,
          paddingBottom: Math.max(insets.bottom, 20)
        },
        theme.semantic.shadow.overlay
      ]}
    >
      <View style={[styles.handle, { backgroundColor: theme.semantic.color.borderStrong }]} />

      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <View style={styles.categoryEyebrow}>
            <ShoplyText
              variant="caption"
              numberOfLines={1}
              style={[styles.categoryName, { color: theme.semantic.color.primary }]}
            >
              {categoryName} 리뷰
            </ShoplyText>
          </View>
          <ShoplyText accessibilityRole="header" variant="titleMd">
            입력 가이드
          </ShoplyText>
          <ShoplyText variant="caption" color="textMuted">
            모든 항목을 채울 필요는 없어요. 직접 겪은 내용만 솔직하게 적어주세요.
          </ShoplyText>
        </View>
        <Button
          accessibilityLabel="리뷰 입력 가이드 닫기"
          variant="tertiary"
          size="icon"
          icon={<X size={19} color={theme.component.button.tertiary.text} />}
          onPress={onClose}
        />
      </View>

      <ScrollView
        bounces={false}
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        style={styles.scroll}
        contentContainerStyle={styles.content}
      >
        <View style={styles.section}>
          <ShoplyText variant="labelMd">이 순서로 적어보세요</ShoplyText>
          <View style={styles.promptList}>
            {content.prompts.map((prompt, index) => (
              <View
                key={prompt}
                accessible
                accessibilityLabel={`${index + 1}. ${prompt}`}
                style={styles.promptRow}
              >
                <View
                  style={[
                    styles.promptNumber,
                    { backgroundColor: theme.semantic.color.primarySoft }
                  ]}
                >
                  <ShoplyText variant="caption" style={{ color: theme.semantic.color.primary }}>
                    {index + 1}
                  </ShoplyText>
                </View>
                <ShoplyText variant="bodyMd" style={styles.promptText}>
                  {prompt}
                </ShoplyText>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <ShoplyText variant="labelMd">핵심 키워드</ShoplyText>
          <View style={styles.keywordWrap}>
            {content.keywords.map((keyword) => (
              <View
                key={keyword}
                style={[styles.keyword, { backgroundColor: theme.semantic.color.surfaceMuted }]}
              >
                <View
                  style={[styles.keywordDot, { backgroundColor: theme.semantic.color.primary }]}
                />
                <ShoplyText variant="caption">{keyword}</ShoplyText>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <ShoplyText variant="labelMd">작성 예시</ShoplyText>
          <View
            style={[
              styles.example,
              {
                backgroundColor: theme.semantic.color.surfaceMuted,
                borderRadius: theme.semantic.radius.lg
              }
            ]}
          >
            <ShoplyText variant="bodyMd">{content.example}</ShoplyText>
          </View>
          <ShoplyText variant="caption" color="textMuted">
            문장 흐름만 참고해 실제 경험에 맞게 작성하고, 연락처 등 개인을 식별할 수 있는 정보는
            적지 마세요.
          </ShoplyText>
        </View>
      </ScrollView>

      <Button label="작성하러 가기" size="lg" onPress={onClose} />
    </KeyboardAwareBottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 14,
    maxHeight: "88%",
    paddingHorizontal: 16,
    paddingTop: 10
  },
  handle: {
    alignSelf: "center",
    borderRadius: 999,
    height: 4,
    marginBottom: 4,
    width: 42
  },
  header: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12
  },
  headerCopy: {
    flex: 1,
    gap: 4,
    minWidth: 0
  },
  categoryEyebrow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6
  },
  categoryName: {
    flexShrink: 1
  },
  scroll: {
    flexShrink: 1
  },
  content: {
    gap: 24,
    paddingBottom: 4,
    paddingHorizontal: 2,
    paddingTop: 4
  },
  section: {
    gap: 10
  },
  promptList: {
    gap: 12
  },
  promptRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10
  },
  promptNumber: {
    alignItems: "center",
    borderRadius: 999,
    height: 26,
    justifyContent: "center",
    width: 26
  },
  promptText: {
    flex: 1
  },
  keywordWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  keyword: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 12
  },
  keywordDot: {
    borderRadius: 999,
    height: 5,
    width: 5
  },
  example: {
    padding: 16
  }
});
