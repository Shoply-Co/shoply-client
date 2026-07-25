export const NICKNAME_CONFLICT_MESSAGE = "이미 사용 중인 닉네임이에요. 다른 닉네임을 입력해주세요.";

export function isNicknameConflictError(
  error: unknown
): error is Error & { readonly status: number } {
  return (
    error instanceof Error &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status === 409
  );
}
