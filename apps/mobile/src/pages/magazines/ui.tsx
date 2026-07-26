import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { Plus, X } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  Button,
  KeyboardAwareBottomSheet,
  SearchField,
  ShoplyText,
  Skeleton,
  useShoplyTheme
} from "@shoply/design-system";
import {
  SelectionPrivacyBadge,
  useMyMagazines,
  isMagazineGeneratingStatus,
  type MagazineSummary
} from "@/entities/magazine";
import { captureActionEventsQuietly } from "@/features/event-capture";
import { useCreateMagazine } from "@/features/magazine-create";
import { userFacingErrorMessage } from "@/shared/api/errors";
import type { MagazineLayout } from "@/shared/api/generated/shoply";
import { useScrollResponsiveChrome } from "@/shared/ui/scroll-responsive-chrome";
import { CreatorSelectionRail } from "@/widgets/creator-selection-rail";
import { filterEditions, sortEditionsByRecent } from "./lib/edition-list";

const SCREEN_WIDTH = Dimensions.get("window").width;
const HERO_WIDTH = Math.min(350, SCREEN_WIDTH - 50);
const HERO_HEIGHT = Math.round(HERO_WIDTH * 1.42);
const EDITION_COVER_WIDTH = Math.min(208, Math.round(SCREEN_WIDTH * 0.54));
const EDITION_RAIL_GAP = 14;
const EDITION_SNAP_INTERVAL = EDITION_COVER_WIDTH + EDITION_RAIL_GAP;
const TEMPLATE_CARD_WIDTH = SCREEN_WIDTH - 56;
const MAGAZINE_SECTION_LIMIT = 5;

