import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist', 'release', 'node_modules'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ['desktop/**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: { require: 'readonly', process: 'readonly' } }, rules: { '@typescript-eslint/no-require-imports': 'off' } },
  { files: ['desktop/**/*.js', 'scripts/*.mjs'], languageOptions: { globals: Object.fromEntries(['process', 'URL', 'Response', 'Buffer', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'console', 'fetch', 'WebSocket'].map((name) => [name, 'readonly'])) } },
  {
    // The simulation must run in Node: no graphics, no UI, no audio.
    files: ['src/{sim,ai,data}/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['pixi.js', '**/render/**', '**/ui/**', '**/audio/**', '**/input/**'] },
          ],
        },
      ],
    },
  },
  {
    // The simulation must be deterministic: no system clock, no unseeded randomness.
    files: ['src/{sim,ai}/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'Date', 'performance'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random' }],
    },
  },
);
