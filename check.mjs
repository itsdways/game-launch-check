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
  const flow = [{phase:'initial', steps:cfg.initial ?? []}, {phase:'reload', steps:cfg.afterReload ?? []}];
  if (report[0].pass) {
    for (const {phase, steps} of flow) {
      if (!steps.length) continue;
      try {
        if (phase === 'reload') await page.reload({waitUntil:'load', timeout:15000});
        for (const step of steps) {
          if (!['click','visible'].includes(step.action) || typeof step.selector !== 'string')
            throw new Error('Invalid flow step');
          const el = page.locator(step.selector);
          if (step.action === 'click') await el.click({timeout:5000});
          else await el.waitFor({state:'visible',timeout:5000});
        }
        record(phase + ' flow', true, steps.length + ' steps');
      } catch (e) { record(phase + ' flow', false, e.name); }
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
