import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import { router, type Href } from "expo-router";
import { ChevronRight, Plus, X } from "lucide-react-native";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { useReducedMotion } from "react-native-reanimated";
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
const EDITION_GRID_WIDTH = SCREEN_WIDTH - 40;
const EDITION_GRID_GAP = 10;
const EDITION_PAGE_GAP = 12;
const EDITION_FIRST_PAGE_LIMIT = 4;
const EDITION_OVERFLOW_PAGE_LIMIT = 6;
const EDITION_NARROW_WIDTH = Math.floor((EDITION_GRID_WIDTH - EDITION_GRID_GAP) * 0.38);
const EDITION_WIDE_WIDTH = EDITION_GRID_WIDTH - EDITION_GRID_GAP - EDITION_NARROW_WIDTH - 2;
const EDITION_HALF_WIDTH = Math.floor((EDITION_GRID_WIDTH - EDITION_GRID_GAP - 2) / 2);
const EDITION_PRIMARY_HEIGHT = 268;
const EDITION_SECONDARY_HEIGHT = 244;
const EDITION_ARROW_SIZE = 48;
const EDITION_ARROW_EDGE_INSET = 8;
const EDITION_MAX_GRID_HEIGHT =
  EDITION_PRIMARY_HEIGHT + EDITION_GRID_GAP * 2 + EDITION_SECONDARY_HEIGHT * 2;
