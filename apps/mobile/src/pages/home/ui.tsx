import { HomeSectionList } from "@/widgets/home-section-list";
import { CreatorSelectionRail } from "@/widgets/creator-selection-rail";

export function HomePage() {
  return (
    <HomeSectionList
      renderDiscovery={({ categoryId }) => (
        <CreatorSelectionRail
          sourceSurface="home"
          heading="쇼플리 디스커버리"
          categoryId={categoryId}
        />
      )}
    />
  );
}
