export {
  magazineKeys,
  useCustomMagazineSources,
  useMagazineIssue,
  useMyMagazines,
  usePublicProfileMagazines
} from "./api/magazine-queries";
export { isMagazineGeneratingStatus } from "./model/status";
export { SelectionPrivacyBadge } from "./ui/selection-privacy-badge";
export type {
  MagazineDeal,
  MagazineEditorialBlock,
  MagazineIssue,
  MagazineItem,
  MagazineLayout,
  MagazineSection,
  MagazineSummary
} from "@/shared/api/generated/shoply";
