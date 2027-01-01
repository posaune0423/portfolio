import type { MusicScreenState } from "./app-store";

export const PLAYER_TRANSITION_MS = 900;
const SPIN_PERIOD_MS = 14000;

export function getReturnIndex({ viewMode, cursorIndex }: MusicScreenState, activeTrackIndex: number) {
  if (viewMode === "transition") return cursorIndex;
  return viewMode === "player" ? activeTrackIndex : null;
}

interface GridPoseInput {
  camera: Pick<DOMRect, "left" | "top" | "width" | "height">;
  dock: Pick<DOMRect, "left" | "top" | "width" | "height">;
  origin: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  size: number;
  lift: number;
  scale: number;
}

export function getGridPose({ camera, dock, origin, zoom, offsetX, offsetY, size, lift, scale }: GridPoseInput) {
  const depthScale = (size * zoom) / dock.width;
  return {
    x: camera.left + camera.width / 2 - (dock.left + dock.width / 2),
    y: camera.top + camera.height * origin - (dock.top + dock.height / 2),
    pivot: camera.height * (0.5 - origin),
    localX: offsetX * zoom,
    localY: (offsetY + lift) * zoom,
    z: (size * zoom) / 2,
    depthScale,
    faceScale: depthScale * scale,
  };
}

export function getReturnSpin(turns: number) {
  const angle = (turns - Math.round(turns)) * 360;
  // With x controls at 1/3 and 2/3 the curve starts at playback speed and lands at rest.
  const firstControl = angle === 0 ? 0 : -(360 * PLAYER_TRANSITION_MS) / (3 * SPIN_PERIOD_MS * angle);
  return { angle, firstControl };
}
