import { Image } from "expo-image";
import { Edit3, Plus, RefreshCw } from "lucide-react-native";
import { ReactNode, useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, ShoplyText, useShoplyTheme } from "@shoply/design-system";
import type {
  MagazineDeal,
  MagazineEditorialBlock,
  MagazineIssue,
  MagazineItem,
  MagazineLayout,
  MagazineSection
} from "@/entities/magazine";
import { DisclosureBadge } from "@/entities/review";
import type { DisclosureState } from "@/entities/review";
import { displayNickname } from "@/shared/lib/identity";
import { ShoplyWordmark } from "@/shared/ui/brand";
import { AdaptiveStickyHeader } from "@/shared/ui/adaptive-sticky-header";

interface MagazineIssueViewerProps {
  issue: MagazineIssue;
  editing?: boolean;
  onEditBlock?: (block: MagazineEditorialBlock) => void;
  onRegenerateBlock?: (block: MagazineEditorialBlock) => void;
  regeneratingBlockId?: string | null;
  onSelectReview?: (itemId: string) => void;
  onOpenReview?: (reviewId: string) => void;
  onMoveItem?: (sectionId: string, itemId: string, direction: -1 | 1) => void;
  onRemoveItem?: (itemId: string) => void;
  onEditSection?: (section: MagazineSection) => void;
  header?: ReactNode;
  footer?: ReactNode;
}

export function MagazineIssueViewer({
  issue,
  editing = false,
  onEditBlock,
  onRegenerateBlock,
  regeneratingBlockId,
  onSelectReview,
  onOpenReview,
  onMoveItem,
  onRemoveItem,
  onEditSection,
  header,
  footer
}: MagazineIssueViewerProps) {
  const theme = useShoplyTheme();
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const coverItem = issue.sections.flatMap((section) => section.items)[0];
  const coverImage = issue.coverImageUrl ?? coverItem?.facts?.mediaUrl ?? null;
  const dealsByItem = useMemo(() => {
    const map = new Map<string, MagazineDeal>();
    for (const deal of issue.deals) if (deal.itemId) map.set(deal.itemId, deal);
    return map;
  }, [issue.deals]);

  return (
    <View style={[styles.viewer, { backgroundColor: theme.semantic.color.background }]}>
      {header ? (
        <AdaptiveStickyHeader includeTopInset scrollY={scrollY} style={styles.stickyHeader}>
          {header}
        </AdaptiveStickyHeader>
      ) : null}
      <Animated.ScrollView
        accessibilityLabel={`${issue.issueLabel} 매거진`}
        contentContainerStyle={[
          styles.scrollContent,
          {
            backgroundColor: theme.semantic.color.background,
            paddingBottom: Math.max(insets.bottom + 8, editing ? 12 : 28)
          }
        ]}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        style={styles.scroll}
      >
        <MagazineCover issue={issue} imageUrl={coverImage} />
        <View style={styles.disclosureRow}>
          <ShoplyText
            variant="caption"
            color="textMuted"
            numberOfLines={2}
            style={styles.disclosureCopy}
          >
            {issue.issueType === "custom"
              ? "선택한 리뷰의 에디토리얼 문장에만 AI를 활용합니다."
              : issue.revision.aiDisclosure}
          </ShoplyText>
          <ShoplyText
            variant="caption"
            color="textMuted"
            numberOfLines={1}
            style={styles.disclosureStatus}
          >
            {issue.status === "published" ? "PUBLISHED" : "PRIVATE DRAFT"}
          </ShoplyText>
        </View>

        {issue.revision.editorLetter ? (
          <View style={[styles.editorLetter, { borderColor: theme.semantic.color.borderStrong }]}>
            <ShoplyText variant="caption" color="primary" style={styles.uppercase}>
              EDITOR&apos;S LETTER
            </ShoplyText>
            <ShoplyText variant="bodyLg" style={styles.serifBody}>
              {issue.revision.editorLetter}
            </ShoplyText>
          </View>
        ) : null}

        {issue.sections.map((section, index) => {
          const layout = section.layoutOverride ?? issue.baseLayout;
          return (
            <View key={section.id}>
              {index > 0 ? (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[
                    styles.sectionDivider,
                    { backgroundColor: theme.semantic.color.borderStrong }
                  ]}
                />
              ) : null}
              <MagazineSectionView
                section={section}
                sectionIndex={index}
                sectionCount={issue.sections.length}
                layout={layout}
                cadence={issue.cadence}
                dealsByItem={dealsByItem}
                canEdit={editing && issue.isOwner && issue.issueType === "custom"}
                onEditBlock={onEditBlock}
                onEditSection={onEditSection}
                onRegenerateBlock={onRegenerateBlock}
                regeneratingBlockId={regeneratingBlockId}
                onSelectReview={onSelectReview}
                onOpenReview={onOpenReview}
                onMoveItem={onMoveItem}
                onRemoveItem={onRemoveItem}
              />
            </View>
          );
        })}
        {footer}
      </Animated.ScrollView>
    </View>
  );
}

