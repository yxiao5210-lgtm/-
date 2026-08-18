# 欢乐键旅 V3.1.1

移动端优先的四轨音乐节奏 H5。支持普通键、长按、双键、三星主段、三档皇冠加速、复活、结算、本地存档和匿名诊断导出。

## 本地运行

```bash
npm install
npm run dev
```

## 验证与交付

```bash
npm test
npm run lint
npm run build:vercel
npm run build:standalone
```

- 模块化静态站输出：`vercel-static/`
- 可直接分享的单文件：`交付文件/欢乐键旅-单文件版.html`
- 音频为项目自行合成的公版旋律，许可说明见 `public/audio/LICENSE.txt`
