import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
// The outreach app's glass parts (badge, sweep): npx vite build -c vite.app.config.ts, then copy dist-app/* into the app's public/fx/
export default defineConfig({
  plugins: [react(), tailwind()],
  build: { outDir: 'dist-app', emptyOutDir: true, cssCodeSplit: false,
    rollupOptions: { input: 'src/app-fx.tsx', output: { entryFileNames: 'app-fx.js', assetFileNames: 'app-fx.[ext]', format: 'es' } } },
})
