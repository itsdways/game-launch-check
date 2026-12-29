import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {captureFrame,pixelDiff} from './parity/compare.mjs';

test('reports pixel differences and refuses a silent WebGPU fallback', async () => {
  const a = {width: 2,height: 1,data:[25,0,0,255,100,0,0,255]};
  const b = {width: 2,height: 1,data:[41,0,0,255,117,0,0,255]};
  const report = pixelDiff(a,b);
  assert.equal(report.changed,1);
  assert.equal(report.maxDelta,17);
  assert.equal(report.heat[4],255);
  assert.throws(()=>pixelDiff(a,{...b,width:4}),/matching/);
  assert.throws(()=>pixelDiff(a,b,-1),/Threshold/);
  class Fallback { async init(){this.backend={isWebGLBackend:true};} dispose(){} }
  assert.deepEqual(await captureFrame({Renderer:Fallback,requested:'webgpu',createFrame:()=>assert.fail('must not capture')}),{
    requested:'webgpu',actual:'webgl2',error:'Requested backend not active'
  });
});

test('standalone demo compares two verified backends or explicitly reports unavailable', async t => {
  const files = new Set(['/parity/index.html','/parity/demo.mjs','/parity/compare.mjs',
    '/node_modules/three/build/three.webgpu.js','/node_modules/three/build/three.core.js','/node_modules/three/build/three.nodes.js']);
  const server = createServer(async (req,res)=>{
    if (!files.has(req.url)) return res.writeHead(404).end();
    try {
      const data=await readFile(new URL('.'+req.url,import.meta.url));
      res.writeHead(200,{'Content-Type':req.url.endsWith('.html')?'text/html':'text/javascript'}).end(data);
    } catch { res.writeHead(500).end(); }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    browser = await chromium.launch({args:process.env.PARITY_SWIFTSHADER === '1' ?
      ['--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-angle=swiftshader','--use-webgpu-adapter=swiftshader'] : []});
    const page = await browser.newPage({viewport:{width:1280,height:800}});
    const errors = [];
    page.on('pageerror', err=>errors.push(err.message));
    await page.goto('http://127.0.0.1:'+server.address().port+'/parity/index.html');
    await page.waitForFunction(()=>window.parityResult!==null && typeof window.parityResult==='object',null,{timeout:20000});
    const baseline = await page.evaluate(()=>window.parityResult);
    assert.equal(baseline.webgl2,'webgl2',JSON.stringify(baseline));
    if (baseline.state==='unavailable') {
      assert.match(await page.locator('#status').innerText(),/No comparison/);
      assert.match(await page.locator('#webgl2-label').innerText(),/Verified backend/);
      if (process.env.PARITY_REQUIRE_GPU === '1') assert.fail(JSON.stringify(baseline));
      t.diagnostic('Native WebGPU capture unavailable on this browser run; comparison not claimed.');
    } else {
      assert.equal(baseline.state,'compared',JSON.stringify(baseline));
      assert.equal(baseline.webgpu,'webgpu');
      assert.ok(baseline.changed/baseline.pixels<.035,JSON.stringify(baseline));
      await page.locator('#seed').check();
      await page.locator('#run').click();
      await page.waitForFunction(()=>window.parityResult!==null);
      const seeded=await page.evaluate(()=>window.parityResult);
      assert.equal(seeded.state,'compared',JSON.stringify(seeded));
      assert.ok(seeded.changed>baseline.changed+1000,JSON.stringify(seeded));
      t.diagnostic('Verified backends. Baseline: '+baseline.changed+'/'+baseline.pixels+
        ' changed pixels; deliberate mismatch: '+seeded.changed+'/'+seeded.pixels+'.');
      if (process.env.PARITY_SCREENSHOT) await page.screenshot({path:process.env.PARITY_SCREENSHOT,fullPage:true});
    }
    assert.deepEqual(errors,[]);
  } finally {
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
});