export function MagazinesPage() {
  const theme = useShoplyTheme();
  const scrollMotion = useScrollResponsiveChrome();
  const mine = useMyMagazines();
  const createMagazine = useCreateMagazine();
  const [cadence, setCadence] = useState<"weekly" | "monthly" | "edition">("monthly");
  const [editionQuery, setEditionQuery] = useState("");
  const [templatePickerOpen, setTemplatePickerOpen] = useState(false);

  const mineByCadence = useMemo(
    () => ({
      monthly: (mine.data ?? []).filter(
        (issue) => issue.issueType === "automatic" && issue.cadence === "monthly"
      ),
      weekly: (mine.data ?? []).filter(
        (issue) => issue.issueType === "automatic" && issue.cadence === "weekly"
      ),
      edition: sortEditionsByRecent(
        (mine.data ?? []).filter((issue) => issue.issueType === "custom")
      )
    }),
    [mine.data]
  );
  const filteredEditions = useMemo(
    () => filterEditions(mineByCadence.edition, editionQuery),
    [editionQuery, mineByCadence.edition]
  );
  const heroIssues =
    cadence === "edition"
      ? filteredEditions
      : mineByCadence[cadence].slice(0, MAGAZINE_SECTION_LIMIT);

  useEffect(() => {
    const visible = heroIssues.slice(0, 2);
    if (!visible.length) return;
    captureActionEventsQuietly(
      visible.map((issue) => ({
        eventType: "magazine_impression" as const,
        targetType: "magazine_issue",
        targetId: issue.id,
        sourceSurface: "magazine_home",
        payload: { issueType: issue.issueType, cadence: issue.cadence }
      }))
    );
  }, [heroIssues]);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: theme.semantic.color.background }}
      edges={["top"]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        onScroll={(event) => {
          scrollMotion?.reportScrollOffset(event.nativeEvent.contentOffset.y);
        }}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
      >
        <EditorialSectionHeading
          title="취향을 엮는 방식."
          body="매주, 매달 쌓인 리뷰를 한 권처럼 넘겨보세요."
        />
        <CadenceSelector value={cadence} onChange={setCadence} />
        {cadence === "edition" && mineByCadence.edition.length >= 5 ? (
          <View style={styles.editionSearch}>
            <SearchField
              accessibilityLabel="에디션 제목 및 내용 검색"
              autoCapitalize="none"
              onChangeText={setEditionQuery}
              onClear={() => setEditionQuery("")}
              placeholder="에디션 제목과 내용 검색"
              returnKeyType="search"
              searchIconColor={theme.semantic.color.primary}
              value={editionQuery}
            />
          </View>
        ) : null}

        {mine.isPending ? (
          <HeroSkeleton />
        ) : mine.isError ? (
          <MagazineLoadError onRetry={() => void mine.refetch()} />
        ) : cadence === "edition" ? (
          heroIssues.length || !editionQuery.trim() ? (
            <EditionShelf
              issues={heroIssues}
              onCreate={() => setTemplatePickerOpen(true)}
              resetKey={editionQuery}
            />
          ) : (
            <EditionSearchEmpty onClear={() => setEditionQuery("")} />
          )
        ) : heroIssues.length ? (
          <ScrollView
            accessibilityLabel={`${cadence === "monthly" ? "월간" : "주간"} 최신 매거진 슬라이드`}
            contentContainerStyle={styles.heroList}
            decelerationRate="fast"
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={HERO_WIDTH + 14}
          >
            {heroIssues.map((issue) => (
              <HeroCover key={issue.id} issue={issue} />
            ))}
          </ScrollView>
        ) : (
          <EmptyShelf
            title="아직 이 주기의 매거진이 없어요"
            body="첫 자동호가 준비되면 이곳에 꽂아둘게요."
          />
        )}

        <EditorialSectionHeading
          title="다른 취향, 다른 지면."
          body="쇼플리 사용자들이 고른 리뷰를 새로운 시선으로 만나보세요."
        />
        <CreatorSelectionRail sourceSurface="creator_discovery" />
      </ScrollView>

      <KeyboardAwareBottomSheet
        visible={templatePickerOpen}
        onClose={() => setTemplatePickerOpen(false)}
        accessibilityLabel="에디션 템플릿 선택 닫기"
        contentStyle={[styles.templateSheet, { backgroundColor: theme.semantic.color.surface }]}
      >
        <View style={styles.templateHeader}>
          <View style={{ flex: 1, gap: 3 }}>
            <ShoplyText variant="caption" color="textMuted" style={styles.eyebrow}>
              SELECT A LAYOUT
            </ShoplyText>
            <ShoplyText style={styles.templateSheetTitle}>첫 지면을 고르세요.</ShoplyText>
            <ShoplyText variant="caption" color="textMuted">
              아직 어떤 리뷰도 선택하거나 문장을 만들지 않습니다.
            </ShoplyText>
          </View>
          <Button
            accessibilityLabel="템플릿 선택 닫기"
            icon={<X size={19} color={theme.semantic.color.text} />}
            onPress={() => setTemplatePickerOpen(false)}
            size="icon"
            variant="tertiary"
          />
        </View>
        <ScrollView
          horizontal
          decelerationRate="fast"
          snapToInterval={TEMPLATE_CARD_WIDTH + 12}
          showsHorizontalScrollIndicator={false}
          style={styles.templateScroller}
          contentContainerStyle={styles.templateList}
        >
          {(["atelier", "zine", "edit"] as MagazineLayout[]).map((layout) => (
            <TemplateCard
              key={layout}
              layout={layout}
              disabled={createMagazine.isPending}
              onPress={async () => {
                try {
                  void Haptics.selectionAsync();
                  const issue = await createMagazine.mutateAsync(layout);
                  setTemplatePickerOpen(false);
                  router.push(`/magazine/${issue.id}` as Href);
                } catch (error) {
                  Alert.alert(
                    "에디션을 만들지 못했어요",
                    userFacingErrorMessage(error, "잠시 후 다시 시도해주세요.")
                  );
                }
              }}
            />
          ))}
        </ScrollView>
        {createMagazine.isPending ? (
          <View accessibilityLiveRegion="polite" style={styles.creatingRow}>
            <ActivityIndicator color={theme.semantic.color.primary} />
            <ShoplyText variant="bodyMd" color="textMuted">
              빈 지면을 준비하고 있어요.
            </ShoplyText>
          </View>
        ) : null}
      </KeyboardAwareBottomSheet>
    </SafeAreaView>
  );
}

function EditorialSectionHeading({
  eyebrow,
  title,
  body
}: {
  eyebrow?: string;
  title: string;
  body: string;
}) {
  return (
    <View style={styles.editorialHeading}>
      {eyebrow ? (
        <ShoplyText variant="caption" color="textMuted" style={styles.eyebrow}>
          {eyebrow}
        </ShoplyText>
      ) : null}
      <ShoplyText style={styles.sectionDisplay}>{title}</ShoplyText>
      <ShoplyText variant="bodyMd" color="textMuted" style={styles.sectionIntro}>
        {body}
      </ShoplyText>
    </View>
  );
}

