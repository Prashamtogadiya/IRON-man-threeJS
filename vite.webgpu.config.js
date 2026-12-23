// The WebGPU version: same game source, with three.js swapped for its WebGPU build. Output goes to dist/webgpu.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({
  base: '/webgpu/', publicDir: false, define: { 'import.meta.env.BASE_URL': '"/"' }, server: { port: 5192 }, build: { target: 'esnext', outDir: 'dist/webgpu', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
  resolve: { alias: [{ find: /^three$/, replacement: at('src/gpu/three.js') }] },
  plugins: [{ name: 'riftward-webgpu', enforce: 'pre', resolveId(id, from) { if (/core\/quality\.js$/.test(id) && from) return at('src/gpu/quality.js'); } }],
});
