import assert from "node:assert/strict";

import { test } from "vite-plus/test";

import { MUSIC_TRACKS } from "../../src/constants/music";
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

test("every track in the Audio CD has an in-site YouTube playback source", () => {
  assert.deepEqual(
    MUSIC_TRACKS.map((track) => parseYoutubeTrackSource(track.youtubeUrl).videoId),
    [
      "TK1Ij_-mank",
      "tNUn4TyvdY0",
      "QYVHvaFI6LM",
      "758vUmu7F-Y",
      "O_Om4naEK-Y",
      "OHtIKIs2u-I",
      "cKQc-cbAvdQ",
      "x07HqlAufR4",
      "iH_YJde1yps",
      "51CH3dPaWXc",
      "iKMHCmDdJ2U",
      "YbHmWUBS8N0",
      "NduWMqDuRmU",
      "KkPMS3XhDqE",
    ],
  );
});

test("music constants keep artist metadata free of markdown artifacts", () => {
  assert.equal(MUSIC_TRACKS[5]?.artist, "Gabriel Masson");
  assert.ok(MUSIC_TRACKS.every((track) => !/^\s*#\s+/.test(track.artist)));
});

test("youtube parser extracts the video id and requested start times from authored track URLs", () => {
  assert.deepEqual(parseYoutubeTrackSource(MUSIC_TRACKS[0].youtubeUrl), {
    startSeconds: 0,
    videoId: "TK1Ij_-mank",
  });
  assert.deepEqual(parseYoutubeTrackSource(MUSIC_TRACKS[4].youtubeUrl), {
    startSeconds: 0,
    videoId: "O_Om4naEK-Y",
  });
  assert.deepEqual(parseYoutubeTrackSource(MUSIC_TRACKS[5].youtubeUrl), {
    startSeconds: 0,
    videoId: "OHtIKIs2u-I",
  });
  assert.deepEqual(parseYoutubeTrackSource(MUSIC_TRACKS[7].youtubeUrl), {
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
