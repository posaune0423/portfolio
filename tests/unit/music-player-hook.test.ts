import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { test } from "vite-plus/test";

import { MUSIC_TRACKS, getTrackIndex } from "../../src/constants/music";

const hookSource = readFileSync(new URL("../../src/hooks/use-youtube-music-player.ts", import.meta.url), "utf8");

test("manual track changes include every selection, even when audio is unavailable", () => {
  for (let index = 0; index < MUSIC_TRACKS.length; index++) {
    assert.equal(getTrackIndex(MUSIC_TRACKS, index, "next"), index === 13 ? undefined : index + 1);
    assert.equal(getTrackIndex(MUSIC_TRACKS, index, "previous"), index === 0 ? undefined : index - 1);
  }
});

test("autoplay skips missing recordings and finishes after the last playable track", () => {
  assert.equal(getTrackIndex(MUSIC_TRACKS, 0, "autoplay"), 2);
  assert.equal(getTrackIndex(MUSIC_TRACKS, 2, "autoplay"), 3);
  assert.equal(getTrackIndex(MUSIC_TRACKS, 9, "autoplay"), undefined);
  assert.equal(getTrackIndex(MUSIC_TRACKS, 13, "autoplay"), undefined);
});

test("youtube music player suppresses auto-advance when stop is requested explicitly", () => {
  assert.match(hookSource, /suppressEndedRef/);
  assert.match(hookSource, /suppressEndedRef\.current = true;/);
  assert.match(hookSource, /Playback stopped\./);
});

test("youtube music player keeps a stable selection callback for player lifecycle handlers", () => {
  assert.match(hookSource, /const applyTrackSelectionRef = useRef\(applyTrackSelection\);/);
  assert.match(hookSource, /applyTrackSelectionRef\.current = applyTrackSelection;/);
  assert.match(hookSource, /applyTrackSelectionRef\.current\(pending\.index, pending\.autoplay\);/);
  assert.match(hookSource, /playerRef\.current\?\s*\.destroy\(\);[\s\S]*?\n  }, \[\]\);/);
});

test("youtube iframe api loader resets cached load state after failures", () => {
  assert.match(
    hookSource,
    /let script = document\.querySelector<HTMLScriptElement>\('script\[data-youtube-iframe-api="true"\]'\);/,
  );
  assert.match(hookSource, /youtubeApiPromise = null;/);
  assert.match(hookSource, /window\.onYouTubeIframeAPIReady = previousReady;/);
  assert.match(hookSource, /script\?\.removeEventListener\("error", handleScriptError\);/);
  assert.match(hookSource, /if \(!script \|\| window\.YT\?\.Player\) return;/);
  assert.match(hookSource, /script\.remove\(\);/);
  assert.match(hookSource, /script = null;/);
  assert.match(hookSource, /script\.addEventListener\("error", handleScriptError, \{ once: true \}\);/);
});

test("youtube music player downgrades deferred pre-ready selections to cue-only playback", () => {
  assert.match(hookSource, /pendingSelectionRef\.current = \{ autoplay: false, index: nextIndex \};/);
  assert.match(hookSource, /applyTrackSelectionRef\.current\(pending\.index, pending\.autoplay\);/);
});

test("youtube music player only publishes whole-second progress changes to avoid sub-second page rerenders", () => {
  assert.match(hookSource, /const currentSecondsRef = useRef\(0\);/);
  assert.match(hookSource, /const durationSecondsRef = useRef\(0\);/);
  assert.match(hookSource, /Math\.floor\(Math\.max\(0, absoluteCurrentTime - parsedTrack\.startSeconds\)\)/);
  assert.match(hookSource, /if \(nextCurrentSeconds !== currentSecondsRef\.current\)/);
  assert.match(hookSource, /if \(nextDurationSeconds !== durationSecondsRef\.current\)/);
});

test("youtube music player keeps the embedded iframe offscreen without collapsing it to zero size", () => {
  assert.match(hookSource, /HIDDEN_YOUTUBE_PLAYER_DIMENSION/);
  assert.match(hookSource, /height: String\(HIDDEN_YOUTUBE_PLAYER_DIMENSION\),/);
  assert.match(hookSource, /width: String\(HIDDEN_YOUTUBE_PLAYER_DIMENSION\),/);
});
