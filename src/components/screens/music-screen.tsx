"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { MediaControlIcon } from "@/components/shared/media-icons";
import { SHOW_THREE_SCENE_HELPER, ThreeSceneHelperPanel } from "@/components/shared/three-scene-helper-panel";
import { useNavigationSound } from "@/components/shared/use-navigation-sound";
import { useViewport } from "@/components/shared/use-viewport";
import { MUSIC_TRACKS } from "@/constants/music";
import { useYoutubeMusicPlayer } from "@/hooks/use-youtube-music-player";
import { stopAmbientAudio } from "@/lib/ambient-audio";
import { useAppStore } from "@/lib/app-store";
import { getGridPose, getReturnIndex, getReturnSpin, PLAYER_TRANSITION_MS } from "@/lib/music-cube-motion";
import { formatElapsedTime, HIDDEN_YOUTUBE_PLAYER_DIMENSION } from "@/lib/youtube";

const GRID_COLUMNS = { desktop: 5, mobile: 4 } as const;

const PLAYER_CUBE_SIZE = { desktop: 188, mobile: 128 } as const;
const GRID_LAYOUT = {
  desktop: {
    boxSize: 98,
    gapX: 28,
    gapY: 46,
  },
  mobile: {
    boxSize: 64,
    gapX: 14,
    gapY: 32,
  },
} as const;
const GRID_CAMERA_TILT = "rotateX(38deg)";
const GRID_CAMERA = {
  desktop: {
    perspective: 1600,
    origin: 0.36,
    transform: `${GRID_CAMERA_TILT} scale(1)`,
  },
  mobile: {
    perspective: 1200,
    origin: 0.32,
    transform: "rotateX(34deg) scale(0.98)",
  },
} as const;
const PLAYER_POSE =
  "translate(0, -14%) perspective(1160px) translateY(14%) rotateX(38deg) scale(1) translate3d(0, 0, 0) scale3d(1, 1, 1)";
const SR_ONLY_STYLE = {
  border: 0,
  clip: "rect(0 0 0 0)",
  height: "1px",
  margin: "-1px",
  overflow: "hidden",
  padding: 0,
  position: "absolute",
  whiteSpace: "nowrap",
  width: "1px",
} as const satisfies React.CSSProperties;

function createLiveRegionMessage({
  errorMessage,
  isReady,
  noticeMessage,
  playerState,
}: {
  errorMessage: string | null;
  isReady: boolean;
  noticeMessage: string | null;
  playerState: string;
}) {
  if (errorMessage) return errorMessage;
  if (noticeMessage) return noticeMessage;
  return isReady ? `Player state ${playerState}.` : "Player booting.";
}

