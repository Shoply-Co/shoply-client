const MAX_PROFILE_NICKNAME_LENGTH = 30;

export function normalizeProfileNickname(value: string) {
  return value.normalize("NFKC").trim().replace(/\s+/gu, " ");
}

export function isValidProfileNickname(value: string) {
  const length = [...normalizeProfileNickname(value)].length;
  return length >= 2 && length <= MAX_PROFILE_NICKNAME_LENGTH;
}
