import type { HomeSection } from "@/shared/api/generated/shoply";

export type HomeSectionFeedItem =
  | {
      type: "home-section";
      id: string;
      section: HomeSection;
    }
  | {
      type: "home-section-warm-sentinel";
      id: string;
      sectionId: string;
      section: HomeSection;
    };

export function homeSectionFeedItems(placement: {
  id: string;
  section: HomeSection;
}): HomeSectionFeedItem[] {
  const content: HomeSectionFeedItem = {
    type: "home-section",
    id: placement.id,
    section: placement.section
  };
  if (!isReviewRailSection(placement.section)) return [content];

  return [
    content,
    {
      type: "home-section-warm-sentinel",
      id: `${placement.id}:trailing-warm`,
      sectionId: placement.id,
      section: placement.section
    }
  ];
}

function isReviewRailSection(section: HomeSection) {
  return section.key === "hot-reviews" || section.key === "monthly-category";
}