function MagazineCover({ issue, imageUrl }: { issue: MagazineIssue; imageUrl: string | null }) {
  const theme = useShoplyTheme();
  const blankEdition = issue.issueType === "custom" && !imageUrl;
  const coverText = imageUrl ? styles.coverText : { color: theme.semantic.color.text };
  return (
    <View
      accessibilityLabel={`${issue.issueLabel} 표지, ${issue.revision.coverTitle ?? "쇼플리 매거진"}`}
      style={[
        styles.cover,
        blankEdition ? styles.blankEditionCover : null,
        {
          backgroundColor: theme.semantic.color.surfaceMuted
        }
      ]}
    >
      {imageUrl ? (
        <Image
          accessibilityLabel="매거진 표지 사진"
          contentFit="cover"
          source={{ uri: imageUrl }}
          style={StyleSheet.absoluteFill}
          transition={180}
        />
      ) : null}
      <View
        style={[
          styles.coverTopLine,
          { borderColor: imageUrl ? "rgba(255,255,255,0.72)" : theme.semantic.color.borderStrong }
        ]}
      >
        <ShoplyText variant="caption" style={coverText}>
          {issue.issueLabel}
        </ShoplyText>
        <ShoplyText variant="caption" style={coverText}>
          NO. {issue.revision.revisionNumber}
        </ShoplyText>
      </View>
      <View
        style={[
          styles.coverCaptionPanel,
          blankEdition
            ? { borderColor: theme.semantic.color.borderStrong }
            : { backgroundColor: theme.semantic.color.mediaScrimStrong }
        ]}
      >
        <ShoplyText
          style={[styles.coverTitle, blankEdition ? { color: theme.semantic.color.text } : null]}
          numberOfLines={2}
        >
          {issue.revision.coverTitle ?? (blankEdition ? "UNTITLED / EDITION" : "THIS WEEK, EDITED")}
        </ShoplyText>
        <ShoplyText variant="bodyMd" style={coverText} numberOfLines={3}>
          {issue.revision.coverSubtitle ??
            (blankEdition ? "빈 지면을 누르고, 당신의 리뷰로 한 장씩 완성하세요." : null)}
        </ShoplyText>
        {(issue.revision.coverLines ?? []).length ? (
          <View style={styles.coverLines}>
            {(issue.revision.coverLines ?? []).slice(0, 3).map((line) => (
              <ShoplyText key={line} variant="caption" style={coverText} numberOfLines={1}>
                — {line}
              </ShoplyText>
            ))}
          </View>
        ) : null}
      </View>
    </View>
  );
}

