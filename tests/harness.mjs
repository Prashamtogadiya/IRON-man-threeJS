import puppeteer from 'puppeteer-core';
import { preview } from 'vite';
import { existsSync } from 'node:fs';
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
/** Serves dist/ and opens it in a private headless browser (own profile, own save data). */
export async function open(port, size = [1280, 720]) {
  const server = await preview({ build: { outDir: process.env.DIST || 'dist' }, preview: { port, open: false }, logLevel: 'error' });
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: [`--window-size=${size}`, '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'], defaultViewport: { width: size[0], height: size[1] }, protocolTimeout: 90000 });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e))); page.on('console', (m) => { if ((m.type() === 'error' || /THREE\.|shader/i.test(m.text())) && !/X3595/.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://localhost:${port}/${process.env.GPU ? 'webgpu/' : ''}`); 
  try { await page.waitForFunction('window.__game?.ready', { timeout: 40000 }); } catch (e) { console.log('NOT READY', errors.join('\n').slice(0, 3000)); await browser.close(); process.exit(1); }
  if (process.env.GPU && !(await page.evaluate(() => !!window.__game.quality.renderer.backend?.isWebGPUBackend))) { console.log('FAIL not WebGPU: run npm run build:webgpu first'); await browser.close(); process.exit(1); } // a missing build falls back to the WebGL page
  return { page, errors, close: async () => { await browser.close(); await new Promise((r) => server.httpServer.close(r)); } };
}
