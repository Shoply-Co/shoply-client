import { describe, expect, it, vi } from "vitest";
import { attachReviewContentSequentially } from "./review-content-attachments";

describe("attachReviewContentSequentially", () => {
  it("waits for each guarded review mutation before starting the next one", async () => {
    const first = deferred<string>();
    const started: string[] = [];

    const result = attachReviewContentSequentially([
      async () => {
        started.push("first");
        return first.promise;
      },
      async () => {
        started.push("second");
        return "link-2";
      }
    ]);

    await Promise.resolve();
    expect(started).toEqual(["first"]);

    first.resolve("link-1");
    await expect(result).resolves.toEqual(["link-1", "link-2"]);
    expect(started).toEqual(["first", "second"]);
  });

  it("does not start a later mutation after an attachment fails", async () => {
    const failure = new Error("link failed");
    const later = vi.fn(async () => "link-2");
    const result = attachReviewContentSequentially([
      async () => {
        throw failure;
      },
      later
    ]);

    await expect(result).rejects.toBe(failure);
    expect(later).not.toHaveBeenCalled();
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });

  return { promise, resolve, reject };
}
