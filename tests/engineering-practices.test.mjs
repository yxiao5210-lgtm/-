import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const pagePath = resolve(process.cwd(), '交付文件', 'engineering.html');

async function readPage() {
  return readFile(pagePath, 'utf8');
}

test('Pages build contract publishes the game and technical pages', async () => {
  const packageJson = JSON.parse(await readFile(resolve(process.cwd(), 'package.json'), 'utf8'));
  const script = await readFile(resolve(process.cwd(), 'scripts', 'build-pages.mjs'), 'utf8');

  assert.match(packageJson.scripts['build:pages'], /build:standalone/);
  assert.match(script, /pages-dist/);
  assert.match(script, /engineering\.html/);
});

test('quality gates provide formatting, coverage, and local hook contracts', async () => {
  const packageJson = JSON.parse(await readFile(resolve(process.cwd(), 'package.json'), 'utf8'));
  const prettier = await readFile(resolve(process.cwd(), 'prettier.config.mjs'), 'utf8');
  const staged = await readFile(resolve(process.cwd(), 'lint-staged.config.mjs'), 'utf8');
  const preCommit = await readFile(resolve(process.cwd(), '.husky', 'pre-commit'), 'utf8');
  const prePush = await readFile(resolve(process.cwd(), '.husky', 'pre-push'), 'utf8');

  for (const name of ['format', 'format:check', 'test:coverage', 'prepare']) {
    assert.ok(packageJson.scripts[name], 'missing script: ' + name);
  }
  assert.match(prettier, /printWidth/);
  assert.match(staged, /prettier/);
  assert.match(preCommit, /lint-staged/);
  assert.match(prePush, /test:coverage/);
});

test('CI deploys only main after quality checks and README explains the workflow', async () => {
  const workflow = await readFile(resolve(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8');
  const readme = await readFile(resolve(process.cwd(), 'README.md'), 'utf8');

  for (const value of [
    'node-version: 22',
    'npm ci',
    'npm run lint',
    'npm run format:check',
    'npm run test:coverage',
    'cloudflare/wrangler-action@v3',
    'CLOUDFLARE_API_TOKEN',
    'CLOUDFLARE_ACCOUNT_ID',
    'CLOUDFLARE_PAGES_PROJECT',
    "github.ref == 'refs/heads/main'",
    'architecture.html',
    'engineering.html',
    'og.svg',
  ])
    assert.ok(workflow.includes(value), 'workflow missing: ' + value);

  for (const value of ['GitHub Secrets', 'build:pages', 'JSDoc', 'ADR', 'song-chart.mjs']) {
    assert.ok(readme.includes(value), 'README missing: ' + value);
  }
});

test('engineering page documents the verified baseline and engineering sections', async () => {
  const html = await readPage();

  assert.match(html, /<title>Engineering Practices<\/title>/);
  for (const value of ['44', '100%', '85.56%', '99.56%', '86.59%']) {
    assert.match(html, new RegExp(value.replace(/[.%]/g, '\\$&')));
  }
  for (const id of ['coverage', 'cicd', 'quality', 'docs']) {
    assert.ok(html.includes('id="' + id + '"') || html.includes("id='" + id + "'"));
  }
  for (const term of [
    'c8',
    'GitHub Actions',
    'Prettier',
    'Husky',
    'JSDoc',
    'ADR',
    'song-chart.mjs',
  ]) {
    assert.match(html, new RegExp(term));
  }
});
