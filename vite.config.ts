import { execSync } from 'node:child_process';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

function buildId(): string {
  const date = new Date().toISOString().slice(0, 16).replace('T', ' ');
  try {
    const hash = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] });
    return `${hash.toString().trim()} · ${date} UTC`;
  } catch {
    return `dev · ${date} UTC`;
  }
}

export default defineConfig({
  // Relative paths so the app works from a subfolder such as GitHub Pages.
  base: './',
  define: { __BUILD__: JSON.stringify(buildId()) },
  plugins: [
    preact(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['apple-touch-icon.png', 'favicon.svg'],
      manifest: {
        name: 'Puzzles',
        short_name: 'Puzzles',
        description: 'Logic puzzles that work offline.',
        display: 'standalone',
        start_url: './',
        scope: './',
        background_color: '#171b21',
        theme_color: '#171b21',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  test: {
    include: ['tests/**/*.test.ts'],
    // Many tests solve lots of puzzles, which takes a while on GitHub's machines.
    testTimeout: 120_000,
  },
});