type MagazineHomeTab = "monthly" | "weekly" | "edition";

function CadenceSelector({
  value,
  onChange
}: {
  value: MagazineHomeTab;
  onChange: (value: MagazineHomeTab) => void;
}) {
  const theme = useShoplyTheme();
  const tabs: Array<{ value: MagazineHomeTab; label: string }> = [
    { value: "monthly", label: "월간" },
    { value: "weekly", label: "주간" },
    { value: "edition", label: "에디션" }
  ];
  return (
    <View
      accessibilityRole="tablist"
      style={[styles.cadenceIndex, { borderColor: theme.semantic.color.borderStrong }]}
    >
      {tabs.map((tab) => {
        const selected = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(tab.value)}
            style={({ pressed }) => [
              styles.cadenceTab,
              selected ? { borderBottomColor: theme.semantic.color.primary } : null,
              { opacity: pressed ? 0.62 : 1 }
            ]}
          >
            <ShoplyText
              variant="labelLg"
              style={{
                color: selected ? theme.semantic.color.text : theme.semantic.color.textMuted
              }}
            >
              {tab.label}
            </ShoplyText>
          </Pressable>
        );
      })}
    </View>
  );
}

function EditionShelf({
  issues,
  onCreate,
  resetKey
}: {
  issues: MagazineSummary[];
  onCreate: () => void;
  resetKey: string;
}) {
  const theme = useShoplyTheme();

  if (!issues.length) {
    return <EditionEmpty onCreate={onCreate} />;
  }

  return (
    <View accessibilityLabel="내 에디션 목록" style={styles.editionShelf} key={resetKey}>
      <View style={styles.editionShelfHeader}>
        <View style={styles.editionShelfHeading}>
          <ShoplyText variant="labelLg">내 에디션</ShoplyText>
          <ShoplyText variant="caption" color="textMuted">
            {issues.length}권
          </ShoplyText>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="새 에디션 만들기"
          hitSlop={4}
          onPress={onCreate}
          style={({ pressed }) => [styles.editionCreateAction, { opacity: pressed ? 0.58 : 1 }]}
        >
          <Plus size={18} strokeWidth={1.8} color={theme.semantic.color.primary} />
          <ShoplyText variant="labelMd">새 에디션</ShoplyText>
        </Pressable>
      </View>
      <ScrollView
        accessibilityLabel={`내 에디션 ${issues.length}개, 좌우로 넘기기`}
        contentContainerStyle={styles.editionRail}
        decelerationRate="fast"
        disableIntervalMomentum
        directionalLockEnabled
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={EDITION_SNAP_INTERVAL}
      >
        {issues.map((issue) => (
          <EditionTile key={issue.id} issue={issue} />
        ))}
      </ScrollView>
    </View>
  );
}

function EditionEmpty({ onCreate }: { onCreate: () => void }) {
  return (
    <View accessibilityLabel="내 에디션이 아직 없음" style={styles.editionEmpty}>
      <ShoplyText variant="caption" color="textMuted" style={styles.eyebrow}>
        MY EDITION
      </ShoplyText>
      <View style={styles.editionEmptyCopy}>
        <ShoplyText style={styles.editionEmptyTitle}>첫 에디션을 만들어보세요.</ShoplyText>
        <ShoplyText variant="bodyMd" color="textMuted">
          마음에 남은 리뷰를 골라 한 권처럼 모을 수 있어요.
        </ShoplyText>
      </View>
      <Button label="에디션 만들기" onPress={onCreate} style={styles.editionEmptyAction} />
    </View>
  );
}

function MagazineLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={styles.magazineLoadError}>
      <ShoplyText variant="titleMd">에디션을 불러오지 못했어요</ShoplyText>
      <ShoplyText variant="bodyMd" color="textMuted">
        연결을 확인한 뒤 다시 시도해주세요.
      </ShoplyText>
      <Button label="다시 불러오기" variant="tertiary" onPress={onRetry} />
    </View>
  );
}

