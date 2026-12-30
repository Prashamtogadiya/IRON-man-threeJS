import puppeteer from 'puppeteer-core';
import { preview } from 'vite';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome'].find(existsSync);
/** At most two test browsers at a time on this computer, whoever starts them. The others wait for their turn. */
async function turn(slots = +process.env.SLOTS || 2) {
  const dir = `${tmpdir()}/riftward-turns`, me = String(process.pid); mkdirSync(dir, { recursive: true });
  for (;;) {
    for (let i = 0; i < slots; i++) {
      const f = `${dir}/${i}`; try { writeFileSync(f, me, { flag: 'wx' }); process.on('exit', () => { try { if (readFileSync(f, 'utf8') === me) unlinkSync(f); } catch { /* gone */ } }); return; } catch { /* taken */ }
      try { process.kill(Number(readFileSync(f, 'utf8')) || 1e9, 0); } catch (e) { if (e.code === 'ESRCH') try { unlinkSync(f); } catch { /* someone else was faster */ } }
    }
    await new Promise((r) => setTimeout(r, 700 + Math.random() * 900));
  }
}
/** Serves dist/ and opens it in a private headless browser (own profile, own save data). */
export async function open(port, size = [1280, 720]) {
  await turn();
  const server = await preview({ build: { outDir: process.env.DIST || 'dist' }, preview: { port, open: false }, logLevel: 'error' });
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true, dumpio: !!process.env.DUMP, args: [`--window-size=${size}`, '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', ...(process.env.DUMP ? ['--enable-logging=stderr'] : [])], defaultViewport: { width: size[0], height: size[1] }, protocolTimeout: process.env.GPU ? 400000 : 180000 });
  if (process.env.DUMP) browser.process().on('exit', (c, s) => console.log('BROWSER ENDED', c, s)); // DUMP=1: what the browser itself reports
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e.stack || e))); page.on('console', (m) => { if ((m.type() === 'error' || /THREE\.|shader/i.test(m.text())) && !/X3595/.test(m.text())) errors.push(m.text()); });
  const open_ = new Set(); page.on('request', (r) => open_.add(r.url().replace(/^.*?\/\/[^/]*/, ''))); for (const k of ['requestfinished', 'requestfailed']) page.on(k, (r) => open_.delete(r.url().replace(/^.*?\/\/[^/]*/, '')));
  await page.goto(`http://localhost:${server.httpServer.address()?.port ?? port}/${process.env.GPU ? 'webgpu/' : ''}`); 
  try { await page.waitForFunction('window.__game?.ready', { timeout: +process.env.WAIT || 90000 }); } catch (e) { const at = await Promise.race([page.evaluate(() => document.getElementById('ld')?.textContent ?? document.body.innerText.slice(0, 200)), new Promise((r) => setTimeout(r, 4000, 'the page does not answer'))]); console.log('NOT READY', `at "${at}", waiting for ${[...open_].join(' ') || 'nothing'}`, errors.join('\n').slice(0, 3000)); await browser.close(); process.exit(1); }
  await page.evaluate(() => { window.__game.save.opt.calls = 'off'; }); // calls for help come at random; tests/more/calls.mjs switches them on itself
  await page.evaluate(() => window.__game.stock?.then(() => 1)); // the tests use everything at once, so they wait for what normally arrives while playing
  if (process.env.GPU && !(await page.evaluate(() => !!window.__game.quality.renderer.backend?.isWebGPUBackend))) { console.log('FAIL not WebGPU: run npm run build:webgpu first'); await browser.close(); process.exit(1); } // a missing build falls back to the WebGL page
  return { page, errors, close: async () => { await browser.close(); await new Promise((r) => server.httpServer.close(r)); } };
}
