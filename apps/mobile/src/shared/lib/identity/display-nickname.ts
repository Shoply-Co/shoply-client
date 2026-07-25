export function displayNickname(value?: string | null, fallback = "") {
  const nickname = value?.trim().replace(/^@+/, "") ?? "";
  return nickname || fallback;
}
