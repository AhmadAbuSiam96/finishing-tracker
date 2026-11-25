import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localApiPlugin } from './src/dev-api';

export default defineConfig({
  plugins: [react(), localApiPlugin()],
  base: '/',
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
