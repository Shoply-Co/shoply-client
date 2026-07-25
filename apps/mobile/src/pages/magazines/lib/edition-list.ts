import type { MagazineSummary } from "@/entities/magazine";

export function sortEditionsByRecent(issues: MagazineSummary[]) {
  return [...issues].sort((left, right) => {
    const sequenceDifference = editionSequence(right.issueLabel) - editionSequence(left.issueLabel);
    if (sequenceDifference) return sequenceDifference;
    return dateValue(right.updatedAt) - dateValue(left.updatedAt);
  });
}

export function filterEditions(issues: MagazineSummary[], query: string) {
  const terms = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return issues;

  return issues.filter((issue) => {
    const searchableText = normalizeSearchText(
      [issue.issueLabel, issue.coverTitle, issue.coverSubtitle].filter(Boolean).join(" ")
    );
    return terms.every((term) => searchableText.includes(term));
  });
}

function editionSequence(label: string) {
  const matched = label.match(/(\d+)\s*$/);
  return matched ? Number(matched[1]) : 0;
}

function dateValue(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function normalizeSearchText(value: string) {
  return value.normalize("NFKC").toLocaleLowerCase("ko-KR").trim();
}
