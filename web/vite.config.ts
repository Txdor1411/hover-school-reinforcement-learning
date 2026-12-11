import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        welcome: fileURLToPath(new URL('./index.html', import.meta.url)),
        buildStory: fileURLToPath(new URL('./build.html', import.meta.url)),
        paper: fileURLToPath(new URL('./paper.html', import.meta.url)),
        lab: fileURLToPath(new URL('./lab.html', import.meta.url)),
        fjord: fileURLToPath(new URL('./fjord.html', import.meta.url)),
      },
    },
  },
});
