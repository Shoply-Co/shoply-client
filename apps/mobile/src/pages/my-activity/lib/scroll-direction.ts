export type ActivityScrollDirection = "forward" | "backward";

export function resolveActivityScrollDirection(
  previousOffset: number,
  nextOffset: number,
  reportedDirection: ActivityScrollDirection | null
): ActivityScrollDirection | null {
  const previous = Math.max(0, previousOffset);
  const next = Math.max(0, nextOffset);

  if (next > previous && reportedDirection !== "forward") return "forward";
  if (next < previous && reportedDirection !== "backward") return "backward";
  return null;
}
