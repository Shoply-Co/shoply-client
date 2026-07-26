import { attachReviewContentSequentially } from "./review-content-attachments";

interface ReviewPublicationSequence<TMedia, TLink, TPublished> {
  mediaAttachments: ReadonlyArray<() => Promise<TMedia>>;
  linkAttachments: (
    attachedMedia: readonly TMedia[]
  ) => Promise<ReadonlyArray<() => Promise<TLink>>>;
  publish: () => Promise<TPublished>;
  isCurrent?: () => boolean;
}

export async function runReviewPublicationSequence<TMedia, TLink, TPublished>({
  mediaAttachments,
  linkAttachments,
  publish,
  isCurrent
}: ReviewPublicationSequence<TMedia, TLink, TPublished>) {
  const media = await attachReviewContentSequentially(
    guardPublicationTasks(mediaAttachments, isCurrent)
  );
  ensurePublicationIsCurrent(isCurrent);
  const preparedLinkAttachments = await linkAttachments(media);
  ensurePublicationIsCurrent(isCurrent);
  const links = await attachReviewContentSequentially(
    guardPublicationTasks(preparedLinkAttachments, isCurrent)
  );
  ensurePublicationIsCurrent(isCurrent);
  const published = await publish();

  return { media, links, published };
}

export class ReviewPublicationCancelledError extends Error {
  constructor() {
    super("Review publication was cancelled");
    this.name = "ReviewPublicationCancelledError";
  }
}

function guardPublicationTasks<T>(
  tasks: ReadonlyArray<() => Promise<T>>,
  isCurrent?: () => boolean
) {
  return tasks.map(
    (task) => async () => {
      ensurePublicationIsCurrent(isCurrent);
      return task();
    }
  );
}

function ensurePublicationIsCurrent(isCurrent?: () => boolean) {
  if (isCurrent && !isCurrent()) throw new ReviewPublicationCancelledError();
}
