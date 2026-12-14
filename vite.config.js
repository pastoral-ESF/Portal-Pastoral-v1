import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const APP_BUILD_VERSION = new Date().toISOString();

function emitVersionJsonPlugin() {
  return {
    name: 'emit-version-json',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify({ version: APP_BUILD_VERSION }, null, 2),
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), emitVersionJsonPlugin()],
  define: {
    __APP_BUILD_VERSION__: JSON.stringify(APP_BUILD_VERSION),
  },
  server: {
    port: 5173,
    open: false,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor': ['react', 'react-dom'],
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore', 'firebase/app-check'],
          icons: ['lucide-react'],
        },
      },
    },
  },
});
