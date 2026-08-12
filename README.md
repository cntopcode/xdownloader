# xdownloader

Download the highest-quality MP4 video from a public X/Twitter post.

> [中文文档](README.zh-CN.md)

## Quick start

```bash
npx @cntopcode/xdownloader "https://x.com/example/status/123456789"
```

The video is saved to `~/Downloads` by default. Use a custom directory with:

```bash
npx @cntopcode/xdownloader "POST_URL" --output-dir ./videos
```

## Install globally

```bash
npm install --global @cntopcode/xdownloader
xdownloader "POST_URL"
```

## Requirements

- Node.js 20 or newer
- macOS or Linux
- Optional: `ffprobe` to verify the downloaded video resolution

No X/Twitter login or API key is required. The tool uses public third-party resolver services and automatically falls back to a second resolver when necessary. Availability may change if X/Twitter or those services change their APIs.

## Responsible use

Only download content you own or have permission to save. Respect copyright, privacy, the source platform's terms, and applicable laws. This project does not bypass private accounts, authentication, paywalls, or access controls.

## Development

```bash
git clone https://github.com/cntopcode/xdownloader.git
cd xdownloader
npm install
npm test
npm run lint
```

## License

MIT
