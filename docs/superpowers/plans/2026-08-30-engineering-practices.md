# Engineering Practices Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a truthful engineering showcase and a quality-gated Cloudflare Pages release path for 欢乐键旅.

**Architecture:** A single `engineering.html` documents verified engineering practices. The release path builds the existing standalone artifact into a deterministic ignored `pages-dist/` directory, then GitHub Actions deploys that directory only after local-equivalent quality gates pass.

**Tech Stack:** Node 22, c8, Prettier, Husky, lint-staged, GitHub Actions, Wrangler Pages.

**Spec:** docs/superpowers/specs/2026-08-30-engineering-practices-design.md

## Global Constraints

- Keep game mechanics untouched; only build, documentation, test, and quality tooling may change.
- CI must use Node 22 because package.json requires >=22.13.0.
- Use c8 for native ESM coverage and generate text, HTML, and lcov reports.
- Tokens and account IDs are only GitHub Secrets; never place secrets in source or documentation examples.
- The production Pages project is controlled by CLOUDFLARE_PAGES_PROJECT, documented as joyful-keys-h5-cf-20260818.
- Pull requests never deploy production; main deployment follows successful quality gates.
- pages-dist is generated and ignored.
- Execution order after Task 1 is Task 4, Task 2, Task 3, Task 5, then Task 6. This ensures engineering.html exists before the Pages copier verifies its five required artifacts.

### Task 1: Repair the existing lint baseline

**Files:**

- Modify: tests/standalone-mobile.test.mjs

**Interfaces:**

- Produces: npm run lint exits zero without changing the test assertion meaning.

- [ ] **Step 1: Run the existing lint command as the red check**

Run: npm run lint
Expected: FAIL on tests/standalone-mobile.test.mjs with no-regex-spaces.

- [ ] **Step 2: Apply the smallest equivalent regex repair**

Replace the repeated literal-space portion of the assertion with a quantified whitespace-safe literal, for example:

```js
assert.match(html, /touch-action: none;.{4}user-select: none;/s);
```

Use the exact existing assertion context; do not broaden its expected behavior.

- [ ] **Step 3: Run lint and the affected standalone test**

Run: npm run lint && node --test tests/standalone-mobile.test.mjs
Expected: lint exits zero and the standalone tests pass.

- [ ] **Step 4: Commit**

```bash
git add tests/standalone-mobile.test.mjs
git commit -m "fix: restore lint-clean standalone assertion"
```

### Task 2: Create deterministic Pages output

**Files:**

- Create: scripts/build-pages.mjs
- Modify: package.json
- Modify: .gitignore
- Create: tests/engineering-practices.test.mjs

**Interfaces:**

- Produces: npm run build:pages creates pages-dist/index.html, architecture.html, engineering.html, 404.html, and og.svg.

- [ ] **Step 1: Write the failing Pages bundle contract test**

```js
test('Pages build contract publishes the game and technical pages', async () => {
  const packageJson = JSON.parse(await readFile('package.json', 'utf8'));
  assert.match(packageJson.scripts['build:pages'], /build-standalone/);
  assert.match(await readFile('scripts/build-pages.mjs', 'utf8'), /pages-dist/);
});
```

- [ ] **Step 2: Run the test**

Run: node --test tests/engineering-practices.test.mjs
Expected: FAIL because the script and package command do not exist.

- [ ] **Step 3: Implement the Pages copier**

Use node:fs/promises only: rm pages-dist recursively, mkdir it, then copy the five required files. Throw an Error naming a missing source. Add:

```json
"build:pages": "npm run build:standalone && node scripts/build-pages.mjs"
```

Add /pages-dist/ to .gitignore.

- [ ] **Step 4: Run the build and verify artifacts**

Run: npm run build:pages
Expected: all five required files exist under pages-dist. Execute this step after Task 4 creates engineering.html.

- [ ] **Step 5: Commit**

```bash
git add package.json .gitignore scripts/build-pages.mjs tests/engineering-practices.test.mjs
git commit -m "feat: build Cloudflare Pages artifact"
```

### Task 3: Add coverage, formatting, and local quality gates

**Files:**

- Modify: package.json and package-lock.json
- Create: prettier.config.mjs
- Create: lint-staged.config.mjs
- Create: .husky/pre-commit
- Create: .husky/pre-push
- Modify: tests/engineering-practices.test.mjs

**Interfaces:**

- Produces: npm run format:check, npm run test:coverage, staged lint/format, and pre-push test/coverage gates.

- [ ] **Step 1: Extend the contract test first**

Assert that package scripts include format, format:check, test:coverage, and prepare; assert the two config files and both Husky hooks contain their expected commands.

- [ ] **Step 2: Run the targeted test**

Run: node --test tests/engineering-practices.test.mjs
Expected: FAIL on missing tools/configuration.

- [ ] **Step 3: Install and configure only required packages**

Run: npm install --save-dev c8 prettier husky lint-staged

