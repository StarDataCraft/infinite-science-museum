import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';

/** KaTeX lists woff2, woff and ttf for every face. Every supported browser reads woff2, so drop the rest. */
const woff2Only = { name: 'woff2-only', enforce: 'pre' as const, transform(code: string, id: string) { return id.includes('katex.min.css') ? { code: code.replace(/,url\([^)]*\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, ''), map: null } : undefined; } };

export default defineConfig({
  plugins: [woff2Only, react(), viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 100_000_000 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
