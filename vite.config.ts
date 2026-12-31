import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
/** Computers play together only with the very same game: version and commit. */
function build(): string {
  try {
    return `${version} (${execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()})`;
  } catch {
    return version;
  }
}


export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(build()) },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
});
