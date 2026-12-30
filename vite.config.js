import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://localhost:4000' } },
  build: { rollupOptions: { output: { manualChunks(id) {
    const p=id.replaceAll('\\','/');
    if(!p.includes('/node_modules/'))return;
    if(p.includes('/node_modules/recharts/'))return 'charts';
    if(p.includes('/node_modules/d3-')||p.includes('/node_modules/victory-vendor/'))return 'chart-vendor';
    if(p.includes('/node_modules/lucide-react/'))return 'icons';
    return 'vendor';
  } } } }
});
