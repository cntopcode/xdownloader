import test from "node:test";
import assert from "node:assert/strict";
import { buildFilename, chooseBestFormat, dimensionsFromUrl, parseTweetUrl } from "../src/index.js";

test("解析标准 X 帖子链接", () => {
  assert.deepEqual(parseTweetUrl("https://x.com/example/status/123/video/2"), {
    username: "example",
    statusId: "123",
    videoNumber: 2,
  });
});

test("拒绝非 X/Twitter 链接", () => {
  assert.throws(() => parseTweetUrl("https://example.com/video"), /完整的 X\/Twitter/);
});

test("优先选择像素和码率最高的格式", () => {
  const selected = chooseBestFormat([
    { width: 640, height: 360, bitrate_kbps: 500 },
    { width: 1280, height: 720, bitrate_kbps: 1200 },
    { width: 1280, height: 720, bitrate_kbps: 1800 },
  ]);
  assert.equal(selected.bitrate_kbps, 1800);
});

test("没有视频格式时返回明确错误", () => {
  assert.throws(() => chooseBestFormat([]), /没有找到可下载的视频/);
});

test("从媒体地址读取分辨率", () => {
  assert.deepEqual(dimensionsFromUrl("https://video.twimg.com/path/1920x1080/file.mp4"), [1920, 1080]);
});

test("生成安全且稳定的文件名", () => {
  assert.equal(
    buildFilename("https://x.com/example/status/123", { quality: "1080p / best" }),
    "X_example_123_1080pbest.mp4",
  );
});
