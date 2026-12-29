import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {animationCheck} from './animation/check.mjs';
const model='animation/sample.gltf';
const contract=JSON.parse(await readFile('animation/contract.json','utf8'));
test('real browser loader and mixer detect frozen movement and a wrong binding',async()=>{
  const good=await animationCheck({model,contract});
  assert.equal(good.pass,true);
  assert.deepEqual(good.actual.Mover,[[0,0,0],[1,0,0],[2,0,0]]);
  assert.deepEqual(good.actual.Bystander,[[0,0,0],[0,0,0],[0,0,0]]);
  const dir=await mkdtemp(join(tmpdir(),'animation-contract-'));
  try {
    const original=JSON.parse(await readFile(model,'utf8'));
    const freeze=structuredClone(original);
    const [prefix,data]=freeze.buffers[0].uri.split(',');
    const binary=Buffer.from(data,'base64');
    binary.writeFloatLE(0,20);
    freeze.buffers[0].uri=prefix+','+binary.toString('base64');
    const wrong=structuredClone(original);
    wrong.animations[0].channels[0].target.node=1;
    const fp=join(dir,'freeze.gltf'), wp=join(dir,'wrong.gltf');
    await writeFile(fp,JSON.stringify(freeze));await writeFile(wp,JSON.stringify(wrong));
    const f=await animationCheck({model:fp,contract});
    assert.equal(f.pass,false);
    assert.ok(f.failures.every(x=>x.node==='Mover'));
    const w=await animationCheck({model:wp,contract});
    assert.equal(w.pass,false);
    assert.deepEqual([...new Set(w.failures.map(x=>x.node))],['Mover','Bystander']);
  } finally {await rm(dir,{recursive:true,force:true});}
});