const EDITION_PAGE_SNAP_INTERVAL = EDITION_GRID_WIDTH + EDITION_PAGE_GAP;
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
        <EditorialSectionHeading title="매거진" />
        <CadenceSelector value={cadence} onChange={setCadence} />
        {cadence === "edition" ? (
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

        <EditorialSectionHeading title="둘러보기" />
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
            <ShoplyText variant="caption" color="primary" style={styles.eyebrow}>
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

function EditorialSectionHeading({ title }: { title: string }) {
  const theme = useShoplyTheme();
  return (
    <View style={styles.editorialHeading}>
      <View style={styles.editorialHeadingCopy}>
        <ShoplyText style={styles.sectionDisplay}>{title}</ShoplyText>
      </View>
      <View style={[styles.headingRule, { backgroundColor: theme.semantic.color.borderStrong }]} />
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
  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<ScrollView>(null);
  const [activePage, setActivePage] = useState(0);
  const pages = useMemo(() => paginateEditionIssues(issues), [issues]);
  const leadingIssueId = issues[0]?.id;
  const hasOverflow = pages.length > 1;
  const gridHeight = hasOverflow ? EDITION_MAX_GRID_HEIGHT : editionGridHeight(issues.length);

  useEffect(() => {
    setActivePage(0);
    scrollRef.current?.scrollTo({ x: 0, animated: false });
  }, [leadingIssueId, resetKey]);

  useEffect(() => {
    const lastPage = Math.max(0, pages.length - 1);
    if (activePage <= lastPage) return;
    setActivePage(lastPage);
    scrollRef.current?.scrollTo({
      x: lastPage * EDITION_PAGE_SNAP_INTERVAL,
      animated: false
    });
  }, [activePage, pages.length]);

  const moveToNextPage = () => {
    const nextPage = Math.min(activePage + 1, pages.length - 1);
    if (nextPage === activePage) return;
    void Haptics.selectionAsync();
    scrollRef.current?.scrollTo({
      x: nextPage * EDITION_PAGE_SNAP_INTERVAL,
      animated: !reduceMotion
    });
    setActivePage(nextPage);
  };

  if (!issues.length) {
    return (
      <View accessibilityLabel="내 에디션 목록" style={styles.editionGrid}>
        <CreateEditionTile onPress={onCreate} />
        <View style={[styles.editionManifesto, { backgroundColor: "#111722" }]}>
          <ShoplyText variant="caption" style={styles.inverseText}>
            YOUR POINT OF VIEW
          </ShoplyText>
          <View style={styles.manifestoLines}>
            <View style={styles.manifestoLineShort} />
            <View style={styles.manifestoLine} />
            <View style={styles.manifestoLine} />
          </View>
          <ShoplyText style={styles.manifestoTitle}>빈칸부터{`\n`}당신답게.</ShoplyText>
          <ShoplyText variant="caption" style={styles.inverseMuted}>
            사진을 고르고, 문장을 다듬고, 직접 발행하세요.
          </ShoplyText>
        </View>
      </View>
    );
  }

  return (
    <View accessibilityLabel="내 에디션 목록" style={styles.editionShelf}>
      <ScrollView
        ref={scrollRef}
        accessibilityLabel={`내 에디션 ${issues.length}개, 좌우로 넘기기`}
        contentContainerStyle={styles.editionPagerContent}
        decelerationRate="fast"
        disableIntervalMomentum
        directionalLockEnabled
        horizontal
        onMomentumScrollEnd={(event) => {
          const page = Math.round(event.nativeEvent.contentOffset.x / EDITION_PAGE_SNAP_INTERVAL);
          setActivePage(Math.min(Math.max(page, 0), pages.length - 1));
        }}
        showsHorizontalScrollIndicator={false}
        snapToInterval={EDITION_PAGE_SNAP_INTERVAL}
        style={[styles.editionPager, { height: gridHeight }]}
      >
        {pages.map((page, pageIndex) => (
          <View
            key={page[0]?.id ?? `edition-page-${pageIndex}`}
            accessibilityLabel={`에디션 목록 ${pageIndex + 1}/${pages.length}`}
            style={[styles.editionPageGrid, { height: gridHeight }]}
          >
            {pageIndex === 0 ? <CreateEditionTile onPress={onCreate} /> : null}
            {page.map((issue, issueIndex) => (
              <EditionTile
                key={issue.id}
                issue={issue}
                primary={pageIndex === 0 && issueIndex === 0}
              />
            ))}
          </View>
        ))}
      </ScrollView>
      {activePage < pages.length - 1 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`다음 에디션 목록, ${activePage + 2}/${pages.length}`}
          hitSlop={8}
          onPress={moveToNextPage}
          style={({ pressed }) => [
            styles.editionNextButton,
            {
              backgroundColor: theme.semantic.color.surface,
              borderColor: theme.semantic.color.borderStrong,
              opacity: pressed ? 0.72 : 0.96,
              right:
                activePage === 0
                  ? 20 + (EDITION_HALF_WIDTH - EDITION_ARROW_SIZE) / 2
                  : EDITION_ARROW_EDGE_INSET,
              top:
                activePage === 0
                  ? EDITION_PRIMARY_HEIGHT +
                    EDITION_GRID_GAP * 2 +
                    EDITION_SECONDARY_HEIGHT +
                    (EDITION_SECONDARY_HEIGHT - EDITION_ARROW_SIZE) / 2
                  : Math.max(0, gridHeight / 2 - EDITION_ARROW_SIZE / 2)
            }
          ]}
        >
          <ChevronRight size={24} strokeWidth={1.8} color={theme.semantic.color.text} />
        </Pressable>
      ) : null}
      {hasOverflow ? (
        <ShoplyText
          accessibilityLiveRegion="polite"
          variant="caption"
          color="textMuted"
          style={styles.editionPageCount}
        >
          {activePage + 1} / {pages.length}
        </ShoplyText>
      ) : null}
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
        <ShoplyText variant="labelMd" color="primary">
          검색어 지우기
        </ShoplyText>
      </Pressable>
    </View>
  );
}

function CreateEditionTile({ onPress }: { onPress: () => void }) {
  const theme = useShoplyTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="새 에디션 만들기"
      onPress={onPress}
      style={({ pressed }) => [
        styles.createEditionTile,
        {
          backgroundColor: theme.semantic.color.primarySoft,
          borderColor: theme.semantic.color.primary,
          opacity: pressed ? 0.8 : 1
        }
      ]}
    >
      <View style={styles.createEditionMeta}>
        <ShoplyText variant="caption" color="primary">
          CREATE
        </ShoplyText>
      </View>
      <Plus size={58} strokeWidth={1.1} color={theme.semantic.color.primary} />
      <View style={{ gap: 4 }}>
        <ShoplyText style={styles.createEditionTitle}>새{`\n`}에디션</ShoplyText>
        <ShoplyText variant="caption" color="textMuted">
          세 가지 빈 지면 중 선택
        </ShoplyText>
      </View>
    </Pressable>
  );
}