function MagazineSectionView({
  section,
  sectionIndex,
  sectionCount,
  layout,
  cadence,
  dealsByItem,
  canEdit,
  onEditBlock,
  onEditSection,
  onRegenerateBlock,
  regeneratingBlockId,
  onSelectReview,
  onOpenReview,
  onMoveItem,
  onRemoveItem
}: {
  section: MagazineSection;
  sectionIndex: number;
  sectionCount: number;
  layout: MagazineLayout;
  cadence: MagazineIssue["cadence"];
  dealsByItem: Map<string, MagazineDeal>;
  canEdit: boolean;
  onEditBlock?: (block: MagazineEditorialBlock) => void;
  onEditSection?: (section: MagazineSection) => void;
  onRegenerateBlock?: (block: MagazineEditorialBlock) => void;
  regeneratingBlockId?: string | null;
  onSelectReview?: (itemId: string) => void;
  onOpenReview?: (reviewId: string) => void;
  onMoveItem?: (sectionId: string, itemId: string, direction: -1 | 1) => void;
  onRemoveItem?: (itemId: string) => void;
}) {
  const theme = useShoplyTheme();
  return (
    <View accessibilityLabel={`${section.title} 섹션`} style={styles.section}>
      <View style={styles.sectionHeading}>
        <View style={{ flex: 1 }}>
          <View style={styles.sectionFolioRow}>
            <ShoplyText variant="caption" color="primary" style={styles.uppercase}>
              {section.kicker ?? "THE SHOPLY EDIT"}
            </ShoplyText>
            <ShoplyText variant="caption" color="textMuted" style={styles.folioNumerals}>
              {String(sectionIndex + 1).padStart(2, "0")} /{" "}
              {String(sectionCount).padStart(2, "0")}
            </ShoplyText>
          </View>
          <View style={styles.sectionTitleRow}>
            <ShoplyText style={[styles.sectionTitle, layout === "zine" ? styles.zineTitle : null]}>
              {section.title}
            </ShoplyText>
            {canEdit && onEditSection ? (
              <Button
                accessibilityLabel={`${section.title} 섹션명 바꾸기`}
                icon={<Edit3 size={17} color={theme.semantic.color.primary} />}
                onPress={() => onEditSection(section)}
                size="icon"
                variant="tertiary"
              />
            ) : null}
          </View>
          <View
            style={[
              styles.sectionTitleRule,
              { backgroundColor: theme.semantic.color.borderStrong }
            ]}
          />
          {section.intro ? (
            <ShoplyText variant="bodyMd" color="textMuted" style={styles.sectionIntro}>
              {section.intro}
            </ShoplyText>
          ) : null}
        </View>
      </View>
      <View
        style={
          layout === "edit"
            ? styles.editGrid
            : layout === "zine"
              ? styles.zineGrid
              : styles.atelierGrid
        }
      >
        {section.items.map((item, index) => (
          <MagazineItemCard
            key={item.id}
            item={item}
            index={index}
            layout={layout}
            cadence={cadence}
            deal={dealsByItem.get(item.id)}
            canEdit={canEdit}
            onEditBlock={onEditBlock}
            onRegenerateBlock={onRegenerateBlock}
            regeneratingBlockId={regeneratingBlockId}
            onSelectReview={onSelectReview}
            onOpenReview={onOpenReview}
            onMoveItem={onMoveItem}
            onRemoveItem={onRemoveItem}
            sectionId={section.id}
          />
        ))}
      </View>
    </View>
  );
}

