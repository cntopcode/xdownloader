import { createWriteStream, existsSync } from "node:fs";
import { mkdir, rename, stat, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const SERVICE_BASE = "https://tweetdl.com";
const DOWNLOAD_API = `${SERVICE_BASE}/api/download`;
const FXTWITTER_API = "https://api.fxtwitter.com";
const USER_AGENT = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) xdownloader/0.1";
const TWEET_URL_PATTERN = /^https?:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/(?:([^/]+)\/status|i\/(?:web\/)?status)\/(\d+)(?:\/video\/(\d+))?/i;

export function parseTweetUrl(url) {
  const match = TWEET_URL_PATTERN.exec(url);
  if (!match) throw new Error("请输入完整的 X/Twitter 帖子链接。");
  return {
    username: match[1] || null,
    statusId: match[2],
    videoNumber: Number(match[3] || 1),
  };
}

export function chooseBestFormat(formats) {
  if (!formats?.length) {
    throw new Error("没有找到可下载的视频，帖子可能不公开、已删除或不含视频。");
  }

  // 默认按像素总数和码率选择最高画质。
  return formats.reduce((best, item) => {
    const score = [Number(item.width || 0) * Number(item.height || 0), Number(item.bitrate_kbps || 0)];
    const bestScore = [Number(best.width || 0) * Number(best.height || 0), Number(best.bitrate_kbps || 0)];
    return score[0] > bestScore[0] || (score[0] === bestScore[0] && score[1] > bestScore[1]) ? item : best;
  });
}

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: "application/json",
      "User-Agent": USER_AGENT,
      ...options.headers,
    },
    signal: AbortSignal.timeout(30_000),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload.error || payload.message || `${response.status} ${response.statusText}`;
    throw new Error(payload.hint ? `${message}（${payload.hint}）` : String(message));
  }
  return payload;
}

async function resolveWithTweetDl(tweetUrl) {
  const result = await requestJson(DOWNLOAD_API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: tweetUrl }),
  });
  if (result.error) throw new Error(String(result.error));

  const selected = chooseBestFormat(result.formats || []);
  if (!selected.download_path) throw new Error("解析结果中没有可用的下载地址。");
  return {
    sourceUrl: String(result.source_url || tweetUrl),
    selected,
    downloadUrl: new URL(String(selected.download_path), SERVICE_BASE).href,
    resolver: "TweetDL",
  };
}

export function dimensionsFromUrl(url) {
  const match = /\/(\d+)x(\d+)\//.exec(url);
  return match ? [Number(match[1]), Number(match[2])] : [0, 0];
}

async function resolveWithFxTwitter(tweetUrl) {
  const { username, statusId, videoNumber } = parseTweetUrl(tweetUrl);
  if (!username) throw new Error("备用解析器需要包含用户名的帖子链接。");

  const result = await requestJson(`${FXTWITTER_API}/${encodeURIComponent(username)}/status/${statusId}`);
  const tweet = result.tweet || {};
  const media = tweet.media || {};
  const videos = media.videos || (media.all || []).filter((item) => item.type === "video");
  if (!videos.length) throw new Error("没有找到可下载的视频。");
  if (videoNumber > videos.length) throw new Error(`帖子只有 ${videos.length} 个视频，没有 video/${videoNumber}。`);

  const video = videos[videoNumber - 1];
  const formats = [];
  for (const item of video.formats || video.variants || []) {
    const mediaUrl = String(item.url || "");
    const container = String(item.container || item.content_type || "");
    if (!mediaUrl || (!container.includes("mp4") && !mediaUrl.includes(".mp4"))) continue;
    const [width, height] = dimensionsFromUrl(mediaUrl);
    formats.push({
      download_url: mediaUrl,
      width,
      height,
      bitrate_kbps: Math.floor(Number(item.bitrate || 0) / 1000),
      quality: height ? `${height}p` : "best",
      label: width && height ? `${height}p (${width}x${height} MP4)` : "最高画质 MP4",
    });
  }
  if (!formats.length && video.url) {
    const width = Number(video.width || 0);
    const height = Number(video.height || 0);
    formats.push({
      download_url: String(video.url),
      width,
      height,
      bitrate_kbps: 0,
      quality: height ? `${height}p` : "best",
      label: width && height ? `${height}p (${width}x${height} MP4)` : "最高画质 MP4",
    });
  }

  const selected = chooseBestFormat(formats);
  return {
    sourceUrl: String(tweet.url || tweetUrl),
    selected,
    downloadUrl: String(selected.download_url),
    resolver: "FxTwitter",
  };
}

