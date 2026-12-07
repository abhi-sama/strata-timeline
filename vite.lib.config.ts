import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The library bundle: ESM and one stylesheet in dist-lib/. Declarations come from tsconfig.build.json.
// The demo keeps its own build in vite.config.ts.
export default defineConfig({
  plugins: [react()],
  build: {
    target: 'es2022',
    outDir: 'dist-lib',
    emptyOutDir: true,
    cssCodeSplit: false,
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'index.js',
      cssFileName: 'styles',
    },
    rollupOptions: {
      // Peers and runtime dependencies stay out of the bundle; the two fonts are resolved by the host's bundler.
      external: [/^react($|\/)/, /^react-dom($|\/)/, /^@radix-ui\//, /^@fontsource-variable\//],
    },
  },
});
