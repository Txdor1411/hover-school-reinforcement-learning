import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
export default defineConfig({
  build: {
    rolldownOptions: {
      input: {
        lab: fileURLToPath(new URL('./index.html', import.meta.url)),
        fjord: fileURLToPath(new URL('./fjord.html', import.meta.url)),
      },
    },
  },
});
