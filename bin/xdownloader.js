#!/usr/bin/env node

import process from "node:process";
import { downloadTweetVideo } from "../src/index.js";

const VERSION = "0.1.0";

function printHelp() {
  console.log(`Usage: xdownloader <url> [options]

下载公开 X/Twitter 帖子中的最高画质视频

Options:
  -o, --output-dir <path>  保存目录，默认：~/Downloads
  -V, --version            显示版本号
  -h, --help               显示帮助`);
}

function parseArgs(argv) {
  let url;
  let outputDir;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "-h" || argument === "--help") return { help: true };
    if (argument === "-V" || argument === "--version") return { version: true };
    if (argument === "-o" || argument === "--output-dir") {
      outputDir = argv[index + 1];
      if (!outputDir) throw new Error(`${argument} 需要提供目录。`);
      index += 1;
      continue;
    }
    if (argument.startsWith("-")) throw new Error(`未知选项：${argument}`);
    if (url) throw new Error("一次只能下载一个帖子链接。");
    url = argument;
  }

  return { url, outputDir };
}

async function main() {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`参数错误：${error.message}`);
    printHelp();
    return 2;
  }

  if (args.help) {
    printHelp();
    return 0;
  }
  if (args.version) {
    console.log(VERSION);
    return 0;
  }
  if (!args.url) {
    printHelp();
    return 2;
  }

  try {
    const result = await downloadTweetVideo(args.url, {
      outputDir: args.outputDir,
      onStatus: (message) => console.log(message),
      onProgress: (message) => process.stdout.write(`\r${message}`),
    });
    process.stdout.write("\n");
    console.log(`完成：${result.path}（${result.sizeMb.toFixed(1)} MB${result.resolution ? `，${result.resolution}` : ""}）`);
    return 0;
  } catch (error) {
    process.stdout.write("\n");
    console.error(`下载失败：${error.message}`);
    return 1;
  }
}

process.exitCode = await main();
