import { defineConfig } from 'vite';
export default defineConfig({ server: { port: 5190 }, preview: { port: 5191 }, build: { target: 'es2022', chunkSizeWarningLimit: 4000 } });
