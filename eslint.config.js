const fs = require('fs');
const path = require('path');
const js = require('@eslint/js');

// The page loads plain scripts that share one global scope. Collect the
// names they declare, so `no-undef` still finds typos.
const srcDir = path.join(__dirname, 'src');
const shared = {};
for (const file of fs.readdirSync(srcDir).filter((f) => f.endsWith('.js') && f !== 'sw.js')) {
  const code = fs.readFileSync(path.join(srcDir, file), 'utf8');
  for (const [, name] of code.matchAll(/^(?:async )?(?:function|const|let) (\w+)/gm)) shared[name] = 'writable';
}

const names = (list) => Object.fromEntries(list.split(' ').map((n) => [n, 'readonly']));
const both = names('console setTimeout clearTimeout setInterval clearInterval URL AbortSignal fetch');
const node = { ...both, ...names('require module process __dirname Buffer') };
const browser = {
  ...both,
  ...names('window document navigator location localStorage getComputedStyle Blob CSS self caches Request module require'),
};

module.exports = [
  { ignores: ['node_modules/', 'dist/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: node },
    rules: {
      'no-unused-vars': ['error', { vars: 'local', args: 'after-used', caughtErrors: 'none', ignoreRestSiblings: true, argsIgnorePattern: '^_' }],
      eqeqeq: 'error',
      'prefer-const': 'error',
      'no-var': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
    },
  },
  {
    files: ['src/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...browser, ...shared } },
    rules: { 'no-redeclare': ['error', { builtinGlobals: false }] },
  },
  { files: ['tests/app/**/*.js', 'scripts/**/*.js'], languageOptions: { globals: { ...node, ...browser, ...shared } }, rules: { 'no-redeclare': 'off' } },
];
