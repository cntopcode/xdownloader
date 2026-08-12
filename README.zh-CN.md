# xdownloader

从公开的 X/Twitter 帖子中下载最高画质 MP4 视频。

## 快速开始

```bash
npx @cntopcode/xdownloader "https://x.com/example/status/123456789"
```

视频默认保存到 `~/Downloads`。如需指定目录：

```bash
npx @cntopcode/xdownloader "帖子链接" --output-dir ./videos
```

## 全局安装

```bash
npm install --global @cntopcode/xdownloader
xdownloader "帖子链接"
```

## 运行要求

- Node.js 20 或更高版本
- macOS 或 Linux
- 可选：安装 `ffprobe` 后会自动校验视频分辨率

不需要 X/Twitter 登录或 API Key。程序通过公开的第三方解析服务获取媒体地址，主解析器不可用时会自动切换备用解析器。X/Twitter 或第三方服务接口变化可能影响可用性。

## 合理使用

请只下载你拥有或已获授权保存的内容，并遵守版权、隐私、来源平台条款和适用法律。本项目不会绕过私密账号、身份验证、付费墙或其他访问控制。

## 本地开发

```bash
git clone https://github.com/cntopcode/xdownloader.git
cd xdownloader
npm install
npm test
npm run lint
```

## 许可证

MIT