Create commented JavaScript config files. Use:

```js
// prettier.config.mjs
export default { printWidth: 100, singleQuote: true, trailingComma: 'all' };
```

and configure lint-staged to run eslint --fix and prettier --write for staged JS/TS/HTML/Markdown/YAML files. Set prepare to husky, test:coverage to c8 with HTML/lcov reports and 99 line / 85 branch thresholds, and pre-push to run npm test plus npm run test:coverage.

- [ ] **Step 4: Verify real quality commands**

Run: npm run format:check && npm run test:coverage
Expected: coverage/index.html and coverage/lcov.info exist; thresholds pass.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json prettier.config.mjs lint-staged.config.mjs .husky tests/engineering-practices.test.mjs
git commit -m "chore: add local quality gates"
```

### Task 4: Build the engineering showcase page

**Files:**

- Create: 交付文件/engineering.html
- Modify: tests/engineering-practices.test.mjs

**Interfaces:**

- Produces: a responsive standalone Engineering Practices page with coverage, CI/CD, quality, documentation, and synchronization sections.

- [ ] **Step 1: Add a failing page contract test**

Assert title Engineering Practices, baseline values 44, 100%, 85.56%, 99.56%, 86.59%, section IDs coverage/cicd/quality/docs, and visible references to c8, GitHub Actions, Prettier, Husky, JSDoc, ADR, and song-chart.mjs.

- [ ] **Step 2: Run the test**

Run: node --test tests/engineering-practices.test.mjs
Expected: FAIL because engineering.html is absent.

- [ ] **Step 3: Implement one dependency-free page**

Use semantic sections and responsive CSS. Render the actual ci.yml and configuration excerpts as escaped code, state that coverage baseline is a snapshot, and include a flow: module code + song-chart.mjs -> build:standalone -> build:pages -> pages-dist -> Pages deploy. Do not claim Secrets or deployment have already been configured.

- [ ] **Step 4: Verify page contract and Pages bundle**

Run: node --test tests/engineering-practices.test.mjs && npm run build:pages
Expected: page test passes and pages-dist/engineering.html exists.

- [ ] **Step 5: Commit**

```bash
git add 交付文件/engineering.html tests/engineering-practices.test.mjs
git commit -m "feat: document engineering practices"
```

### Task 5: Add CI/CD workflow and contributor documentation

**Files:**

- Create: .github/workflows/ci.yml
- Modify: README.md
- Modify: tests/engineering-practices.test.mjs

**Interfaces:**

- Consumes: npm run lint, format:check, test, test:coverage, build:pages.
- Produces: main-only Cloudflare Pages deployment and documented setup instructions.

- [ ] **Step 1: Add failing workflow/documentation assertions**

Assert Node 22, npm ci, quality scripts, cloudflare/wrangler-action@v3, all three Secret names, main-only deployment condition, and endpoint checks. Assert README names GitHub Secret setup, local workflow, build:pages, preview command, PR rules, JSDoc/ADR, and the synchronization boundary.

- [ ] **Step 2: Run the test**

Run: node --test tests/engineering-practices.test.mjs
Expected: FAIL because the workflow and expanded instructions do not exist.

- [ ] **Step 3: Implement CI and README**

The workflow uses pull_request and push on main. The deploy job has an explicit github.ref == 'refs/heads/main' condition, calls Wrangler Pages deploy pages-dist with Secret values, and curl checks /, /architecture.html, /engineering.html, /404.html, and /og.svg after deploy. README gives exact GitHub Secrets navigation and explains that Actions failures notify repository watchers according to their GitHub notification preferences.

- [ ] **Step 4: Run final static quality verification**

Run: node --test tests/engineering-practices.test.mjs && npm test && npm run lint && npm run format:check && npm run build:pages && git diff --check
Expected: all commands exit zero.

- [ ] **Step 5: Commit**

```bash
git add .github/workflows/ci.yml README.md tests/engineering-practices.test.mjs
git commit -m "ci: automate Pages release checks"
```

### Task 6: Browser and output verification

**Files:**

- Verify only: pages-dist/, coverage/, 交付文件/engineering.html

- [ ] **Step 1: Serve 交付文件 locally and inspect engineering.html in a browser**

Verify all five sections are visible, code excerpts are readable, and 390x844 has no horizontal overflow.

- [ ] **Step 2: Serve pages-dist locally and verify release routes**

Verify /, /architecture.html, /engineering.html, /404.html, and /og.svg return HTTP 200.

- [ ] **Step 3: Record limitations honestly**

State that the workflow is ready but remote deployment cannot be verified until the three GitHub Secrets are configured and a main push occurs.

## Final Verification

- node --test tests/engineering-practices.test.mjs
- npm test
- npm run lint
- npm run format:check
- npm run test:coverage
- npm run build:pages
- Browser checks at desktop and 390x844.
- Confirm only planned game-adjacent files changed and no Secret value appears in git diff.