function EditionSearchEmpty({ onClear }: { onClear: () => void }) {
  return (
    <View accessibilityLiveRegion="polite" style={styles.editionSearchEmpty}>
      <ShoplyText variant="labelLg">일치하는 에디션이 없어요</ShoplyText>
      <ShoplyText variant="bodyMd" color="textMuted">
        제목이나 내용의 다른 단어로 검색해보세요.
      </ShoplyText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="에디션 검색어 지우기"
        onPress={onClear}
        style={({ pressed }) => [styles.editionSearchReset, { opacity: pressed ? 0.62 : 1 }]}
      >
        <ShoplyText variant="labelMd">검색어 지우기</ShoplyText>
      </Pressable>
    </View>
  );
}

function EditionTile({ issue }: { issue: MagazineSummary }) {
  const theme = useShoplyTheme();
  const hasCover = Boolean(issue.coverImageUrl);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${issue.issueLabel}, ${issue.coverTitle ?? "나의 에디션"} 열기`}
      onPress={() => openIssue(issue)}
      style={({ pressed }) => [styles.editionTile, { opacity: pressed ? 0.78 : 1 }]}
    >
      <View
        style={[
          styles.editionArtwork,
          {
            backgroundColor: hasCover
              ? theme.semantic.color.surfaceMuted
              : theme.semantic.color.primarySoft
          }
        ]}
      >
        {issue.coverImageUrl ? (
          <Image
            accessibilityLabel="에디션 표지"
            contentFit="cover"
            source={{ uri: issue.coverImageUrl }}
            style={StyleSheet.absoluteFill}
            transition={160}
          />
        ) : (
          <View style={styles.editionArtworkFallback}>
            <ShoplyText variant="caption" color="textMuted" style={styles.eyebrow}>
              {issue.baseLayout.toUpperCase()}
            </ShoplyText>
            <ShoplyText style={styles.editionArtworkTitle} numberOfLines={4}>
              {issue.coverTitle ?? "나의 에디션"}
            </ShoplyText>
          </View>
        )}
      </View>
      <View style={styles.editionCopy}>
        <ShoplyText variant="labelLg" numberOfLines={2}>
          {issue.coverTitle ?? "나의 에디션"}
        </ShoplyText>
        <View style={styles.editionMeta}>
          <ShoplyText
            variant="caption"
            color="textMuted"
            numberOfLines={1}
            style={styles.editionMetaText}
          >
            {issue.issueLabel} · {issue.itemCount ? `${issue.itemCount}개의 리뷰` : "빈 지면"}
          </ShoplyText>
          <SelectionPrivacyBadge visibility={issue.visibility} />
        </View>
      </View>
    </Pressable>
  );
}

function TemplateCard({
  layout,
  disabled,
  onPress
}: {
  layout: MagazineLayout;
  disabled: boolean;
  onPress: () => void;
}) {
  const copy =
    layout === "atelier"
      ? ["Atelier", "큰 사진과 비대칭 여백", "하이패션 에디토리얼"]
      : layout === "zine"
        ? ["Zine", "엇갈린 크기와 강한 리듬", "스트리트 콜라주"]
        : ["Edit", "정교한 제품·문장 비율", "쇼핑 룩북"];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${copy[0]} 템플릿 선택`}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.templateCard,
        { opacity: disabled ? 0.5 : pressed ? 0.76 : 1 }
      ]}
    >
      <View style={styles.templateCardTop}>
        <View>
          <ShoplyText variant="caption" color="textMuted">
            0{layout === "atelier" ? 1 : layout === "zine" ? 2 : 3} / TEMPLATE
          </ShoplyText>
          <ShoplyText
            style={[styles.templateName, layout === "zine" ? styles.templateNameZine : null]}
          >
            {copy[0]}
          </ShoplyText>
        </View>
        <ShoplyText variant="caption" color="textMuted" align="right">
          {copy[2]}
          {`\n`}6-COLUMN GRID
        </ShoplyText>
      </View>
      <TemplatePreview layout={layout} />
      <View style={styles.templateCopy}>
        <ShoplyText variant="bodyMd">{copy[1]}</ShoplyText>
        <View style={styles.templateSelect}>
          <ShoplyText variant="labelMd">이 지면으로 시작</ShoplyText>
          <ShoplyText variant="labelMd">→</ShoplyText>
        </View>
      </View>
    </Pressable>
  );
}

