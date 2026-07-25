import { describe, expect, it } from "vitest";
import {
  prepareReviewMediaSequentially,
  ReviewMediaPreparationCancelledError
} from "./media-upload-preparation";

describe("review media upload preparation", () => {
  it("keeps capture work sequential so one shared capture ref is never used concurrently", async () => {
    let inFlight = 0;
    let maxInFlight = 0;

    const result = await prepareReviewMediaSequentially(
      ["first", "second", "third"],
      async (media, index) => {
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await Promise.resolve();
        inFlight -= 1;
        return `${index}:${media}`;
      },
      () => true
    );

    expect(maxInFlight).toBe(1);
    expect(result.map(({ uploadMedia }) => uploadMedia)).toEqual([
      "0:first",
      "1:second",
      "2:third"
    ]);
  });

  it("stops after the active preparation when the create session is cancelled", async () => {
    let current = true;
    let preparedCount = 0;

    await expect(
      prepareReviewMediaSequentially(
        ["first", "second"],
        async () => {
          preparedCount += 1;
          current = false;
          return "prepared";
        },
        () => current
      )
    ).rejects.toBeInstanceOf(ReviewMediaPreparationCancelledError);
    expect(preparedCount).toBe(1);
  });
});
