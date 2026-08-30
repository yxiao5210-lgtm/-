// Only staged files are rewritten before a commit; full verification happens before push and in CI.
export default {
  '*.{js,mjs,ts,tsx}': ['eslint --fix', 'prettier --write'],
  '*.{html,md,yml,yaml}': ['prettier --write'],
  'package.json': ['prettier --write'],
};
