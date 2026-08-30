# Engineering Practices and Cloudflare Pages Design

**Date:** 2026-08-30
**Status:** proposed
**Scope:** Add an engineering showcase page and a working quality-to-Cloudflare-Pages release path without changing game mechanics.

## Decisions

- Node 22 is used in CI because package.json requires Node >=22.13.0; Node 20 would make the workflow inconsistent with the repository.
- Coverage uses c8 rather than nyc. This repository is native ESM, and c8 uses Node V8 coverage while producing standard text, HTML, and lcov reports. It avoids loader-based instrumentation risk from nyc.
- The Pages project is configured by CLOUDFLARE_PAGES_PROJECT. Default documentation value: joyful-keys-h5-cf-20260818.
- The deployment action only receives token and account ID from GitHub Secrets. No Cloudflare credential is stored in files.
- Pull requests run quality gates but never publish production. Pushes to main publish only after all gates pass.

## Deliverables

### Engineering showcase

Create 交付文件/engineering.html as a dependency-free, responsive page. It displays the verified current baseline:

- 44 project tests passing.
- Game engine: 100% line coverage and 85.56% branch coverage.
- Core modules: 99.56% line coverage and 86.59% branch coverage.
- An embedded explanation of the HTML report location, tested versus uncovered highlighting, CI/CD workflow, ESLint, formatting, hooks, JSDoc, ADRs, contribution rules, and module-to-standalone synchronization.

The page labels numbers as baseline data and tells readers to run npm run test:coverage for fresh measurements; it never claims a live browser metric is a CI result.

### Quality tooling

- Add c8, Prettier, Husky, and lint-staged as dev dependencies with a locked package-lock.json.
- Add prettier.config.mjs and lint-staged.config.mjs so config can contain explanatory comments. JSON package.json cannot legally contain comments; README links each script to its purpose.
- Add .husky/pre-commit to run lint-staged for staged source/docs files.
- Add .husky/pre-push to run npm test and npm run test:coverage. This enforces the requested test and coverage gate before a local push without making every small commit slow.
- Correct the existing no-regex-spaces error in tests/standalone-mobile.test.mjs by replacing the repeated literal spaces with a quantified regex. Test behavior remains unchanged.

### Pages build contract

Add scripts/build-pages.mjs and npm run build:pages. The script:

1. runs the existing standalone build, which imports the shared createPerformanceChart data from lib/song-chart.mjs;
2. creates a clean ignored pages-dist directory;
3. copies 欢乐键旅-单文件版.html to pages-dist/index.html;
4. copies architecture.html, engineering.html, 404.html, and og.svg;
5. errors clearly if a required source artifact is absent.

This makes the game’s public entry point and both technical documentation pages deterministic outputs of one command. The shared chart import is the synchronization boundary: module gameplay and standalone generation draw from the same song chart rather than a manually duplicated note list.

### GitHub Actions

Add .github/workflows/ci.yml with:

- pull_request to main: checkout, Node 22, npm ci, lint, format:check, full tests, coverage, and a Pages bundle build;
- push to main: the same gates followed by cloudflare/wrangler-action@v3 with pages deploy pages-dist;
- post-deploy curl checks for /, /architecture.html, /engineering.html, /404.html, and /og.svg;
- GitHub Actions job failures as the notification mechanism. Repository notification settings determine who receives email/desktop notices; no unrequested third-party notification service is added.

Required repository secrets:

- CLOUDFLARE_API_TOKEN: token with Pages edit permissions.
- CLOUDFLARE_ACCOUNT_ID: target Cloudflare account.
- CLOUDFLARE_PAGES_PROJECT: project name, normally joyful-keys-h5-cf-20260818.

## Documentation

Expand README with install, develop, test, format, coverage, Pages build, local preview, Secrets setup, CI behavior, Pages deployment verification, contribution workflow, JSDoc use, and the module/standalone synchronization contract.

## Testing and acceptance

- New Node contract tests assert the engineering page, Pages script, workflow, and required tool config exist and contain the intended non-secret contract.
- Existing tests remain green after the lint regex repair.
- Run npm run test:coverage and confirm it produces coverage/index.html plus coverage/lcov.info.
- Run npm run build:pages and verify all five deploy artifacts exist.
- Browser-check engineering.html at desktop and 390x844; confirm no horizontal overflow and that workflow/config sections are readable.
- Run npm test, npm run lint, npm run format:check, and git diff --check.

## Deferred limits

- Secrets cannot be created or validated from the repository. The first actual Pages deployment happens only after the three named GitHub Secrets are set.
- No Codecov or chat notification integration is added; those require separate account authorization and are unnecessary for a functioning Pages pipeline.
