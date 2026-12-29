import test from 'node:test';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
const run = promisify(execFile);
test('direct and navigated CSS agree unless lazy style order changes',async()=>{
  const fixture=await readFile('css-route-order/fixture.html');
  const server=createServer((_req,res)=>{res.setHeader('Content-Type','text/html');res.end(fixture);});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const url='http://127.0.0.1:'+server.address().port+'/';
    const invoke=(entry)=>run(process.execPath,['css-route-order/check.mjs',entry,'css-route-order/fixture.json'],{timeout:30000});
    const good=JSON.parse((await invoke(url)).stdout);
    assert.equal(good.pass,true);
    await assert.rejects(invoke(url+'?inject'), e=>e.code===1&&
      JSON.parse(e.stdout).differences.some(d=>d.property==='color'&&d.direct==='rgb(20, 130, 40)'&&d.navigated==='rgb(170, 20, 40)'));
  } finally{await new Promise(resolve=>server.close(resolve));}
});