function MagazineItemCard({
  item,
  index,
  layout,
  cadence,
  deal,
  canEdit,
  onEditBlock,
  onRegenerateBlock,
  regeneratingBlockId,
  onSelectReview,
  onOpenReview,
  onMoveItem,
  onRemoveItem,
  sectionId
}: {
  item: MagazineItem;
  index: number;
  layout: MagazineLayout;
  cadence: MagazineIssue["cadence"];
  deal?: MagazineDeal;
  canEdit: boolean;
  onEditBlock?: (block: MagazineEditorialBlock) => void;
  onRegenerateBlock?: (block: MagazineEditorialBlock) => void;
  regeneratingBlockId?: string | null;
  onSelectReview?: (itemId: string) => void;
  onOpenReview?: (reviewId: string) => void;
  onMoveItem?: (sectionId: string, itemId: string, direction: -1 | 1) => void;
  onRemoveItem?: (itemId: string) => void;
  sectionId: string;
}) {
  const theme = useShoplyTheme();
  const facts = item.facts;
  const authorNickname = displayNickname(facts?.authorNickname, "shoply_editor");
  const sourceLabel = recommendationSourceLabel(item.recommendationSource);
  const placement = editorialPlacement(layout, index, cadence);
  const sideBySide = placement === "side" || placement === "sideReverse";
  const cardStyle = [
    styles.itemCard,
    layout === "edit" ? styles.editCard : layout === "zine" ? styles.zineCard : styles.atelierCard,
    placement === "lead" ? styles.leadCard : null,
    placement === "compact" ? styles.compactCard : null,
    placement === "offset" ? styles.offsetCard : null,
    sideBySide ? styles.sideCard : null,
    placement === "sideReverse" ? styles.sideReverseCard : null,
    layout === "zine" && index % 2 === 1 ? styles.zineCardTiltRight : null
  ];
  const photoFrameStyle = [
    styles.photoFrame,
    placement === "lead"
      ? styles.leadPhoto
      : placement === "compact"
        ? styles.compactPhoto
        : placement === "offset"
          ? styles.offsetPhoto
          : styles.sidePhoto
  ];
  const disclosure = normalizeDisclosure(facts?.disclosureState);
  const cropX = numericCrop(item.cropPayload, "x", 0.5);
  const cropY = numericCrop(item.cropPayload, "y", 0.5);
  const cropZoom = Math.min(2.5, Math.max(1, numericCrop(item.cropPayload, "zoom", 1)));

  if (!facts) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`빈 에디션 슬롯 ${index + 1}, 내 리뷰 선택`}
        disabled={!canEdit || !onSelectReview}
        onPress={() => onSelectReview?.(item.id)}
        style={({ pressed }) => [cardStyle, { opacity: pressed ? 0.78 : 1 }]}
      >
        <View
          style={[
            photoFrameStyle,
            styles.blankPhoto,
            {
              backgroundColor: theme.semantic.color.surfaceMuted,
              borderColor: theme.semantic.color.borderStrong
            }
          ]}
        >
          <View style={[styles.blankPlus, { backgroundColor: theme.semantic.color.primarySoft }]}>
            <Plus size={22} color={theme.semantic.color.primary} />
          </View>
          <ShoplyText variant="labelLg" color="primary">
            내 리뷰 놓기
          </ShoplyText>
        </View>
        <View
          style={[
            styles.itemMeta,
            sideBySide ? styles.sideMeta : null,
            placement === "lead" ? styles.leadMeta : null
          ]}
        >
          <View
            style={[styles.blankTextRule, { backgroundColor: theme.semantic.color.borderStrong }]}
          />
          <ShoplyText variant="caption" color="primary">
            PHOTO + EDITORIAL COPY
          </ShoplyText>
          <ShoplyText variant="bodyMd" color="textMuted">
            리뷰를 선택하면 사진과 에디토리얼 문장이 이 칸에 함께 배치됩니다.
          </ShoplyText>
        </View>
      </Pressable>
    );
  }

  return (
    <View style={cardStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${facts?.productName ?? "매거진 속"} 리뷰 상세 보기`}
        accessibilityState={{ disabled: canEdit || !item.reviewId || !onOpenReview }}
        disabled={canEdit || !item.reviewId || !onOpenReview}
        onPress={() => item.reviewId && onOpenReview?.(item.reviewId)}
        style={[
          photoFrameStyle,
          {
            backgroundColor: theme.semantic.color.surfaceMuted
          }
        ]}
      >
        {facts?.mediaUrl ? (
          <Image
            accessibilityLabel={`${facts.brandName ?? "브랜드"} ${facts.productName ?? "아이템"} 사진`}
            contentFit="cover"
            contentPosition={{ left: `${cropX * 100}%`, top: `${cropY * 100}%` }}
            source={{ uri: facts.mediaUrl }}
            style={[StyleSheet.absoluteFill, { transform: [{ scale: cropZoom }] }]}
            transition={180}
          />
        ) : (
          <View style={styles.photoFallback}>
            <ShoplyWordmark width={96} />
          </View>
        )}
      </Pressable>

      <View
        style={[
          styles.itemMeta,
          sideBySide ? styles.sideMeta : null,
          placement === "lead" ? styles.leadMeta : null
        ]}
      >
        <View style={styles.sourceRow}>
          <ShoplyText variant="caption" color="primary" style={styles.folioNumerals}>
            FIG. {String(index + 1).padStart(2, "0")}
          </ShoplyText>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.sourceRule, { backgroundColor: theme.semantic.color.borderStrong }]}
          />
          <ShoplyText variant="caption" color="textMuted">
            {sourceLabel}
          </ShoplyText>
        </View>
        <View style={styles.badgeRow}>
          {disclosure !== "none" ? <DisclosureBadge compact state={disclosure} /> : null}
          {facts?.purchaseVerifiedStatus === "verified" ? (
            <View
              style={[
                styles.sourcePill,
                { borderColor: theme.semantic.color.success, borderWidth: 1 }
              ]}
            >
              <ShoplyText variant="caption" color="success">
                구매인증
              </ShoplyText>
            </View>
          ) : null}
        </View>

        {canEdit ? (
          <View style={styles.itemEditActions}>
            <Button
              accessibilityLabel="이 슬롯의 리뷰 변경"
              icon={<RefreshCw size={14} color={theme.semantic.color.primary} />}
              label="리뷰 변경"
              onPress={() => onSelectReview?.(item.id)}
              size="sm"
              variant="tertiary"
            />
            {onMoveItem ? (
              <Button
                accessibilityLabel="아이템을 앞으로 이동"
                label="앞으로"
                onPress={() => onMoveItem(sectionId, item.id, -1)}
                size="sm"
                variant="tertiary"
              />
            ) : null}
            {onMoveItem ? (
              <Button
                accessibilityLabel="아이템을 뒤로 이동"
                label="뒤로"
                onPress={() => onMoveItem(sectionId, item.id, 1)}
                size="sm"
                variant="tertiary"
              />
            ) : null}
            {onRemoveItem ? (
              <Button
                accessibilityLabel="매거진에서 아이템 제거"
                label="제거"
                onPress={() => onRemoveItem(item.id)}
                size="sm"
                variant="tertiary"
              />
            ) : null}
          </View>
        ) : null}

        {layout === "edit" && facts?.purchasePrice != null ? (
          <View style={styles.priceRow}>
            <ShoplyText variant="titleMd">
              {formatPrice(facts.purchasePrice, facts.currency)}
            </ShoplyText>
            {deal ? (
              <View
                style={[styles.dealBadge, { backgroundColor: theme.semantic.color.dangerFill }]}
              >
                <ShoplyText variant="labelMd" style={{ color: theme.semantic.color.textInverse }}>
                  {deal.discountPercent}% OFF
                </ShoplyText>
              </View>
            ) : null}
          </View>
        ) : null}

        <EditorialCopy
          block={item.editorialCaption}
          emphasis={placement === "lead" ? "lead" : placement === "compact" ? "compact" : "default"}
          canEdit={canEdit}
          onEdit={onEditBlock}
          onRegenerate={onRegenerateBlock}
          regenerating={regeneratingBlockId === item.editorialCaption?.id}
        />
        {item.body ? (
          <EditorialCopy
            block={item.body}
            body
            emphasis={placement === "compact" ? "compact" : "default"}
            canEdit={canEdit}
            onEdit={onEditBlock}
            onRegenerate={onRegenerateBlock}
            regenerating={regeneratingBlockId === item.body.id}
          />
        ) : null}

        <ShoplyText variant="caption" color="textMuted" style={styles.factualCaption}>
          〈{facts?.merchantName ?? "SHOPLY"}, {facts?.brandName ?? "BRAND"} ·{" "}
          {facts?.productName ?? "ITEM"}〉
        </ShoplyText>

        {deal ? (
          <View style={[styles.dealPanel, { borderColor: theme.semantic.color.dangerFill }]}>
            <ShoplyText variant="labelMd" color="danger">
              이번 호 {deal.discountPercent}% 특가
            </ShoplyText>
            <ShoplyText variant="caption" color="textMuted">
              에디터 제공 정보 · {formatDate(deal.endsAt)}까지
            </ShoplyText>
          </View>
        ) : null}

        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${authorNickname} 리뷰 원문 보기`}
          disabled={!item.reviewId || !onOpenReview}
          onPress={() => item.reviewId && onOpenReview?.(item.reviewId)}
          style={styles.photoCredit}
        >
          <ShoplyText variant="caption" color="textMuted">
            PHOTO / {authorNickname} · 원문 보기
          </ShoplyText>
        </Pressable>
      </View>
    </View>
  );
}

