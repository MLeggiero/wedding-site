// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages with custom domain: https://markandally.us/
export default defineConfig({
  site: 'https://markandally.us',
  trailingSlash: 'always',
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  redirects: {
    // the old Details page is now the RSVP page
    '/details': '/rsvp/',
    // the Our Story page is gone; old links open the home page
    '/our-story': '/',
  },
});
