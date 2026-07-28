import { describe, expect, it } from "vitest";
import {
  discardDownstreamHomeCategoryRailReviewIds,
  homeCategoryRailCandidateIdentity,
  homeCategoryRailCandidateOffset,
  homeCategoryRailCandidateStartIndex,
  homeCategoryRailQueueIsExhausted,
  homeCategoryRailScheduledSlotCount,
  homeCategoryRailTailSlotIndexes,
  withHomeCategoryRailSlotResolution,
  type HomeCategoryRailSlotResolutions
} from "./home-category-rail-queue";

describe("home category rail queue", () => {
  it("changes candidate identity when the category order changes", () => {
    expect(homeCategoryRailCandidateIdentity(["tops", "bottoms", "skincare"])).not.toBe(
      homeCategoryRailCandidateIdentity(["bottoms", "tops", "skincare"])
    );
  });

  it("starts the first slot at the first category", () => {
    expect(homeCategoryRailCandidateStartIndex(0, {}, 5)).toBe(0);
  });

  it("waits for every previous slot before assigning the next category", () => {
    expect(
      homeCategoryRailCandidateStartIndex(
        2,
        {
          0: resolution(["tops"], "tops")
        },
        5
      )
    ).toBeNull();
  });

  it("waits while a previous slot is still searching past an empty category", () => {
    expect(
      homeCategoryRailCandidateStartIndex(
        1,
        {
          0: resolution(["tops"], null, "searching")
        },
        5
      )
    ).toBeNull();
  });

  it("advances past empty categories consumed by earlier slots", () => {
    const resolutions: HomeCategoryRailSlotResolutions = {
      0: resolution(["tops", "bottoms"], "bottoms"),
      1: resolution(["skincare"], "skincare")
    };

    expect(homeCategoryRailCandidateStartIndex(1, resolutions, 5)).toBe(2);
    expect(homeCategoryRailCandidateStartIndex(2, resolutions, 5)).toBe(3);
  });

  it("restores a slot's current candidate after it is recycled", () => {
    expect(homeCategoryRailCandidateOffset()).toBe(0);
    expect(
      homeCategoryRailCandidateOffset(resolution(["tops", "bottoms"], null, "searching"))
    ).toBe(2);
    expect(
      homeCategoryRailCandidateOffset(resolution(["tops", "bottoms", "skincare"], "skincare"))
    ).toBe(2);
  });

  it("marks the queue exhausted only after every category was attempted", () => {
    expect(
      homeCategoryRailQueueIsExhausted(
        {
          0: resolution(["tops", "bottoms"], "bottoms")
        },
        3
      )
    ).toBe(false);
    expect(
      homeCategoryRailQueueIsExhausted(
        {
          0: resolution(["tops", "bottoms"], "bottoms"),
          1: resolution(["skincare"], null, "exhausted")
        },
        3
      )
    ).toBe(true);
  });

  it("keeps all future slots scheduled until the queue is exhausted", () => {
    expect(
      homeCategoryRailScheduledSlotCount(
        {
          0: resolution(["tops", "bottoms"], "bottoms")
        },
        3
      )
    ).toBe(3);
  });

  it("removes the final empty slot after every category was attempted", () => {
    expect(
      homeCategoryRailScheduledSlotCount(
        {
          0: resolution(["tops", "bottoms"], "bottoms"),
          1: resolution(["skincare"], null, "exhausted")
        },
        3
      )
    ).toBe(1);
  });

  it("drops downstream resolutions when an earlier slot changes", () => {
    expect(
      withHomeCategoryRailSlotResolution(
        {
          0: resolution(["tops"], "tops"),
          1: resolution(["bottoms"], "bottoms"),
          2: resolution(["skincare"], "skincare")
        },
        1,
        resolution(["bottoms", "skincare"], "skincare")
      )
    ).toEqual({
      0: resolution(["tops"], "tops"),
      1: resolution(["bottoms", "skincare"], "skincare")
    });
  });

  it("drops downstream review ids while preserving the hot and changed rails", () => {
    expect(
      discardDownstreamHomeCategoryRailReviewIds(
        {
          hot: ["hot-1"],
          tops: ["top-1"],
          bottoms: ["bottom-1"],
          skincare: ["skin-1"]
        },
        new Map([
          ["tops", 0],
          ["bottoms", 1],
          ["skincare", 2]
        ]),
        1
      )
    ).toEqual({
      hot: ["hot-1"],
      tops: ["top-1"],
      bottoms: ["bottom-1"]
    });
  });

  it("appends only the first unresolved category slot at the end of a terminal feed", () => {
    expect(
      homeCategoryRailTailSlotIndexes(
        [20, 56, 92, 128],
        40,
        {
          0: resolution(["tops"], "tops")
        },
        true
      )
    ).toEqual([1]);
    expect(
      homeCategoryRailTailSlotIndexes(
        [20, 56, 92, 128],
        40,
        {
          0: resolution(["tops"], "tops"),
          1: resolution(["bottoms"], "bottoms")
        },
        true
      )
    ).toEqual([1, 2]);
  });

  it("waits for every in-feed category slot before appending a tail frontier", () => {
    expect(homeCategoryRailTailSlotIndexes([20, 56, 92], 60, {}, true)).toEqual([]);
  });

  it("does not append category slots while more feed pages are available", () => {
    expect(homeCategoryRailTailSlotIndexes([20, 56, 92], 40, {}, false)).toEqual([]);
  });
});

function resolution(
  consumedCategoryIds: string[],
  selectedCategoryId: string | null,
  status: HomeCategoryRailSlotResolutions[number]["status"] = selectedCategoryId
    ? "selected"
    : "searching"
) {
  return { consumedCategoryIds, selectedCategoryId, status };
}