function TemplatePreview({ layout }: { layout: MagazineLayout }) {
  const theme = useShoplyTheme();
  return (
    <View style={[styles.templatePreview, { backgroundColor: theme.semantic.color.surfaceMuted }]}>
      <View style={[styles.previewMasthead, { borderColor: theme.semantic.color.borderStrong }]}>
        <ShoplyText variant="caption" color="textMuted">
          SHOPLY / EDITIONS
        </ShoplyText>
        <ShoplyText variant="caption" color="textMuted">
          NO. 01
        </ShoplyText>
      </View>
      {layout === "atelier" ? (
        <View style={styles.atelierPreviewBody}>
          <View
            style={[styles.previewPhotoLead, { backgroundColor: theme.semantic.color.primary }]}
          />
          <View style={styles.previewTextColumn}>
            <View
              style={[styles.previewHeadline, { backgroundColor: theme.semantic.color.text }]}
            />
            <View
              style={[
                styles.previewTextLine,
                { backgroundColor: theme.semantic.color.borderStrong }
              ]}
            />
            <View
              style={[
                styles.previewTextLineShort,
                { backgroundColor: theme.semantic.color.borderStrong }
              ]}
            />
          </View>
          <View
            style={[
              styles.previewPhotoSmall,
              { backgroundColor: theme.semantic.color.borderStrong }
            ]}
          />
        </View>
      ) : layout === "zine" ? (
        <View style={styles.zinePreviewBody}>
          <View
            style={[styles.previewZinePhotoOne, { backgroundColor: theme.semantic.color.primary }]}
          />
          <View
            style={[styles.previewZinePhotoTwo, { backgroundColor: theme.semantic.color.text }]}
          />
          <View
            style={[
              styles.previewZinePhotoThree,
              { backgroundColor: theme.semantic.color.borderStrong }
            ]}
          />
          <ShoplyText style={[styles.previewZineType, { color: theme.semantic.color.textMuted }]}>
            NEW / VIEW
          </ShoplyText>
          <View style={[styles.previewZineRule, { backgroundColor: theme.semantic.color.text }]} />
        </View>
      ) : (
        <View style={styles.editPreviewBody}>
          {[0, 1, 2, 3].map((index) => (
            <View key={index} style={styles.previewProductCell}>
              <View
                style={[
                  styles.previewProductPhoto,
                  {
                    backgroundColor:
                      index === 0 ? theme.semantic.color.primary : theme.semantic.color.borderStrong
                  }
                ]}
              />
              <View
                style={[styles.previewProductTitle, { backgroundColor: theme.semantic.color.text }]}
              />
              <View
                style={[
                  styles.previewProductLine,
                  { backgroundColor: theme.semantic.color.borderStrong }
                ]}
              />
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function HeroCover({ issue }: { issue: MagazineSummary }) {
  const theme = useShoplyTheme();
  const generating = isMagazineGeneratingStatus(issue.status);
  const coverImageUrl = issue.coverImageUrl;
  const hasArtwork = Boolean(coverImageUrl) && !generating;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${issue.issueLabel}, ${issue.coverTitle ?? "쇼플리 매거진"} 열기`}
      onPress={() => openIssue(issue)}
      style={({ pressed }) => [
        styles.heroCard,
        theme.semantic.shadow.subtle,
        { opacity: pressed ? 0.9 : 1, backgroundColor: theme.semantic.color.surfaceMuted }
      ]}
    >
      {coverImageUrl && !generating ? (
        <Image
          accessibilityLabel="매거진 표지"
          contentFit="cover"
          source={{ uri: coverImageUrl }}
          style={StyleSheet.absoluteFill}
          transition={180}
        />
      ) : null}
      <View
        style={[
          styles.heroTop,
          {
            borderBottomColor: hasArtwork
              ? "rgba(255,255,255,0.65)"
              : theme.semantic.color.borderStrong
          }
        ]}
      >
        <ShoplyText
          variant="caption"
          style={hasArtwork ? styles.inverseText : { color: theme.semantic.color.textMuted }}
        >
          {issue.issueLabel}
        </ShoplyText>
        <View style={styles.heroTopMeta}>
          <SelectionPrivacyBadge visibility={issue.visibility} inverse={hasArtwork} />
          <ShoplyText
            variant="caption"
            style={hasArtwork ? styles.inverseText : { color: theme.semantic.color.textMuted }}
          >
            {generating ? "EDITING" : issue.baseLayout.toUpperCase()}
          </ShoplyText>
        </View>
      </View>
      {generating ? (
        <View accessibilityLiveRegion="polite" style={styles.generatingCopy}>
          <ActivityIndicator color={theme.semantic.color.primary} size="large" />
          <ShoplyText style={[styles.generatingTitle, { color: theme.semantic.color.text }]}>
            생성중입니다.
          </ShoplyText>
          <ShoplyText variant="bodyMd" color="textMuted" align="center">
            이번 {issue.cadence === "weekly" ? "주" : "달"}의 활동과 취향을 한 권으로 편집하고
            있어요.
          </ShoplyText>
        </View>
      ) : (
        <View style={[styles.heroCopy, { backgroundColor: theme.semantic.color.mediaScrimStrong }]}>
          <ShoplyText style={styles.heroTitle} numberOfLines={2}>
            {issue.coverTitle ?? "SHOPLY EDIT"}
          </ShoplyText>
          <ShoplyText variant="caption" style={styles.inverseText} numberOfLines={2}>
            {issue.coverSubtitle ?? `${issue.itemCount}개의 취향을 편집한 이번 호`}
          </ShoplyText>
        </View>
      )}
    </Pressable>
  );
}

function EmptyShelf({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.empty}>
      <ShoplyText variant="labelLg">{title}</ShoplyText>
      <ShoplyText variant="bodyMd" color="textMuted">
        {body}
      </ShoplyText>
    </View>
  );
}

function HeroSkeleton() {
  return (
    <View style={{ paddingHorizontal: 20 }}>
      <Skeleton height={HERO_HEIGHT} radius={24} />
    </View>
  );
}

function openIssue(issue: MagazineSummary) {
  captureActionEventsQuietly([
    {
      eventType: "magazine_open",
      targetType: "magazine_issue",
      targetId: issue.id,
      sourceSurface: "magazine_home"
    }
  ]);
  router.push(`/magazine/${issue.id}` as Href);
}

const styles = StyleSheet.create({
  atelierPreviewBody: { flex: 1, padding: 12 },
  cadenceIndex: {
    flexDirection: "row",
    gap: 20,
    marginBottom: 22,
    marginHorizontal: 20,
    paddingTop: 2
  },
  cadenceTab: {
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: 2
  },
  content: { paddingBottom: 132 },
  creatingRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "center",
    minHeight: 44
  },
  editPreviewBody: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
    padding: 12
  },
  editionArtwork: {
    aspectRatio: 0.78,
    borderRadius: 18,
    overflow: "hidden",
    width: "100%"
  },
  editionArtworkFallback: {
    flex: 1,
    justifyContent: "space-between",
    padding: 18
  },
  editionArtworkTitle: {
    fontSize: 27,
    fontWeight: "800",
    letterSpacing: -1,
    lineHeight: 33
  },
  editionCopy: { gap: 6, paddingTop: 10 },
  editionCreateAction: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5,
    justifyContent: "center",
    minHeight: 44
  },
  editionEmpty: {
    alignItems: "flex-start",
    gap: 18,
    marginHorizontal: 20,
    minHeight: 232,
    paddingVertical: 28
  },
  editionEmptyAction: {
    alignSelf: "flex-start",
    minHeight: 46,
    paddingHorizontal: 18
  },
  editionEmptyCopy: {
    gap: 7,
    maxWidth: 300
  },
  editionEmptyTitle: {
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -1,
    lineHeight: 35
  },
  editionMeta: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6
  },
  editionMetaText: {
    flexShrink: 1
  },
  editionRail: {
    gap: EDITION_RAIL_GAP,
    paddingHorizontal: 20
  },
  editionSearch: { marginBottom: 20, marginHorizontal: 20 },
  editionSearchEmpty: { gap: 6, marginHorizontal: 20, minHeight: 180, paddingVertical: 44 },
  editionSearchReset: { justifyContent: "center", marginTop: 6, minHeight: 44 },
  editionShelf: {
    gap: 12
  },
  editionShelfHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginHorizontal: 20
  },
  editionShelfHeading: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: 7
  },
  editionTile: {
    width: EDITION_COVER_WIDTH
  },
  editorialHeading: {
    alignItems: "flex-start",
    gap: 5,
    marginHorizontal: 20,
    maxWidth: 360,
    paddingBottom: 20,
    paddingTop: 44
  },
  editorialHeadingCopy: { gap: 1 },
  empty: { gap: 6, marginHorizontal: 20, minHeight: 116, paddingVertical: 32 },
  eyebrow: { letterSpacing: 1.5 },
  headingRule: { flex: 1, height: StyleSheet.hairlineWidth, marginLeft: 4 },
  heroCard: {
    borderRadius: 24,
    height: HERO_HEIGHT,
    justifyContent: "space-between",
    marginRight: 14,
    overflow: "hidden",
    padding: 16,
    width: HERO_WIDTH
  },
  heroCopy: {
    alignSelf: "flex-start",
    borderRadius: 18,
    gap: 7,
    marginHorizontal: 2,
    maxWidth: "94%",
    padding: 16
  },
  generatingCopy: {
    alignItems: "center",
    flex: 1,
    gap: 12,
    justifyContent: "center",
    paddingHorizontal: 28
  },
  generatingTitle: { fontSize: 30, fontWeight: "800", letterSpacing: -1, lineHeight: 38 },
  heroList: { paddingHorizontal: 20 },
  heroTitle: {
    color: "#FFFFFF",
    fontSize: 31,
    fontWeight: "800",
    letterSpacing: -1.4,
    lineHeight: 37
  },
  heroTop: {
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 8
  },
  heroTopMeta: { alignItems: "center", flexDirection: "row", gap: 7 },
  inverseText: { color: "#FFFFFF" },
  previewHeadline: { height: 8, width: "88%" },
  previewMasthead: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 10
  },
  previewPhotoLead: { height: 168, width: "68%" },
  previewPhotoSmall: { bottom: 16, height: 76, position: "absolute", right: 12, width: "37%" },
  previewProductCell: { gap: 5, width: "47%" },
  previewProductLine: { height: 3, width: "72%" },
  previewProductPhoto: { aspectRatio: 0.95, width: "100%" },
  previewProductTitle: { height: 6, width: "92%" },
  previewTextColumn: { gap: 8, position: "absolute", right: 12, top: 32, width: "28%" },
  previewTextLine: { height: 3, width: "100%" },
  previewTextLineShort: { height: 3, width: "60%" },
  previewZinePhotoOne: {
    height: 154,
    left: 10,
    position: "absolute",
    top: 18,
    transform: [{ rotate: "-3deg" }],
    width: "56%"
  },
  previewZinePhotoThree: {
    bottom: 15,
    height: 78,
    left: 42,
    position: "absolute",
    transform: [{ rotate: "2deg" }],
    width: "36%"
  },
  previewZinePhotoTwo: {
    height: 116,
    position: "absolute",
    right: 8,
    top: 68,
    transform: [{ rotate: "4deg" }],
    width: "40%"
  },
  previewZineRule: {
    bottom: 26,
    height: 3,
    position: "absolute",
    right: 12,
    transform: [{ rotate: "-4deg" }],
    width: "36%"
  },
  previewZineType: {
    bottom: 44,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -1.2,
    position: "absolute",
    right: 8,
    transform: [{ rotate: "-4deg" }]
  },
  sectionDisplay: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -1,
    lineHeight: 38
  },
  sectionIntro: {
    maxWidth: 330
  },
  magazineLoadError: {
    alignItems: "flex-start",
    gap: 8,
    marginHorizontal: 20,
    minHeight: 220,
    paddingVertical: 42
  },
  templateCard: {
    gap: 12,
    height: 452,
    marginRight: 12,
    width: TEMPLATE_CARD_WIDTH
  },
  templateCardTop: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  templateCopy: { gap: 10 },
  templateHeader: { alignItems: "flex-start", flexDirection: "row", gap: 12 },
  templateList: { paddingRight: 20 },
  templateName: {
    fontFamily: "Georgia",
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: -1.2,
    lineHeight: 38
  },
  templateNameZine: {
    fontFamily: undefined,
    fontWeight: "900",
    letterSpacing: -2,
    textTransform: "uppercase"
  },
  templatePreview: {
    borderRadius: 20,
    height: 292,
    overflow: "hidden"
  },
  templateSelect: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 44,
    paddingHorizontal: 2
  },
  templateSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    gap: 16,
    height: "88%",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: Platform.OS === "ios" ? 34 : 20
  },
  templateScroller: { flex: 1 },
  templateSheetTitle: {
    fontFamily: "Georgia",
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -1,
    lineHeight: 33
  },
  zinePreviewBody: { flex: 1, position: "relative" }
});
