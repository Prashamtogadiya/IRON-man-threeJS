// The WebGPU version: same game source, with three.js swapped for its WebGPU build. Output goes to dist/webgpu.
import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';
import { mark } from './tools/ship.js';
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig(async () => ({
  base: '/webgpu/', publicDir: false, define: { 'import.meta.env.BASE_URL': '"/"', __ASSETS__: JSON.stringify(await mark()) }, server: { port: 5192 }, build: { target: 'esnext', outDir: 'dist/webgpu', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
  resolve: { alias: [{ find: /^three$/, replacement: at('src/gpu/three.js') }] },
  plugins: [{ name: 'riftward-webgpu', enforce: 'pre', resolveId(id, from) { if (/core\/quality\.js$/.test(id) && from) return at('src/gpu/quality.js'); } }],
}));
