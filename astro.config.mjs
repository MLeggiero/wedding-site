// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages with custom domain: https://markandally.us/
export default defineConfig({
  site: 'https://markandally.us',
  trailingSlash: 'always',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
});
