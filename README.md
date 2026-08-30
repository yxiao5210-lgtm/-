# 欢乐键旅 V3.1.1

移动端优先的四轨音乐节奏 H5。支持普通键、长按、双键、三星主段、三档皇冠加速、复活、结算、本地存档和匿名诊断导出。

## 本地开发

```bash
git clone <your-repository-url>
cd joyful-keys
npm ci
npm run dev
```

项目要求 Node.js 22.13 或更高版本。

## 质量检查

```bash
npm test                 # 构建并运行 44 项游戏测试
npm run lint             # ESLint
npm run format           # Prettier 写入格式
npm run format:check     # 只检查格式，供 CI 使用
npm run test:coverage    # c8 输出 coverage/index.html 与 lcov.info
```

c8 适配项目的原生 ESM 模块，并生成可视化 HTML 覆盖率报告。报告会标记已覆盖与未覆盖的代码行；当前基线见 `交付文件/engineering.html`。

## 构建与预览

```bash
npm run build
npm run build:standalone
npm run build:pages
npx serve pages-dist
```

`pages-dist/` 是唯一的 Cloudflare Pages 发布目录：`index.html` 是单文件游戏，另含 `architecture.html`、`engineering.html`、`404.html` 和 `og.svg`。

## 模块版与单文件版同步

`lib/song-chart.mjs` 是谱面数据的共同来源。模块版直接使用它；`build:standalone` 也导入相同的 `createPerformanceChart()`，再由 `build:pages` 复制为网站首页。因此发布不需要手工复制第二份谱面。

## 提交与贡献

提交前的 Husky + lint-staged 会格式化并检查暂存文件；推送前的 Hook 运行测试与覆盖率。请使用 Conventional Commits，例如 `feat: add a chart` 或 `fix: correct hold timing`。

提交 PR 前请运行质量检查，说明改动目的，并为新行为添加或修改测试。核心函数应使用 JSDoc 描述参数和返回值；重要的长期技术选择记录在 ADR（Architecture Decision Record）中。PR 只运行检查，不会发布生产站点。

## GitHub Secrets 与 Cloudflare Pages

在 GitHub 仓库中进入 **Settings → Secrets and variables → Actions → New repository secret**，添加：

- `CLOUDFLARE_API_TOKEN`：在 Cloudflare Dashboard → My Profile → API Tokens 创建，授予 Cloudflare Pages 编辑权限。
- `CLOUDFLARE_ACCOUNT_ID`：Cloudflare Dashboard 右侧栏中的 Account ID。
- `CLOUDFLARE_PAGES_PROJECT`：Pages 项目名，当前预设为 `joyful-keys-h5-cf-20260818`。

`.github/workflows/ci.yml` 会在 PR 和 main 推送时执行安装、Lint、格式、测试、覆盖率和 Pages 构建；只有 main 全部通过后才调用 Wrangler 部署，并检查 `/`、`/architecture.html`、`/engineering.html`、`/404.html` 与 `/og.svg`。

GitHub Actions 失败会按仓库观察者自己的 GitHub 通知偏好发送通知。Secrets 未设置时，部署不会成功；它们从不会写入仓库。
