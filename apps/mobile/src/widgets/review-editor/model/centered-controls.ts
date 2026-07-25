export function centeredControlLeft(containerWidth: number, controlWidth: number) {
  const safeContainerWidth =
    Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth : 0;
  const safeControlWidth = Number.isFinite(controlWidth) && controlWidth > 0 ? controlWidth : 0;

  return Math.max(0, (safeContainerWidth - safeControlWidth) / 2);
}
