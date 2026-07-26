export async function attachReviewContentSequentially<T>(
  attachments: ReadonlyArray<() => Promise<T>>
) {
  const results: T[] = [];

  for (const attach of attachments) {
    results.push(await attach());
  }

  return results;
}
