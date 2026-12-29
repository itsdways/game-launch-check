#!/usr/bin/env node
import { pathToFileURL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

const settings = { initial: {width: 640, height: 360}, resized: {width: 912, height: 512} };
const isRGBA = a => Array.isArray(a) && a.length === 4 &&
  a.every(n => Number.isInteger(n) && n >= 0 && n <= 255);

export async function checkGraphics(entry, {engine='chromium', expected, timeout=5000} = {}) {
  const url = new URL(entry);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Use an HTTP(S) URL without embedded credentials');
  if (!['chromium','firefox','webkit'].includes(engine) || (expected !== undefined && !isRGBA(expected)))
    throw new Error('Choose chromium, firefox or webkit and supply four RGBA bytes if wanted');
  if (!Number.isInteger(timeout) || timeout < 1 || timeout > 30000) throw new Error('Invalid timeout');
  const browser = await {chromium,firefox,webkit}[engine].launch();
  const report = { engine, version: browser.version(), checks: [] };
  const record = (check, pass, detail) => report.checks.push({check,pass,detail});
  try {
    const page = await browser.newPage({viewport:settings.initial});
    const errorReports = [];
    page.on('pageerror', e => errorReports.push(e.name));
    const response = await page.goto(url.href,{waitUntil:'load',timeout:15000});
    if (!response?.ok()) {
      record('entry',false,response?.status() ?? null);
      return report;
    }
    const observed = async (afterFrame=0) => {
      await page.waitForFunction(
        after => Number.isSafeInteger(window.gameLaunchGraphics?.frame) &&
          window.gameLaunchGraphics.frame > after,
        afterFrame, {timeout});
      return await page.evaluate(() => {
        const {frame,context:gl,canvas,rgba} = window.gameLaunchGraphics;
        const version = globalThis.WebGL2RenderingContext && gl instanceof WebGL2RenderingContext ? 'webgl2' :
          globalThis.WebGLRenderingContext && gl instanceof WebGLRenderingContext ? 'webgl' : null;
        if (!version || !(canvas instanceof HTMLCanvasElement) || gl.canvas !== canvas)
          return {frame,version:null};
        const raw = canvas.getBoundingClientRect();
        const debug = !gl.isContextLost() && gl.getExtension('WEBGL_debug_renderer_info');
        return {frame,version,attached:canvas.isConnected,visible:raw.width>0 && raw.height>0 &&
          getComputedStyle(canvas).visibility === 'visible',
          contextLost:gl.isContextLost(), buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
          size:[canvas.width,canvas.height], css:[raw.width,raw.height], rgba:rgba ?? null,
          renderer:debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null,
          implementation:gl.getParameter(gl.VERSION)};
      });
    };
    const valid = s => Boolean(s.version && s.attached && s.visible && !s.contextLost &&
      s.buffer.every(n=>Number.isInteger(n)&&n>0) && s.buffer.every((n,i)=>n===s.size[i]) &&
      isRGBA(s.rgba) && (!expected || s.rgba.every((n,i)=>n===expected[i])));
    let first;
    try {
      first = await observed();
      record('first-draw',valid(first),first);
    } catch(e) { record('first-draw',false,{reason:e.name, pageErrors:errorReports}); }
    if (report.checks.at(-1).pass) {
      try {
        await page.setViewportSize(settings.resized);
        const next = await observed(first.frame);
        record('resize-draw',valid(next)&&next.version===first.version &&
          next.css.some((n,i)=>n!==first.css[i]) && next.buffer.some((n,i)=>n!==first.buffer[i]),
          next);
      } catch(e) { record('resize-draw',false,{reason:e.name,pageErrors:errorReports}); }
    }
    return report;
  } finally { await browser.close(); }
}

async function cli() {
  const [url,engine,rgba] = process.argv.slice(2);
  if (!url || process.argv.length>5)
    throw new Error('Usage: node graphics-check.mjs URL [chromium|firefox|webkit] [R,G,B,A]');
  if (rgba !== undefined && !/^\d{1,3}(,\d{1,3}){3}$/.test(rgba)) throw new Error('Invalid RGBA');
  const report = await checkGraphics(url,{engine,expected:rgba?.split(',').map(Number)});
  console.log(JSON.stringify(report,null,2));
  process.exitCode = report.checks.every(s=>s.pass)?0:1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  cli().catch(err=>{console.error(err.message);process.exitCode=2;});
}
