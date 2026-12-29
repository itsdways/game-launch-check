#!/usr/bin/env node
import { readFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';

const engines = { chromium, firefox, webkit };

function validate(spec) {
  const { file, start=0, end, duration, maxJump=0.15, maxQuietMs=5 } = spec ?? {};
  if (typeof file !== 'string' || !file ||
      !Number.isFinite(start) || start < 0 ||
      (end !== undefined && (!Number.isFinite(end) || end <= start)) ||
      (duration !== undefined && (!Number.isFinite(duration) || duration <= 0)) ||
      !Number.isFinite(maxJump) || maxJump < 0 || maxJump > 2 ||
      !Number.isFinite(maxQuietMs) || maxQuietMs < 0)
    throw new Error('Invalid loop spec: file, start/end/duration in seconds, maxJump from 0 to 2, maxQuietMs nonnegative');
  return { file, start, end, duration, maxJump, maxQuietMs };
}

// Runs inside the selected browser. Decode and render at the same explicit rate.
async function measure({ bytes64, start, end, duration, maxJump, maxQuietMs }) {
  const rate = 48000;
  const buffer = await new OfflineAudioContext(1,1,rate)
    .decodeAudioData(Uint8Array.from(atob(bytes64), c=>c.charCodeAt(0)).buffer);
  const first = Math.round(start*rate);
  const last = end === undefined ? buffer.length : Math.round(end*rate);
  const span = last-first;
  if (first < 0 || last > buffer.length || span < 4) throw new Error('Loop bounds outside decoded audio or under four frames');
  const window = Math.min(span,480);
  const context = new OfflineAudioContext(buffer.numberOfChannels,2*window,rate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopStart = first/rate;
  source.loopEnd = last/rate;
  source.connect(context.destination);
  source.start(0,(last-window)/rate);
  const rendered = await context.startRendering();
  const quiet = 1e-4;
  let seamJump = 0, quietMs = 0, wrapError = 0;
  for (let i=0; i<buffer.numberOfChannels; i++) {
    const frames = rendered.getChannelData(i);
    const decoded = buffer.getChannelData(i);
    seamJump = Math.max(seamJump, Math.abs(frames[window]-frames[window-1]));
    // A first-sample match alone could be a coincidence (especially a zero).
    for (let j=0;j<window;j++) {
      wrapError = Math.max(wrapError, Math.abs(frames[j]-decoded[last-window+j]),
        Math.abs(frames[window+j]-decoded[first+j]));
    }
    let before=0, after=0;
    while (before<span && Math.abs(decoded[last-1-before])<=quiet) before++;
    while (after<span-before && Math.abs(decoded[first+after])<=quiet) after++;
    quietMs = Math.max(quietMs, (before+after)*1000/rate);
  }
  const findings = [];
  if (duration !== undefined && Math.abs(buffer.duration-duration) > 2/rate) findings.push('decoded-duration');
  if (seamJump > maxJump) findings.push('seam-jump');
  if (quietMs > maxQuietMs) findings.push('quiet-at-seam');
  if (wrapError > 1e-4) findings.push('wrap-mismatch');
  return { rate, channels:buffer.numberOfChannels, decodedFrames:buffer.length,
    loopStartFrame:first, loopEndFrame:last, seamJump, quietMs, wrapError, findings };
}

export async function checkAudio(manifestFile) {
  const { assets, browsers = Object.keys(engines) } = JSON.parse(await readFile(manifestFile,'utf8'));
  if (!Array.isArray(assets) || !assets.length || !Array.isArray(browsers) || !browsers.length ||
      new Set(browsers).size!==browsers.length || browsers.some(b=>!Object.hasOwn(engines,b)))
    throw new Error('Manifest needs nonempty assets and optional distinct browser names chromium, firefox, webkit');
  const specs = await Promise.all(assets.map(async input => {
    const spec = validate(input);
    const inputPath = resolve(dirname(manifestFile),spec.file);
    const info = await stat(inputPath);
    if (!info.isFile()) throw new Error('Not a regular audio file: '+spec.file);
    if (info.size>16*1024*1024) throw new Error('Asset exceeds 16 MiB: '+spec.file);
    const data = await readFile(inputPath);
    if (data.length>16*1024*1024) throw new Error('Asset exceeds 16 MiB: '+spec.file);
    return { ...spec, bytes64:data.toString('base64') };
  }));
  const results = [];
  for (const engine of browsers) {
    let browser;
    try {
      browser = await engines[engine].launch();
    } catch (e) {
      results.push({ engine, status:'not-tested', reason:e.message.split('\n')[0] });
      continue;
    }
    try {
      const page = await browser.newPage();
      const rows = [];
      for (const spec of specs) {
        try {
          const sample = await page.evaluate(measure,spec);
          rows.push({ file:spec.file, status:sample.findings.length?'review':'pass', ...sample });
        } catch (e) {
          rows.push({ file:spec.file, status:'error', reason:e.message.split('\n')[0] });
        }
      }
      results.push({ engine, version:browser.version(), status:'tested', assets:rows });
    } finally { await browser.close(); }
  }
  const parity = specs.map(({file},i)=>{
    const measured = results.flatMap(r=>r.assets?.[i]?.decodedFrames===undefined?[]:[
      { engine:r.engine, decodedFrames:r.assets[i].decodedFrames, channels:r.assets[i].channels,
        loopStartFrame:r.assets[i].loopStartFrame, loopEndFrame:r.assets[i].loopEndFrame }]);
    const variation = new Set(measured.map(({engine,...values})=>JSON.stringify(values))).size > 1;
    return { file, status: measured.length<2 ? 'not-compared' : variation ? 'different' : 'match', measured };
  });
  const hasErrors = results.some(r=>r.status==='not-tested' || r.assets.some(a=>a.status==='error'));
  const hasFindings = parity.some(p=>p.status==='different') || results.some(r=>r.assets?.some(a=>a.status==='review'));
  return { results, parity, exitCode:hasErrors?2:hasFindings?1:0 };
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length!==3) throw new Error('Usage: node audio-loop.mjs <manifest.json>');
    const result = await checkAudio(resolve(process.argv[2]));
    console.log(JSON.stringify(result,null,2));
    process.exitCode = result.exitCode;
  } catch(e) {
    console.error(e.message);
    process.exitCode = 2;
  }
}
