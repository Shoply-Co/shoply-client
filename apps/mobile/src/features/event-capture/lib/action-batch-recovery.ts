import { ApiError } from "@/shared/api/errors";

const MAX_ACTION_BATCH_DELIVERY_ATTEMPTS = 12;

export async function deliverActionBatchWithRecovery<T>(
  batch: T[],
  deliver: (events: T[]) => Promise<void>,
  settle: (events: T[]) => void
): Promise<void> {
  if (batch.length === 0) return;
  await deliverActionBatchWithinBudget(batch, deliver, settle, {
    remaining: MAX_ACTION_BATCH_DELIVERY_ATTEMPTS
  });
}

async function deliverActionBatchWithinBudget<T>(
  batch: T[],
  deliver: (events: T[]) => Promise<void>,
  settle: (events: T[]) => void,
  budget: { remaining: number }
) {
  if (budget.remaining <= 0) {
    // Telemetry is best-effort. Once the bounded recovery budget is spent,
    // discard the unresolved legacy subset so it cannot retry forever.
    settle(batch);
    return;
  }

  budget.remaining -= 1;
  try {
    await deliver(batch);
    settle(batch);
  } catch (error) {
    if (!isPermanentActionValidationError(error)) throw error;

    if (batch.length === 1) {
      // One malformed legacy event must not poison the persistent queue and
      // block every newer diagnostic event behind it.
      settle(batch);
      return;
    }

    const midpoint = Math.ceil(batch.length / 2);
    await deliverActionBatchWithinBudget(batch.slice(0, midpoint), deliver, settle, budget);
    await deliverActionBatchWithinBudget(batch.slice(midpoint), deliver, settle, budget);
  }
}

function isPermanentActionValidationError(error: unknown) {
  return (
    error instanceof ApiError &&
    (error.status === 400 || error.status === 422) &&
    ["BAD_REQUEST", "UNPROCESSABLE_ENTITY", "VALIDATION_ERROR"].includes(error.code)
  );
}