function EditorialCopy({
  block,
  body = false,
  emphasis = "default",
  canEdit,
  onEdit,
  onRegenerate,
  regenerating
}: {
  block?: MagazineEditorialBlock | null;
  body?: boolean;
  emphasis?: "default" | "lead" | "compact";
  canEdit: boolean;
  onEdit?: (block: MagazineEditorialBlock) => void;
  onRegenerate?: (block: MagazineEditorialBlock) => void;
  regenerating: boolean;
}) {
  const theme = useShoplyTheme();
  if (!block) return null;
  return (
    <View style={[styles.copyBlock, body ? styles.bodyBlock : null]}>
      <ShoplyText
        variant={body || emphasis === "compact" ? "bodyMd" : "bodyLg"}
        style={[
          body ? styles.bodyCopy : styles.captionCopy,
          !body && emphasis === "lead" ? styles.leadCaptionCopy : null,
          emphasis === "compact" ? styles.compactCopy : null
        ]}
      >
        {block.text}
      </ShoplyText>
      {canEdit ? (
        <View style={styles.copyActions}>
          <Button
            accessibilityLabel="이 문장 수정"
            icon={<Edit3 size={14} color={theme.semantic.color.primary} />}
            label="수정"
            onPress={() => onEdit?.(block)}
            size="sm"
            variant="tertiary"
          />
          <Button
            accessibilityLabel="이 문장만 AI로 다시 쓰기"
            disabled={regenerating}
            icon={<RefreshCw size={14} color={theme.semantic.color.primary} />}
            label={regenerating ? "작성 중" : "다시 쓰기"}
            onPress={() => onRegenerate?.(block)}
            size="sm"
            variant="tertiary"
          />
        </View>
      ) : null}
    </View>
  );
}

