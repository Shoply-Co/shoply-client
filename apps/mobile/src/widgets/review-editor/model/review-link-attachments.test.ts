import { describe, expect, it } from "vitest";
import { attachReviewLinksConcurrently } from "./review-link-attachments";

describe("attachReviewLinksConcurrently", () => {
  it("starts every independent link attachment before any one completes", async () => {
    const first = deferred<string>();
    const second = deferred<string>();
    const started: string[] = [];

    const result = attachReviewLinksConcurrently([
      async () => {
        started.push("first");
        return first.promise;
      },
      async () => {
        started.push("second");
        return second.promise;
      }
    ]);

    await Promise.resolve();
    expect(started).toEqual(["first", "second"]);

    second.resolve("link-2");
    first.resolve("link-1");
    await expect(result).resolves.toEqual(["link-1", "link-2"]);
  });

  it("collects an early failure and waits for sibling attachment work", async () => {
    const sibling = deferred<string>();
    const failure = new Error("link failed");
    const result = attachReviewLinksConcurrently([
      () => Promise.reject(failure),
      () => sibling.promise
    ]);
    let completed = false;
    void result.then(
      () => {
        completed = true;
      },
      () => {
        completed = true;
      }
    );

    await Promise.resolve();
    await Promise.resolve();
    expect(completed).toBe(false);

    sibling.resolve("link-2");
    await expect(result).rejects.toBe(failure);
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
