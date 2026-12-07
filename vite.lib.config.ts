import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';

// The library bundle: ESM and one stylesheet in dist-lib/. Declarations come from tsconfig.build.json.
// The demo keeps its own build in vite.config.ts.
export default defineConfig({
  plugins: [
    react(),
    {
      // fonts.css is its own entry point, not part of the bundle: the JavaScript imports no stylesheets.
      name: 'emit-fonts-css',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'fonts.css',
          source: readFileSync(new URL('./src/fonts.css', import.meta.url), 'utf8'),
        });
      },
    },
  ],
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
      // Peers and runtime dependencies stay out of the bundle; the optional fonts are only reached through fonts.css.
      external: [/^react($|\/)/, /^react-dom($|\/)/, /^@radix-ui\//, /^@fontsource-variable\//],
      // The component uses state and effects, so Next.js App Router needs it marked as a client module.
      // A banner is written after minification, so the directive stays the first statement of the file.
      output: { banner: "'use client';" },
    },
  },
});
