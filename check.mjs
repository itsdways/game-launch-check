#!/usr/bin/env node
const [entry, file] = process.argv.slice(2);
if (!entry || process.argv.length > 4) {
  console.error('Usage: node check.mjs URL [flow.json]');
  process.exit(2);
}
const report = [];
const record = (name, pass, detail) => report.push({name, pass, detail});
let browser;
try {
  const url = new URL(entry);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password)
    throw new Error('Use an HTTP(S) URL without embedded credentials.');
  const { chromium, webkit, firefox } = await import('playwright');
  const { readFile } = await import('node:fs/promises');
  const cfg = file ? JSON.parse(await readFile(file, 'utf8')) : {};
  const upgrade = cfg.upgrade;
  let nextUrl;
  if (upgrade !== undefined) {
    if (!upgrade || !['url','fromVisible','toVisible','checkpointVisible'].every(k =>
      typeof upgrade[k] === 'string' && upgrade[k].trim()) ||
      upgrade.fromVisible === upgrade.toVisible ||
      !cfg.initial?.some?.(step => step.action === 'click'))
      throw new Error('Upgrade requires different version selectors, a checkpoint selector, and an initial interaction');
    nextUrl = new URL(upgrade.url, url);
    if (nextUrl.origin !== url.origin || nextUrl.username || nextUrl.password ||
        (nextUrl.pathname === url.pathname && nextUrl.search === url.search))
      throw new Error('Upgrade target must be a different HTTP(S) URL on the same origin');
    if (upgrade.steps !== undefined && !Array.isArray(upgrade.steps))
      throw new Error('Upgrade steps must be an array');
  }
  const engine = cfg.browser ?? 'chromium';
  if (!['chromium','webkit','firefox'].includes(engine)) throw new Error('Invalid browser');
  browser = await {chromium,webkit,firefox}[engine].launch();
  const page = await browser.newPage({ ignoreHTTPSErrors:false });
  const bad = [];
  const errors = [];
  const clean = value => {const u = new URL(value); return u.origin + u.pathname;};
  page.on('response', r => {
    if (r.status() >= 400 && new URL(r.url()).origin === url.origin)
      bad.push(r.status() + ' ' + clean(r.url()));
  });
  page.on('requestfailed', r => {
    if (new URL(r.url()).origin === url.origin && !/ABORTED|CANCELLED/i.test(r.failure()?.errorText ?? ''))
      bad.push('Failed ' + clean(r.url()));
  });
  page.on('pageerror', e => errors.push(e.name));
  try {
    const nav = await page.goto(url.href, {waitUntil:'load', timeout:15000});
    record('Entry page', Boolean(nav?.ok()), nav?.status() ?? null);
  } catch (e) { record('Entry page', false, e.name); }
  async function runSteps(steps) {
    for (const step of steps) {
      if (!['click','visible'].includes(step.action) || typeof step.selector !== 'string')
        throw new Error('Invalid flow step');
      const el = page.locator(step.selector);
      if (step.action === 'click') await el.click({timeout:5000});
      else await el.waitFor({state:'visible',timeout:5000});
    }
  }
  const visible = selector => page.locator(selector).waitFor({state:'visible',timeout:5000});
  const flow = [{phase:'initial', steps:cfg.initial ?? []}, {phase:'reload', steps:cfg.afterReload ?? []}];
  if (report[0].pass) {
    if (upgrade) {
      try {
        if (new URL(page.url()).origin !== url.origin) throw new Error('Entry redirected away from configured origin');
        await visible(upgrade.fromVisible);
        record('Upgrade source version',true,'Expected version is visible');
      } catch (e) { record('Upgrade source version',false,e.name); }
    }
    for (const {phase, steps} of flow) {
      if (upgrade && report.some(row=>!row.pass)) break;
      if (!steps.length) continue;
      try {
        if (phase === 'reload') await page.reload({waitUntil:'load', timeout:15000});
        await runSteps(steps);
        record(phase + ' flow', true, steps.length + ' steps');
      } catch (e) { record(phase + ' flow', false, e.name); }
    }
    if (upgrade && report.every(row=>row.pass)) {
      try {
        const response=await page.goto(nextUrl.href,{waitUntil:'load',timeout:15000});
        if (!response?.ok() || new URL(page.url()).origin !== url.origin)
          throw new Error('Upgrade navigation failed or redirected to another origin');
        await visible(upgrade.toVisible);
        record('Upgrade destination version',true,'Expected version is visible in the same browser context');
      } catch (e) { record('Upgrade destination version',false,e.name); }
      if (report.at(-1).pass) {
        try {
          await runSteps(upgrade.steps ?? []);
          await visible(upgrade.checkpointVisible);
          record('Upgrade checkpoint survived',true,'Expected checkpoint is visible');
        } catch(e) {record('Upgrade checkpoint survived',false,e.name);}
      }
    }
    record('Same-origin resource errors', !bad.length, bad);
    record('Uncaught JavaScript errors', !errors.length, errors);
  }
} catch (e) {
  record('Setup', false, e.message?.split('\n')[0] ?? 'Unable to run check');
} finally {
  await browser?.close();
}
const pass = report.every(row => row.pass);
console.log(JSON.stringify({pass,checks:report},null,2));
process.exitCode = pass ? 0 : 1;