export function MusicScreen({
  active = true,
  transparentBackground = false,
}: {
  active?: boolean;
  transparentBackground?: boolean;
}) {
  const { playEnter, playSelect } = useNavigationSound();
  const { height, width, isMobile, isPortrait } = useViewport();
  const compact = isMobile || isPortrait;
  const columnCount = compact ? GRID_COLUMNS.mobile : GRID_COLUMNS.desktop;
  const gridLayout = compact ? GRID_LAYOUT.mobile : GRID_LAYOUT.desktop;
  const gridCamera = compact ? GRID_CAMERA.mobile : GRID_CAMERA.desktop;
  const rows = Math.ceil(MUSIC_TRACKS.length / columnCount);
  const gridHeight = rows * gridLayout.boxSize + (rows - 1) * gridLayout.gapY;
  const gridWidth = columnCount * gridLayout.boxSize + (columnCount - 1) * gridLayout.gapX;
  // Keep the last row above Enter/Back even on short landscape screens.
  const gridBottom = height - (compact ? 56 : 72);
  const gridTop = Math.max(compact ? 80 : 116, Math.min(height * (compact ? 0.28 : 0.22), gridBottom - gridHeight));
  // Perspective widens the front row, especially in the four-row compact grid.
  const availableWidth = width * (compact ? 0.88 : 0.92);
  const gridScale = Math.min(1, availableWidth / gridWidth, Math.max(1, gridBottom - gridTop) / gridHeight);
  const playerCubeSize = compact ? PLAYER_CUBE_SIZE.mobile : PLAYER_CUBE_SIZE.desktop;
  const cursorIndex = useAppStore((state) => state.screenState.music.cursorIndex);
  const viewMode = useAppStore((state) => state.screenState.music.viewMode);
  const transportIndex = useAppStore((state) => state.screenState.music.transportIndex);
  const setMusicState = useAppStore((state) => state.setMusicState);

  const [enteredCount, setEnteredCount] = useState(0);
  const {
    activeTrackIndex,
    currentSeconds,
    errorMessage,
    isReady,
    noticeMessage,
    playerHostRef,
    playerState,
    nextTrack,
    pause,
    play,
    prevTrack,
    retry,
    seekBy,
    selectTrack,
    stop,
  } = useYoutubeMusicPlayer(MUSIC_TRACKS);
  const trackButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const playerDockRef = useRef<HTMLDivElement | null>(null);
  const movingCubeRef = useRef<HTMLDivElement>(null);
  const spinRef = useRef<HTMLDivElement>(null);
  const interruptedPose = useRef<string | null>(null);
  const travelTime = useRef(0);
  const returnTurns = useRef(0);
  if (!active && enteredCount !== 0) setEnteredCount(0);

  const activeTrack = MUSIC_TRACKS[activeTrackIndex] ?? MUSIC_TRACKS[0];
  const currentTrack = viewMode === "player" ? activeTrack : (MUSIC_TRACKS[cursorIndex] ?? activeTrack);
  const liveRegionMessage = useMemo(
    () =>
      createLiveRegionMessage({
        errorMessage,
        isReady,
        noticeMessage,
        playerState,
      }),
    [errorMessage, isReady, noticeMessage, playerState],
  );

  useEffect(() => {
    if (!active) return;
    stopAmbientAudio();
  }, [active]);

  useEffect(() => {
    if (!active) return;
    if (enteredCount >= MUSIC_TRACKS.length) return;
    const timer = window.setTimeout(() => {
      setEnteredCount((c) => c + 1);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [enteredCount, active]);

  useLayoutEffect(() => {
    if (viewMode !== "transition" && viewMode !== "returning") return undefined;

    const returning = viewMode === "returning";
    const finish = () => {
      interruptedPose.current = null;
      setMusicState(returning ? { transportIndex: 4, viewMode: "grid" } : { viewMode: "player" });
    };
    const dock = playerDockRef.current;
    const button = trackButtonRefs.current[cursorIndex];
    const cube = movingCubeRef.current;
    const spin = spinRef.current;
    const source = button?.firstElementChild;
    const startPose = interruptedPose.current ?? PLAYER_POSE;
    if (
      !dock ||
      !button ||
      !cube ||
      !spin ||
      !source ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      finish();
      return undefined;
    }

    // Project the unrotated cell through the grid camera. Its viewport bounds already include foreshortening.
    const local = new DOMMatrixReadOnly(getComputedStyle(source).transform);
    const pose = getGridPose({
      camera: { left: 0, top: gridTop, width, height: gridHeight * gridScale },
      dock: dock.getBoundingClientRect(),
      origin: gridCamera.origin,
      zoom: gridScale,
      offsetX: button.offsetLeft + (button.offsetWidth - gridWidth) / 2,
      offsetY: button.offsetTop + (button.offsetHeight - gridHeight) / 2,
      size: gridLayout.boxSize,
      lift: returning ? -6 : local.m42,
      scale: returning ? 1 : local.m11,
    });
    const gridPose = [
      `translate(${pose.x}px, ${pose.y}px)`,
      `perspective(${gridCamera.perspective * gridScale}px)`,
      `translateY(${pose.pivot}px)`,
      gridCamera.transform,
      `translate3d(${pose.localX}px, ${pose.localY}px, ${pose.z}px)`,
      `scale3d(${pose.faceScale}, ${pose.faceScale}, ${pose.depthScale})`,
    ].join(" ");

    const timing = { duration: PLAYER_TRANSITION_MS, fill: "both" } as const;
    const rotation = spin.getAnimations()[0];
    let unwind: Animation | undefined;
    if (returning && rotation) {
      if (!travelTime.current) returnTurns.current = rotation.effect?.getComputedTiming().progress ?? 0;
      const { angle, firstControl } = getReturnSpin(returnTurns.current);
      unwind = spin.animate(
        {
          transform: [`rotate3d(1, 1, 0.75, ${angle}deg)`, "rotate3d(1, 1, 0.75, 0deg)"],
        },
        { ...timing, easing: `cubic-bezier(0.333333, ${firstControl}, 0.666667, 1)` },
      );
    }
    const travel = cube.animate(
      { transform: returning ? [startPose, gridPose] : [gridPose, PLAYER_POSE] },
      { ...timing, easing: "cubic-bezier(0.33, 0, 0.22, 1)" },
    );
    if (travelTime.current) {
      travel.currentTime = travelTime.current;
      if (unwind) unwind.currentTime = travelTime.current;
    }
    travel.onfinish = finish;
    return () => {
      // Retarget a resized viewport at the same point in the flight.
      travelTime.current =
        useAppStore.getState().screenState.music.viewMode === viewMode ? Number(travel.currentTime) : 0;
      travel.onfinish = null;
      travel.cancel();
      unwind?.cancel();
    };
  }, [cursorIndex, gridCamera, gridHeight, gridLayout, gridScale, gridTop, gridWidth, setMusicState, viewMode, width]);

  useEffect(() => {
    function interceptBack(e: Event) {
      const music = useAppStore.getState().screenState.music;
      if (!active || music.viewMode === "grid") return;
      e.preventDefault();
      const targetIndex = getReturnIndex(music, activeTrackIndex);
      if (targetIndex === null) return;
      if (music.viewMode === "transition" && movingCubeRef.current) {
        interruptedPose.current = getComputedStyle(movingCubeRef.current).transform;
      }
      stop();
      setEnteredCount((count) => Math.max(count, targetIndex + 1));
      setMusicState({ viewMode: "returning", cursorIndex: targetIndex });
    }
    window.addEventListener("app:navigate", interceptBack);
    return () => window.removeEventListener("app:navigate", interceptBack);
  }, [active, activeTrackIndex, setMusicState, stop]);

  const handleActivateTrack = useCallback(
    (index: number) => {
      if (useAppStore.getState().screenState.music.viewMode !== "grid") return;
      playEnter();
      selectTrack(index, true);
      setMusicState({ cursorIndex: index, viewMode: "transition" });
    },
    [playEnter, selectTrack, setMusicState],
  );

  const moveCursor = useCallback(
    (nextIndex: number) => {
      const clampedIndex = Math.max(0, Math.min(nextIndex, MUSIC_TRACKS.length - 1));
      if (cursorIndex !== clampedIndex) {
        playSelect();
      }
      setMusicState({ cursorIndex: clampedIndex });
      return clampedIndex;
    },
    [cursorIndex, playSelect, setMusicState],
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (!active) return;
      if (viewMode === "transition" || viewMode === "returning") {
        return;
      }

      if (viewMode === "grid") {
        switch (event.key) {
          case "ArrowLeft":
            event.preventDefault();
            moveCursor(cursorIndex - 1);
            break;
          case "ArrowRight":
            event.preventDefault();
            moveCursor(cursorIndex + 1);
            break;
          case "ArrowUp":
            event.preventDefault();
            moveCursor(cursorIndex - columnCount);
            break;
          case "ArrowDown":
            event.preventDefault();
            moveCursor(cursorIndex + columnCount);
            break;
          case "Enter":
            if (event.target instanceof HTMLButtonElement && !trackButtonRefs.current.includes(event.target)) return;
            event.preventDefault();
            if (!event.repeat) trackButtonRefs.current[cursorIndex]?.click();
            break;
        }
        return;
      }

      const transportActions = [
        prevTrack,
        () => seekBy(-10),
        () => seekBy(10),
        nextTrack,
        errorMessage ? retry : play,
        pause,
        stop,
      ];
      const TRANSPORT_COUNT = transportActions.length;

      switch (event.key) {
        case "ArrowLeft":
          event.preventDefault();
          setMusicState({
            transportIndex: transportIndex > 0 ? transportIndex - 1 : transportIndex,
          });
          if (transportIndex > 0) playSelect();
          break;
        case "ArrowRight":
          event.preventDefault();
          setMusicState({
            transportIndex: transportIndex < TRANSPORT_COUNT - 1 ? transportIndex + 1 : transportIndex,
          });
          if (transportIndex < TRANSPORT_COUNT - 1) playSelect();
          break;
        case "ArrowUp":
          event.preventDefault();
          prevTrack();
          break;
        case "ArrowDown":
          event.preventDefault();
          nextTrack();
          break;
        case "Enter":
          if (event.target instanceof HTMLButtonElement) return;
          event.preventDefault();
          if (!event.repeat) transportActions[transportIndex]?.();
          break;
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    columnCount,
    cursorIndex,
    errorMessage,
    moveCursor,
    nextTrack,
    pause,
    play,
    playSelect,
    prevTrack,
    retry,
    seekBy,
    setMusicState,
    stop,
    transportIndex,
    viewMode,
    active,
  ]);

  return (
    <div
      style={{
        background: transparentBackground
          ? "transparent"
          : "radial-gradient(circle at 18% 12%, rgba(255,255,255,0.18), transparent 18%), linear-gradient(180deg, #D0D0CE 0%, #B7B7B4 54%, #A5A5A2 100%)",
        color: "#FFFFFF",
        height: "100dvh",
        overflow: "hidden",
        position: "relative",
        width: "100vw",
      }}
    >
      <style>{`
        @media (prefers-reduced-motion: reduce) { .music-spin { animation: none !important; } }
        @keyframes music-cube-twist-walk {
          0%   { transform: rotate3d(1, 1, 0.75, 0deg); }
          100% { transform: rotate3d(1, 1, 0.75, 360deg); }
        }
      `}</style>

      <div
        ref={playerHostRef}
        style={{
          height: HIDDEN_YOUTUBE_PLAYER_DIMENSION,
          left: -9999,
          opacity: 0,
          pointerEvents: "none",
          position: "absolute",
          top: -9999,
          width: HIDDEN_YOUTUBE_PLAYER_DIMENSION,
        }}
      />

      <div
        style={{
          alignItems: "flex-start",
          display: "flex",
          justifyContent: viewMode === "grid" || viewMode === "returning" ? "space-between" : "flex-end",
          left: 0,
          padding: compact ? "16px 20px 0" : "28px 52px 0",
          pointerEvents: "none",
          position: "absolute",
          right: 0,
          top: 0,
          zIndex: 20,
        }}
      >
        {viewMode === "grid" || viewMode === "returning" ? (
          <div
            className="ps2-text"
            style={{
              color: "#F1F5FA",
              fontSize: compact ? "clamp(22px, 5.2vw, 34px)" : "clamp(28px, 2.8vw, 42px)",
              fontWeight: 700,
              letterSpacing: "0.01em",
              transformOrigin: "left center",
            }}
          >
            Audio CD
          </div>
        ) : null}
        <div
          className="ps2-text"
          style={{
            color: "#D7CF2B",
            fontSize: compact ? "clamp(26px, 6vw, 38px)" : "clamp(34px, 3.1vw, 50px)",
            fontWeight: 700,
            letterSpacing: "0.02em",
            textAlign: "right",
            transformOrigin: "right center",
          }}
        >
          Track {currentTrack.number}
        </div>
      </div>

      <div style={{ inset: 0, position: "absolute" }}>
        <div
          inert={viewMode !== "grid"}
          style={{
            left: "50%",
            maxWidth: compact ? "min(92vw, 440px)" : "min(76vw, 980px)",
            opacity: viewMode === "grid" || viewMode === "returning" ? 1 : 0,
            paddingTop: gridTop,
            pointerEvents: viewMode === "grid" ? "auto" : "none",
            position: "absolute",
            top: 0,
            transform:
              viewMode === "grid" || viewMode === "returning"
                ? "translateX(-50%)"
                : "translateX(-50%) translateY(24px)",
            transition:
              viewMode === "returning"
                ? `opacity ${PLAYER_TRANSITION_MS}ms ease-out, transform 520ms cubic-bezier(0.22, 1, 0.36, 1)`
                : "opacity 220ms ease, transform 520ms cubic-bezier(0.22, 1, 0.36, 1)",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              perspective: gridCamera.perspective,
              perspectiveOrigin: `50% ${gridCamera.origin * 100}%`,
              zoom: gridScale,
              width: "100%",
            }}
          >
            <div
              style={{
                position: "relative",
                transform: gridCamera.transform,
                transformStyle: "preserve-3d",
              }}
            >
              <div
                style={{
                  display: "grid",
                  gap: `${gridLayout.gapY}px ${gridLayout.gapX}px`,
                  gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
                  transformStyle: "preserve-3d",
                }}
              >
                {MUSIC_TRACKS.map((track, index) => {
                  const hiddenForTravel = viewMode !== "grid" && index === cursorIndex;

                  return (
                    <button
                      key={track.id}
                      ref={(node) => {
                        trackButtonRefs.current[index] = node;
                      }}
                      type="button"
                      onFocus={() => setMusicState({ cursorIndex: index })}
                      onPointerMove={(event) => {
                        if (event.pointerType === "mouse" && cursorIndex !== index)
                          setMusicState({ cursorIndex: index });
                      }}
                      onClick={() => handleActivateTrack(index)}
                      style={{
                        alignItems: "center",
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        display: "flex",
                        justifyContent: "center",
                        visibility: hiddenForTravel ? "hidden" : "visible",
                        padding: 0,
                        transformStyle: "preserve-3d",
                      }}
                    >
                      <TrackCube
                        boxSize={gridLayout.boxSize}
                        color={track.accentColor}
                        entered={index < enteredCount}
                        isCursor={index === cursorIndex}
                        showGlow={viewMode === "grid" && index === cursorIndex}
                        isSpinning={false}
                        number={track.number}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        <div
          inert={viewMode !== "player"}
          style={{
            alignItems: "center",
            display: "flex",
            gap: compact ? "72px" : "64px",
            inset: 0,
            justifyContent: compact ? "center" : "center",
            padding: compact ? "0 26px 48px" : "80px 64px 108px",
            pointerEvents: viewMode === "player" ? "auto" : "none",
            position: "absolute",
            flexDirection: compact ? "column" : "row",
          }}
        >
          <div
            style={{ alignItems: "center", display: "flex", justifyContent: "center", minHeight: compact ? 0 : 280 }}
          >
            <div
              ref={playerDockRef}
              style={{
                alignItems: "center",
                display: "flex",
                height: playerCubeSize,
                justifyContent: "center",
                position: "relative",
                width: playerCubeSize,
              }}
            >
              {viewMode !== "grid" ? (
                <div
                  ref={movingCubeRef}
                  style={{ transform: PLAYER_POSE, transformStyle: "preserve-3d", pointerEvents: "none" }}
                >
                  <TrackCube
                    boxSize={playerCubeSize}
                    color={currentTrack.accentColor}
                    isCursor={false}
                    isSpinning
                    number={currentTrack.number}
                    spinRef={spinRef}
                  />
                </div>
              ) : null}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              transform: `translateY(${viewMode === "player" || viewMode === "transition" || viewMode === "returning" ? "0" : "24px"})`,
              transition:
                viewMode === "returning"
                  ? `opacity ${PLAYER_TRANSITION_MS}ms ease-out, transform 620ms cubic-bezier(0.22, 1, 0.36, 1)`
                  : "opacity 360ms ease, transform 620ms cubic-bezier(0.22, 1, 0.36, 1)",
              opacity: viewMode === "player" || viewMode === "transition" ? 1 : 0,
              gap: compact ? "12px" : "22px",
              justifyContent: "center",
            }}
          >
            <div
              className="ps2-text"
              style={{
                color: "#D7CF2B",
                fontSize: compact ? "clamp(34px, 8vw, 50px)" : "clamp(40px, 3.8vw, 60px)",
                fontWeight: 700,
                letterSpacing: "0.02em",
                lineHeight: 1.1,
                transformOrigin: "left center",
                whiteSpace: "nowrap",
              }}
            >
              Track {currentTrack.number}
            </div>

            <div
              className="ps2-text"
              style={{
                color: "#F6F8FB",
                fontSize: compact ? "clamp(28px, 6.8vw, 42px)" : "clamp(36px, 3.4vw, 56px)",
                fontWeight: 700,
                letterSpacing: "0.02em",
                lineHeight: 1.1,
                transformOrigin: "left center",
                whiteSpace: "nowrap",
              }}
            >
              {formatElapsedTime(currentSeconds)}
            </div>

            <div
              style={{
                alignItems: "center",
                display: "flex",
                gap: width < 360 ? "2px" : compact ? "8px" : "12px",
              }}
            >
              <TransportButton aria-label="Previous track" isCursor={transportIndex === 0} onClick={prevTrack}>
                <MediaControlIcon active={transportIndex === 0} name="previous" size={compact ? 22 : 28} />
              </TransportButton>
              <TransportButton
                aria-label="Seek backward 10 seconds"
                isCursor={transportIndex === 1}
                onClick={() => seekBy(-10)}
              >
                <MediaControlIcon active={transportIndex === 1} name="seekBack" size={compact ? 22 : 28} />
              </TransportButton>
              <TransportButton
                aria-label="Seek forward 10 seconds"
                isCursor={transportIndex === 2}
                onClick={() => seekBy(10)}
              >
                <MediaControlIcon active={transportIndex === 2} name="seekForward" size={compact ? 22 : 28} />
              </TransportButton>
              <TransportButton aria-label="Next track" isCursor={transportIndex === 3} onClick={nextTrack}>
                <MediaControlIcon active={transportIndex === 3} name="next" size={compact ? 22 : 28} />
              </TransportButton>
              <TransportButton aria-label="Play" isCursor={transportIndex === 4} onClick={errorMessage ? retry : play}>
                <MediaControlIcon active={transportIndex === 4} name="play" size={compact ? 22 : 28} />
              </TransportButton>
              <TransportButton aria-label="Pause" isCursor={transportIndex === 5} onClick={pause}>
                <MediaControlIcon active={transportIndex === 5} name="pause" size={compact ? 22 : 28} />
              </TransportButton>
              <TransportButton aria-label="Stop" isCursor={transportIndex === 6} onClick={stop}>
                <MediaControlIcon active={transportIndex === 6} name="stop" size={compact ? 22 : 28} />
              </TransportButton>
            </div>
          </div>
        </div>
      </div>

      {SHOW_THREE_SCENE_HELPER ? <MusicGridDebugPanel columnCount={columnCount} /> : null}

      <div aria-live={active ? "polite" : "off"} aria-hidden={!active} style={SR_ONLY_STYLE}>
        {liveRegionMessage}
      </div>
    </div>
  );
}

function MusicGridDebugPanel({ columnCount }: { columnCount: number }) {
  const rows = Math.ceil(MUSIC_TRACKS.length / columnCount);
  const debugCubes = useMemo(() => {
    const stepX = 1.35;
    const stepY = 1.7;
    const size = 0.88;
    const xOffset = ((columnCount - 1) * stepX) / 2;
    const yOffset = ((rows - 1) * stepY) / 2;

    return MUSIC_TRACKS.map((track, index) => {
      const column = index % columnCount;
      const row = Math.floor(index / columnCount);

      return {
        color: track.accentColor,
        position: [column * stepX - xOffset, row * stepY - yOffset, size / 2] as const,
      };
    });
  }, [columnCount, rows]);

  return (
    <ThreeSceneHelperPanel
      axesSize={4}
      cameraPosition={[3.2, -3.5, 8.5]}
      cameraUp={[0, 0, 1]}
      lookAt={[0, -0.5, 0]}
      panelStyle={{ bottom: "88px", left: "20px" }}
      plane="xy"
      size={12}
      divisions={12}
    >
      {debugCubes.map((cube) => (
        <mesh key={`${cube.color}-${cube.position.join("-")}`} position={cube.position}>
          <boxGeometry args={[0.88, 0.88, 0.88]} />
          <meshStandardMaterial color={cube.color} opacity={0.7} transparent />
        </mesh>
      ))}
    </ThreeSceneHelperPanel>
  );
}

function TransportButton({
  "aria-label": ariaLabel,
  children,
  isCursor = false,
  onClick,
}: {
  "aria-label": string;
  children: React.ReactNode;
  isCursor?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      onClick={onClick}
      style={{
        alignItems: "center",
        background: "transparent",
        border: "none",
        borderRadius: "6px",
        cursor: "pointer",
        display: "inline-flex",
        filter: isCursor ? "drop-shadow(0 0 8px rgba(255,255,255,0.9))" : "none",
        justifyContent: "center",
        outline: "none",
        padding: "4px",
        transform: isCursor ? "scale(1.12)" : "scale(1)",
        transition: "transform 140ms ease, filter 140ms ease",
      }}
    >
      {children}
    </button>
  );
}

const TrackCube = React.memo(function TrackCube({
  boxSize,
  color,
  entered = true,
  isCursor,
  showGlow = false,
  isSpinning,
  number,
  spinRef,
}: {
  boxSize: number;
  color: string;
  entered?: boolean;
  isCursor: boolean;
  showGlow?: boolean;
  isSpinning: boolean;
  number: number;
  spinRef?: React.Ref<HTMLDivElement>;
}) {
  const sizeValue = `${boxSize}px`;
  const halfSize = `calc(${sizeValue} / 2)`;

  const enteredTransform = isCursor ? `translate3d(0, -6px, ${halfSize})` : `translate3d(0, 0, ${halfSize})`;
  const transform = entered ? enteredTransform : `translate3d(0, 30px, ${halfSize}) scale(0)`;

  return (
    <div
      style={{
        boxShadow: showGlow ? "0 0 22px 6px rgba(255,255,255,0.5)" : "none",
        height: sizeValue,
        position: "relative",
        transform: isSpinning ? undefined : transform,
        transition: "transform 600ms cubic-bezier(0.33, 1, 0.68, 1), box-shadow 260ms ease",
        transformStyle: "preserve-3d",
        willChange: isCursor || isSpinning ? "transform" : undefined,
        width: sizeValue,
      }}
    >
      <div
        style={{
          height: "100%",
          position: "relative",

          transformStyle: "preserve-3d",
          width: "100%",
        }}
      >
        <div
          ref={spinRef}
          className={isSpinning ? "music-spin" : undefined}
          style={{
            animation: isSpinning ? "music-cube-twist-walk 14s linear infinite" : undefined,

            height: "100%",
            position: "relative",
            transformStyle: "preserve-3d",
            willChange: isSpinning ? "transform" : undefined,
            width: "100%",
          }}
        >
          {/* front (+Z) */}
          <CubeFace
            background={`linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0.06) 46%, rgba(0,0,0,0.28) 100%), ${color}`}
            transform={`translateZ(${halfSize})`}
          >
            <span
              className="ps2-text"
              style={{
                color: "#F3F8FF",
                fontSize: `${Math.round(boxSize * 0.42)}px`,
                fontWeight: 700,
                left: "50%",
                position: "absolute",
                textShadow:
                  "0 0 6px rgba(0,0,0,0.5), 1px 1px 0 rgba(0,0,0,0.35), -1px 1px 0 rgba(0,0,0,0.25), 0 2px 0 rgba(0,0,0,0.3)",
                top: "50%",
                transform: "translate(-50%, -50%)",
              }}
            >
              {number}
            </span>
          </CubeFace>
          {/* back */}
          <CubeFace
            background={`linear-gradient(180deg, rgba(0,0,0,0.32) 0%, rgba(0,0,0,0.18) 100%), ${color}`}
            transform={`rotateY(180deg) translateZ(${halfSize})`}
          />
          {/* right */}
          <CubeFace
            background={`linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(0,0,0,0.38) 100%), ${color}`}
            transform={`rotateY(90deg) translateZ(${halfSize})`}
          />
          {/* left */}
          <CubeFace
            background={`linear-gradient(180deg, rgba(0,0,0,0.1) 0%, rgba(0,0,0,0.3) 100%), ${color}`}
            transform={`rotateY(-90deg) translateZ(${halfSize})`}
          />
          {/* top */}
          <CubeFace
            background={`linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.06) 54%, rgba(0,0,0,0.18) 100%), ${color}`}
            transform={`rotateX(90deg) translateZ(${halfSize})`}
          />
          {/* bottom */}
          <CubeFace
            background={`linear-gradient(180deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.28) 100%), ${color}`}
            transform={`rotateX(-90deg) translateZ(${halfSize})`}
          />
        </div>
      </div>
    </div>
  );
});

function CubeFace({
  background,
  children,
  transform,
}: {
  background: string;
  children?: React.ReactNode;
  transform: string;
}) {
  return (
    <div
      style={{
        backfaceVisibility: "hidden",
        background,
        boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.08), 0 10px 16px rgba(0,0,0,0.08)",
        height: "100%",
        inset: 0,
        position: "absolute",
        transform,
        transformOrigin: "center center",
        width: "100%",
      }}
    >
      {children}
    </div>
  );
}
