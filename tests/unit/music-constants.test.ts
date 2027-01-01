import assert from "node:assert/strict";

import { test } from "vite-plus/test";

import { MUSIC_TRACKS, PLAYER_TRACKS } from "../../src/constants/music";
import { formatElapsedTime, getYoutubeErrorMessage, parseYoutubeTrackSource } from "../../src/lib/youtube";

test("the grid preserves the original positions and continues the track numbering", () => {
  assert.deepEqual(
    MUSIC_TRACKS.map((track) => track.number),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  );
  assert.deepEqual(
    MUSIC_TRACKS.map((track) => track.title),
    [
      "あの夏へ",
      "バッハ 無伴奏チェロ組曲第1番 ト長調 前奏曲",
      "ベートーベン7",
      "Believe me",
      "憧れの非日常",
      "Deux Danses",
      "I'm Getting Sentimental Over You",
      "白虎野の娘",
      "Welcome トゥ 混沌",
      "ロビンソン",
      "il porco rosso",
      "エイリアンズ（キリンジ）ピアノ",
      "ザナルカンドにて",
      "スペア",
    ],
  );
});

test("the player skips outbound links and keeps the original grid positions for returning", () => {
  const queue = PLAYER_TRACKS.map((track) => MUSIC_TRACKS.indexOf(track) + 1);
  assert.deepEqual(queue, [1, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test("music constants keep artist metadata free of markdown artifacts", () => {
  assert.equal(MUSIC_TRACKS[5]?.artist, "Gabriel Masson");
  assert.ok(MUSIC_TRACKS.every((track) => !/^\s*#\s+/.test(track.artist)));
});

test("youtube parser extracts the video id and requested start times from authored track URLs", () => {
  assert.deepEqual(parseYoutubeTrackSource(PLAYER_TRACKS[0].youtubeUrl), {
    startSeconds: 0,
    videoId: "TK1Ij_-mank",
  });
  assert.deepEqual(parseYoutubeTrackSource(PLAYER_TRACKS[3].youtubeUrl), {
    startSeconds: 0,
    videoId: "O_Om4naEK-Y",
  });
  assert.deepEqual(parseYoutubeTrackSource(PLAYER_TRACKS[4].youtubeUrl), {
    startSeconds: 0,
    videoId: "OHtIKIs2u-I",
  });
  assert.deepEqual(parseYoutubeTrackSource(PLAYER_TRACKS[6].youtubeUrl), {
    startSeconds: 0,
    videoId: "x07HqlAufR4",
  });
});

test("elapsed time formatter keeps the PS2 music screen wording", () => {
  assert.equal(formatElapsedTime(0), "00 min. 00sec.");
  assert.equal(formatElapsedTime(73), "01 min. 13sec.");
});

test("youtube error messages explain embedded player configuration failures", () => {
  assert.equal(getYoutubeErrorMessage(153), "This YouTube video could not be initialized by the embedded player.");
});
