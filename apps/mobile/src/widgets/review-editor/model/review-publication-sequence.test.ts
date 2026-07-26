import { describe, expect, it, vi } from "vitest";
import { runReviewPublicationSequence } from "./review-publication-sequence";

describe("runReviewPublicationSequence", () => {
  it("attaches every media, then every link, and only then requests publication", async () => {
    const stages: string[] = [];

    const result = await runReviewPublicationSequence({
      mediaAttachments: [
        async () => {
          stages.push("media-1");
          return "media-1";
        },
        async () => {
          stages.push("media-2");
          return "media-2";
        }
      ],
      linkAttachments: async (media) => {
        stages.push(`prepare-links:${media.join(",")}`);
        return [
          async () => {
            stages.push("link-1");
            return "link-1";
          },
          async () => {
            stages.push("link-2");
            return "link-2";
          }
        ];
      },
      publish: async () => {
        stages.push("publish");
        return "published-review";
      }
    });

    expect(stages).toEqual([
      "media-1",
      "media-2",
      "prepare-links:media-1,media-2",
      "link-1",
      "link-2",
      "publish"
    ]);
    expect(result).toEqual({
      media: ["media-1", "media-2"],
      links: ["link-1", "link-2"],
      published: "published-review"
    });
  });

  it("never prepares links or publishes after a media attachment failure", async () => {
    const prepareLinks = vi.fn(async () => []);
    const publish = vi.fn(async () => "published-review");

    await expect(
      runReviewPublicationSequence({
        mediaAttachments: [
          async () => {
            throw new Error("media failed");
          }
        ],
        linkAttachments: prepareLinks,
        publish
      })
    ).rejects.toThrow("media failed");

    expect(prepareLinks).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });

  it("never publishes after a link attachment failure", async () => {
    const publish = vi.fn(async () => "published-review");

    await expect(
      runReviewPublicationSequence({
        mediaAttachments: [async () => "media-1"],
        linkAttachments: async () => [
          async () => {
            throw new Error("link failed");
          }
        ],
        publish
      })
    ).rejects.toThrow("link failed");

    expect(publish).not.toHaveBeenCalled();
  });

  it("stops before the next attachment when the editor session is no longer current", async () => {
    let current = true;
    const laterMedia = vi.fn(async () => "media-2");
    const prepareLinks = vi.fn(async () => []);
    const publish = vi.fn(async () => "published-review");

    await expect(
      runReviewPublicationSequence({
        mediaAttachments: [
          async () => {
            current = false;
            return "media-1";
          },
          laterMedia
        ],
        linkAttachments: prepareLinks,
        publish,
        isCurrent: () => current
      })
    ).rejects.toMatchObject({ name: "ReviewPublicationCancelledError" });

    expect(laterMedia).not.toHaveBeenCalled();
    expect(prepareLinks).not.toHaveBeenCalled();
    expect(publish).not.toHaveBeenCalled();
  });
});
