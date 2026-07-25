interface MediaControlsVisibilityState {
  stickerToolsOpen: boolean;
  hasMedia: boolean;
  cameraReady: boolean;
}

export function shouldShowCameraControls(state: MediaControlsVisibilityState) {
  // Readiness disables only the shutter. Album and editor controls must remain reachable while
  // an already-mounted CameraView is resuming after the create tab regains focus.
  return !state.stickerToolsOpen;
}
