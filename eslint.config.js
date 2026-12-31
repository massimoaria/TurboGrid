import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['dist', 'release', 'node_modules'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ['desktop/**/*.js'], languageOptions: { globals: { process: 'readonly', URL: 'readonly', Response: 'readonly' } } },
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
