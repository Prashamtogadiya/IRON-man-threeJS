import { defineConfig } from 'vite';
import { mark, pack } from './tools/ship.js';
export default defineConfig(async () => ({ server: { port: 5190 }, preview: { port: 5191 }, define: { __ASSETS__: JSON.stringify(await mark()) }, plugins: [pack()], build: { target: 'es2022', chunkSizeWarningLimit: 4000 } }));
