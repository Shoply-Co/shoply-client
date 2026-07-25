import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  ApiError: class ApiError extends Error {
    readonly code: string;
    readonly status: number;

    constructor(input: { code: string; status: number }) {
      super(input.code);
      this.code = input.code;
      this.status = input.status;
    }
  }
}));

vi.mock("@/shared/api/errors", () => ({ ApiError: mocks.ApiError }));

import { deliverActionBatchWithRecovery } from "./action-batch-recovery";

describe("deliverActionBatchWithRecovery", () => {
  it("acknowledges a valid batch in one request", async () => {
    const deliver = vi.fn(async () => undefined);
    const settle = vi.fn();
    const batch = [{ id: "one" }, { id: "two" }];

    await deliverActionBatchWithRecovery(batch, deliver, settle);

    expect(deliver).toHaveBeenCalledOnce();
    expect(settle).toHaveBeenCalledWith(batch);
  });

  it("isolates and drops one malformed legacy event without blocking valid events", async () => {
    const validationError = new mocks.ApiError({
      code: "VALIDATION_ERROR",
      status: 400
    });
    const delivered: string[] = [];
    const settled: string[] = [];
    const deliver = vi.fn(async (events: Array<{ id: string; valid: boolean }>) => {
      if (events.some((event) => !event.valid)) throw validationError;
      delivered.push(...events.map((event) => event.id));
    });
    const settle = (events: Array<{ id: string }>) => {
      settled.push(...events.map((event) => event.id));
    };

    await deliverActionBatchWithRecovery(
      [
        { id: "valid-1", valid: true },
        { id: "legacy-invalid", valid: false },
        { id: "valid-2", valid: true }
      ],
      deliver,
      settle
    );

    expect(delivered).toEqual(["valid-1", "valid-2"]);
    expect(settled).toEqual(["valid-1", "legacy-invalid", "valid-2"]);
  });

  it("keeps the queue intact for retryable server or network failures", async () => {
    const deliver = vi.fn(async () => {
      throw new mocks.ApiError({ code: "SERVICE_UNAVAILABLE", status: 503 });
    });
    const settle = vi.fn();

    await expect(
      deliverActionBatchWithRecovery([{ id: "one" }], deliver, settle)
    ).rejects.toMatchObject({ status: 503 });
    expect(settle).not.toHaveBeenCalled();
  });

  it("bounds recovery requests when an entire batch is permanently invalid", async () => {
    const validationError = new mocks.ApiError({
      code: "VALIDATION_ERROR",
      status: 400
    });
    const deliver = vi.fn(async () => {
      throw validationError;
    });
    const settled: number[] = [];
    const batch = Array.from({ length: 50 }, (_, id) => ({ id }));

    await deliverActionBatchWithRecovery(batch, deliver, (events) => {
      settled.push(...events.map((event) => event.id));
    });

    expect(deliver).toHaveBeenCalledTimes(12);
    expect(new Set(settled)).toEqual(new Set(batch.map((event) => event.id)));
  });
});