function editorialPlacement(
  layout: MagazineLayout,
  index: number,
  cadence: MagazineIssue["cadence"]
) {
  if (cadence === "monthly") {
    const monthlyRhythm = layout === "atelier"
      ? ["lead", "side", "offset", "sideReverse", "lead"]
      : layout === "zine"
        ? ["lead", "offset", "sideReverse", "side", "lead"]
        : ["side", "lead", "sideReverse", "offset", "side"];
    return monthlyRhythm[index % monthlyRhythm.length] as
      | "lead"
      | "side"
      | "offset"
      | "sideReverse";
  }
  if (layout === "edit") {
    if (index % 5 === 0) return "side" as const;
    return "compact" as const;
  }
  if (layout === "zine") {
    if (index % 4 === 0) return "lead" as const;
    if (index % 4 === 1) return "compact" as const;
    if (index % 4 === 2) return "offset" as const;
    return "side" as const;
  }
  if (index % 5 === 0) return "lead" as const;
  if (index % 5 === 1 || index % 5 === 2) return "compact" as const;
  if (index % 5 === 3) return "side" as const;
  return "offset" as const;
}

function recommendationSourceLabel(value: string) {
  if (value === "activity") return "내 활동 기반";
  if (value === "taste") return "취향 기반";
  if (value === "popular") return "인기 기반";
  return "에디터 픽";
}

function normalizeDisclosure(value?: string): DisclosureState {
  return ["none", "direct_purchase", "affiliate", "sponsored", "ad", "provided"].includes(
    value ?? ""
  )
    ? (value as DisclosureState)
    : "none";
}

