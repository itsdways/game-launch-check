import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {checkGraphics} from './graphics-check.mjs';

test('semantic WebGL check confirms draw, resize, context type and expected pixel', async () => {
  const html = await readFile(new URL('examples/graphics-fixture.html', import.meta.url));
  const server=createServer((req,res)=>res.writeHead(200,{'Content-Type':'text/html'}).end(html));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  const expected=[0,255,0,255];
  try {
    const normal=await checkGraphics(url,{expected});
    assert.deepEqual(normal.checks.map(r=>[r.check,r.pass]),[['first-draw',true],['resize-draw',true]],
      JSON.stringify(normal));
    assert.ok(['webgl','webgl2'].includes(normal.checks[0].detail.version));
    assert.deepEqual(normal.checks[0].detail.buffer,[640,360]);
    assert.deepEqual(normal.checks[1].detail.buffer,[912,512]);
    const classic=await checkGraphics(url+'/?webgl1',{expected});
    assert.ok(classic.checks.every(r=>r.pass),JSON.stringify(classic));
    assert.equal(classic.checks[0].detail.version,'webgl');
    const blank=await checkGraphics(url+'/?skipdraw',{expected});
    assert.deepEqual(blank.checks.map(r=>[r.check,r.pass]),[['first-draw',false]]);
    assert.deepEqual(blank.checks[0].detail.rgba,[0,0,0,255]);
    const stale=await checkGraphics(url+'/?staleresize',{expected,timeout:1500});
    assert.deepEqual(stale.checks.map(r=>[r.check,r.pass]),[['first-draw',true],['resize-draw',false]]);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
