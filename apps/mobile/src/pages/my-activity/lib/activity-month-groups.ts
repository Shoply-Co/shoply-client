import type { ReviewSummary } from "@/entities/review";

export type ActivityGridItem =
  | {
      kind: "month";
      id: string;
      label: string;
    }
  | {
      kind: "review";
      id: string;
      review: ReviewSummary;
    };

interface ActivityMonthGroupOptions {
  locale?: string;
  timeZone?: string;
}

interface ActivityMonthGroup {
  key: string;
  label: string;
  sortKey: number;
  reviews: ReviewSummary[];
}

export function buildActivityMonthGridItems(
  reviews: readonly ReviewSummary[],
  options: ActivityMonthGroupOptions = {}
): ActivityGridItem[] {
  const formatter = new Intl.DateTimeFormat(options.locale ?? "ko-KR", {
    year: "numeric",
    month: "long",
    ...(options.timeZone ? { timeZone: options.timeZone } : {})
  });
  const groups = new Map<string, ActivityMonthGroup>();

  for (const review of reviews) {
    const timestamp = review.activityAt ?? review.publishedAt;
    const date = timestamp ? new Date(timestamp) : null;
    const validDate = date && Number.isFinite(date.getTime()) ? date : null;
    const dateParts = validDate ? formatter.formatToParts(validDate) : [];
    const year = Number.parseInt(dateParts.find((part) => part.type === "year")?.value ?? "", 10);
    const month = Number.parseInt(dateParts.find((part) => part.type === "month")?.value ?? "", 10);
    const hasCalendarMonth = Number.isInteger(year) && Number.isInteger(month);
    const key = hasCalendarMonth ? `${year}-${String(month).padStart(2, "0")}` : "unknown";
    const group = groups.get(key) ?? {
      key,
      label: validDate && hasCalendarMonth ? formatter.format(validDate) : "날짜 미상",
      sortKey: hasCalendarMonth ? year * 12 + month : Number.NEGATIVE_INFINITY,
      reviews: []
    };
    group.reviews.push(review);
    groups.set(key, group);
  }

  return [...groups.values()]
    .sort((a, b) => b.sortKey - a.sortKey)
    .flatMap((group): ActivityGridItem[] => [
      {
        kind: "month",
        id: `month:${group.key}`,
        label: group.label
      },
      ...group.reviews.map((review) => ({
        kind: "review" as const,
        id: `review:${review.id}`,
        review
      }))
    ]);
}