function formatPrice(amount: number, currency: string) {
  if (currency === "KRW") return `${Math.round(amount).toLocaleString("ko-KR")}원`;
  return `${currency} ${amount.toLocaleString("ko-KR")}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric" }).format(
    new Date(value)
  );
}

function numericCrop(payload: Record<string, unknown> | undefined, key: string, fallback: number) {
  const value = Number(payload?.[key]);
  return Number.isFinite(value) ? value : fallback;
}

const styles = StyleSheet.create({
  atelierCard: { width: "62%" },
  atelierGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  badgeRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 6 },
  blankEditionCover: { height: 540 },
  blankPhoto: {
    alignItems: "center",
    borderStyle: "dashed",
    borderWidth: 1.2,
    gap: 7,
    justifyContent: "center",
    minHeight: 168
  },
  blankPlus: {
    alignItems: "center",
    borderRadius: 999,
    height: 44,
    justifyContent: "center",
    width: 44
  },
  blankTextRule: { height: StyleSheet.hairlineWidth, width: "100%" },
  bodyBlock: { marginTop: 2 },
  bodyCopy: { fontSize: 15, lineHeight: 24 },
  captionCopy: {
    fontFamily: "Georgia",
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: -0.25,
    lineHeight: 25
  },
  compactCard: { width: "47%" },
  compactPhoto: { aspectRatio: 0.76, minHeight: 200 },
  compactCopy: { fontSize: 14, lineHeight: 21 },
  copyActions: { flexDirection: "row", gap: 4, marginTop: 4 },
  copyBlock: { gap: 2 },
  cover: { height: 610, justifyContent: "space-between", overflow: "hidden", padding: 20 },
  coverCaptionPanel: {
    alignSelf: "stretch",
    borderTopWidth: 1,
    gap: 8,
    marginBottom: 8,
    padding: 18
  },
  coverLines: { gap: 3, marginTop: 6 },
  coverText: {
    color: "#FFFFFF",
    textShadowColor: "rgba(0,0,0,0.35)",
    textShadowOffset: { height: 1, width: 0 },
    textShadowRadius: 4
  },
  coverTitle: {
    color: "#FFFFFF",
    fontFamily: "Georgia",
    fontSize: 42,
    fontWeight: "700",
    letterSpacing: -1.8,
    lineHeight: 45
  },
  coverTopLine: {
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingBottom: 10
  },
  dealBadge: { borderRadius: 4, paddingHorizontal: 7, paddingVertical: 4 },
  dealPanel: { borderLeftWidth: 3, gap: 2, marginTop: 6, paddingLeft: 10 },
  disclosureRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 10
  },
  disclosureCopy: { flex: 1, lineHeight: 17 },
  disclosureStatus: { flexShrink: 0 },
  editCard: { width: "48%" },
  editGrid: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between" },
  editorLetter: {
    borderLeftWidth: 2,
    gap: 10,
    marginHorizontal: 26,
    marginVertical: 30,
    paddingLeft: 18
  },
  factualCaption: { fontFamily: "Georgia", lineHeight: 18, marginTop: 3 },
  folioNumerals: { fontVariant: ["tabular-nums"], letterSpacing: 1 },
  itemCard: { marginBottom: 28 },
  itemMeta: { gap: 8, paddingTop: 10 },
  itemEditActions: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 2 },
  leadCaptionCopy: { fontSize: 25, letterSpacing: -0.65, lineHeight: 31 },
  leadCard: { width: "100%" },
  leadPhoto: { aspectRatio: 0.9, marginHorizontal: -20, minHeight: 360, width: "auto" },
  leadMeta: { alignSelf: "flex-end", width: "86%" },
  offsetCard: { marginLeft: "34%", width: "66%" },
  offsetPhoto: { aspectRatio: 0.88, minHeight: 250 },
  photoCredit: { justifyContent: "center", minHeight: 30 },
  photoFallback: { alignItems: "center", flex: 1, justifyContent: "center" },
  photoFrame: { alignSelf: "stretch", flexShrink: 0, overflow: "hidden", width: "100%" },
  priceRow: { alignItems: "center", flexDirection: "row", flexWrap: "wrap", gap: 8 },
  scroll: { flex: 1 },
  scrollContent: {},
  stickyHeader: {
    paddingVertical: 2
  },
  section: { paddingBottom: 6, paddingHorizontal: 20, paddingTop: 22, position: "relative" },
  sectionDivider: { height: StyleSheet.hairlineWidth, marginHorizontal: 20 },
  sectionFolioRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5
  },
  sectionHeading: { marginBottom: 22 },
  sectionIntro: {
    alignSelf: "flex-end",
    fontSize: 15,
    lineHeight: 24,
    marginTop: 10,
    width: "86%"
  },
  sectionTitle: {
    flex: 1,
    fontFamily: "Georgia",
    fontSize: 32,
    fontWeight: "700",
    letterSpacing: -1.2,
    lineHeight: 38
  },
  sectionTitleRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  sectionTitleRule: { height: StyleSheet.hairlineWidth, marginTop: 12, width: 44 },
  serifBody: { fontFamily: "Georgia", fontSize: 16, fontWeight: "400", lineHeight: 27 },
  sideCard: { alignItems: "stretch", flexDirection: "row", gap: 14, width: "100%" },
  sideMeta: { flex: 1, paddingTop: 0 },
  sidePhoto: { minHeight: 236, width: "48%" },
  sideReverseCard: { flexDirection: "row-reverse" },
  sourcePill: {
    alignItems: "center",
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 24,
    paddingHorizontal: 8
  },
  sourceRow: { alignItems: "center", flexDirection: "row", gap: 8 },
  sourceRule: { flex: 1, height: StyleSheet.hairlineWidth },
  uppercase: { letterSpacing: 1.2 },
  viewer: { flex: 1, overflow: "hidden" },
  zineCard: { transform: [{ rotate: "-1deg" }], width: "70%" },
  zineCardTiltRight: { transform: [{ rotate: "1.6deg" }] },
  zineGrid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: 2 },
  zineTitle: {
    fontFamily: undefined,
    fontSize: 38,
    fontWeight: "900",
    letterSpacing: -2,
    lineHeight: 40,
    textTransform: "uppercase"
  }
});