export async function resolveVideo(tweetUrl) {
  parseTweetUrl(tweetUrl);
  const failures = [];
  try {
    return await resolveWithTweetDl(tweetUrl);
  } catch (error) {
    failures.push(`主解析器：${error.message}`);
  }
  try {
    return await resolveWithFxTwitter(tweetUrl);
  } catch (error) {
    failures.push(`备用解析器：${error.message}`);
  }
  throw new Error(failures.join("；"));
}

export function buildFilename(sourceUrl, selected) {
  const match = /\/(?:([^/]+)\/status|i\/(?:web\/)?status)\/(\d+)/.exec(sourceUrl);
  const username = match?.[1] || "x";
  const statusId = match?.[2] || "video";
  const quality = String(selected.quality || "best").replace(/[^0-9A-Za-z_-]+/g, "");
  return `X_${username}_${statusId}_${quality}.mp4`;
}

function unusedPath(destination) {
  if (!existsSync(destination)) return destination;
  const extension = path.extname(destination);
  const stem = destination.slice(0, -extension.length);
  for (let index = 2; index < 10_000; index += 1) {
    const candidate = `${stem}_${index}${extension}`;
    if (!existsSync(candidate)) return candidate;
  }
  throw new Error("同名文件过多，无法生成新的文件名。");
}

async function downloadFile(url, destination, onProgress) {
  const temporary = `${destination}.part`;
  try {
    const controller = new AbortController();
    const connectionTimeout = setTimeout(() => controller.abort(), 30_000);
    const response = await fetch(url, {
      headers: { Referer: "https://x.com/", "User-Agent": USER_AGENT },
      signal: controller.signal,
    }).finally(() => clearTimeout(connectionTimeout));
    if (!response.ok || !response.body) throw new Error(`视频请求失败：HTTP ${response.status}`);

    const total = Number(response.headers.get("content-length") || 0);
    let downloaded = 0;
    let lastProgress = -1;
    const progress = new Transform({
      transform(chunk, _encoding, callback) {
        downloaded += chunk.length;
        const currentProgress = total
          ? Math.floor(downloaded * 100 / total)
          : Math.floor(downloaded / 1024 / 1024);
        if (currentProgress !== lastProgress) {
          lastProgress = currentProgress;
          onProgress?.(total ? `下载中：${currentProgress}%` : `已下载：${currentProgress} MB`);
        }
        callback(null, chunk);
      },
    });
    await pipeline(
      Readable.fromWeb(response.body),
      progress,
      createWriteStream(temporary, { mode: 0o600 }),
    );
    await rename(temporary, destination);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}

async function verifyVideo(filePath) {
  return new Promise((resolve) => {
    const child = spawn("ffprobe", [
      "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", filePath,
    ], { stdio: ["ignore", "pipe", "ignore"] });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.on("error", () => resolve(""));
    child.on("close", (code) => resolve(code === 0 ? output.trim() : ""));
  });
}

export async function downloadTweetVideo(tweetUrl, options = {}) {
  const outputDir = path.resolve(options.outputDir || path.join(homedir(), "Downloads"));
  await mkdir(outputDir, { recursive: true });
  options.onStatus?.("正在解析视频...");
  const resolved = await resolveVideo(tweetUrl);
  const destination = unusedPath(path.join(outputDir, buildFilename(resolved.sourceUrl, resolved.selected)));
  const label = resolved.selected.label || resolved.selected.quality || "最高画质";
  const fallback = resolved.resolver === "FxTwitter" ? "（已切换备用解析器）" : "";
  options.onStatus?.(`已选择：${label}${fallback}`);
  await downloadFile(resolved.downloadUrl, destination, options.onProgress);
  const [fileStat, resolution] = await Promise.all([stat(destination), verifyVideo(destination)]);
  return { path: destination, sizeMb: fileStat.size / 1024 / 1024, resolution, resolver: resolved.resolver };
}