function EditionTile({ issue, primary = false }: { issue: MagazineSummary; primary?: boolean }) {
  const theme = useShoplyTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${issue.issueLabel}, ${issue.coverTitle ?? "나의 에디션"} 열기`}
      onPress={() => openIssue(issue)}
      style={({ pressed }) => [
        styles.editionTile,
        primary ? styles.editionTilePrimary : styles.editionTileSecondary,
        { backgroundColor: theme.semantic.color.surfaceMuted, opacity: pressed ? 0.86 : 1 }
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
      ) : null}
      <View
        style={[
          styles.editionTopLine,
          {
            borderColor: issue.coverImageUrl
              ? "rgba(255,255,255,0.74)"
              : theme.semantic.color.borderStrong
          }
        ]}
      >
        <ShoplyText variant="caption" style={issue.coverImageUrl ? styles.inverseText : undefined}>
          {issue.issueLabel}
        </ShoplyText>
        <View style={styles.editionTopMeta}>
          <SelectionPrivacyBadge
            visibility={issue.visibility}
            inverse={Boolean(issue.coverImageUrl)}
          />
          <ShoplyText
            variant="caption"
            style={
              issue.coverImageUrl ? styles.inverseText : { color: theme.semantic.color.primary }
            }
          >
            {issue.baseLayout.toUpperCase()}
          </ShoplyText>
        </View>
      </View>
      <View
        style={[
          styles.editionCopy,
          issue.coverImageUrl ? { backgroundColor: theme.semantic.color.mediaScrimStrong } : null
        ]}
      >
        <ShoplyText
          variant="titleMd"
          style={issue.coverImageUrl ? styles.inverseText : undefined}
          numberOfLines={2}
        >
          {issue.coverTitle ?? "나의 에디션"}
        </ShoplyText>
        <ShoplyText
          variant="caption"
          style={
            issue.coverImageUrl ? styles.inverseText : { color: theme.semantic.color.textMuted }
          }
        >
          {issue.itemCount ? `${issue.itemCount}개의 리뷰` : "빈 지면"}
        </ShoplyText>
      </View>
    </Pressable>
  );
}

function paginateEditionIssues(issues: MagazineSummary[]) {
  const pages = [issues.slice(0, EDITION_FIRST_PAGE_LIMIT)];
  for (
    let index = EDITION_FIRST_PAGE_LIMIT;
    index < issues.length;
    index += EDITION_OVERFLOW_PAGE_LIMIT
  ) {
    pages.push(issues.slice(index, index + EDITION_OVERFLOW_PAGE_LIMIT));
  }
  return pages;
}

function editionGridHeight(issueCount: number) {
  if (issueCount <= 1) return EDITION_PRIMARY_HEIGHT;
  if (issueCount <= 3) {
    return EDITION_PRIMARY_HEIGHT + EDITION_GRID_GAP + EDITION_SECONDARY_HEIGHT;
  }
  return EDITION_MAX_GRID_HEIGHT;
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
  const theme = useShoplyTheme();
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
        { borderColor: theme.semantic.color.border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }
      ]}
    >
      <View style={styles.templateCardTop}>
        <View>
          <ShoplyText variant="caption" color="primary">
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
        <View style={[styles.templateSelect, { backgroundColor: theme.semantic.color.primary }]}>
          <ShoplyText variant="labelMd" style={styles.inverseText}>
            이 지면으로 시작
          </ShoplyText>
          <ShoplyText variant="labelMd" style={styles.inverseText}>
            →
          </ShoplyText>
        </View>
      </View>
    </Pressable>
  );
}

function TemplatePreview({ layout }: { layout: MagazineLayout }) {
  const theme = useShoplyTheme();
  return (
    <View
      style={[
        styles.templatePreview,
        {
          backgroundColor: theme.semantic.color.surfaceMuted,
          borderColor: theme.semantic.color.borderStrong
        }
      ]}
    >
      <View style={[styles.previewMasthead, { borderColor: theme.semantic.color.borderStrong }]}>
        <ShoplyText variant="caption" color="primary">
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
          <ShoplyText style={[styles.previewZineType, { color: theme.semantic.color.primary }]}>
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${issue.issueLabel}, ${issue.coverTitle ?? "쇼플리 매거진"} 열기`}
      onPress={() => openIssue(issue)}
      style={({ pressed }) => [
        styles.heroCard,
        { opacity: pressed ? 0.9 : 1, backgroundColor: theme.semantic.color.surfaceMuted }
      ]}
    >
      {issue.coverImageUrl && !generating ? (
        <Image
          accessibilityLabel="매거진 표지"
          contentFit="cover"
          source={{ uri: issue.coverImageUrl }}
          style={StyleSheet.absoluteFill}
          transition={180}
        />
      ) : null}
      <View style={styles.heroTop}>
        <ShoplyText
          variant="caption"
          style={generating ? { color: theme.semantic.color.primary } : styles.inverseText}
        >
          {issue.issueLabel}
        </ShoplyText>
        <View style={styles.heroTopMeta}>
          <SelectionPrivacyBadge visibility={issue.visibility} inverse={!generating} />
          <ShoplyText
            variant="caption"
            style={generating ? { color: theme.semantic.color.primary } : styles.inverseText}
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
      <Skeleton height={500} radius={4} />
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
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    marginBottom: 18,
    marginHorizontal: 20
  },
  cadenceTab: {
    alignItems: "center",
    borderBottomWidth: 2,
    borderBottomColor: "transparent",
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 52
  },
  content: { paddingBottom: 132 },
  createEditionMeta: { flexDirection: "row", width: "100%" },
  createEditionTile: {
    borderStyle: "dashed",
    borderWidth: 1.5,
    height: EDITION_PRIMARY_HEIGHT,
    justifyContent: "space-between",
    padding: 14,
    width: EDITION_NARROW_WIDTH
  },
  createEditionTitle: {
    fontFamily: "Georgia",
    fontSize: 25,
    fontWeight: "700",
    letterSpacing: -1,
    lineHeight: 27
  },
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
  editionCopy: { gap: 3, padding: 11 },
  editionGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: EDITION_GRID_GAP,
    paddingHorizontal: 20
  },
  editionNextButton: {
    alignItems: "center",
    borderRadius: EDITION_ARROW_SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    height: EDITION_ARROW_SIZE,
    justifyContent: "center",
    position: "absolute",
    right: EDITION_ARROW_EDGE_INSET,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    width: EDITION_ARROW_SIZE
  },
  editionPageCount: { marginTop: 8, textAlign: "center" },
  editionPageGrid: {
    alignContent: "flex-start",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: EDITION_GRID_GAP,
    width: EDITION_GRID_WIDTH
  },
  editionPager: { flexGrow: 0 },
  editionPagerContent: {
    gap: EDITION_PAGE_GAP,
    paddingHorizontal: 20
  },
  editionSearch: { marginBottom: 18, marginHorizontal: 20 },
  editionSearchEmpty: { gap: 6, marginHorizontal: 20, minHeight: 180, paddingVertical: 44 },
  editionSearchReset: { justifyContent: "center", marginTop: 6, minHeight: 44 },
  editionShelf: { position: "relative" },
  editionManifesto: {
    height: 268,
    justifyContent: "space-between",
    overflow: "hidden",
    padding: 16,
    width: EDITION_WIDE_WIDTH
  },
  editionTile: { justifyContent: "space-between", overflow: "hidden", padding: 10 },
  editionTilePrimary: { height: EDITION_PRIMARY_HEIGHT, width: EDITION_WIDE_WIDTH },
  editionTileSecondary: { height: EDITION_SECONDARY_HEIGHT, width: EDITION_HALF_WIDTH },
  editionTopLine: {
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 6
  },
  editionTopMeta: { alignItems: "center", flexDirection: "row", gap: 6 },
  editorialHeading: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginHorizontal: 20,
    paddingBottom: 16,
    paddingTop: 54
  },
  editorialHeadingCopy: { gap: 1 },
  empty: { gap: 6, marginHorizontal: 20, minHeight: 116, paddingVertical: 32 },
  eyebrow: { letterSpacing: 1.5 },
  headingRule: { flex: 1, height: StyleSheet.hairlineWidth, marginLeft: 4 },
  heroCard: {
    height: 520,
    justifyContent: "space-between",
    marginRight: 14,
    overflow: "hidden",
    padding: 16,
    width: HERO_WIDTH
  },
  heroCopy: { gap: 7, marginLeft: 18, padding: 16 },
  generatingCopy: {
    alignItems: "center",
    flex: 1,
    gap: 12,
    justifyContent: "center",
    paddingHorizontal: 28
  },
  generatingTitle: { fontFamily: "Georgia", fontSize: 32, fontWeight: "700", lineHeight: 38 },
  heroList: { paddingHorizontal: 20 },
  heroTitle: {
    color: "#FFFFFF",
    fontFamily: "Georgia",
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -1.4,
    lineHeight: 37
  },
  heroTop: {
    borderBottomColor: "rgba(255,255,255,0.65)",
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 8
  },
  heroTopMeta: { alignItems: "center", flexDirection: "row", gap: 7 },
  inverseText: { color: "#FFFFFF" },
  inverseMuted: { color: "rgba(255,255,255,0.65)" },
  manifestoLine: { backgroundColor: "rgba(255,255,255,0.22)", height: 1, width: "100%" },
  manifestoLines: { gap: 7 },
  manifestoLineShort: { backgroundColor: "rgba(255,255,255,0.5)", height: 2, width: "48%" },
  manifestoTitle: {
    color: "#FFFFFF",
    fontFamily: "Georgia",
    fontSize: 31,
    fontWeight: "700",
    letterSpacing: -1.1,
    lineHeight: 34
  },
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
    fontFamily: "Georgia",
    fontSize: 31,
    fontWeight: "700",
    letterSpacing: -1,
    lineHeight: 36
  },
  templateCard: {
    borderWidth: 1,
    gap: 12,
    height: 470,
    marginRight: 12,
    padding: 12,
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
  templatePreview: { borderWidth: StyleSheet.hairlineWidth, height: 292, overflow: "hidden" },
  templateSelect: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 44,
    paddingHorizontal: 14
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
