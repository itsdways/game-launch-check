import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
test('same-origin v1 to v2, missing save, and stale version',async()=>{
  const v1=await readFile('fixture.html','utf8');
  const v2=await readFile('upgrade-v2.html','utf8');
  const cfg=JSON.parse(await readFile('upgrade-flow.json','utf8'));
  let result='ok';
  const server=createServer((req,res)=>{
    res.setHeader('Content-Type','text/html');
    res.end(req.url === '/upgrade-v2.html' ? (result==='stale' ? v1 : v2) : v1);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const dir=await mkdtemp(join(tmpdir(),'launch-upgrade-'));
  const url='http://127.0.0.1:'+server.address().port;
  const path=join(dir,'flow.json');
  const run=()=>promisify(execFile)(process.execPath,['check.mjs',url,path]);
  const hasFailed=(error,name)=>error.code===1 && JSON.parse(error.stdout).checks.some(x=>x.name===name && !x.pass);
  try {
    await writeFile(path,JSON.stringify(cfg));
    const pass=JSON.parse((await run()).stdout);
    assert.equal(pass.checks.find(x=>x.name==='Upgrade checkpoint survived').pass,true);
    await writeFile(path,JSON.stringify({...cfg,initial:cfg.initial.slice(0,1)}));
    await assert.rejects(run(), e=>hasFailed(e,'Upgrade checkpoint survived'));
    result='stale';
    await writeFile(path,JSON.stringify(cfg));
    await assert.rejects(run(),e=>hasFailed(e,'Upgrade destination version'));
  } finally {
    await new Promise(resolve=>server.close(resolve));
    await rm(dir,{recursive:true,force:true});
  }
});
