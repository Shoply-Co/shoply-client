export async function attachReviewLinksConcurrently<T>(
  attachments: ReadonlyArray<() => Promise<T>>
) {
  const tasks = attachments.map((attach) => Promise.resolve().then(attach));
  const results = await Promise.allSettled(tasks);
  const failure = results.find(
    (result): result is PromiseRejectedResult => result.status === "rejected"
  );

  if (failure) throw failure.reason;

  return results.map((result) => (result as PromiseFulfilledResult<T>).value);
}
